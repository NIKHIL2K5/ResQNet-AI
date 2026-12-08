import json
import time
from typing import List, Optional
import httpx

from ...config import settings
from ..base_provider import (
    BaseLLMProvider,
    ErrorCategory,
    ProviderCapabilities,
    ProviderNormalizedResponse,
    ProviderRequest,
)


def extract_json_dict(text: str) -> Optional[dict]:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        lines = cleaned.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip().startswith("```"):
            lines = lines[:-1]
        cleaned = "\n".join(lines).strip()
    try:
        parsed = json.loads(cleaned)
        return parsed if isinstance(parsed, dict) else None
    except Exception:
        start = cleaned.find("{")
        end = cleaned.rfind("}")
        if start != -1 and end > start:
            try:
                parsed = json.loads(cleaned[start : end + 1])
                return parsed if isinstance(parsed, dict) else None
            except Exception:
                return None
        return None


class GeminiProvider(BaseLLMProvider):
    provider_name = "gemini"

    def is_configured(self) -> bool:
        return bool(settings.GEMINI_API_KEY.strip())

    def get_default_model(self) -> str:
        return settings.GEMINI_MODEL

    def get_available_models(self) -> List[str]:
        return [settings.GEMINI_MODEL]

    def get_capabilities(self, model: Optional[str] = None) -> ProviderCapabilities:
        return ProviderCapabilities(
            supports_json_mode=True,
            supports_structured_schema=True,
            supports_function_calling=True,
            max_context_tokens=1000000,
        )

    async def generate(self, req: ProviderRequest) -> ProviderNormalizedResponse:
        start = time.monotonic()
        model = req.model or self.get_default_model()
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        payload = {
            "systemInstruction": {"parts": [{"text": req.system_prompt}]},
            "contents": [{"role": "user", "parts": [{"text": req.user_prompt}]}],
            "generationConfig": {
                "temperature": req.temperature,
                **({"responseMimeType": "application/json"} if req.require_json else {}),
            },
        }

        try:
            async with httpx.AsyncClient(timeout=req.timeout_seconds) as client:
                resp = await client.post(
                    url,
                    params={"key": settings.GEMINI_API_KEY},
                    json=payload,
                )
            latency = int((time.monotonic() - start) * 1000)

            if resp.status_code != 200:
                cat, msg, retry_after = self.normalize_http_error(
                    resp.status_code, resp.text, resp.headers.get("retry-after")
                )
                return ProviderNormalizedResponse(
                    success=False,
                    provider=self.provider_name,
                    model=model,
                    latency_ms=latency,
                    http_status=resp.status_code,
                    error_category=cat,
                    error_message=msg,
                    retry_after_seconds=retry_after,
                )

            data = resp.json()
            candidates = data.get("candidates") or []
            if not candidates:
                return ProviderNormalizedResponse(
                    success=False,
                    provider=self.provider_name,
                    model=model,
                    latency_ms=latency,
                    http_status=200,
                    error_category=ErrorCategory.SAFETY_REJECTION,
                    error_message="Gemini returned no candidates (possibly safety filtered)",
                )

            parts = candidates[0].get("content", {}).get("parts", [])
            text = "".join(p.get("text", "") for p in parts)
            usage = data.get("usageMetadata", {})
            parsed = extract_json_dict(text) if req.require_json else None

            if req.require_json and parsed is None:
                return ProviderNormalizedResponse(
                    success=False,
                    provider=self.provider_name,
                    model=model,
                    content_text=text,
                    latency_ms=latency,
                    http_status=200,
                    error_category=ErrorCategory.MALFORMED_OUTPUT,
                    error_message="Gemini output was not valid JSON object",
                )

            return ProviderNormalizedResponse(
                success=True,
                provider=self.provider_name,
                model=model,
                content_text=text,
                parsed_json=parsed,
                latency_ms=latency,
                http_status=200,
                token_usage={
                    "prompt_tokens": usage.get("promptTokenCount", 0),
                    "completion_tokens": usage.get("candidatesTokenCount", 0),
                },
            )
        except httpx.TimeoutException:
            return ProviderNormalizedResponse(
                success=False,
                provider=self.provider_name,
                model=model,
                latency_ms=int((time.monotonic() - start) * 1000),
                error_category=ErrorCategory.TIMEOUT,
                error_message=f"Gemini request timed out after {req.timeout_seconds}s",
            )
        except httpx.RequestError as exc:
            return ProviderNormalizedResponse(
                success=False,
                provider=self.provider_name,
                model=model,
                latency_ms=int((time.monotonic() - start) * 1000),
                error_category=ErrorCategory.CONNECTION_ERROR,
                error_message=f"Gemini connection error: {type(exc).__name__}",
            )
