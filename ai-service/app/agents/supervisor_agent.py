from typing import Any, Dict, List
from ..schemas.contracts import SupervisorOutput
from .base_agent import BaseAgent


class SupervisorAgent(BaseAgent):
    agent_name = "supervisor_agent"
    output_schema = SupervisorOutput
    authorized_tools = ["validate_policy_constraints"]
    system_prompt = (
        "You are the ResQNet AI Supervisor Agent. Validate consistency across all agent outputs and check policy constraints. "
        "AI recommendations are NOT human approvals; always require authorized human approval before execution."
    )

    def build_input(self, context: Dict[str, Any]) -> Dict[str, Any]:
        return {
            "monitoring": context.get("monitoringOutput", {}),
            "assessment": context.get("assessmentOutput", {}),
            "resources": context.get("resourceOutput", {}),
            "fleet": context.get("fleetOutput", {}),
            "routes": context.get("routeOutput", {}),
            "coordination": context.get("coordinationOutput", {}),
        }

    def deterministic_policy_check(self, context: Dict[str, Any]) -> tuple[bool, List[str], List[str]]:
        conflicts: List[str] = []
        missing: List[str] = []

        wh_ids = context.get("resourceOutput", {}).get("eligibleWarehouseIds", [])
        veh_ids = context.get("fleetOutput", {}).get("eligibleVehicleIds", [])
        if not wh_ids:
            conflicts.append("No available regional warehouses with stock.")
        if not veh_ids:
            conflicts.append("No available vehicles in fleet.")
        if not context.get("affectedZones"):
            missing.append("No affected zones supplied.")

        return len(conflicts) == 0 and len(missing) == 0, conflicts, missing

    def validate_domain_constraints(self, output: Dict[str, Any], context: Dict[str, Any]) -> tuple[bool, str | None]:
        # Enforce deterministic policy as final authority
        if not output.get("requiresHumanApproval", True):
            return False, "Supervisor attempted to waive mandatory human approval"
        return True, None

    def deterministic_fallback(self, context: Dict[str, Any]) -> Dict[str, Any]:
        passed, conflicts, missing = self.deterministic_policy_check(context)
        return SupervisorOutput(
            recommendation="RECOMMEND_HUMAN_APPROVAL" if passed else "BLOCKED_POLICY_CONFLICTS",
            consistencyPassed=passed,
            conflictsFound=conflicts,
            missingInformation=missing,
            requiresHumanApproval=True,
            rationale=(
                "Deterministic policy validation passed; awaiting authorized human coordinator approval."
                if passed
                else f"Deterministic policy conflicts detected: {'; '.join(conflicts + missing)}"
            ),
        ).model_dump()
