from datetime import datetime, timezone
from typing import Any, Dict


class ProviderHealthMonitor:
    def __init__(self) -> None:
        self._last_errors: Dict[str, Dict[str, Any]] = {}
        self._startup_warnings: list[str] = []

    def add_startup_warning(self, warning: str) -> None:
        self._startup_warnings.append(warning)

    def record_error(self, provider: str, category: str, message: str) -> None:
        self._last_errors[provider] = {
            "category": category,
            "message": message[:200],
            "recordedAt": datetime.now(timezone.utc).isoformat(),
        }

    def clear_error(self, provider: str) -> None:
        self._last_errors.pop(provider, None)

    def get_last_error(self, provider: str) -> Dict[str, Any] | None:
        return self._last_errors.get(provider)

    def get_startup_warnings(self) -> list[str]:
        return list(self._startup_warnings)
