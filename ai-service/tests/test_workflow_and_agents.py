import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.orchestrator.workflow_engine import WorkflowOrchestrator
from app.providers.ai_gateway import AIGateway
from app.providers.base_provider import BaseLLMProvider, ProviderCapabilities, ProviderNormalizedResponse, ProviderRequest
from app.providers.provider_registry import ProviderRegistry
from app.schemas.contracts import WorkflowRunRequest


class HallucinatingProvider(BaseLLMProvider):
    provider_name = "gemini"

    def is_configured(self) -> bool:
        return True

    def get_default_model(self) -> str:
        return "stub"

    def get_available_models(self):
        return ["stub"]

    def get_capabilities(self, model=None):
        return ProviderCapabilities()

    async def generate(self, req: ProviderRequest) -> ProviderNormalizedResponse:
        # Hallucinates unknown warehouse ID for resource_agent
        if "resource_agent" in req.task:
            return ProviderNormalizedResponse(
                success=True,
                provider="gemini",
                model="stub",
                http_status=200,
                parsed_json={
                    "eligibleWarehouseIds": ["hallucinated-wh-999"],
                    "shortagesDetected": [],
                    "supplierBackupRecommended": False,
                    "summary": "Hallucinated warehouse",
                },
            )
        return ProviderNormalizedResponse(
            success=False,
            provider="gemini",
            model="stub",
            http_status=503,
            error_message="Unavailable",
        )


def test_health_and_internal_auth_endpoints():
    client = TestClient(app)
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"

    unauth = client.get("/internal/v1/providers/health")
    assert unauth.status_code == 401


@pytest.mark.asyncio
async def test_workflow_runs_8_agents_with_deterministic_fallback_and_rejects_hallucinations():
    reg = ProviderRegistry()
    reg.register("gemini", HallucinatingProvider())
    for name in ["groq", "cloudflare", "openrouter", "cerebras"]:
        reg._providers[name].is_configured = lambda: False  # type: ignore

    gw = AIGateway(reg)
    orchestrator = WorkflowOrchestrator(gw)

    req = WorkflowRunRequest(
        workflowId="wf-test-001",
        idempotencyKey="idem-test-001",
        incidentId="inc-test-001",
        incidentPayload={
            "code": "INC-SIM-001",
            "title": "Hyderabad Flood Demo",
            "severity": "CRITICAL",
            "latitude": 17.385,
            "longitude": 78.528,
            "totalAffectedPopulation": 2000,
        },
        affectedZones=[
            {"id": "z1", "name": "Uppal", "affectedPopulation": 850, "severity": "CRITICAL"},
            {"id": "z2", "name": "LB Nagar", "affectedPopulation": 700, "severity": "HIGH"},
        ],
        warehouses=[{"id": "wh-real-1", "name": "Nacharam Depot", "isAvailable": True}],
        inventoryItems=[
            {"id": "i1", "name": "Water", "quantityOnHand": 4000, "quantityReserved": 0, "minThreshold": 500, "isExpired": False}
        ],
        vehicles=[{"id": "v1", "registrationNo": "TS-09-01", "status": "AVAILABLE", "maxWeightKg": 6000, "waterFordingCapable": True}],
        roadSegments=[{"code": "RD-1", "name": "Amberpet Causeway", "hazardStatus": "FLOODED"}],
        planningConfig={"planningPeriodDays": 3, "fallbackEnabled": True},
    )

    resp = await orchestrator.execute_workflow(req)
    assert resp.finalState == "HUMAN_APPROVAL_PENDING"
    assert len(resp.executions) == 8
    resource_exec = next(e for e in resp.executions if e.agentName == "resource_agent")
    # Hallucinated warehouse ID must be rejected and replaced with deterministic warehouse ID
    assert resource_exec.status == "FALLBACK_DETERMINISTIC"
    assert resource_exec.outputSummary["eligibleWarehouseIds"] == ["wh-real-1"]
    assert resp.supervisorReview["requiresHumanApproval"] is True
