"""
P = S + D + R, computed in Python, never by the LLM.

S = scope impact, D = dependency impact, R = rework risk. Each is 0-3, so the
score is 0-9 and a judge can check the arithmetic by hand.
"""

from typing import Dict, Tuple

# Weight per source of uncertainty. One table, so every question type is
# scored by the same visible rule.
QUESTION_WEIGHTS: Dict[str, Tuple[int, int, int]] = {
    "vague": (1, 0, 1),
    "relative_deadline": (1, 2, 2),
    "past_date": (1, 2, 2),
    "either_or": (2, 1, 2),
    "contradiction": (2, 2, 3),
    "missing_decision": (2, 1, 1),
    "unresolved_item": (2, 1, 1),
}


def priority_score(scope_impact: int, dependency_impact: int, rework_risk: int) -> int:
    for name, value in (
        ("scope_impact", scope_impact),
        ("dependency_impact", dependency_impact),
        ("rework_risk", rework_risk),
    ):
        if not isinstance(value, int) or not 0 <= value <= 3:
            raise ValueError(f"{name} must be an integer between 0 and 3, got {value!r}")
    return scope_impact + dependency_impact + rework_risk


def priority_label(score: int) -> str:
    if score <= 3:
        return "Low"
    if score <= 6:
        return "Medium"
    return "High"
