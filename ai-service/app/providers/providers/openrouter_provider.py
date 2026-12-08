from typing import List, Optional

from ...config import settings
from ..base_provider import ProviderCapabilities, ProviderNormalizedResponse, ProviderRequest
from .groq_provider import OpenAICompatibleProvider


class OpenRouterProvider(OpenAICompatibleProvider):
    provider_name = "openrouter"
    endpoint_url = "https://openrouter.ai/api/v1/chat/completions"
    extra_headers = {
        "HTTP-Referer": "https://resqnet-ai.local",
        "X-Title": "ResQNet AI Emergency Response Demonstrator",
    }

    def is_configured(self) -> bool:
        return bool(settings.OPENROUTER_API_KEY.strip())

    def get_default_model(self) -> str:
        return settings.OPENROUTER_MODEL

    def get_available_models(self) -> List[str]:
        return [settings.OPENROUTER_MODEL]

    def get_capabilities(self, model: Optional[str] = None) -> ProviderCapabilities:
        return ProviderCapabilities(
            supports_json_mode=False,
            supports_structured_schema=False,
            supports_function_calling=False,
            max_context_tokens=32768,
        )

    async def generate(self, req: ProviderRequest) -> ProviderNormalizedResponse:
        # Not all OpenRouter free models support response_format=json_object
        return await self._post_chat_completions(
            settings.OPENROUTER_API_KEY, req, supports_json_object=False
        )
