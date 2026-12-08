from typing import List, Optional

from ...config import settings
from ..base_provider import ProviderCapabilities, ProviderNormalizedResponse, ProviderRequest
from .groq_provider import OpenAICompatibleProvider


class CerebrasProvider(OpenAICompatibleProvider):
    provider_name = "cerebras"
    endpoint_url = "https://api.cerebras.ai/v1/chat/completions"

    def is_optional(self) -> bool:
        return True

    def is_configured(self) -> bool:
        return bool(settings.CEREBRAS_API_KEY.strip())

    def get_default_model(self) -> str:
        return settings.CEREBRAS_MODEL

    def get_available_models(self) -> List[str]:
        return [settings.CEREBRAS_MODEL]

    def get_capabilities(self, model: Optional[str] = None) -> ProviderCapabilities:
        return ProviderCapabilities(
            supports_json_mode=True,
            supports_structured_schema=False,
            supports_function_calling=False,
            max_context_tokens=8192,
        )

    async def generate(self, req: ProviderRequest) -> ProviderNormalizedResponse:
        return await self._post_chat_completions(
            settings.CEREBRAS_API_KEY, req, supports_json_object=True
        )
