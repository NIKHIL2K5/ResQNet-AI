from typing import Any, Dict
from ..schemas.contracts import ResourceDiscoveryOutput
from .base_agent import BaseAgent


class ResourceAgent(BaseAgent):
    agent_name = "resource_agent"
    output_schema = ResourceDiscoveryOutput
    authorized_tools = ["read_warehouses", "read_inventory", "read_suppliers"]
    system_prompt = (
        "You are the ResQNet AI Resource Agent. Inspect warehouse inventory and supplier availability. "
        "NEVER modify inventory directly. Only reference warehouse IDs present in the input data."
    )

    def build_input(self, context: Dict[str, Any]) -> Dict[str, Any]:
        return {
            "assessment": context.get("assessmentOutput", {}),
            "warehouses": context.get("warehouses", []),
            "inventoryItems": context.get("inventoryItems", []),
            "suppliers": context.get("suppliers", []),
        }

    def validate_domain_constraints(self, output: Dict[str, Any], context: Dict[str, Any]) -> tuple[bool, str | None]:
        valid_ids = {str(w.get("id")) for w in context.get("warehouses", [])}
        for wh_id in output.get("eligibleWarehouseIds", []):
            if str(wh_id) not in valid_ids:
                return False, f"Hallucinated warehouse ID {wh_id}"
        return True, None

    def deterministic_fallback(self, context: Dict[str, Any]) -> Dict[str, Any]:
        warehouses = [w for w in context.get("warehouses", []) if w.get("isAvailable", True)]
        items = context.get("inventoryItems", [])
        shortages = []
        for item in items:
            if item.get("isExpired"):
                continue
            avail = max(0, int(item.get("quantityOnHand", 0)) - int(item.get("quantityReserved", 0)))
            if avail <= int(item.get("minThreshold", 50)):
                shortages.append(f"{item.get('name')} ({avail} {item.get('unit')} remaining)")
        return ResourceDiscoveryOutput(
            eligibleWarehouseIds=[str(w.get("id")) for w in warehouses],
            shortagesDetected=shortages,
            supplierBackupRecommended=len(shortages) > 0,
            summary=f"Evaluated {len(warehouses)} available warehouse(s) and {len(items)} inventory batch(es).",
        ).model_dump()
