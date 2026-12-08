import asyncio
import time
from typing import Any, Dict, List

from ..agents.assessment_agent import AssessmentAgent
from ..agents.communication_agent import CommunicationAgent
from ..agents.coordination_agent import CoordinationAgent
from ..agents.fleet_agent import FleetAgent
from ..agents.monitoring_agent import MonitoringAgent
from ..agents.resource_agent import ResourceAgent
from ..agents.route_agent import RouteAgent
from ..agents.supervisor_agent import SupervisorAgent
from ..config import settings
from ..providers.ai_gateway import AIGateway
from ..schemas.contracts import AgentExecutionRecord, WorkflowRunRequest, WorkflowRunResponse


class WorkflowOrchestrator:
    """
    Explicit finite-state workflow orchestrator for ResQNet AI's 8 specialized agents.
    Prevents infinite loops via bounded steps and total execution duration.
    Runs independent Resource and Fleet discovery tasks concurrently.
    """

    MAX_STEPS = 12

    def __init__(self, gateway: AIGateway) -> None:
        self.gateway = gateway
        self.monitoring_agent = MonitoringAgent(gateway)
        self.assessment_agent = AssessmentAgent(gateway)
        self.resource_agent = ResourceAgent(gateway)
        self.fleet_agent = FleetAgent(gateway)
        self.route_agent = RouteAgent(gateway)
        self.coordination_agent = CoordinationAgent(gateway)
        self.supervisor_agent = SupervisorAgent(gateway)
        self.communication_agent = CommunicationAgent(gateway)

    async def execute_workflow(self, req: WorkflowRunRequest) -> WorkflowRunResponse:
        start_total = time.monotonic()
        executions: List[AgentExecutionRecord] = []
        any_ai_unavailable = False

        pref_provider = req.planningConfig.get("preferredProvider")
        fallback_enabled = bool(req.planningConfig.get("fallbackEnabled", True))
        max_seconds = float(req.planningConfig.get("maxWorkflowSeconds", settings.AI_MAX_WORKFLOW_SECONDS))

        context: Dict[str, Any] = {
            "incidentPayload": req.incidentPayload,
            "affectedZones": req.affectedZones,
            "warehouses": req.warehouses,
            "inventoryItems": req.inventoryItems,
            "suppliers": req.suppliers,
            "vehicles": req.vehicles,
            "drivers": req.drivers,
            "roadSegments": req.roadSegments,
            "weatherObservations": req.weatherObservations,
            "planningConfig": req.planningConfig,
            "ragContextByAgent": req.ragContextByAgent,
        }

        async def _run_pipeline() -> str:
            nonlocal any_ai_unavailable

            # Step 1: Monitoring Agent (INCIDENT_RECEIVED -> INCIDENT_VALIDATED)
            mon_rec, mon_out, mon_unavail = await self.monitoring_agent.execute(
                req.workflowId, context, pref_provider, fallback_enabled
            )
            executions.append(mon_rec)
            any_ai_unavailable = any_ai_unavailable or mon_unavail
            context["monitoringOutput"] = mon_out

            # Step 2: Assessment Agent (ASSESSMENT_STARTED -> ASSESSMENT_COMPLETED)
            ass_rec, ass_out, ass_unavail = await self.assessment_agent.execute(
                req.workflowId, context, pref_provider, fallback_enabled
            )
            executions.append(ass_rec)
            any_ai_unavailable = any_ai_unavailable or ass_unavail
            context["assessmentOutput"] = ass_out

            # Step 3: Concurrent Resource & Fleet Discovery (RESOURCE_AND_FLEET_DISCOVERY)
            res_task = self.resource_agent.execute(req.workflowId, context, pref_provider, fallback_enabled)
            flt_task = self.fleet_agent.execute(req.workflowId, context, pref_provider, fallback_enabled)
            (res_rec, res_out, res_unavail), (flt_rec, flt_out, flt_unavail) = await asyncio.gather(res_task, flt_task)
            executions.extend([res_rec, flt_rec])
            any_ai_unavailable = any_ai_unavailable or res_unavail or flt_unavail
            context["resourceOutput"] = res_out
            context["fleetOutput"] = flt_out

            # Step 4: Route Agent (ROUTE_VALIDATION)
            rte_rec, rte_out, rte_unavail = await self.route_agent.execute(
                req.workflowId, context, pref_provider, fallback_enabled
            )
            executions.append(rte_rec)
            any_ai_unavailable = any_ai_unavailable or rte_unavail
            context["routeOutput"] = rte_out

            # Step 5: Coordination Agent (PLAN_GENERATION)
            crd_rec, crd_out, crd_unavail = await self.coordination_agent.execute(
                req.workflowId, context, pref_provider, fallback_enabled
            )
            executions.append(crd_rec)
            any_ai_unavailable = any_ai_unavailable or crd_unavail
            context["coordinationOutput"] = crd_out

            # Step 6: Supervisor Agent (POLICY_VALIDATION - deterministic final authority)
            sup_rec, sup_out, sup_unavail = await self.supervisor_agent.execute(
                req.workflowId, context, pref_provider, fallback_enabled
            )
            # Enforce deterministic policy check over AI output
            passed, conflicts, missing = self.supervisor_agent.deterministic_policy_check(context)
            if not passed:
                sup_out["consistencyPassed"] = False
                sup_out["conflictsFound"] = list(set(sup_out.get("conflictsFound", []) + conflicts))
                sup_out["missingInformation"] = list(set(sup_out.get("missingInformation", []) + missing))
                sup_out["recommendation"] = "BLOCKED_POLICY_CONFLICTS"
            executions.append(sup_rec)
            any_ai_unavailable = any_ai_unavailable or sup_unavail
            context["supervisorOutput"] = sup_out

            # Step 7: Communication Agent (Draft Operator Briefing)
            com_rec, com_out, com_unavail = await self.communication_agent.execute(
                req.workflowId, context, pref_provider, fallback_enabled
            )
            executions.append(com_rec)
            any_ai_unavailable = any_ai_unavailable or com_unavail
            context["communicationOutput"] = com_out

            if not rte_out.get("safeCorridorAvailable", True):
                return "ROUTE_UNAVAILABLE"
            return "HUMAN_APPROVAL_PENDING"

        try:
            final_state = await asyncio.wait_for(_run_pipeline(), timeout=max_seconds)
        except asyncio.TimeoutError:
            final_state = "FAILED"
            any_ai_unavailable = True

        seen_chunks = set()
        workflow_citations: List[Dict[str, Any]] = []
        for chunks in req.ragContextByAgent.values():
            for c in chunks:
                cid = str(c.get("id") or c.get("chunkId") or "")
                if cid and cid not in seen_chunks:
                    seen_chunks.add(cid)
                    workflow_citations.append({
                        "chunkId": cid,
                        "documentId": c.get("documentId"),
                        "documentTitle": c.get("documentName") or c.get("documentTitle"),
                        "documentType": c.get("documentType"),
                        "pageNumber": c.get("pageNumber", 1),
                        "sectionTitle": c.get("sectionTitle"),
                        "source": c.get("source"),
                        "version": c.get("version", 1),
                        "score": c.get("rerankScore") or c.get("score") or 0.0,
                        "snippet": str(c.get("content", ""))[:220],
                    })

        return WorkflowRunResponse(
            workflowId=req.workflowId,
            incidentId=req.incidentId,
            finalState=final_state,
            aiUnavailable=any_ai_unavailable,
            severity=context.get("assessmentOutput", {}).get("severity"),
            assessment=context.get("assessmentOutput"),
            proposedPlan=context.get("coordinationOutput"),
            supervisorReview=context.get("supervisorOutput"),
            notificationsDraft=[context["communicationOutput"]] if "communicationOutput" in context else [],
            executions=executions[: self.MAX_STEPS],
            ragCitations=workflow_citations,
            totalLatencyMs=int((time.monotonic() - start_total) * 1000),
        )
