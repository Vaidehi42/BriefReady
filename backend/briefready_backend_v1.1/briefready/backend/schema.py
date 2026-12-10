"""
Shared data contract for BriefReady.

Both the backend and the frontend treat this file as the single source of
truth for field names. Every field the frontend needs is here; nothing else
is sent over the wire.
"""

from enum import Enum
from typing import Dict, List, Optional

from pydantic import BaseModel, Field


class Status(str, Enum):
    CONFIRMED = "Confirmed"
    UNCLEAR = "Unclear"
    MISSING = "Missing"
    SUGGESTED = "Suggested"   # AI-proposed, never shown as fact in the brief


class Category(str, Enum):
    FUNCTIONAL = "Functional Requirement"
    NON_FUNCTIONAL = "Non-functional Requirement"
    DELIVERABLE = "Deliverable"
    RESPONSIBILITY = "Client Responsibility"
    DATE = "Date"
    CONSTRAINT = "Constraint"


class RequirementItem(BaseModel):
    id: str
    text: str                             # normalised requirement text shown to the user
    status: Status
    source_quote: Optional[str] = None    # exact substring of original_text
    category: Category = Category.CONSTRAINT
    reason: Optional[str] = None           # why Unclear/Missing/downgraded
    char_start: Optional[int] = None       # for highlighting in the original text
    char_end: Optional[int] = None


class Contradiction(BaseModel):
    id: str
    topic: str
    quote_a: str
    quote_b: str
    char_start_a: Optional[int] = None
    char_end_a: Optional[int] = None
    char_start_b: Optional[int] = None
    char_end_b: Optional[int] = None
    resolution: Optional[str] = None       # filled in once the client clarifies


class ClarificationQuestion(BaseModel):
    id: str
    question: str
    scope_impact: int = Field(ge=0, le=3)        # S
    dependency_impact: int = Field(ge=0, le=3)   # D
    rework_risk: int = Field(ge=0, le=3)         # R
    priority_score: int = 0                      # P = S + D + R, computed in Python
    priority_label: str = "Low"                  # Low (0-3) / Medium (4-6) / High (7-9)
    linked_item_id: Optional[str] = None


class BriefField(BaseModel):
    id: str
    label: str
    value: str                             # "To be confirmed" when unresolved
    status: Status
    source_item_ids: List[str] = Field(default_factory=list)


class BriefSection(BaseModel):
    id: str
    heading: str
    fields: List[BriefField] = Field(default_factory=list)


class Brief(BaseModel):
    title: str
    summary: str
    sections: List[BriefSection] = Field(default_factory=list)
    to_be_confirmed: List[str] = Field(default_factory=list)
    markdown: str = ""                     # copy-paste export of the same content


class AnalyzeRequest(BaseModel):
    text: str


class AnalyzeResponse(BaseModel):
    original_text: str
    items: List[RequirementItem] = Field(default_factory=list)
    contradictions: List[Contradiction] = Field(default_factory=list)
    questions: List[ClarificationQuestion] = Field(default_factory=list)
    deliverables_checklist: List[str] = Field(default_factory=list)
    brief: Optional[Brief] = None
    status_counts: Dict[str, int] = Field(default_factory=dict)
    evidence_coverage_pct: float = 0.0     # % of Confirmed items with a verified exact quote
    needs_manual_review: bool = False      # set after all extraction retries fail
