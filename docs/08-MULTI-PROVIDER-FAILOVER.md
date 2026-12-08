# 08 — Multi-Provider AI Gateway & Failover

All agents invoke `AIGateway.generate_structured(...)` in `ai-service/app/providers/ai_gateway.py`. No agent connects directly to any LLM vendor SDK.

```mermaid
flowchart TD
  REQ[Agent Request + Pydantic Schema] --> BUDGET{Daily Budget OK?}
  BUDGET -- No --> DET[Controlled AI_UNAVAILABLE + Deterministic Fallback]
  BUDGET -- Yes --> NEXT[Next Provider in Priority Order]
  NEXT --> CB{Circuit Closed/Half-Open?}
  CB -- Open --> NEXT
  CB -- Ok --> CALL[Call Adapter]
  CALL -->|200 + Valid Schema| OK[Return Normalized Response]
  CALL -->|401/403 or 402| DISABLE[Disable Circuit + Failover]
  DISABLE --> NEXT
  CALL -->|429| RL[Respect Retry-After / Failover]
  RL --> NEXT
  CALL -->|5xx / Timeout| RETRY{Attempts < 2?}
  RETRY -- Yes --> CALL
  RETRY -- No --> NEXT
  CALL -->|Malformed JSON / Schema Error| CRETRY{Retry Once w/ Strict Prompt}
  CRETRY -- Fail --> NEXT
  NEXT -->|All Exhausted| DET
```

### Free-Tier & Provider Notes
- **Priority**: `gemini -> groq -> cloudflare -> openrouter -> cerebras` (configurable via `AI_PROVIDER_PRIORITY`).
- **Model Config**: Driven solely by env vars (`GEMINI_MODEL`, `GROQ_MODEL`, `CLOUDFLARE_MODEL`, `OPENROUTER_MODEL`, `CEREBRAS_MODEL`).
- **Cerebras**: Optional promotional credit provider; startup skips it cleanly if `CEREBRAS_API_KEY` is blank.
- **OpenRouter**: Supports `openrouter/free`, noting free model availability fluctuates under upstream rate limits.
