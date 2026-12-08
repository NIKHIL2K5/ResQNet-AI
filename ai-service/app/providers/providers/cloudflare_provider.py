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
from .gemini_provider import extract_json_dict


class CloudflareProvider(BaseLLMProvider):
    provider_name = "cloudflare"

    def is_configured(self) -> bool:
        return bool(settings.CLOUDFLARE_API_TOKEN.strip() and settings.CLOUDFLARE_ACCOUNT_ID.strip())

    def get_default_model(self) -> str:
        return settings.CLOUDFLARE_MODEL

    def get_available_models(self) -> List[str]:
        return [settings.CLOUDFLARE_MODEL]

    def get_capabilities(self, model: Optional[str] = None) -> ProviderCapabilities:
        return ProviderCapabilities(
            supports_json_mode=False,
            supports_structured_schema=False,
            supports_function_calling=False,
            max_context_tokens=16384,
        )

    async def generate(self, req: ProviderRequest) -> ProviderNormalizedResponse:
        start = time.monotonic()
        model = req.model or self.get_default_model()
        url = (
            f"https://api.cloudflare.com/client/v4/accounts/"
            f"{settings.CLOUDFLARE_ACCOUNT_ID}/ai/run/{model}"
        )
        headers = {
            "Authorization": f"Bearer {settings.CLOUDFLARE_API_TOKEN}",
            "Content-Type": "application/json",
        }
        payload = {
            "messages": [
                {"role": "system", "content": req.system_prompt},
                {"role": "user", "content": req.user_prompt},
            ],
            "temperature": req.temperature,
        }

        try:
            async with httpx.AsyncClient(timeout=req.timeout_seconds) as client:
                resp = await client.post(url, headers=headers, json=payload)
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
            if data.get("success") is False:
                error_items = data.get("errors") or []
                error_text = "; ".join(
                    str(item.get("message") or item.get("code") or "Workers AI request failed")
                    for item in error_items[:2]
                    if isinstance(item, dict)
                ) or "Workers AI request failed"
                return ProviderNormalizedResponse(
                    success=False,
                    provider=self.provider_name,
                    model=model,
                    latency_ms=latency,
                    http_status=resp.status_code,
                    error_category=ErrorCategory.SERVER_ERROR,
                    error_message=error_text[:180],
                )
            text = data.get("result", {}).get("response", "") or ""
            if not text:
                return ProviderNormalizedResponse(
                    success=False,
                    provider=self.provider_name,
                    model=model,
                    latency_ms=latency,
                    http_status=resp.status_code,
                    error_category=ErrorCategory.MALFORMED_OUTPUT,
                    error_message="Cloudflare Workers AI response did not include result.response",
                )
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
                    error_message="Cloudflare Workers AI output was not valid JSON",
                )

            return ProviderNormalizedResponse(
                success=True,
                provider=self.provider_name,
                model=model,
                content_text=text,
                parsed_json=parsed,
                latency_ms=latency,
                http_status=200,
            )
        except httpx.TimeoutException:
            return ProviderNormalizedResponse(
                success=False,
                provider=self.provider_name,
                model=model,
                latency_ms=int((time.monotonic() - start) * 1000),
                error_category=ErrorCategory.TIMEOUT,
                error_message=f"Cloudflare Workers AI timed out after {req.timeout_seconds}s",
            )
        except httpx.RequestError as exc:
            return ProviderNormalizedResponse(
                success=False,
                provider=self.provider_name,
                model=model,
                latency_ms=int((time.monotonic() - start) * 1000),
                error_category=ErrorCategory.CONNECTION_ERROR,
                error_message=f"Cloudflare connection error: {type(exc).__name__}",
            )
