"""
Single choke point for every LLM call. To change provider, change this file
only, and disclose the model you ship.

`extract_candidates(raw_text)` returns a plain dict matching the JSON shape
in prompts.py. It retries on API errors or malformed JSON, then raises
LLMExtractionFailed so the API can answer honestly ("needs manual review")
instead of inventing requirements.

Supported SDKs, in this order:
  1. google-genai        (current SDK: `pip install google-genai`)
  2. google-generativeai (older SDK, still works if already installed)
"""

import json
import os
import time
from typing import List, Optional

from prompts import build_messages

MAX_ATTEMPTS = 3          # 1 try + 2 retries
DEFAULT_TIMEOUT_SECONDS = 30.0
DEFAULT_MODEL = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash")
FALLBACK_MODELS = ("gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash")


class LLMExtractionFailed(Exception):
    pass


def model_name() -> str:
    return os.environ.get("GEMINI_MODEL", DEFAULT_MODEL)


def _model_candidates() -> List[str]:
    names = [model_name()]
    for name in FALLBACK_MODELS:
        if name not in names:
            names.append(name)
    return names


def _strip_fences(text: str) -> str:
    text = (text or "").strip()
    if text.startswith("```"):
        parts = text.split("```")
        if len(parts) >= 2:
            text = parts[1]
        if text.lower().lstrip().startswith("json"):
            text = text.lstrip()[4:]
    return text.strip()


def _first_json_object(text: str) -> str:
    """Return the first balanced {...} block, ignoring braces inside strings."""
    start = text.find("{")
    if start == -1:
        raise ValueError("no JSON object in model output")
    depth = 0
    in_string = False
    escaped = False
    for index in range(start, len(text)):
        char = text[index]
        if in_string:
            if escaped:
                escaped = False
            elif char == "\\":
                escaped = True
            elif char == '"':
                in_string = False
            continue
        if char == '"':
            in_string = True
        elif char == "{":
            depth += 1
        elif char == "}":
            depth -= 1
            if depth == 0:
                return text[start : index + 1]
    raise ValueError("unbalanced JSON object in model output")


def parse_model_output(raw_output: str) -> dict:
    """Parse one model reply into a dict. Raises ValueError when unusable."""
    cleaned = _strip_fences(raw_output)
    if not cleaned:
        raise ValueError("model returned no text")
    parsed = json.loads(_first_json_object(cleaned))
    if not isinstance(parsed, dict):
        raise ValueError("model output is not a JSON object")

    # Tolerate a near-miss key name instead of retrying for nothing.
    if "candidate_items" not in parsed and isinstance(parsed.get("items"), list):
        parsed["candidate_items"] = parsed["items"]
    if "candidate_items" not in parsed:
        raise ValueError("model output has no candidate_items list")
    if not isinstance(parsed["candidate_items"], list):
        raise ValueError("candidate_items is not a list")

    for key in ("candidate_contradictions", "missing_decisions"):
        if not isinstance(parsed.get(key), list):
            parsed[key] = []
    return parsed


def _call_new_sdk(raw_text: str, model: str) -> str:
    from google import genai  # type: ignore

    api_key = os.environ["GEMINI_API_KEY"]
    timeout_seconds = float(os.environ.get("GEMINI_TIMEOUT_SECONDS", DEFAULT_TIMEOUT_SECONDS))
    client = genai.Client(
        api_key=api_key,
        http_options={"timeout": int(timeout_seconds * 1000)},
    )
    messages = build_messages(raw_text)
    response = client.models.generate_content(
        model=model,
        contents=messages[1]["content"],
        config={
            "system_instruction": messages[0]["content"],
            "temperature": 0,
            "response_mime_type": "application/json",
        },
    )
    return getattr(response, "text", "") or ""


def _call_legacy_sdk(raw_text: str, model: str) -> str:
    import google.generativeai as genai  # type: ignore

    api_key = os.environ["GEMINI_API_KEY"]
    timeout_seconds = float(os.environ.get("GEMINI_TIMEOUT_SECONDS", DEFAULT_TIMEOUT_SECONDS))
    genai.configure(api_key=api_key)
    messages = build_messages(raw_text)
    generator = genai.GenerativeModel(
        model_name=model,
        system_instruction=messages[0]["content"],
        generation_config={"temperature": 0, "response_mime_type": "application/json"},
    )
    response = generator.generate_content(
        messages[1]["content"], request_options={"timeout": timeout_seconds}
    )
    return getattr(response, "text", "") or ""


def _call_model(raw_text: str) -> str:
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        raise LLMExtractionFailed("GEMINI_API_KEY is not set")

    errors: List[str] = []
    for model in _model_candidates():
        for caller in (_call_new_sdk, _call_legacy_sdk):
            try:
                return caller(raw_text, model)
            except ImportError:
                continue
            except Exception as exc:  # noqa: BLE001 — provider errors vary
                errors.append(f"{model}: {exc}")
                # A bad model name is worth trying with the next model.
                if "404" in str(exc) or "not found" in str(exc).lower():
                    break
                raise
    raise LLMExtractionFailed("; ".join(errors) or "no usable Gemini SDK installed")


def extract_candidates(raw_text: str, provider: str = "gemini") -> dict:
    if provider != "gemini":
        raise LLMExtractionFailed(f"Unknown provider: {provider}")

    last_error: Optional[Exception] = None
    for attempt in range(1, MAX_ATTEMPTS + 1):
        try:
            return parse_model_output(_call_model(raw_text))
        except LLMExtractionFailed as exc:
            # A missing key or missing SDK will not fix itself on retry.
            if "GEMINI_API_KEY" in str(exc) or "SDK" in str(exc):
                raise
            last_error = exc
        except Exception as exc:  # noqa: BLE001 — parse or provider error
            last_error = exc
        if attempt < MAX_ATTEMPTS:
            time.sleep(min(1.5 * attempt, 3.0))

    raise LLMExtractionFailed(
        f"Extraction failed after {MAX_ATTEMPTS} attempts: {last_error}"
    )
