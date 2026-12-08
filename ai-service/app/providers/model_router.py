from typing import List, Optional
from .base_provider import BaseLLMProvider


class ModelRouter:
    """
    Orders eligible providers by priority, honoring preferred_provider and capability constraints.
    """

    def select_providers(
        self,
        priority_order: List[str],
        registry: dict[str, BaseLLMProvider],
        preferred_provider: Optional[str] = None,
        fallback_enabled: bool = True,
        require_json: bool = True,
    ) -> List[BaseLLMProvider]:
        ordered_names: List[str] = []
        if preferred_provider and preferred_provider.lower() in registry:
            ordered_names.append(preferred_provider.lower())

        if fallback_enabled or not ordered_names:
            for name in priority_order:
                n = name.lower()
                if n in registry and n not in ordered_names:
                    ordered_names.append(n)

        eligible: List[BaseLLMProvider] = []
        for name in ordered_names:
            provider = registry[name]
            if not provider.is_configured():
                continue
            caps = provider.get_capabilities(provider.get_default_model())
            if require_json and not (caps.supports_json_mode or caps.supports_structured_schema):
                # Still allow text-JSON prompt extraction if model doesn't advertise native JSON mode
                pass
            eligible.append(provider)
        return eligible
