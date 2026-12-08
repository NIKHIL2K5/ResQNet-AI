import time
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Dict, List, Optional
import httpx

from ..config import settings
from ..providers.base_provider import ErrorCategory
from ..providers.circuit_breaker import CircuitBreakerManager
from ..providers.retry_manager import RetryManager


@dataclass
class EmbeddingResult:
    success: bool
    provider: Optional[str] = None
    model: Optional[str] = None
    dimensions: int = 0
    embeddings: List[List[float]] = field(default_factory=list)
    latency_ms: int = 0
    fallback_used: bool = False
    error_code: Optional[str] = None
    error_message: Optional[str] = None


class BaseEmbeddingProvider(ABC):
    provider_name: str

    @abstractmethod
    def is_configured(self) -> bool:
        ...

    @abstractmethod
    def get_model(self) -> str:
        ...

    @abstractmethod
    async def embed_texts(self, texts: List[str], timeout_seconds: float = 15.0) -> tuple[bool, List[List[float]], Optional[ErrorCategory], Optional[str], Optional[int]]:
        ...


class GeminiEmbeddingProvider(BaseEmbeddingProvider):
    provider_name = "gemini"

    def is_configured(self) -> bool:
        return bool(settings.GEMINI_API_KEY.strip())

    def get_model(self) -> str:
        return settings.GEMINI_EMBEDDING_MODEL

    async def embed_texts(self, texts: List[str], timeout_seconds: float = 15.0):
        model = self.get_model()
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:batchEmbedContents"
        requests_payload = [
            {
                "model": f"models/{model}",
                "content": {"parts": [{"text": t}]},
                "outputDimensionality": settings.EMBEDDING_DIMENSIONS,
            }
            for t in texts
        ]
        try:
            async with httpx.AsyncClient(timeout=timeout_seconds) as client:
                resp = await client.post(
                    url,
                    params={"key": settings.GEMINI_API_KEY},
                    json={"requests": requests_payload},
                )
            if resp.status_code != 200:
                cat = (
                    ErrorCategory.MISCONFIGURED
                    if resp.status_code in (401, 403)
                    else ErrorCategory.BILLING_UNAVAILABLE
                    if resp.status_code == 402
                    else ErrorCategory.RATE_LIMIT
                    if resp.status_code == 429
                    else ErrorCategory.SERVER_ERROR
                )
                return False, [], cat, f"Gemini embed HTTP {resp.status_code}: {resp.text[:160]}", resp.status_code

            data = resp.json()
            vectors = [item.get("values", []) for item in data.get("embeddings", [])]
            if len(vectors) != len(texts) or any(len(v) != settings.EMBEDDING_DIMENSIONS for v in vectors):
                return False, [], ErrorCategory.MALFORMED_OUTPUT, "Gemini embedding dimension mismatch", 200
            return True, vectors, None, None, 200
        except httpx.TimeoutException:
            return False, [], ErrorCategory.TIMEOUT, "Gemini embedding timed out", None
        except httpx.RequestError as exc:
            return False, [], ErrorCategory.CONNECTION_ERROR, f"Gemini embed conn error: {type(exc).__name__}", None


class CloudflareEmbeddingProvider(BaseEmbeddingProvider):
    provider_name = "cloudflare"

    def is_configured(self) -> bool:
        return bool(settings.CLOUDFLARE_API_TOKEN.strip() and settings.CLOUDFLARE_ACCOUNT_ID.strip())

    def get_model(self) -> str:
        return settings.CLOUDFLARE_EMBEDDING_MODEL

    async def embed_texts(self, texts: List[str], timeout_seconds: float = 15.0):
        model = self.get_model()
        url = (
            f"https://api.cloudflare.com/client/v4/accounts/"
            f"{settings.CLOUDFLARE_ACCOUNT_ID}/ai/run/{model}"
        )
        headers = {
            "Authorization": f"Bearer {settings.CLOUDFLARE_API_TOKEN}",
            "Content-Type": "application/json",
        }
        try:
            async with httpx.AsyncClient(timeout=timeout_seconds) as client:
                resp = await client.post(url, headers=headers, json={"text": texts})
            if resp.status_code != 200:
                cat = (
                    ErrorCategory.MISCONFIGURED
                    if resp.status_code in (401, 403)
                    else ErrorCategory.RATE_LIMIT
                    if resp.status_code == 429
                    else ErrorCategory.SERVER_ERROR
                )
                return False, [], cat, f"Cloudflare embed HTTP {resp.status_code}: {resp.text[:160]}", resp.status_code

            data = resp.json()
            vectors = data.get("result", {}).get("data", [])
            if len(vectors) != len(texts) or any(len(v) != settings.EMBEDDING_DIMENSIONS for v in vectors):
                return False, [], ErrorCategory.MALFORMED_OUTPUT, "Cloudflare embedding dimension mismatch", 200
            return True, vectors, None, None, 200
        except httpx.TimeoutException:
            return False, [], ErrorCategory.TIMEOUT, "Cloudflare embedding timed out", None
        except httpx.RequestError as exc:
            return False, [], ErrorCategory.CONNECTION_ERROR, f"Cloudflare embed conn error: {type(exc).__name__}", None


class EmbeddingGateway:
    """
    Centralized multi-provider embedding gateway.
    Enforces consistent vector dimensions (768) across Gemini and Cloudflare Workers AI.
    NEVER fabricates fake embeddings when providers fail.
    """

    def __init__(self) -> None:
        self._providers: Dict[str, BaseEmbeddingProvider] = {
            "gemini": GeminiEmbeddingProvider(),
            "cloudflare": CloudflareEmbeddingProvider(),
        }
        self.circuit_breaker = CircuitBreakerManager(
            failure_threshold=settings.AI_CIRCUIT_BREAKER_THRESHOLD,
            cooldown_seconds=settings.AI_CIRCUIT_BREAKER_COOLDOWN_SECONDS,
        )
        self.retry_manager = RetryManager(max_attempts_per_provider=2, max_overall_retry_budget=4)

    def register(self, name: str, provider: BaseEmbeddingProvider) -> None:
        self._providers[name.lower()] = provider

    async def embed(self, texts: List[str]) -> EmbeddingResult:
        if not texts:
            return EmbeddingResult(success=True, dimensions=settings.EMBEDDING_DIMENSIONS, embeddings=[])

        start = time.monotonic()
        errors: List[str] = []
        configured_list = [
            self._providers[name]
            for name in settings.embedding_priority_list
            if name in self._providers and self._providers[name].is_configured()
        ]

        if not configured_list:
            return EmbeddingResult(
                success=False,
                error_code="EMBEDDING_UNAVAILABLE",
                error_message="No embedding providers configured (Gemini or Cloudflare required).",
                latency_ms=int((time.monotonic() - start) * 1000),
            )

        primary = configured_list[0].provider_name
        # Process in batches of 20 chunks to respect payload limits
        for provider in configured_list:
            can_try, reason = self.circuit_breaker.can_attempt(provider.provider_name)
            if not can_try:
                errors.append(f"{provider.provider_name}: {reason}")
                continue

            fallback_used = provider.provider_name != primary
            all_vectors: List[List[float]] = []
            provider_failed = False

            for batch_start in range(0, len(texts), 20):
                batch = texts[batch_start : batch_start + 20]
                batch_ok = False
                for attempt in range(1, self.retry_manager.max_attempts_per_provider + 1):
                    ok, vecs, err_cat, err_msg, _status = await provider.embed_texts(batch)
                    if ok:
                        all_vectors.extend(vecs)
                        batch_ok = True
                        break
                    errors.append(f"{provider.provider_name}#{attempt}: {err_msg}")
                    if err_cat in (ErrorCategory.MISCONFIGURED, ErrorCategory.BILLING_UNAVAILABLE):
                        self.circuit_breaker.record_failure(provider.provider_name, permanent_reason=err_msg)
                        provider_failed = True
                        break
                    if err_cat == ErrorCategory.RATE_LIMIT:
                        self.circuit_breaker.record_failure(provider.provider_name)
                        provider_failed = True
                        break
                    if attempt < self.retry_manager.max_attempts_per_provider:
                        await self.retry_manager.sleep_backoff(attempt - 1)
                    else:
                        self.circuit_breaker.record_failure(provider.provider_name)
                        provider_failed = True
                if provider_failed or not batch_ok:
                    provider_failed = True
                    break

            if not provider_failed and len(all_vectors) == len(texts):
                self.circuit_breaker.record_success(provider.provider_name)
                return EmbeddingResult(
                    success=True,
                    provider=provider.provider_name,
                    model=provider.get_model(),
                    dimensions=settings.EMBEDDING_DIMENSIONS,
                    embeddings=all_vectors,
                    latency_ms=int((time.monotonic() - start) * 1000),
                    fallback_used=fallback_used,
                )

        return EmbeddingResult(
            success=False,
            latency_ms=int((time.monotonic() - start) * 1000),
            fallback_used=True,
            error_code="EMBEDDING_UNAVAILABLE",
            error_message="; ".join(errors) or "All embedding providers failed.",
        )

    def get_health(self) -> Dict:
        return {
            "priorityOrder": settings.embedding_priority_list,
            "dimensions": settings.EMBEDDING_DIMENSIONS,
            "providers": [
                {
                    "provider": name,
                    "configured": p.is_configured(),
                    "model": p.get_model(),
                    "circuitBreaker": self.circuit_breaker.get_status(name),
                }
                for name, p in self._providers.items()
            ],
        }
