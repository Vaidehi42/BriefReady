"""
The pipeline: raw text + candidate extraction -> one AnalyzeResponse.

This function is pure (no network, no globals, no mutation of its inputs), so
every rule can be tested without an API key.

Order of work:
  1. Sanitise and verify what the LLM proposed (Evidence Gate).
  2. Add deterministic findings: vague terms, relative deadlines, past dates,
     invalid either/or answers, responsibility conflicts.
  3. Turn every unresolved point into one de-duplicated question with a
     Python-computed priority score.
  4. Build the brief from confirmed details only.
"""

import re
from datetime import date
from typing import Dict, List, Optional, Sequence, Tuple

from brief import build_brief
from checks import (
    find_invalid_either_or_answers,
    find_past_dates,
    find_relative_deadlines,
    find_responsibility_conflicts,
    find_vague_terms,
)
from evidence_gate import evidence_coverage_pct, find_quote_offsets, verify_item
from schema import (
    AnalyzeResponse,
    Category,
    ClarificationQuestion,
    Contradiction,
    RequirementItem,
    Status,
)
from scoring import QUESTION_WEIGHTS, priority_label, priority_score

MAX_ITEMS = 80
MAX_QUESTIONS = 12
MAX_TEXT_CHARS = 300
MAX_QUOTE_CHARS = 300

STATUS_ALIASES: Dict[str, Status] = {
    "confirmed": Status.CONFIRMED,
    "confirm": Status.CONFIRMED,
    "explicit": Status.CONFIRMED,
    "stated": Status.CONFIRMED,
    "verified": Status.CONFIRMED,
    "unclear": Status.UNCLEAR,
    "ambiguous": Status.UNCLEAR,
    "vague": Status.UNCLEAR,
    "unknown": Status.UNCLEAR,
    "unresolved": Status.UNCLEAR,
    "missing": Status.MISSING,
    "absent": Status.MISSING,
    "not mentioned": Status.MISSING,
    "not stated": Status.MISSING,
    "suggested": Status.SUGGESTED,
    "assumed": Status.SUGGESTED,
    "inferred": Status.SUGGESTED,
    "assumption": Status.SUGGESTED,
}

CATEGORY_ALIASES: Dict[str, Category] = {
    "functional requirement": Category.FUNCTIONAL,
    "functional": Category.FUNCTIONAL,
    "feature": Category.FUNCTIONAL,
    "features": Category.FUNCTIONAL,
    "non functional requirement": Category.NON_FUNCTIONAL,
    "non functional": Category.NON_FUNCTIONAL,
    "nonfunctional": Category.NON_FUNCTIONAL,
    "nfr": Category.NON_FUNCTIONAL,
    "performance": Category.NON_FUNCTIONAL,
    "quality": Category.NON_FUNCTIONAL,
    "deliverable": Category.DELIVERABLE,
    "deliverables": Category.DELIVERABLE,
    "output": Category.DELIVERABLE,
    "client responsibility": Category.RESPONSIBILITY,
    "responsibility": Category.RESPONSIBILITY,
    "client": Category.RESPONSIBILITY,
    "date": Category.DATE,
    "deadline": Category.DATE,
    "timeline": Category.DATE,
    "constraint": Category.CONSTRAINT,
    "constraints": Category.CONSTRAINT,
    "budget": Category.CONSTRAINT,
    "limitation": Category.CONSTRAINT,
    "assumption": Category.CONSTRAINT,
}


def _canon(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", (value or "").lower()).strip()


def _clean_text(value: object, limit: int = MAX_TEXT_CHARS) -> str:
    if not isinstance(value, str):
        return ""
    text = re.sub(r"\s+", " ", value).strip()
    return text[:limit].strip()


def _coerce_status(value: object) -> Tuple[Status, Optional[str]]:
    raw = "" if value is None else str(value).strip()
    alias = STATUS_ALIASES.get(_canon(raw))
    if alias is not None:
        return alias, None
    return (
        Status.UNCLEAR,
        f"Extraction returned an unrecognised status '{raw}' — treated as Unclear.",
    )


def _coerce_category(value: object) -> Category:
    return CATEGORY_ALIASES.get(_canon("" if value is None else str(value)), Category.CONSTRAINT)


_QUESTION_STARTS = (
    "which", "who", "what", "when", "where", "how", "why", "whether",
    "do", "does", "did", "is", "are", "can", "could", "should", "will",
)


def _as_question(text: str) -> str:
    """Turn a stated decision into one clean question."""
    text = text.strip().rstrip("?").strip()
    if not text:
        return ""
    first_word = text.split()[0].lower()
    if first_word in _QUESTION_STARTS:
        text = text[0].upper() + text[1:]
    else:
        text = f"Can you confirm: {text}?"
        return text
    return f"{text}?"


class _Questions:
    """Question book: de-duplicates by wording, scores in Python, caps output."""

    def __init__(self) -> None:
        self._items: List[ClarificationQuestion] = []
        self._seen: set[str] = set()

    def add(
        self, kind: str, question: str, linked_item_id: Optional[str] = None
    ) -> Optional[ClarificationQuestion]:
        question = _clean_text(question, 400)
        if not question:
            return None
        key = _canon(question)
        if key in self._seen:
            return None
        self._seen.add(key)

        scope_impact, dependency_impact, rework_risk = QUESTION_WEIGHTS.get(kind, (1, 1, 1))
        item = ClarificationQuestion(
            id=f"q-{len(self._items) + 1}",
            question=question,
            scope_impact=scope_impact,
            dependency_impact=dependency_impact,
            rework_risk=rework_risk,
            linked_item_id=linked_item_id,
        )
        item.priority_score = priority_score(scope_impact, dependency_impact, rework_risk)
        item.priority_label = priority_label(item.priority_score)
        self._items.append(item)
        return item

    def linked_item_ids(self) -> set[str]:
        return {q.linked_item_id for q in self._items if q.linked_item_id}

    def finalise(self) -> List[ClarificationQuestion]:
        ordered = sorted(self._items, key=lambda q: q.priority_score, reverse=True)
        ordered = ordered[:MAX_QUESTIONS]
        for index, question in enumerate(ordered, start=1):
            question.id = f"q-{index}"
        return ordered


def run_pipeline(
    raw_text: str,
    candidates: Optional[dict],
    reference_date: Optional[date] = None,
    needs_manual_review: bool = False,
) -> AnalyzeResponse:
    """
    candidates: the dict returned by llm.extract_candidates(), a fixture, or
    {} after a failed extraction. Bad shapes are ignored, never raised.
    """
    raw_text = raw_text or ""
    reference_date = reference_date or date.today()
    candidates = candidates if isinstance(candidates, dict) else {}

    items: List[RequirementItem] = []
    seen_text: set[str] = set()
    questions = _Questions()

    def add_item(
        text: object,
        status: Status,
        category: Category = Category.CONSTRAINT,
        source_quote: Optional[str] = None,
        reason: Optional[str] = None,
        char_start: Optional[int] = None,
        char_end: Optional[int] = None,
    ) -> Optional[RequirementItem]:
        clean = _clean_text(text)
        if not clean:
            return None
        key = _canon(clean)
        if not key or key in seen_text or len(items) >= MAX_ITEMS:
            return None
        seen_text.add(key)
        item = RequirementItem(
            id=f"item-{len(items) + 1}",
            text=clean,
            status=status,
            category=category,
            source_quote=_clean_text(source_quote, MAX_QUOTE_CHARS) or None,
            reason=_clean_text(reason, 400) or None,
            char_start=char_start,
            char_end=char_end,
        )
        items.append(item)
        return item

    # --- 1. LLM candidates, verified by the Evidence Gate -------------------
    raw_items = candidates.get("candidate_items")
    for raw in raw_items if isinstance(raw_items, list) else []:
        if not isinstance(raw, dict):
            continue
        status_candidate, status_note = _coerce_status(
            raw.get("status_candidate", raw.get("status"))
        )
        category = _coerce_category(raw.get("category"))
        quote = raw.get("source_quote")
        quote = _clean_text(quote, MAX_QUOTE_CHARS) or None

        final_status, start, end, gate_reason = verify_item(
            raw_text, status_candidate.value, quote
        )
        reason = " ".join(
            part
            for part in (
                gate_reason,
                status_note,
                _clean_text(raw.get("reason"), 400) or None,
            )
            if part
        )
        add_item(
            text=raw.get("text"),
            status=Status(final_status),
            category=category,
            source_quote=quote,
            reason=reason or None,
            char_start=start,
            char_end=end,
        )

    # --- 2a. vague words -> Unclear items + questions -----------------------
    for word, start, end in find_vague_terms(raw_text):
        already_flagged = any(
            item.status is Status.UNCLEAR
            and item.char_start is not None
            and item.char_end is not None
            and start < item.char_end
            and item.char_start < end
            for item in items
        )
        if already_flagged:
            continue
        item = add_item(
            text=f'Vague term "{word}" has no measurable definition',
            status=Status.UNCLEAR,
            category=Category.CONSTRAINT,
            source_quote=word,
            reason="Deterministic vague-word check: the request gives no measurable definition.",
            char_start=start,
            char_end=end,
        )
        if item:
            questions.add(
                "vague",
                f'What does "{word}" mean concretely for this project? '
                "Please give a measurable definition.",
                linked_item_id=item.id,
            )

    # --- 2b. relative deadlines that are not calendar dates -----------------
    for hit in find_relative_deadlines(raw_text):
        item = add_item(
            text=f'Deadline "{hit["quote"]}" is relative, not a calendar date',
            status=Status.UNCLEAR,
            category=Category.DATE,
            source_quote=hit["quote"],
            reason="Deterministic date check: the deadline has no exact date.",
            char_start=hit["char_start"],
            char_end=hit["char_end"],
        )
        if item:
            questions.add(
                "relative_deadline",
                f'What calendar date do you mean by "{hit["quote"]}"?',
                linked_item_id=item.id,
            )

    # --- 2c. dates: past ones are Unclear, future ones are Confirmed --------
    for found in find_past_dates(raw_text, reference_date):
        if found["is_past"]:
            item = add_item(
                text=f'Date "{found["quote"]}" is in the past (today is {reference_date.isoformat()})',
                status=Status.UNCLEAR,
                category=Category.DATE,
                source_quote=found["quote"],
                reason="Deterministic date check: the parsed date is before the reference date.",
                char_start=found["char_start"],
                char_end=found["char_end"],
            )
            if item:
                questions.add(
                    "past_date",
                    f'The date "{found["quote"]}" is already in the past. '
                    "What is the intended deadline?",
                    linked_item_id=item.id,
                )
        else:
            add_item(
                text=f'Deadline: {found["quote"]}',
                status=Status.CONFIRMED,
                category=Category.DATE,
                source_quote=found["quote"],
                char_start=found["char_start"],
                char_end=found["char_end"],
            )

    # --- 2d. either/or answered with a bare "yes" ---------------------------
    for hit in find_invalid_either_or_answers(raw_text):
        item = add_item(
            text="Either/or question answered with a non-specific yes",
            status=Status.UNCLEAR,
            category=Category.CONSTRAINT,
            source_quote=hit["answer_quote"],
            reason=hit["reason"],
            char_start=find_quote_offsets(raw_text, hit["answer_quote"])[0]
            if find_quote_offsets(raw_text, hit["answer_quote"])
            else None,
            char_end=find_quote_offsets(raw_text, hit["answer_quote"])[1]
            if find_quote_offsets(raw_text, hit["answer_quote"])
            else None,
        )
        if item:
            questions.add(
                "either_or",
                f'"{hit["question_quote"]}" was answered with a plain yes. '
                "Which option did you mean?",
                linked_item_id=item.id,
            )

    # --- 3. contradictions: LLM pass plus the deterministic check ----------
    contradictions: List[Contradiction] = []
    seen_pairs: set[Tuple[str, str]] = set()

    def _overlaps(first: Optional[Tuple[int, int]], second: Optional[Tuple[int, int]]) -> bool:
        if first is None or second is None:
            return False
        return first[0] < second[1] and second[0] < first[1]

    def add_contradiction(topic: object, quote_a: object, quote_b: object) -> None:
        a = _clean_text(quote_a, MAX_QUOTE_CHARS)
        b = _clean_text(quote_b, MAX_QUOTE_CHARS)
        if not a or not b or _canon(a) == _canon(b):
            return
        key = tuple(sorted((_canon(a), _canon(b))))
        if key in seen_pairs:
            return

        offsets_a = find_quote_offsets(raw_text, a)
        offsets_b = find_quote_offsets(raw_text, b)
        # The LLM pass and the deterministic check often describe the same
        # clash with slightly different quote boundaries. Keep one only.
        for existing in contradictions:
            existing_a = (existing.char_start_a, existing.char_end_a)
            existing_b = (existing.char_start_b, existing.char_end_b)
            if (_overlaps(offsets_a, existing_a) and _overlaps(offsets_b, existing_b)) or (
                _overlaps(offsets_a, existing_b) and _overlaps(offsets_b, existing_a)
            ):
                return

        seen_pairs.add(key)
        clean_topic = _clean_text(topic, 120) or "the request"
        contradiction = Contradiction(
            id=f"contradiction-{len(contradictions) + 1}",
            topic=clean_topic,
            quote_a=a,
            quote_b=b,
            char_start_a=offsets_a[0] if offsets_a else None,
            char_end_a=offsets_a[1] if offsets_a else None,
            char_start_b=offsets_b[0] if offsets_b else None,
            char_end_b=offsets_b[1] if offsets_b else None,
        )
        contradictions.append(contradiction)
        questions.add(
            "contradiction",
            f'The request conflicts about {clean_topic}: "{a}" and "{b}". '
            "Which one is correct?",
        )

    raw_contradictions = candidates.get("candidate_contradictions")
    for raw in raw_contradictions if isinstance(raw_contradictions, list) else []:
        if not isinstance(raw, dict):
            continue
        add_contradiction(raw.get("topic"), raw.get("quote_a"), raw.get("quote_b"))

    for hit in find_responsibility_conflicts(raw_text):
        add_contradiction(hit["topic"], hit["quote_a"], hit["quote_b"])

    # --- 4. missing decisions become Missing items + questions -------------
    raw_missing = candidates.get("missing_decisions")
    for decision in raw_missing if isinstance(raw_missing, list) else []:
        text = _clean_text(decision)
        if not text:
            continue
        question = _as_question(text)
        item = add_item(
            text=question or text,
            status=Status.MISSING,
            category=Category.CONSTRAINT,
            reason="Not mentioned anywhere in the request.",
        )
        if item:
            questions.add(
                "missing_decision",
                question or item.text,
                linked_item_id=item.id,
            )

    # --- 5. every unresolved item without a question gets one --------------
    linked = questions.linked_item_ids()
    for item in items:
        if item.status in (Status.UNCLEAR, Status.MISSING) and item.id not in linked:
            prefix = "Confirm" if item.status is Status.MISSING else "Clarify"
            questions.add(
                "unresolved_item",
                f'{prefix}: what exactly should "{item.text}" include?',
                linked_item_id=item.id,
            )

    final_questions = questions.finalise()

    deliverables = [
        item.text
        for item in items
        if item.category is Category.DELIVERABLE and item.status is Status.CONFIRMED
    ]
    status_counts = {
        status.value: sum(1 for item in items if item.status is status) for status in Status
    }

    brief = build_brief(raw_text, items, contradictions, final_questions)

    return AnalyzeResponse(
        original_text=raw_text,
        items=items,
        contradictions=contradictions,
        questions=final_questions,
        deliverables_checklist=deliverables,
        brief=brief,
        status_counts=status_counts,
        evidence_coverage_pct=evidence_coverage_pct(items),
        needs_manual_review=needs_manual_review,
    )
