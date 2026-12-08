from typing import Any, Dict
from ..schemas.contracts import FleetDiscoveryOutput
from .base_agent import BaseAgent


class FleetAgent(BaseAgent):
    agent_name = "fleet_agent"
    output_schema = FleetDiscoveryOutput
    authorized_tools = ["read_vehicles", "read_drivers"]
    system_prompt = (
        "You are the ResQNet AI Fleet Agent. Identify available vehicles and drivers without double booking. "
        "Only reference vehicle IDs present in the input data."
    )

    def build_input(self, context: Dict[str, Any]) -> Dict[str, Any]:
        return {
            "vehicles": context.get("vehicles", []),
            "drivers": context.get("drivers", []),
        }

    def validate_domain_constraints(self, output: Dict[str, Any], context: Dict[str, Any]) -> tuple[bool, str | None]:
        valid_ids = {str(v.get("id")) for v in context.get("vehicles", [])}
        for v_id in output.get("eligibleVehicleIds", []):
            if str(v_id) not in valid_ids:
                return False, f"Hallucinated vehicle ID {v_id}"
        return True, None

    def deterministic_fallback(self, context: Dict[str, Any]) -> Dict[str, Any]:
        vehicles = [v for v in context.get("vehicles", []) if v.get("status") == "AVAILABLE"]
        total_cap = sum(float(v.get("maxWeightKg", 0)) for v in vehicles)
        constraints = []
        non_wading = [v.get("registrationNo") for v in vehicles if not v.get("waterFordingCapable")]
        if non_wading:
            constraints.append(f"Non-water-fording vehicles restricted from flooded segments: {', '.join(map(str, non_wading))}")
        return FleetDiscoveryOutput(
            eligibleVehicleIds=[str(v.get("id")) for v in vehicles],
            totalCapacityKg=total_cap,
            constraints=constraints,
            summary=f"Identified {len(vehicles)} available vehicle(s) with {total_cap:.0f} kg combined payload capacity.",
        ).model_dump()
