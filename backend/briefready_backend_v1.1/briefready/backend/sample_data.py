"""
Demo data for GET /sample.

Judges must see a real result with NO API key and NO login. This is a known
request plus the candidate items an extraction would return for it. The
/sample endpoint sends both through the exact same pipeline as /analyze, so
the demo exercises real logic, not a stub.
"""

SAMPLE_REQUEST_TEXT = (
    "Hi! We need an e-commerce website with online payments. It should look "
    "modern and load fast. Can you also handle the admin side? I'll send the "
    "product photos by Friday. Actually, you should source the product images "
    "yourselves. Please launch by Jan 2026. We might want a blog too."
)

SAMPLE_CANDIDATES = {
    "candidate_items": [
        {
            "text": "E-commerce website",
            "category": "Deliverable",
            "status_candidate": "Confirmed",
            "source_quote": "e-commerce website",
        },
        {
            "text": "Online payment support",
            "category": "Functional Requirement",
            "status_candidate": "Confirmed",
            "source_quote": "online payments",
        },
        {
            "text": "Admin dashboard",
            "category": "Functional Requirement",
            "status_candidate": "Unclear",
            "source_quote": "handle the admin side",
            "reason": "The request mentions an admin side but never says what it must do.",
        },
        {
            "text": "Blog",
            "category": "Deliverable",
            "status_candidate": "Suggested",
            "source_quote": None,
            "reason": "Only a possibility: 'We might want a blog too'.",
        },
    ],
    "candidate_contradictions": [
        {
            "topic": "who provides the product photos",
            "quote_a": "I'll send the product photos by Friday",
            "quote_b": "you should source the product images yourselves",
        }
    ],
    "missing_decisions": [
        "Which payment gateway should be integrated",
        "Who will write the product descriptions",
        "What must the admin side let staff do",
    ],
}
