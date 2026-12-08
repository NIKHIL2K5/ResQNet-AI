from datetime import date
from dataclasses import dataclass, field


@dataclass
class ProviderUsage:
    requests_today: int = 0
    successes_today: int = 0
    failures_today: int = 0
    prompt_tokens_today: int = 0
    completion_tokens_today: int = 0
    total_latency_ms: int = 0
    last_used_at: str | None = None


class UsageTracker:
    def __init__(self, daily_budget: int = 1000) -> None:
        self.daily_budget = daily_budget
        self._current_date = date.today()
        self._by_provider: dict[str, ProviderUsage] = {}

    def _roll_day_if_needed(self) -> None:
        today = date.today()
        if today != self._current_date:
            self._current_date = today
            self._by_provider.clear()

    def _get(self, provider: str) -> ProviderUsage:
        self._roll_day_if_needed()
        if provider not in self._by_provider:
            self._by_provider[provider] = ProviderUsage()
        return self._by_provider[provider]

    def total_requests_today(self) -> int:
        self._roll_day_if_needed()
        return sum(u.requests_today for u in self._by_provider.values())

    def has_budget_remaining(self) -> bool:
        return self.total_requests_today() < self.daily_budget

    def record(
        self,
        provider: str,
        success: bool,
        latency_ms: int,
        timestamp_iso: str,
        token_usage: dict[str, int] | None = None,
    ) -> None:
        u = self._get(provider)
        u.requests_today += 1
        if success:
            u.successes_today += 1
        else:
            u.failures_today += 1
        u.total_latency_ms += latency_ms
        u.last_used_at = timestamp_iso
        if token_usage:
            u.prompt_tokens_today += token_usage.get("prompt_tokens", 0)
            u.completion_tokens_today += token_usage.get("completion_tokens", 0)

    def snapshot(self) -> dict:
        self._roll_day_if_needed()
        return {
            "date": self._current_date.isoformat(),
            "dailyBudget": self.daily_budget,
            "totalRequestsToday": self.total_requests_today(),
            "providers": {
                k: {
                    "requestsToday": v.requests_today,
                    "successesToday": v.successes_today,
                    "failuresToday": v.failures_today,
                    "avgLatencyMs": round(v.total_latency_ms / v.requests_today, 1) if v.requests_today else 0,
                    "promptTokensToday": v.prompt_tokens_today,
                    "completionTokensToday": v.completion_tokens_today,
                    "lastUsedAt": v.last_used_at,
                }
                for k, v in self._by_provider.items()
            },
        }
