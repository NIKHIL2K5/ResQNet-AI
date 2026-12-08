from typing import Any, Dict
from ..schemas.contracts import RouteEvaluationOutput
from .base_agent import BaseAgent


class RouteAgent(BaseAgent):
    agent_name = "route_agent"
    output_schema = RouteEvaluationOutput
    authorized_tools = ["read_road_hazards", "query_osrm_routes"]
    system_prompt = (
        "You are the ResQNet AI Route Agent. Evaluate road hazard segments and exclude BLOCKED or FLOODED roads. "
        "NEVER assume a road is safe simply because a routing engine returned a path."
    )

    def build_input(self, context: Dict[str, Any]) -> Dict[str, Any]:
        return {
            "warehouses": context.get("warehouses", []),
            "affectedZones": context.get("affectedZones", []),
            "roadSegments": context.get("roadSegments", []),
            "fleet": context.get("fleetOutput", {}),
        }

    def deterministic_fallback(self, context: Dict[str, Any]) -> Dict[str, Any]:
        roads = context.get("roadSegments", [])
        excluded = [
            str(r.get("code"))
            for r in roads
            if r.get("hazardStatus") in ("BLOCKED", "FLOODED")
        ]
        warnings = [
            f"{r.get('name')}: {r.get('hazardStatus')}"
            for r in roads
            if r.get("hazardStatus") in ("RESTRICTED", "UNKNOWN")
        ]
        return RouteEvaluationOutput(
            excludedRoadCodes=excluded,
            routeWarnings=warnings,
            safeCorridorAvailable=True,
            summary=f"Excluded {len(excluded)} blocked/flooded road segment(s); flagged {len(warnings)} caution segment(s).",
        ).model_dump()
