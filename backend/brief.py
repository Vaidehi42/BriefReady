"""
Builds the editable brief from verified items.

Rule: the brief uses only Confirmed items. Everything the request does not
settle becomes a field whose value is exactly "To be confirmed". Nothing is
invented, and no Suggested item is ever written into the brief as fact.
"""

from datetime import date
from typing import List, Sequence

from schema import (
    Brief,
    BriefField,
    BriefSection,
    Category,
    ClarificationQuestion,
    Contradiction,
    RequirementItem,
    Status,
)

TO_BE_CONFIRMED = "To be confirmed"
MAX_OPEN_POINTS = 40

# (section id, heading, categories in order)
SECTION_PLAN = [
    ("deliverables", "Deliverables", [Category.DELIVERABLE]),
    ("functional", "Functional requirements", [Category.FUNCTIONAL]),
    (
        "constraints",
        "Constraints and quality requirements",
        [Category.NON_FUNCTIONAL, Category.CONSTRAINT],
    ),
    ("timeline", "Timeline", [Category.DATE]),
    ("responsibilities", "Client responsibilities", [Category.RESPONSIBILITY]),
]


def _confirmed_field(section_id: str, index: int, item: RequirementItem) -> BriefField:
    return BriefField(
        id=f"{section_id}-{index}",
        label=item.category.value,
        value=item.text,
        status=Status.CONFIRMED,
        source_item_ids=[item.id],
    )


def build_brief(
    raw_text: str,
    items: Sequence[RequirementItem],
    contradictions: Sequence[Contradiction],
    questions: Sequence[ClarificationQuestion],
) -> Brief:
    confirmed = [i for i in items if i.status is Status.CONFIRMED]
    deliverables = [i for i in confirmed if i.category is Category.DELIVERABLE]
    unresolved = [i for i in items if i.status in (Status.UNCLEAR, Status.MISSING)]

    title = (
        f"Draft brief — {deliverables[0].text}" if deliverables else "Draft project brief"
    )

    sections: List[BriefSection] = []
    for section_id, heading, categories in SECTION_PLAN:
        fields = [
            _confirmed_field(section_id, index, item)
            for index, item in enumerate(
                i for i in confirmed if i.category in categories
            )
        ]
        if not fields:
            fields = [
                BriefField(
                    id=f"{section_id}-to-be-confirmed",
                    label=heading,
                    value=TO_BE_CONFIRMED,
                    status=Status.MISSING,
                    source_item_ids=[],
                )
            ]
        sections.append(BriefSection(id=section_id, heading=heading, fields=fields))

    # --- open points: everything the client still has to answer -------------
    open_fields: List[BriefField] = []
    for index, item in enumerate(unresolved):
        open_fields.append(
            BriefField(
                id=f"open-{index}",
                label=item.text,
                value=TO_BE_CONFIRMED,
                status=item.status,
                source_item_ids=[item.id],
            )
        )
    for index, contradiction in enumerate(contradictions):
        open_fields.append(
            BriefField(
                id=f"open-contradiction-{index}",
                label=f"Conflicting statements about {contradiction.topic}",
                value=TO_BE_CONFIRMED,
                status=Status.UNCLEAR,
                source_item_ids=[],
            )
        )
    open_fields = open_fields[:MAX_OPEN_POINTS]
    if open_fields:
        sections.append(
            BriefSection(
                id="open-points",
                heading="Open points — to be confirmed",
                fields=open_fields,
            )
        )

    summary = (
        f"This draft uses {len(confirmed)} confirmed detail(s) from the request. "
        f"{len(open_fields)} point(s) still need the client's answer."
    )

    brief = Brief(
        title=title,
        summary=summary,
        sections=sections,
        to_be_confirmed=[field.label for field in open_fields],
    )
    brief.markdown = _to_markdown(brief, raw_text, questions)
    return brief


def _to_markdown(
    brief: Brief,
    raw_text: str,
    questions: Sequence[ClarificationQuestion],
) -> str:
    lines: List[str] = [f"# {brief.title}", "", brief.summary, ""]

    for section in brief.sections:
        lines.append(f"## {section.heading}")
        if section.id == "deliverables":
            for field in section.fields:
                lines.append(f"- [ ] {field.value}")
        else:
            for field in section.fields:
                if field.value == TO_BE_CONFIRMED:
                    lines.append(f"- {field.label} — *{TO_BE_CONFIRMED}*")
                else:
                    lines.append(f"- {field.value}")
        lines.append("")

    if questions:
        lines.append("## Questions for the client")
        for number, question in enumerate(questions, start=1):
            lines.append(f"{number}. {question.question}")
        lines.append("")

    lines.append("## Original request")
    for line in raw_text.strip().splitlines() or [""]:
        lines.append(f"> {line}")
    lines.append("")
    lines.append(
        f"_Draft generated on {date.today().isoformat()}. "
        "Only details confirmed by the request are stated as facts._"
    )
    return "\n".join(lines)
