from typing import Any, Dict
from ..schemas.contracts import CommunicationOutput
from .base_agent import BaseAgent


class CommunicationAgent(BaseAgent):
    agent_name = "communication_agent"
    output_schema = CommunicationOutput
    authorized_tools = ["draft_operator_notification"]
    system_prompt = (
        "You are the ResQNet AI Communication Agent. Draft concise operator briefings and notification drafts. "
        "NEVER fabricate delivery confirmations or claim human approval has already been granted."
    )

    def build_input(self, context: Dict[str, Any]) -> Dict[str, Any]:
        return {
            "incident": context.get("incidentPayload", {}),
            "coordination": context.get("coordinationOutput", {}),
            "supervisor": context.get("supervisorOutput", {}),
        }

    def deterministic_fallback(self, context: Dict[str, Any]) -> Dict[str, Any]:
        inc = context.get("incidentPayload", {})
        coord = context.get("coordinationOutput", {})
        return CommunicationOutput(
            operatorBrief=coord.get("explanation", "Relief plan drafted for coordinator review."),
            notificationTitle=f"Draft Plan Ready for Approval: {inc.get('code', 'INCIDENT')}",
            notificationBody=(
                f"Draft relief plan prepared for {inc.get('title', 'Emergency')}. "
                "Human coordinator confirmation is required before inventory reservation and vehicle dispatch."
            ),
            isDraft=True,
        ).model_dump()
