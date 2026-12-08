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


class OpenAICompatibleProvider(BaseLLMProvider):
    endpoint_url: str
    extra_headers: dict[str, str] = {}

    async def _post_chat_completions(
        self, api_key: str, req: ProviderRequest, supports_json_object: bool = True
    ) -> ProviderNormalizedResponse:
        start = time.monotonic()
        model = req.model or self.get_default_model()
        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            **self.extra_headers,
        }
        payload: dict = {
            "model": model,
            "temperature": req.temperature,
            "messages": [
                {"role": "system", "content": req.system_prompt},
                {"role": "user", "content": req.user_prompt},
            ],
        }
        if req.require_json and supports_json_object:
            payload["response_format"] = {"type": "json_object"}

        try:
            async with httpx.AsyncClient(timeout=req.timeout_seconds) as client:
                resp = await client.post(self.endpoint_url, headers=headers, json=payload)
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
            choices = data.get("choices") or []
            if not choices:
                return ProviderNormalizedResponse(
                    success=False,
                    provider=self.provider_name,
                    model=model,
                    latency_ms=latency,
                    http_status=200,
                    error_category=ErrorCategory.MALFORMED_OUTPUT,
                    error_message=f"{self.provider_name} returned empty choices",
                )

            text = choices[0].get("message", {}).get("content", "") or ""
            usage = data.get("usage", {})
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
                    error_message=f"{self.provider_name} output was not valid JSON",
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
                    "prompt_tokens": usage.get("prompt_tokens", 0),
                    "completion_tokens": usage.get("completion_tokens", 0),
                },
            )
        except httpx.TimeoutException:
            return ProviderNormalizedResponse(
                success=False,
                provider=self.provider_name,
                model=model,
                latency_ms=int((time.monotonic() - start) * 1000),
                error_category=ErrorCategory.TIMEOUT,
                error_message=f"{self.provider_name} timed out after {req.timeout_seconds}s",
            )
        except httpx.RequestError as exc:
            return ProviderNormalizedResponse(
                success=False,
                provider=self.provider_name,
                model=model,
                latency_ms=int((time.monotonic() - start) * 1000),
                error_category=ErrorCategory.CONNECTION_ERROR,
                error_message=f"{self.provider_name} connection error: {type(exc).__name__}",
            )


class GroqProvider(OpenAICompatibleProvider):
    provider_name = "groq"
    endpoint_url = "https://api.groq.com/openai/v1/chat/completions"

    def is_configured(self) -> bool:
        return bool(settings.GROQ_API_KEY.strip())

    def get_default_model(self) -> str:
        return settings.GROQ_MODEL

    def get_available_models(self) -> List[str]:
        return [settings.GROQ_MODEL]

    def get_capabilities(self, model: Optional[str] = None) -> ProviderCapabilities:
        return ProviderCapabilities(
            supports_json_mode=True,
            supports_structured_schema=False,
            supports_function_calling=True,
            max_context_tokens=131072,
        )

    async def generate(self, req: ProviderRequest) -> ProviderNormalizedResponse:
        return await self._post_chat_completions(settings.GROQ_API_KEY, req, supports_json_object=True)
