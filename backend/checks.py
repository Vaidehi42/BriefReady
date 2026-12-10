"""
Deterministic checks that never touch the LLM.

These are cheap, fast and testable. They are what lets the project say
"Python validates this, not the AI" and mean it.
"""

import re
from datetime import date
from typing import List, Optional, Tuple

# Single vague words that need a measurable definition from the client.
VAGUE_WORDS = [
    "modern", "simple", "affordable", "cheap", "quickly", "asap", "soon",
    "clean", "professional", "user-friendly", "robust", "scalable",
    "minimal", "sleek", "fast", "nice", "beautiful", "stunning",
    "seamless", "intuitive", "basic", "creative", "engaging", "optimised",
    "optimized", "high-quality", "world-class", "flexible",
]

# Multi-word vague phrases. Checked as phrases so they are not counted twice.
VAGUE_PHRASES = [
    "as soon as possible",
    "asap",
    "high quality",
    "state of the art",
    "cutting edge",
    "next generation",
    "user friendly",
    "best practices",
    "look and feel",
    "a few",
    "some pages",
    "and so on",
]

# Deadlines the text never pins to a calendar date. They cannot be verified,
# so they are surfaced as something the client must settle.
_RELATIVE_DEADLINE = re.compile(
    r"\b(?:"
    r"in\s+\d+\s*(?:day|week|month|year)s?"
    r"|next\s+(?:week|month|year|quarter|monday|tuesday|wednesday|thursday|friday|saturday|sunday)"
    r"|end\s+of\s+(?:the\s+)?(?:week|month|quarter|year)"
    r"|by\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|eod|eow)"
    r"|within\s+\d+\s*(?:day|week|month)s?"
    r")\b",
    re.IGNORECASE,
)

_MONTHS = (
    "jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec"
    "|january|february|march|april|june|july|august|september|october|november|december"
)

# Order matters: the most specific pattern comes first so spans are claimed
# by the right match.
_DATE_PATTERNS = [
    re.compile(r"\b(\d{4})-(\d{2})-(\d{2})\b"),                                   # ISO 2026-01-15
    re.compile(rf"\b({_MONTHS})[a-z]*\s+\d{{1,2}}(?:st|nd|rd|th)?,?\s+\d{{4}}\b", re.IGNORECASE),
    re.compile(rf"\b\d{{1,2}}(?:st|nd|rd|th)?\s+(?:of\s+)?({_MONTHS})[a-z]*,?\s+\d{{4}}\b", re.IGNORECASE),
    re.compile(rf"\b({_MONTHS})[a-z]*\s+\d{{4}}\b", re.IGNORECASE),
    re.compile(r"\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b"),
]

_MONTH_LOOKUP = {
    "jan": 1, "january": 1, "feb": 2, "february": 2, "mar": 3, "march": 3,
    "apr": 4, "april": 4, "may": 5, "jun": 6, "june": 6, "jul": 7, "july": 7,
    "aug": 8, "august": 8, "sep": 9, "sept": 9, "september": 9, "oct": 10,
    "october": 10, "nov": 11, "november": 11, "dec": 12, "december": 12,
}


def find_vague_terms(text: str) -> List[Tuple[str, int, int]]:
    """Return (matched_text, start, end) for every vague word or phrase."""
    hits: List[Tuple[str, int, int]] = []
    claimed_spans: List[Tuple[int, int]] = []

    def overlaps(start: int, end: int) -> bool:
        return any(start < s_end and s_start < end for s_start, s_end in claimed_spans)

    for phrase in sorted(VAGUE_PHRASES, key=len, reverse=True):
        for m in re.finditer(rf"\b{re.escape(phrase)}\b", text, re.IGNORECASE):
            if overlaps(m.start(), m.end()):
                continue
            hits.append((m.group(0), m.start(), m.end()))
            claimed_spans.append((m.start(), m.end()))

    for word in VAGUE_WORDS:
        for m in re.finditer(rf"\b{re.escape(word)}\b", text, re.IGNORECASE):
            if overlaps(m.start(), m.end()):
                continue
            hits.append((m.group(0), m.start(), m.end()))
            claimed_spans.append((m.start(), m.end()))

    hits.sort(key=lambda h: h[1])
    return hits


def find_relative_deadlines(text: str) -> List[dict]:
    """Return deadlines that are stated but never pinned to a calendar date."""
    return [
        {"quote": m.group(0), "char_start": m.start(), "char_end": m.end()}
        for m in _RELATIVE_DEADLINE.finditer(text)
    ]


def find_past_dates(text: str, reference_date: Optional[date] = None) -> List[dict]:
    """
    Find date-like mentions and say whether each one is before `reference_date`
    (default today). Best-effort month-name parsing: good enough for a brief,
    not a general date parser.
    """
    reference_date = reference_date or date.today()
    results: List[dict] = []
    claimed: List[Tuple[int, int]] = []

    for pattern in _DATE_PATTERNS:
        for m in pattern.finditer(text):
            span = (m.start(), m.end())
            if any(span[0] < e and s < span[1] for s, e in claimed):
                continue
            parsed = _try_parse(m)
            if parsed is None:
                continue
            claimed.append(span)
            results.append(
                {
                    "quote": m.group(0),
                    "char_start": m.start(),
                    "char_end": m.end(),
                    "parsed_date": parsed.isoformat(),
                    "is_past": parsed < reference_date,
                }
            )

    results.sort(key=lambda r: r["char_start"])
    return results


def _try_parse(m: re.Match) -> Optional[date]:
    text = m.group(0).lower().strip()

    iso = re.fullmatch(r"(\d{4})-(\d{2})-(\d{2})", text)
    if iso:
        y, mo, d = (int(x) for x in iso.groups())
        try:
            return date(y, mo, d)
        except ValueError:
            return None

    num = re.fullmatch(r"(\d{1,2})[/-](\d{1,2})[/-](\d{4})", text)
    if num:
        a, b, y = (int(x) for x in num.groups())
        try:
            # day/month/year unless the second number cannot be a month
            return date(y, b, a) if b <= 12 else date(y, a, b)
        except ValueError:
            return None

    month_name = next(
        (g.lower() for g in m.groups() if g and g.lower() in _MONTH_LOOKUP), None
    )
    year_match = re.search(r"\b(\d{4})\b", text)
    if not month_name or not year_match:
        return None

    year = int(year_match.group(1))
    day = 1
    day_match = re.match(r"(\d{1,2})(?:st|nd|rd|th)?", text)
    if not day_match:
        day_match = re.search(r"\b(\d{1,2})(?:st|nd|rd|th)?\b(?!\d)", text)
        if day_match and day_match.group(0).startswith(str(year)):
            day_match = None
    if day_match:
        candidate = int(day_match.group(1))
        if 1 <= candidate <= 31:
            day = candidate

    try:
        return date(year, _MONTH_LOOKUP[month_name], day)
    except ValueError:
        return None


_EITHER_OR_Q = re.compile(
    r"([^.?!]*?\b\w+[^.?!]*?\bor\b[^.?!]*?)\?", re.IGNORECASE
)
_BARE_YES = re.compile(r"^\s*(yes|yeah|yep|sure|ok(ay)?|fine|great)\.?!?\s*$", re.IGNORECASE)


def find_invalid_either_or_answers(text: str) -> List[dict]:
    """
    Look for an either/or question followed by a bare "yes"-style answer that
    does not pick an option. This is a heuristic, not a parser; the README
    states that limitation.
    """
    sentences = [s for s in re.split(r"(?<=[.?!])\s+", text) if s.strip()]
    hits = []
    for i in range(len(sentences) - 1):
        question = sentences[i].strip()
        answer = sentences[i + 1].strip()
        if _EITHER_OR_Q.search(question) and _BARE_YES.match(answer):
            hits.append(
                {
                    "question_quote": question,
                    "answer_quote": answer,
                    "reason": "Bare yes/no given to an either/or question — "
                    "does not specify which option was chosen.",
                }
            )
    return hits


# "I will send the photos" ... "you will source the photos" — a responsibility
# clash that the text itself settles wrongly. Kept conservative: same noun
# after "the", one client-side and one builder-side claim.
_WHO_PROVIDES = re.compile(
    r"\b(will|can|shall)?\s*(send|provide|share|supply|source|write|create|handle)\s+"
    r"(?:over\s+)?(?:the|our|your|all|all the)\s+([a-z][a-z\s]{2,40}?)\b",
    re.IGNORECASE,
)


def find_responsibility_conflicts(text: str) -> List[dict]:
    """Find two statements about who supplies the same thing."""
    claims = []
    for m in _WHO_PROVIDES.finditer(text):
        noun = re.sub(r"\s+", " ", m.group(3).strip().lower())
        claims.append(
            {
                "noun": noun,
                "quote": m.group(0).strip(),
                "char_start": m.start(),
                "char_end": m.end(),
            }
        )
    hits = []
    for i, a in enumerate(claims):
        for b in claims[i + 1 :]:
            if a["noun"] != b["noun"]:
                continue
            if a["char_start"] == b["char_start"]:
                continue
            hits.append(
                {
                    "topic": f"who provides {a['noun']}",
                    "quote_a": a["quote"],
                    "quote_b": b["quote"],
                }
            )
    return hits
