from typing import Dict
from .base_provider import BaseLLMProvider
from .providers.gemini_provider import GeminiProvider
from .providers.groq_provider import GroqProvider
from .providers.cloudflare_provider import CloudflareProvider
from .providers.openrouter_provider import OpenRouterProvider
from .providers.cerebras_provider import CerebrasProvider


class ProviderRegistry:
    def __init__(self) -> None:
        self._providers: Dict[str, BaseLLMProvider] = {
            "gemini": GeminiProvider(),
            "groq": GroqProvider(),
            "cloudflare": CloudflareProvider(),
            "openrouter": OpenRouterProvider(),
            "cerebras": CerebrasProvider(),
        }

    def all(self) -> Dict[str, BaseLLMProvider]:
        return self._providers

    def get(self, name: str) -> BaseLLMProvider | None:
        return self._providers.get(name.lower())

    def register(self, name: str, provider: BaseLLMProvider) -> None:
        self._providers[name.lower()] = provider
