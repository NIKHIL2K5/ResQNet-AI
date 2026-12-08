# 09 — Agent Prompts & Guardrails

See [`PROMPTS.md`](../PROMPTS.md) at the repository root for exact production system prompts.

## Prompt Injection Defenses
1. Untrusted strings (incident descriptions, weather notes, supplier messages) are filtered via `sanitize_untrusted_text()` to neutralize directive overrides (`ignore previous instructions`, `bypass human approval`, etc.).
2. Inputs are wrapped as untrusted JSON data blocks inside the user prompt.
3. Outputs pass strict Pydantic schema validation AND `contains_policy_bypass_attempt()` safety checks.
4. Domain validators reject hallucinated IDs (`warehouseId`, `vehicleId`) and inflated population counts.
