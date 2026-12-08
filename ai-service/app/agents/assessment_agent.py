from typing import Any, Dict
from ..optimization.deterministic_engine import compute_demand
from ..schemas.contracts import AssessmentOutput
from .base_agent import BaseAgent


class AssessmentAgent(BaseAgent):
    agent_name = "assessment_agent"
    output_schema = AssessmentOutput
    authorized_tools = ["read_affected_zones", "calculate_deterministic_demand"]
    system_prompt = (
        "You are the ResQNet AI Assessment Agent. Analyze confirmed incident details and affected zones. "
        "NEVER invent population statistics or unverified facts. Base affected_population strictly on supplied data."
    )

    def build_input(self, context: Dict[str, Any]) -> Dict[str, Any]:
        return {
            "incident": context.get("incidentPayload", {}),
            "affectedZones": context.get("affectedZones", []),
            "monitoring": context.get("monitoringOutput", {}),
            "planningConfig": context.get("planningConfig", {}),
        }

    def validate_domain_constraints(self, output: Dict[str, Any], context: Dict[str, Any]) -> tuple[bool, str | None]:
        supplied_pop = int(context.get("incidentPayload", {}).get("totalAffectedPopulation", 0))
        if supplied_pop > 0 and output.get("affected_population", 0) > supplied_pop * 1.5:
            return False, "AI output inflated affected_population beyond supplied data bounds"
        return True, None

    def deterministic_fallback(self, context: Dict[str, Any]) -> Dict[str, Any]:
        inc = context.get("incidentPayload", {})
        zones = context.get("affectedZones", [])
        pop = int(inc.get("totalAffectedPopulation") or sum(int(z.get("affectedPopulation", 0)) for z in zones))
        cfg = context.get("planningConfig", {})
        demand = compute_demand(
            pop,
            cfg.get("perPersonRates", {"DRINKING_WATER": {"rate": 3.0, "unit": "liters"}}),
            int(cfg.get("planningPeriodDays", 3)),
        )
        return AssessmentOutput(
            severity=str(inc.get("severity", "MODERATE")),
            urgency=0.9 if inc.get("severity") == "CRITICAL" else 0.72,
            affected_population=pop,
            affected_zones=[str(z.get("name", "")) for z in zones],
            estimated_resource_requirements=demand,
            evidence=[f"Supplied total affected population: {pop} across {len(zones)} zone(s)."],
            confidence=0.85 if zones else 0.6,
            uncertainty="Computed from supplied population data and configurable demonstrator rates.",
            recommendations=[
                "Prioritize high-vulnerability zones first.",
                "Verify road hazards before dispatching heavy vehicles.",
            ],
        ).model_dump()
