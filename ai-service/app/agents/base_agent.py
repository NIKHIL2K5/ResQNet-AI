import asyncio
import time
import uuid
from abc import ABC, abstractmethod
from datetime import datetime, timezone
from typing import Any, Dict, List, Type
from pydantic import BaseModel

from ..providers.ai_gateway import AIGateway, sanitize_untrusted_text
from ..schemas.contracts import AgentExecutionRecord


class BaseAgent(ABC):
    agent_name: str
    system_prompt: str
    output_schema: Type[BaseModel]
    authorized_tools: List[str]
    timeout_seconds: float = 10.0

    def __init__(self, gateway: AIGateway) -> None:
        self.gateway = gateway

    @abstractmethod
    def deterministic_fallback(self, context: Dict[str, Any]) -> Dict[str, Any]:
        ...

    @abstractmethod
    def build_input(self, context: Dict[str, Any]) -> Dict[str, Any]:
        ...

    def get_rag_context(self, context: Dict[str, Any]) -> List[Dict[str, Any]]:
        rag_map = context.get("ragContextByAgent") or {}
        raw_chunks = rag_map.get(self.agent_name, [])
        return [
            {
                "chunkId": c.get("id") or c.get("chunkId"),
                "documentTitle": c.get("documentName") or c.get("documentTitle"),
                "documentType": c.get("documentType"),
                "pageNumber": c.get("pageNumber", 1),
                "sectionTitle": c.get("sectionTitle"),
                "source": c.get("source"),
                "version": c.get("version", 1),
                "score": c.get("rerankScore") or c.get("score") or 0.0,
                "content": sanitize_untrusted_text(str(c.get("content", ""))),
            }
            for c in raw_chunks
        ]

    def validate_domain_constraints(
        self, output: Dict[str, Any], context: Dict[str, Any]
    ) -> tuple[bool, str | None]:
        return True, None

    async def execute(
        self,
        workflow_id: str,
        context: Dict[str, Any],
        preferred_provider: str | None = None,
        fallback_enabled: bool = True,
    ) -> tuple[AgentExecutionRecord, Dict[str, Any], bool]:
        exec_id = str(uuid.uuid4())
        started_at = datetime.now(timezone.utc).isoformat()
        start_mono = time.monotonic()

        input_payload = self.build_input(context)
        rag_chunks = self.get_rag_context(context)
        if rag_chunks:
            input_payload["knowledgeBaseGuidance"] = rag_chunks

        try:
            gw_resp = await asyncio.wait_for(
                self.gateway.generate_structured(
                    task=f"{self.agent_name}_analysis",
                    system_prompt=self.system_prompt,
                    input_data=input_payload,
                    output_schema=self.output_schema,
                    preferred_provider=preferred_provider,
                    fallback_enabled=fallback_enabled,
                    timeout_seconds=self.timeout_seconds,
                ),
                timeout=self.timeout_seconds + 5.0,
            )
        except asyncio.TimeoutError:
            det_out = self.deterministic_fallback(context)
            record = AgentExecutionRecord(
                executionId=exec_id,
                workflowId=workflow_id,
                agentName=self.agent_name,
                status="TIMED_OUT",
                fallbackUsed=True,
                fallbackReason=f"Agent exceeded {self.timeout_seconds + 5.0}s execution budget; deterministic fallback applied.",
                latencyMs=int((time.monotonic() - start_mono) * 1000),
                errorCategory="AGENT_TIMEOUT",
                errorMessage="Agent execution timed out",
                outputSummary=det_out,
                startedAt=started_at,
                completedAt=datetime.now(timezone.utc).isoformat(),
            )
            return record, det_out, True

        if gw_resp.success and gw_resp.data is not None:
            valid_domain, reason = self.validate_domain_constraints(gw_resp.data, context)
            if valid_domain:
                record = AgentExecutionRecord(
                    executionId=exec_id,
                    workflowId=workflow_id,
                    agentName=self.agent_name,
                    status="COMPLETED",
                    provider=gw_resp.provider,
                    model=gw_resp.model,
                    fallbackUsed=gw_resp.fallbackUsed,
                    fallbackReason=gw_resp.fallbackReason,
                    latencyMs=gw_resp.latencyMs,
                    retryCount=max(0, len(gw_resp.attempts) - 1),
                    outputSummary=gw_resp.data,
                    startedAt=started_at,
                    completedAt=datetime.now(timezone.utc).isoformat(),
                )
                return record, gw_resp.data, False

            # Domain constraint violation (e.g. hallucinated ID) -> fallback deterministically
            det_out = self.deterministic_fallback(context)
            record = AgentExecutionRecord(
                executionId=exec_id,
                workflowId=workflow_id,
                agentName=self.agent_name,
                status="FALLBACK_DETERMINISTIC",
                provider=gw_resp.provider,
                model=gw_resp.model,
                fallbackUsed=True,
                fallbackReason=f"Domain constraint check rejected AI output: {reason}",
                latencyMs=int((time.monotonic() - start_mono) * 1000),
                retryCount=len(gw_resp.attempts),
                errorCategory="DOMAIN_CONSTRAINT_VIOLATION",
                errorMessage=reason,
                outputSummary=det_out,
                startedAt=started_at,
                completedAt=datetime.now(timezone.utc).isoformat(),
            )
            return record, det_out, False

        # All LLM providers failed -> controlled AI_UNAVAILABLE + deterministic fallback
        det_out = self.deterministic_fallback(context)
        record = AgentExecutionRecord(
            executionId=exec_id,
            workflowId=workflow_id,
            agentName=self.agent_name,
            status="FALLBACK_DETERMINISTIC",
            provider=None,
            model=None,
            fallbackUsed=True,
            fallbackReason=gw_resp.fallbackReason or "All AI providers unavailable; deterministic fallback used.",
            latencyMs=gw_resp.latencyMs,
            retryCount=len(gw_resp.attempts),
            errorCategory=gw_resp.errorCode or "AI_UNAVAILABLE",
            errorMessage=gw_resp.fallbackReason,
            outputSummary=det_out,
            startedAt=started_at,
            completedAt=datetime.now(timezone.utc).isoformat(),
        )
        return record, det_out, True
