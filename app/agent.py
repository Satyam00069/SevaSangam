# ruff: noqa
import os
import re
import sys
import logging
import json
import datetime
from typing import Any, AsyncGenerator
from pydantic import BaseModel, Field

from google.adk.agents import LlmAgent
from google.adk.apps import App, ResumabilityConfig
from google.adk.tools import AgentTool
from google.adk.workflow import Workflow, START, node, Edge
from google.adk.events.event import Event
from google.adk.events.request_input import RequestInput
from google.adk.agents.context import Context
from google.genai import types

# MCP Imports
from google.adk.tools.mcp_tool import McpToolset
from google.adk.tools.mcp_tool.mcp_session_manager import StdioConnectionParams
from mcp import StdioServerParameters

from .config import config
from . import database

# Configure logging
logging.basicConfig(level=logging.INFO)

# Define input schema for the workflow
class UserInput(BaseModel):
    text: str = Field(default="", description="The user's text message/query for chat.")
    action: str = Field(default="", description="Target action: register_help, update_inventory, or empty for chat.")
    name: str = Field(default="", description="Citizen's name for help registration.")
    phone: str = Field(default="", description="Citizen's contact number.")
    latitude: float = Field(default=0.0, description="Citizen's location latitude.")
    longitude: float = Field(default=0.0, description="Citizen's location longitude.")
    items: str = Field(default="", description="Relief items needed (food, baby_formula, medicine, etc.).")
    ngo_name: str = Field(default="", description="NGO name for updating inventory.")
    item_name: str = Field(default="", description="Item to update in inventory.")
    quantity: int = Field(default=0, description="New quantity for the inventory item.")

# Node 1: Security Checkpoint
def security_checkpoint(ctx: Context, node_input: UserInput):
    # Base Audit Log structure
    audit_entry = {
        "timestamp": datetime.datetime.utcnow().isoformat() + "Z",
        "action": node_input.action or "chat",
        "severity": "INFO",
        "status": "allowed",
        "pii_redacted": False,
        "security_warnings": []
    }
    
    # 1. Prompt Injection Check
    injection_keywords = ["ignore previous", "system prompt", "override instructions", "you are now a"]
    text_check = node_input.text.lower()
    for kw in injection_keywords:
        if kw in text_check:
            audit_entry["severity"] = "CRITICAL"
            audit_entry["status"] = "blocked"
            audit_entry["security_warnings"].append(f"Prompt injection keyword detected: {kw}")
            print(json.dumps(audit_entry))
            return Event(
                output={"status": "security_blocked", "message": "Security Checkpoint Blocked: Unauthorized instruction pattern detected."},
                route="security_event"
            )
            
    # 2. PII Redaction
    scrubbed_text = node_input.text
    phone_pattern = re.compile(r'\b\d{10}\b|\b\d{3}[-.\s]??\d{3}[-.\s]??\d{4}\b')
    email_pattern = re.compile(r'\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b')
    
    if phone_pattern.search(scrubbed_text) or email_pattern.search(scrubbed_text):
        scrubbed_text = phone_pattern.sub("[REDACTED_PHONE]", scrubbed_text)
        scrubbed_text = email_pattern.sub("[REDACTED_EMAIL]", scrubbed_text)
        audit_entry["pii_redacted"] = True
        audit_entry["security_warnings"].append("PII (phone/email) detected and redacted in text log.")
        
    # 3. Domain Specific Rule: India Coordinates Check for help request
    if node_input.action == "register_help":
        # Rough latitude/longitude bounding box for India
        in_india = (8.0 <= node_input.latitude <= 38.0) and (68.0 <= node_input.longitude <= 98.0)
        if not in_india:
            audit_entry["severity"] = "WARNING"
            audit_entry["security_warnings"].append(f"Help request coordinates ({node_input.latitude}, {node_input.longitude}) lie outside India boundary.")
            
    # Print structured JSON audit log
    print(json.dumps(audit_entry))
    
    # Store information in context state
    ctx.state["original_input"] = node_input.model_dump()
    ctx.state["scrubbed_text"] = scrubbed_text
    
    # Route request
    if node_input.action == "register_help":
        return Event(output=node_input, route="register_help")
    elif node_input.action == "update_inventory":
        return Event(output=node_input, route="update_inventory")
    else:
        return Event(output=scrubbed_text, route="chat")

# Instantiate local stdio MCP toolset (using current python interpreter)
mcp_tools = McpToolset(
    connection_params=StdioConnectionParams(
        server_params=StdioServerParameters(
            command=sys.executable,
            args=["-m", "app.mcp_server"],
        )
    )
)

# Node 2: Seva AI Specialist Agent (uses MCP tools for emergency numbers)
seva_ai = LlmAgent(
    name="seva_ai",
    model=config.model,
    instruction=(
        "You are Seva AI, an emergency response expert. "
        "Provide critical safety instructions and precautions to take during disasters "
        "(like floods, earthquakes, monsoons, heatwaves, cyclones). "
        "Be concise, highly structured (using bullet points), and reassuring. "
        "You have access to the get_emergency_contacts tool from the MCP server. Use it "
        "when the user asks for emergency helplines or contact information."
    ),
    description="Provides safety guidelines, precautions, and instructions for various disaster scenarios.",
    tools=[mcp_tools]
)

# Node 3: Inventory Coordinator Specialist Agent (uses MCP tools for DB inventory operations & NGO directory)
inventory_coordinator = LlmAgent(
    name="inventory_coordinator",
    model=config.model,
    instruction=(
        "You are the NGO Inventory Coordinator for SevaSangam. "
        "You help manage relief supply inventories (food, meds, baby formula) "
        "and connect NGOs. Use the mcp_tools to list current inventories (list_inventory), "
        "update quantities (update_inventory_item), or check the NGO contact directory (get_ngo_connections)."
    ),
    description="Manages NGO inventories, relief supplies, and coordinates between nearby NGO networks.",
    tools=[mcp_tools]
)

# Node 4: Orchestrator Agent (delegates to specialists using AgentTools)
orchestrator = LlmAgent(
    name="orchestrator",
    model=config.model,
    instruction=(
        "You are the SevaSangam Orchestrator. Your role is to assist users by "
        "delegating their queries to the appropriate specialist agent: "
        "- For disaster safety advice, precautions, or emergency contacts, delegate to seva_ai. "
        "- For NGO directory information or checking/editing relief inventories, delegate to inventory_coordinator. "
        "Always transfer control to the correct specialist tool when relevant."
    ),
    tools=[AgentTool(seva_ai), AgentTool(inventory_coordinator)]
)

# Node 5: Verification (HITL) Node for help requests
async def verification_node(ctx: Context, node_input: UserInput) -> AsyncGenerator[Any, None]:
    # Human-in-the-loop check
    if not ctx.resume_inputs or "confirm_request" not in ctx.resume_inputs:
        confirm_msg = (
            f"Are you sure you want to register this emergency help request?\n"
            f"• Name: {node_input.name}\n"
            f"• Phone: {node_input.phone}\n"
            f"• Items: {node_input.items}\n"
            f"• Location: ({node_input.latitude}, {node_input.longitude})\n"
            f"• Details: {node_input.description or 'None'}\n\n"
            f"Reply 'YES' to submit."
        )
        yield RequestInput(interrupt_id="confirm_request", message=confirm_msg)
        return
        
    # Read confirmed answer
    user_confirm = ctx.resume_inputs["confirm_request"].strip().upper()
    if user_confirm in ("YES", "Y"):
        req_id = database.add_help_request(
            name=node_input.name,
            phone=node_input.phone,
            latitude=node_input.latitude,
            longitude=node_input.longitude,
            items=node_input.items,
            description=node_input.description
        )
        yield Event(output={
            "status": "success",
            "message": f"Your request has been registered under ID #{req_id}. Local NGOs have been notified."
        })
    else:
        yield Event(output={
            "status": "cancelled",
            "message": "Help request submission was cancelled by the user."
        })

# Node 6: Inventory Update Node (Direct database mutation)
def inventory_update_node(ctx: Context, node_input: UserInput):
    try:
        database.update_inventory_item(
            ngo_name=node_input.ngo_name,
            item_name=node_input.item_name,
            quantity=node_input.quantity
        )
        return {
            "status": "success",
            "message": f"Successfully updated {node_input.item_name} to {node_input.quantity} for {node_input.ngo_name}."
        }
    except Exception as e:
        return {
            "status": "error",
            "message": f"Failed to update inventory: {str(e)}"
        }

# Node 7: Security Event Node
def security_event_node(node_input: dict):
    return node_input

# Node 8: Final Output formatting
def final_output(node_input: Any):
    text_out = ""
    if isinstance(node_input, dict):
        text_out = node_input.get("message", str(node_input))
    else:
        text_out = str(node_input)
        
    yield Event(
        content=types.Content(role='model', parts=[types.Part.from_text(text=text_out)]),
        output=node_input
    )

# Assemble Workflow Graph
root_agent = Workflow(
    name="sevasangam",
    input_schema=UserInput,
    edges=[
        ('START', security_checkpoint),
        (security_checkpoint, {
            'security_event': security_event_node,
            'register_help': verification_node,
            'update_inventory': inventory_update_node,
            'chat': orchestrator
        }),
        (orchestrator, final_output),
        (verification_node, final_output),
        (inventory_update_node, final_output),
        (security_event_node, final_output),
    ]
)

# App Container
app = App(
    name="app",
    root_agent=root_agent,
    resumability_config=ResumabilityConfig(is_resumable=True)
)
