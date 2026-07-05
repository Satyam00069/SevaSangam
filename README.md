# SevaSangam — Disaster Relief & Resource Coordination Portal

SevaSangam is a secure, unified relief coordination hub connecting citizens and NGOs during disasters. It coordinates resource requests (food, baby formula, medicine), tracks NGO inventories, connects NGOs with each other, and provides safety guidance via **Seva AI**, powered by Google's Agent Development Kit (ADK 2.0).

## Prerequisites

* Python 3.11+
* [uv](https://docs.astral.sh/uv/getting-started/installation/index.md) (fast Python package manager)
* Gemini API Key (get one from [Google AI Studio](https://aistudio.google.com/apikey))

## Quick Start

1. Clone the repository:
   ```bash
   git clone <repo-url>
   cd sevasangam
   ```

2. Set up your environment variables:
   ```bash
   cp .env.example .env
   # Open .env and add your GOOGLE_API_KEY
   ```

3. Install dependencies:
   ```bash
   make install
   ```

4. Start the interactive portal:
   ```bash
   make run
   # Opens the portal UI at http://localhost:18081
   ```

---

## Solution Architecture

The system utilizes an ADK 2.0 Workflow graph for routing user queries through a security filter before dispatching them to the orchestrator or direct database handlers.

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

## How to Run

* **Run Web App Portal**:
  ```bash
  make run
  ```
  Runs the full FastAPI web app portal (dual access for Citizen and NGO) on [http://localhost:18081](http://localhost:18081).
  
* **Run ADK Playground**:
  ```bash
  make playground
  ```
  Launches the default ADK terminal playground on port 18081 for command-line testing.

---

## Sample Test Cases

### Test Case 1: Citizen Safety Query
* **Input**: Send chat message: *"What precautions should I take during a flood?"*
* **Expected Flow**: `START` ➔ `security_checkpoint` (verifies clean chat) ➔ `orchestrator` (identifies safety query) ➔ `seva_ai` (provides flood precautions).
* **Check**: You see a clean, formatted list of flood safety rules (e.g., avoid walking through moving water, turn off utilities) returned in the chat box.

### Test Case 2: Citizen Help Request Registration (HITL)
* **Input**: Submit "Request Immediate Relief" form with Name=`Suresh Patel`, Phone=`9876543210`, Lat=`19.076`, Lng=`72.877`, Items=`Food & Water`.
* **Expected Flow**: `START` ➔ `security_checkpoint` (validates coordinates are in India, redacts PII for logs) ➔ `verification_node` (yields `RequestInput` confirmation).
* **Check**: A verification popup opens summarizing your name, phone, and items. Click **Confirm Submission** (sends `YES` to resume). An alert appears stating: *"Your request has been registered under ID #1."*

### Test Case 3: NGO Inventory Adjustment
* **Input**: Navigate to NGO access tab, select `Mumbai Relief Foundation`, item `food`, and set quantity to `500` in the "Fast Inventory Update" form.
* **Expected Flow**: `START` ➔ `security_checkpoint` ➔ `inventory_update_node` (mutates SQLite table values).
* **Check**: The stock levels table updates immediately to display `Mumbai Relief Foundation | Food | 500 units`.

---

## Troubleshooting

1. **Error: `google.auth.exceptions.DefaultCredentialsError`**
   * *Cause*: System is attempting to load GCP credentials instead of using the Gemini API key.
   * *Fix*: Ensure `GOOGLE_GENAI_USE_VERTEXAI=False` is set in your `.env` file, and you run the server using `run_app.py` or `make run`. Do not import `agent_runtime_app.py` directly for local testing.

2. **Error: Coordinates outside India boundary warning**
   * *Cause*: The coordinate checker in `security_checkpoint` flagged the location as outside India's lat/lng box (8°N to 38°N, 68°E to 98°E).
   * *Fix*: Click **Get Current Coordinates** on a mobile/local device or check that your mock coordinates are within India (e.g., Lat: `19.076`, Lng: `72.877` for Mumbai).

3. **Error: Port `18081` already in use**
   * *Cause*: A previous uvicorn/ADK process is still listening on port 18081.
   * *Fix (Windows PowerShell)*:
     ```powershell
     Get-Process -Id (Get-NetTCPConnection -LocalPort 18081, 8090 -ErrorAction SilentlyContinue).OwningProcess | Stop-Process -Force
     ```

---

## Push to GitHub

1. Create a new repo at https://github.com/new
   - Name: sevasangam
   - Visibility: Public or Private
   - Do NOT initialize with README (you already have one)

2. In your terminal, navigate into your project folder:
   ```bash
   cd sevasangam
   git init
   git add .
   git commit -m "Initial commit: sevasangam ADK agent"
   git branch -M main
   git remote add origin https://github.com/<your-username>/sevasangam.git
   git push -u origin main
   ```

3. Verify .gitignore includes:
   ```
   .env          ← your API key — must NEVER be pushed
   .venv/
   __pycache__/
   *.pyc
   .adk/
   ```

⚠ NEVER push .env to GitHub. Your API key will be exposed publicly.

---

## Assets

* **Workflow Architecture**: ![Workflow Diagram](assets/architecture_diagram.png)
* **Cover Page Banner**: ![Cover Banner](assets/cover_page_banner.png)

## Demo Script

The narration guide for this project can be found in the [DEMO_SCRIPT.txt](DEMO_SCRIPT.txt) file.
