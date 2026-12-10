"""
Run with: python test_fixtures.py

Exercises evidence_gate.py, checks.py, scoring.py, pipeline.py and brief.py
end to end WITHOUT any LLM call. Each fixture supplies the "candidate" output
an extraction might return, including deliberately bad output, so the tests
prove the Evidence Gate and the sanitiser actually catch it.

Exit code is 0 when every fixture passes, 1 otherwise, so CI can use it.
"""

import sys
from datetime import date
from typing import List

from pipeline import run_pipeline
from schema import Category, Status

REFERENCE_DATE = date(2026, 12, 9)  # "today" for every fixture below

FIXTURES = [
    (
        "T1_clean_confirmed_items_verified",
        "Build a blog with 5 pages and a contact form.",
        {
            "candidate_items": [
                {
                    "text": "Blog website",
                    "category": "Deliverable",
                    "status_candidate": "Confirmed",
                    "source_quote": "a blog",
                },
                {
                    "text": "5 pages",
                    "category": "Functional Requirement",
                    "status_candidate": "Confirmed",
                    "source_quote": "5 pages",
                },
            ]
        },
        {"all_confirmed_verified": True, "checklist_len": 1},
    ),
    (
        "T2_hallucinated_quote_downgraded",
        "Build a landing page for our startup.",
        {
            "candidate_items": [
                {
                    "text": "Client name is Acme Corp",
                    "category": "Client Responsibility",
                    "status_candidate": "Confirmed",
                    "source_quote": "Acme Corp",  # not in the text
                }
            ]
        },
        {"downgrades": 1},
    ),
    (
        "T3_vague_word_modern",
        "We want a modern website for our bakery.",
        {"candidate_items": []},
        {"vague": "modern"},
    ),
    (
        "T4_vague_word_asap",
        "Need this done ASAP, budget is flexible.",
        {"candidate_items": []},
        {"vague": "asap"},
    ),
    (
        "T5_past_date_flagged",
        "We'd like to launch by Jan 2026.",
        {"candidate_items": []},
        {"past": True},
    ),
    (
        "T6_future_date_confirmed_not_flagged",
        "We'd like to launch by March 2027.",
        {"candidate_items": []},
        {"past": False, "future_date": True},
    ),
    (
        "T7_invalid_either_or_answer",
        "Will you provide the content or should we write it? Yes.",
        {"candidate_items": []},
        {"invalid_either_or": True},
    ),
    (
        "T8_valid_either_or_answer",
        "Will you provide the content or should we write it? You should write it.",
        {"candidate_items": []},
        {"invalid_either_or": False},
    ),
    (
        "T9_contradiction_keeps_both_quotes",
        "I will send over the product photos. Actually, you will need to "
        "source the product photos yourselves.",
        {
            "candidate_items": [],
            "candidate_contradictions": [
                {
                    "topic": "who provides product photos",
                    "quote_a": "I will send over the product photos",
                    "quote_b": "you will need to source the product photos yourselves",
                }
            ],
        },
        {"contradictions": 1, "contradiction_offsets": True},
    ),
    (
        "T10_missing_decision_surfaced",
        "Build an e-commerce site with online payments.",
        {
            "candidate_items": [
                {
                    "text": "E-commerce website",
                    "category": "Deliverable",
                    "status_candidate": "Confirmed",
                    "source_quote": "e-commerce site",
                }
            ],
            "missing_decisions": ["Which payment gateway should be integrated"],
        },
        {"missing": 1},
    ),
    (
        "T11_checklist_only_confirmed_deliverables",
        "Build a portfolio site and maybe a blog too.",
        {
            "candidate_items": [
                {
                    "text": "Portfolio site",
                    "category": "Deliverable",
                    "status_candidate": "Confirmed",
                    "source_quote": "portfolio site",
                },
                {
                    "text": "Blog",
                    "category": "Deliverable",
                    "status_candidate": "Suggested",
                    "source_quote": None,
                },
            ]
        },
        {"checklist_len": 1},
    ),
    (
        "T12_combined_real_world_scenario",
        "Build a modern booking app. Launch by Dec 2025. Will you handle "
        "hosting or should we? Yeah. I'll provide the logo files. Actually "
        "our designer will send the logo files.",
        {
            "candidate_items": [
                {
                    "text": "Booking app",
                    "category": "Deliverable",
                    "status_candidate": "Confirmed",
                    "source_quote": "booking app",
                }
            ],
            "candidate_contradictions": [
                {
                    "topic": "who provides logo files",
                    "quote_a": "I'll provide the logo files",
                    "quote_b": "our designer will send the logo files",
                }
            ],
        },
        {
            "vague": "modern",
            "past": True,
            "invalid_either_or": True,
            "contradictions": 1,
        },
    ),
    (
        "T13_brief_uses_only_confirmed_details",
        "Build a 5 page site. Make it modern.",
        {
            "candidate_items": [
                {
                    "text": "5 page website",
                    "category": "Deliverable",
                    "status_candidate": "Confirmed",
                    "source_quote": "5 page site",
                },
                {
                    "text": "Modern look",
                    "category": "Constraint",
                    "status_candidate": "Unclear",
                    "source_quote": "modern",
                },
            ]
        },
        {"brief_only_confirmed": True, "brief_tbc": True},
    ),
    (
        "T14_bad_status_not_trusted",
        "We need a shop.",
        {
            "candidate_items": [
                {
                    "text": "Online shop",
                    "category": "Deliverable",
                    "status_candidate": "Definitely true",
                    "source_quote": "a shop",
                }
            ]
        },
        {"status_of": ("Online shop", "Unclear")},
    ),
    (
        "T15_duplicate_vague_item_not_added_twice",
        "We want a modern website.",
        {
            "candidate_items": [
                {
                    "text": "Modern look",
                    "category": "Constraint",
                    "status_candidate": "Unclear",
                    "source_quote": "modern",
                }
            ]
        },
        {"quote_count": ("modern", 1)},
    ),
    (
        "T16_relative_deadline_flagged",
        "Can you deliver next week?",
        {"candidate_items": []},
        {"relative": True},
    ),
    (
        "T17_garbage_candidates_do_not_crash",
        "Our shop needs a logo.",
        {
            "candidate_items": [
                "nonsense",
                None,
                {"category": "Deliverable"},
                {"text": 123},
                {
                    "text": "Logo",
                    "category": "Deliverable",
                    "status_candidate": "Confirmed",
                    "source_quote": "logo",
                },
            ],
            "candidate_contradictions": [{"topic": None}],
            "missing_decisions": [None, 42, "Who supplies the brand colours"],
        },
        {"min_items": 1, "missing": 1},
    ),
    (
        "T18_unknown_category_coerced",
        "Build a shop.",
        {
            "candidate_items": [
                {
                    "text": "Shop",
                    "category": "Website stuff",
                    "status_candidate": "Confirmed",
                    "source_quote": "shop",
                }
            ]
        },
        {"category_of": ("Shop", "Constraint")},
    ),
    (
        "T19_iso_dates",
        "Kickoff was 2025-03-01 and launch is 2027-06-15.",
        {"candidate_items": []},
        {"past": True, "future_date": True},
    ),
    (
        "T20_questions_sorted_and_capped",
        "We need a modern, simple, clean, professional, fast, scalable site ASAP.",
        {
            "candidate_items": [],
            "missing_decisions": [
                "Who writes the copy",
                "Who supplies images",
                "Which browser versions matter",
                "What are the brand colours",
                "Who approves the design",
                "Where the site is hosted",
                "Which language the site uses",
                "Who maintains the site later",
            ],
        },
        {"questions_capped": 12, "question_order": True, "unique_ids": True},
    ),
    (
        "T21_no_confirmed_details_marks_tbc",
        "Please send us a proposal.",
        {"candidate_items": [], "missing_decisions": []},
        {"checklist_len": 0, "brief_tbc": True},
    ),
]


def _has_reason(result, needle: str) -> bool:
    return any(needle.lower() in (item.reason or "").lower() for item in result.items)


def _item_with_text(result, fragment: str):
    fragment = fragment.lower()
    for item in result.items:
        if fragment in item.text.lower():
            return item
    return None


def run() -> int:
    total = len(FIXTURES)
    passed = 0

    confirmed_total = confirmed_verified = unsupported_confirmations = 0
    past_correct = past_total = 0
    either_or_correct = either_or_total = 0
    contradiction_correct = contradiction_total = 0
    brief_safe = 0

    for name, raw_text, candidates, expect in FIXTURES:
        result = run_pipeline(raw_text, candidates, reference_date=REFERENCE_DATE)
        notes: List[str] = []

        confirmed = [i for i in result.items if i.status is Status.CONFIRMED]
        confirmed_total += len(confirmed)
        for item in confirmed:
            if item.source_quote and item.char_start is not None:
                confirmed_verified += 1
            else:
                unsupported_confirmations += 1

        if expect.get("all_confirmed_verified"):
            if [i for i in confirmed if not i.source_quote]:
                notes.append("a Confirmed item has no verified quote")

        if "downgrades" in expect:
            downgraded = [i for i in result.items if "Evidence Gate" in (i.reason or "")]
            if len(downgraded) != expect["downgrades"]:
                notes.append(f"expected {expect['downgrades']} downgrades, got {len(downgraded)}")

        if "vague" in expect:
            word = expect["vague"].lower()
            if not any(word in (i.source_quote or "").lower() for i in result.items):
                notes.append(f"vague word '{word}' not flagged")
            if not any(word in q.question.lower() for q in result.questions):
                notes.append(f"no question asks about '{word}'")

        if "past" in expect:
            found = _has_reason(result, "before the reference date")
            past_total += 1
            past_correct += int(found == expect["past"])
            if found != expect["past"]:
                notes.append(f"expected past-date flag={expect['past']}, got {found}")

        if expect.get("future_date"):
            if not any(i.category is Category.DATE and i.status is Status.CONFIRMED for i in result.items):
                notes.append("future deadline not confirmed in Timeline")

        if "invalid_either_or" in expect:
            found = _has_reason(result, "either/or")
            either_or_total += 1
            either_or_correct += int(found == expect["invalid_either_or"])
            if found != expect["invalid_either_or"]:
                notes.append(
                    f"expected invalid-either/or={expect['invalid_either_or']}, got {found}"
                )

        if "contradictions" in expect:
            contradiction_total += 1
            if len(result.contradictions) == expect["contradictions"]:
                contradiction_correct += 1
            else:
                notes.append(
                    f"expected {expect['contradictions']} contradictions, "
                    f"got {len(result.contradictions)}"
                )

        if expect.get("contradiction_offsets"):
            if any(c.char_start_a is None or c.char_start_b is None for c in result.contradictions):
                notes.append("contradiction quotes have no highlight offsets")

        if "missing" in expect:
            missing = [i for i in result.items if i.status is Status.MISSING]
            if len(missing) != expect["missing"]:
                notes.append(f"expected {expect['missing']} Missing items, got {len(missing)}")

        if "min_items" in expect:
            if len(result.items) < expect["min_items"]:
                notes.append(f"expected at least {expect['min_items']} items, got {len(result.items)}")

        if "checklist_len" in expect:
            if len(result.deliverables_checklist) != expect["checklist_len"]:
                notes.append(
                    f"expected checklist length {expect['checklist_len']}, "
                    f"got {len(result.deliverables_checklist)}"
                )

        if "status_of" in expect:
            fragment, status = expect["status_of"]
            item = _item_with_text(result, fragment)
            if item is None or item.status.value != status:
                notes.append(
                    f"expected '{fragment}' status {status}, got "
                    f"{item.status.value if item else 'no item'}"
                )

        if "category_of" in expect:
            fragment, category = expect["category_of"]
            item = _item_with_text(result, fragment)
            if item is None or item.category.value != category:
                notes.append(
                    f"expected '{fragment}' category {category}, got "
                    f"{item.category.value if item else 'no item'}"
                )

        if "quote_count" in expect:
            fragment, count = expect["quote_count"]
            actual = sum(
                1 for i in result.items if (i.source_quote or "").lower() == fragment
            )
            if actual != count:
                notes.append(f"expected {count} items quoting '{fragment}', got {actual}")

        if expect.get("relative"):
            if not _has_reason(result, "no exact date"):
                notes.append("relative deadline not flagged")

        if "questions_capped" in expect:
            if len(result.questions) > expect["questions_capped"]:
                notes.append(
                    f"expected at most {expect['questions_capped']} questions, "
                    f"got {len(result.questions)}"
                )

        if expect.get("question_order"):
            scores = [q.priority_score for q in result.questions]
            if scores != sorted(scores, reverse=True):
                notes.append("questions are not sorted by priority score")
            for question in result.questions:
                expected_score = (
                    question.scope_impact + question.dependency_impact + question.rework_risk
                )
                if question.priority_score != expected_score:
                    notes.append(f"{question.id} score does not equal S+D+R")

        if expect.get("unique_ids"):
            ids = [q.id for q in result.questions] + [i.id for i in result.items]
            if len(ids) != len(set(ids)):
                notes.append("duplicate ids in response")

        if expect.get("brief_only_confirmed"):
            brief = result.brief
            if brief is None:
                notes.append("no brief returned")
            else:
                for section in brief.sections:
                    if section.id == "open-points":
                        continue
                    for field in section.fields:
                        if field.status is not Status.CONFIRMED and field.value != "To be confirmed":
                            notes.append(f"brief states unconfirmed value: {field.value!r}")

        if expect.get("brief_tbc"):
            brief = result.brief
            if brief is None or "To be confirmed" not in brief.markdown:
                notes.append("brief does not mark at least one field To be confirmed")
            else:
                brief_safe += 1

        if notes:
            print(f"[FAIL] {name} — {'; '.join(notes)}")
        else:
            print(f"[PASS] {name}")
            passed += 1

    evidence_coverage = (
        round(100 * confirmed_verified / confirmed_total, 1) if confirmed_total else 100.0
    )
    unsupported_rate = (
        round(100 * unsupported_confirmations / confirmed_total, 1) if confirmed_total else 0.0
    )

    print("\n--- Summary (paste these numbers into your README) ---")
    print(f"Fixtures passed: {passed}/{total}")
    print(
        f"Evidence coverage across fixtures: {evidence_coverage}% "
        f"({confirmed_verified}/{confirmed_total} Confirmed items carried a verified quote)"
    )
    print(f"Unsupported-confirmation rate: {unsupported_rate}% (must be 0.0%)")
    print(f"Past-date detection: {past_correct}/{past_total} fixtures correct")
    print(f"Invalid either/or detection: {either_or_correct}/{either_or_total} fixtures correct")
    print(f"Contradiction detection: {contradiction_correct}/{contradiction_total} fixtures correct")
    print(f"Briefs that mark open points as To be confirmed: {brief_safe}")

    ok = passed == total and unsupported_rate == 0.0
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(run())
