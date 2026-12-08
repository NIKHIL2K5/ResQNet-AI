import time
from dataclasses import dataclass
from enum import Enum


class CircuitState(str, Enum):
    CLOSED = "CLOSED"
    OPEN = "OPEN"
    HALF_OPEN = "HALF_OPEN"


@dataclass
class ProviderCircuit:
    state: CircuitState = CircuitState.CLOSED
    consecutive_failures: int = 0
    opened_at: float = 0.0
    permanently_disabled_reason: str | None = None


class CircuitBreakerManager:
    def __init__(self, failure_threshold: int = 3, cooldown_seconds: int = 60) -> None:
        self.failure_threshold = failure_threshold
        self.cooldown_seconds = cooldown_seconds
        self._circuits: dict[str, ProviderCircuit] = {}

    def _get(self, provider: str) -> ProviderCircuit:
        if provider not in self._circuits:
            self._circuits[provider] = ProviderCircuit()
        return self._circuits[provider]

    def can_attempt(self, provider: str) -> tuple[bool, str | None]:
        c = self._get(provider)
        if c.permanently_disabled_reason:
            return False, c.permanently_disabled_reason
        if c.state == CircuitState.OPEN:
            elapsed = time.monotonic() - c.opened_at
            if elapsed >= self.cooldown_seconds:
                c.state = CircuitState.HALF_OPEN
                return True, None
            return False, f"Circuit OPEN (cooldown {int(self.cooldown_seconds - elapsed)}s remaining)"
        return True, None

    def record_success(self, provider: str) -> None:
        c = self._get(provider)
        c.state = CircuitState.CLOSED
        c.consecutive_failures = 0
        c.opened_at = 0.0

    def record_failure(self, provider: str, permanent_reason: str | None = None) -> None:
        c = self._get(provider)
        if permanent_reason:
            c.state = CircuitState.OPEN
            c.permanently_disabled_reason = permanent_reason
            c.opened_at = time.monotonic()
            return

        c.consecutive_failures += 1
        if c.state == CircuitState.HALF_OPEN or c.consecutive_failures >= self.failure_threshold:
            c.state = CircuitState.OPEN
            c.opened_at = time.monotonic()

    def get_status(self, provider: str) -> dict:
        c = self._get(provider)
        # Trigger half-open check
        self.can_attempt(provider)
        return {
            "state": c.state.value,
            "consecutiveFailures": c.consecutive_failures,
            "disabledReason": c.permanently_disabled_reason,
        }
