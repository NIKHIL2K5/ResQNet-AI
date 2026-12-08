from typing import List
from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=(".env", "../.env"), extra="ignore")

    NODE_ENV: str = "development"
    AI_PORT: int = 8000
    INTERNAL_SERVICE_SECRET: str = "dev-internal-service-secret-change-prod"
    BACKEND_INTERNAL_URL: str = "http://localhost:4000"

    # Gateway Configuration
    AI_PROVIDER_PRIORITY: str = "gemini,groq,cloudflare,openrouter,cerebras"
    AI_DEFAULT_TIMEOUT_SECONDS: float = 10.0
    AI_MAX_ATTEMPTS_PER_PROVIDER: int = 2
    AI_MAX_WORKFLOW_SECONDS: float = 45.0
    AI_MAX_RETRY_BUDGET: int = 6
    AI_CIRCUIT_BREAKER_THRESHOLD: int = 3
    AI_CIRCUIT_BREAKER_COOLDOWN_SECONDS: int = 60
    AI_DAILY_REQUEST_BUDGET: int = 1000

    # Provider Credentials & Centralized Model IDs
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-3.5-flash-lite"

    GROQ_API_KEY: str = ""
    GROQ_MODEL: str = "openai/gpt-oss-120b"

    CLOUDFLARE_API_TOKEN: str = ""
    CLOUDFLARE_ACCOUNT_ID: str = ""
    CLOUDFLARE_MODEL: str = "@cf/meta/llama-3.3-70b-instruct-fp8-fast"

    OPENROUTER_API_KEY: str = ""
    OPENROUTER_MODEL: str = "openrouter/free"

    CEREBRAS_API_KEY: str = ""
    CEREBRAS_MODEL: str = "llama3.1-8b"

    # Centralized RAG & Multi-Provider Embedding Configuration
    EMBEDDING_PROVIDER_PRIORITY: str = "gemini,cloudflare"
    GEMINI_EMBEDDING_MODEL: str = "gemini-embedding-001"
    CLOUDFLARE_EMBEDDING_MODEL: str = "@cf/baai/bge-base-en-v1.5"
    EMBEDDING_DIMENSIONS: int = 768
    RAG_TOP_K: int = 6
    RAG_MIN_SCORE: float = 0.22

    OPEN_METEO_BASE_URL: str = "https://api.open-meteo.com/v1"
    OSRM_BASE_URL: str = "https://router.project-osrm.org"

    @model_validator(mode="after")
    def require_production_secret(self):
        if self.NODE_ENV.lower() == "production" and (
            len(self.INTERNAL_SERVICE_SECRET) < 32
            or self.INTERNAL_SERVICE_SECRET == "dev-internal-service-secret-change-prod"
        ):
            raise ValueError("INTERNAL_SERVICE_SECRET must be a unique secret of at least 32 characters in production")
        return self

    @property
    def provider_priority_list(self) -> List[str]:
        return [p.strip().lower() for p in self.AI_PROVIDER_PRIORITY.split(",") if p.strip()]

    @property
    def embedding_priority_list(self) -> List[str]:
        return [p.strip().lower() for p in self.EMBEDDING_PROVIDER_PRIORITY.split(",") if p.strip()]


settings = Settings()
