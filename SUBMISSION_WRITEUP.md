# SevaSangam — Submission Write-Up

## Problem Statement
During natural disasters (monsoons, floods, earthquakes, landslides), rescue coordination is severely slowed down by fragmented channels. Affected citizens struggle to find reliable safety information or submit their rescue location directly to relief workers. Meanwhile, non-governmental organizations (NGOs) struggle to coordinate supply levels (food, water, medicine, baby formula) or view other active groups nearby, leading to distribution gaps or redundancies. 

SevaSangam addresses this by providing a unified, secure portal that connects citizens with emergency advice and coordinate-based request logging, while offering NGOs an integrated directory and real-time inventory management tool.

---

## Solution Architecture

SevaSangam is built using **Google's Agent Development Kit (ADK 2.0)** to construct a deterministic workflow graph that handles safety validation, intent categorization, and automated multi-agent routing.

```mermaid
graph TD
    START[START] --> SC[Security Checkpoint]
    
    SC -->|security_event| SE[Security Event Handler]
    SC -->|register_help| VH[Verification Node HITL]
    SC -->|update_inventory| IU[Inventory Update Handler]
    SC -->|chat| ORCH[Orchestrator Agent]
    
    ORCH -->|AgentTool| SV[Seva AI Specialist]
    ORCH -->|AgentTool| IC[Inventory Coordinator]
    
    SV -->|MCP Server| ES[Emergency Contacts Tool]
    IC -->|MCP Server| DB_TOOLS[Inventory & NGO Directory Tools]
    
    VH -->|database.py| SQL[(SQLite DB)]
    IU -->|database.py| SQL
    DB_TOOLS -->|database.py| SQL
    
    ORCH --> FO[Final Output Formatter]
    VH --> FO
    IU --> FO
    SE --> FO
    FO --> END[User Response]
```

---

## Concepts Used

### 1. ADK Workflow Graph
* **File Reference**: [app/agent.py](file:///c:/Users/satya/OneDrive/Desktop/my-first-project/sevasangam/app/agent.py)
* **Description**: Coordinates the execution path starting from the `START` node down to the `final_output` node. It maps conditional branches using route identifiers (`register_help`, `update_inventory`, `chat`, `security_event`) to guarantee strict execution flow.

### 2. Multi-Agent & AgentTool Delegation
* **File Reference**: [app/agent.py](file:///c:/Users/satya/OneDrive/Desktop/my-first-project/sevasangam/app/agent.py#L90-L125)
* **Description**: The main `orchestrator` is an `LlmAgent` that acts as a router. It delegates queries to two specialized agents, `seva_ai` (emergency rules) and `inventory_coordinator` (supply logistics), using the `AgentTool` class, keeping the orchestrator in control.

### 3. Model Context Protocol (MCP) Server
* **File References**: [app/mcp_server.py](file:///c:/Users/satya/OneDrive/Desktop/my-first-project/sevasangam/app/mcp_server.py), [app/agent.py](file:///c:/Users/satya/OneDrive/Desktop/my-first-project/sevasangam/app/agent.py#L75-L88)
* **Description**: A local stdio-based MCP server built using `FastMCP`. The tools are mapped into a unified `McpToolset` which is injected into both `seva_ai` and `inventory_coordinator` agents.

### 4. Security Checkpoint
* **File Reference**: [app/agent.py](file:///c:/Users/satya/OneDrive/Desktop/my-first-project/sevasangam/app/agent.py#L42-L73)
* **Description**: Filters incoming payload queries. It redacts PII, blocks prompt injections, runs location check rules, and writes a structured JSON audit entry on every call.

### 5. Agents CLI & Scaffolding
* **File Reference**: [pyproject.toml](file:///c:/Users/satya/OneDrive/Desktop/my-first-project/sevasangam/pyproject.toml)
* **Description**: The project skeleton was created using `agents-cli scaffold create` to generate configuration manifests and dependency definitions, ensuring compatibility with the Google Generative AI SDK and Agent Runtime.

---

## Security Design

The security layer acts as a gateway for every user input:
1. **Prompt Injection Guard**: Detects phrases targeting instructional overrides (e.g., `ignore previous instructions`) and aborts execution, routing to a blocked message.
2. **PII Scrubbing**: Searches description texts with RegEx to replace mobile numbers and email addresses with `[REDACTED_PHONE]` and `[REDACTED_EMAIL]`, preventing leakages in logs.
3. **Structured Audit Logging**: Outputs JSON log lines detailing the timestamp, severity, action, status, and warnings to allow easy ingestion into cloud monitoring suites.
4. **Coordinate Boundary Filter**: Checks if citizen help request coordinates lie within India boundaries (Latitude 8.0–38.0, Longitude 68.0–98.0). If they don't, it flags a warning in the audit logs.

---

## MCP Server Design

The MCP server exposes 4 tools that bridge the LLM agents to our SQLite persistent database:
* `get_emergency_contacts`: Lists active national helpline numbers.
* `list_inventory`: Returns stock levels (food, formula, meds) across the NGO registry.
* `get_ngo_connections`: Retrieves locations and phone details for registered NGOs.
* `update_inventory_item`: Allows updating supply numbers.

---

## Human-in-the-Loop (HITL) Flow

A coordinate-based emergency help request requires strict validation before committing:
1. The citizen submits the request.
2. The `verification_node` intercepts and formats a summary message (Name, Phone, Items, GPS Location).
3. The node yields a `RequestInput(interrupt_id="confirm_request")`, pausing workflow execution.
4. The user is prompted on the screen. Clicking "Confirm" sends a `YES` message back to the session.
5. The session resumes, checks the input, and commits the request to the SQLite database.

---

## Demo Walkthrough

The demo script follows 3 primary cases:
1. **Safety Advice**: Citizens ask about safety tips (e.g., during floods). Seva AI returns clear, bulleted safety instructions.
2. **Resource Requests**: Citizens submit rescue beacons. The system triggers the coordinate location check, redacts mobile numbers in logs, pauses for confirmation, and registers it.
3. **Inventory Operations**: NGO workers update supply stock. The change mutates database records and refreshes the table instantly in the NGO portal.

---

## Impact & Value Statement

SevaSangam bridges the critical gap between disaster victims and relief workers. It ensures:
* **Immediate Geolocation Beacons**: Victims submit exact GPS coordinates, facilitating rapid rescue mapping.
* **Minimized Log Exposures**: Citizen mobile numbers are scrubbed from system logs, maintaining high security standards.
* **Dynamic Inventory Control**: NGOs coordinate stock levels and collaborate directly rather than operating in isolation.
* **Empowered Citizens**: Direct safety advice from Seva AI provides actionable guidance during high-stress scenarios.
