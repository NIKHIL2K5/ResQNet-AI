from typing import Any, Dict
from ..optimization.deterministic_engine import compute_zone_priorities
from ..schemas.contracts import CoordinationOutput
from .base_agent import BaseAgent


class CoordinationAgent(BaseAgent):
    agent_name = "coordination_agent"
    output_schema = CoordinationOutput
    authorized_tools = ["read_assessment", "read_resource_discovery", "read_fleet_discovery", "read_routes"]
    system_prompt = (
        "You are the ResQNet AI Coordination Agent. Synthesize assessment, resource, fleet, and route outputs "
        "into an explainable relief distribution narrative. Do NOT bypass deterministic stock, capacity, or road constraints."
    )

    def build_input(self, context: Dict[str, Any]) -> Dict[str, Any]:
        return {
            "assessment": context.get("assessmentOutput", {}),
            "resources": context.get("resourceOutput", {}),
            "fleet": context.get("fleetOutput", {}),
            "routes": context.get("routeOutput", {}),
            "affectedZones": context.get("affectedZones", []),
        }

    def deterministic_fallback(self, context: Dict[str, Any]) -> Dict[str, Any]:
        zones = context.get("affectedZones", [])
        weights = context.get("planningConfig", {}).get("priorityWeights", {})
        prioritized = compute_zone_priorities(zones, weights)
        order = [str(z.get("name")) for z in prioritized]
        shortages = context.get("resourceOutput", {}).get("shortagesDetected", [])
        excluded = context.get("routeOutput", {}).get("excludedRoadCodes", [])
        return CoordinationOutput(
            prioritizedZoneOrder=order,
            explanation=(
                f"Prioritized zones in order: {', '.join(order)}. "
                f"Excluded {len(excluded)} hazardous road(s) and respected deterministic vehicle payload limits."
            ),
            unmetDemandWarnings=shortages,
            assumptionsNote="Priority scores computed with configurable demonstrator weights (not certified humanitarian standards).",
        ).model_dump()
