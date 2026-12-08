import time
from typing import List, Optional
import pytest

from app.providers.ai_gateway import AIGateway
from app.providers.base_provider import (
    BaseLLMProvider,
    ErrorCategory,
    ProviderCapabilities,
    ProviderNormalizedResponse,
    ProviderRequest,
)
from app.providers.circuit_breaker import CircuitBreakerManager, CircuitState
from app.providers.provider_registry import ProviderRegistry
from app.schemas.contracts import FleetDiscoveryOutput, MonitoringOutput


class StubProvider(BaseLLMProvider):
    def __init__(self, name: str, responses: List[ProviderNormalizedResponse], configured: bool = True):
        self.provider_name = name
        self._responses = list(responses)
        self._configured = configured
        self.calls = 0

    def is_configured(self) -> bool:
        return self._configured

    def get_default_model(self) -> str:
        return f"{self.provider_name}-model"

    def get_available_models(self) -> List[str]:
        return [self.get_default_model()]

    def get_capabilities(self, model: Optional[str] = None) -> ProviderCapabilities:
        return ProviderCapabilities(supports_json_mode=True)

    async def generate(self, req: ProviderRequest) -> ProviderNormalizedResponse:
        self.calls += 1
        return self._responses[min(self.calls - 1, len(self._responses) - 1)]


def test_circuit_breaker_activation_and_half_open_recovery():
    cb = CircuitBreakerManager(failure_threshold=2, cooldown_seconds=0)
    assert cb.can_attempt("gemini")[0] is True

    cb.record_failure("gemini")
    assert cb.get_status("gemini")["state"] == CircuitState.CLOSED.value
    cb.record_failure("gemini")
    # With cooldown_seconds=0, can_attempt immediately transitions OPEN -> HALF_OPEN
    can_try, _ = cb.can_attempt("gemini")
    assert can_try is True
    assert cb.get_status("gemini")["state"] == CircuitState.HALF_OPEN.value

    cb.record_success("gemini")
    assert cb.get_status("gemini")["state"] == CircuitState.CLOSED.value


@pytest.mark.asyncio
async def test_http_402_billing_error_disables_provider_and_fails_over():
    reg = ProviderRegistry()
    reg.register(
        "gemini",
        StubProvider(
            "gemini",
            [
                ProviderNormalizedResponse(
                    success=False,
                    provider="gemini",
                    model="m",
                    http_status=402,
                    error_category=ErrorCategory.BILLING_UNAVAILABLE,
                    error_message="Billing exhausted",
                )
            ],
        ),
    )
    reg.register(
        "groq",
        StubProvider(
            "groq",
            [
                ProviderNormalizedResponse(
                    success=True,
                    provider="groq",
                    model="m",
                    http_status=200,
                    parsed_json={
                        "eligibleVehicleIds": ["v1"],
                        "totalCapacityKg": 6000.0,
                        "constraints": [],
                        "summary": "Groq recovered after 402.",
                    },
                )
            ],
        ),
    )
    for n in ("cloudflare", "openrouter", "cerebras"):
        reg.register(n, StubProvider(n, [], configured=False))

    gw = AIGateway(reg)
    res = await gw.generate_structured("fleet", "sys", {"vehicles": []}, FleetDiscoveryOutput)
    assert res.success is True
    assert res.provider == "groq"
    assert gw.circuit_breaker.get_status("gemini")["disabledReason"] is not None


@pytest.mark.asyncio
async def test_timeout_and_connection_error_failover_and_daily_budget_guard():
    reg = ProviderRegistry()
    reg.register(
        "gemini",
        StubProvider(
            "gemini",
            [
                ProviderNormalizedResponse(
                    success=False,
                    provider="gemini",
                    model="m",
                    error_category=ErrorCategory.TIMEOUT,
                    error_message="Timeout",
                )
            ],
        ),
    )
    reg.register(
        "groq",
        StubProvider(
            "groq",
            [
                ProviderNormalizedResponse(
                    success=False,
                    provider="groq",
                    model="m",
                    error_category=ErrorCategory.CONNECTION_ERROR,
                    error_message="Conn reset",
                )
            ],
        ),
    )
    reg.register(
        "cloudflare",
        StubProvider(
            "cloudflare",
            [
                ProviderNormalizedResponse(
                    success=True,
                    provider="cloudflare",
                    model="m",
                    http_status=200,
                    parsed_json={
                        "candidateValid": True,
                        "detectedThresholds": [],
                        "staleOrConflictingSignals": [],
                        "requiresManualConfirmation": True,
                        "summary": "Cloudflare succeeded.",
                    },
                )
            ],
        ),
    )
    for n in ("openrouter", "cerebras"):
        reg.register(n, StubProvider(n, [], configured=False))

    gw = AIGateway(reg)
    res = await gw.generate_structured("mon", "sys", {"title": "Test"}, MonitoringOutput)
    assert res.success is True
    assert res.provider == "cloudflare"
    assert res.fallbackUsed is True

    # Exhaust daily budget -> must immediately return AI_DAILY_BUDGET_EXCEEDED without external calls
    gw.usage_tracker.daily_budget = gw.usage_tracker.total_requests_today()
    budget_res = await gw.generate_structured("mon", "sys", {"title": "Test"}, MonitoringOutput)
    assert budget_res.success is False
    assert budget_res.errorCode == "AI_DAILY_BUDGET_EXCEEDED"
    assert budget_res.deterministicFallbackInvoked is True
