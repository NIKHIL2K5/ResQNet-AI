from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Dict, List, Optional


class ErrorCategory(str, Enum):
    RATE_LIMIT = "RATE_LIMIT_429"
    SERVER_ERROR = "SERVER_ERROR_5XX"
    CONNECTION_ERROR = "CONNECTION_ERROR"
    TIMEOUT = "TIMEOUT"
    MISCONFIGURED = "AUTH_MISCONFIGURED_401"
    BILLING_UNAVAILABLE = "BILLING_UNAVAILABLE_402"
    MALFORMED_OUTPUT = "MALFORMED_OUTPUT"
    SAFETY_REJECTION = "SAFETY_VALIDATION_FAILURE"
    UNCONFIGURED = "UNCONFIGURED"
    BUDGET_EXCEEDED = "DAILY_BUDGET_EXCEEDED"


@dataclass
class ProviderCapabilities:
    supports_json_mode: bool = True
    supports_structured_schema: bool = False
    supports_function_calling: bool = False
    max_context_tokens: int = 8192


@dataclass
class ProviderRequest:
    task: str
    system_prompt: str
    user_prompt: str
    model: str
    timeout_seconds: float = 10.0
    require_json: bool = True
    temperature: float = 0.1
    json_schema: Optional[Dict[str, Any]] = None


@dataclass
class ProviderNormalizedResponse:
    success: bool
    provider: str
    model: str
    content_text: str = ""
    parsed_json: Optional[Dict[str, Any]] = None
    latency_ms: int = 0
    http_status: Optional[int] = None
    error_category: Optional[ErrorCategory] = None
    error_message: Optional[str] = None
    retry_after_seconds: Optional[float] = None
    token_usage: Dict[str, int] = field(default_factory=dict)


class BaseLLMProvider(ABC):
    provider_name: str

    @abstractmethod
    def is_configured(self) -> bool:
        ...

    def is_optional(self) -> bool:
        return False

    @abstractmethod
    def get_default_model(self) -> str:
        ...

    @abstractmethod
    def get_available_models(self) -> List[str]:
        ...

    @abstractmethod
    def get_capabilities(self, model: Optional[str] = None) -> ProviderCapabilities:
        ...

    @abstractmethod
    async def generate(self, req: ProviderRequest) -> ProviderNormalizedResponse:
        ...

    def normalize_http_error(
        self, status_code: int, body_text: str, retry_after: Optional[str] = None
    ) -> tuple[ErrorCategory, str, Optional[float]]:
        retry_secs: Optional[float] = None
        if retry_after:
            try:
                retry_secs = float(retry_after)
            except ValueError:
                retry_secs = None

        if status_code == 401 or status_code == 403:
            return ErrorCategory.MISCONFIGURED, f"Authentication failed (HTTP {status_code})", None
        if status_code == 402:
            return ErrorCategory.BILLING_UNAVAILABLE, f"Billing or credit limit reached (HTTP 402)", None
        if status_code == 429:
            return ErrorCategory.RATE_LIMIT, f"Rate limit exceeded (HTTP 429)", retry_secs
        if status_code >= 500:
            return ErrorCategory.SERVER_ERROR, f"Upstream provider server error (HTTP {status_code})", None
        return ErrorCategory.SERVER_ERROR, f"Provider error HTTP {status_code}: {body_text[:160]}", None
