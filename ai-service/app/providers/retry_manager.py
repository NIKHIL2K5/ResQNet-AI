import asyncio
import random


class RetryManager:
    def __init__(self, max_attempts_per_provider: int = 2, max_overall_retry_budget: int = 6) -> None:
        self.max_attempts_per_provider = max_attempts_per_provider
        self.max_overall_retry_budget = max_overall_retry_budget

    def compute_backoff(self, attempt_index: int, retry_after_seconds: float | None = None) -> float:
        if retry_after_seconds is not None and retry_after_seconds > 0:
            # Respect Retry-After header, capped safely for interactive workflows
            return min(retry_after_seconds, 5.0)
        base = 0.25 * (2 ** attempt_index)
        jitter = random.uniform(0.05, 0.25)
        return min(base + jitter, 3.0)

    async def sleep_backoff(self, attempt_index: int, retry_after_seconds: float | None = None) -> None:
        delay = self.compute_backoff(attempt_index, retry_after_seconds)
        await asyncio.sleep(delay)
