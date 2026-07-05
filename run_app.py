import os
import sys
import uvicorn
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from google.adk.runners import InMemoryRunner
from google.genai import types

# Ensure the project folder is in the path
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from app.agent import app as adk_app, UserInput
from app import database

# Create FastAPI app
web_app = FastAPI(title="SevaSangam Portal")

# Enable CORS
web_app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize ADK runner
runner = InMemoryRunner(app=adk_app)

class ChatRequest(BaseModel):
    message: str
    session_id: str = "default_session"

class WorkflowActionRequest(BaseModel):
    action: str
    name: str = ""
    phone: str = ""
    latitude: float = 0.0
    longitude: float = 0.0
    items: str = ""
    ngo_name: str = ""
    item_name: str = ""
    quantity: int = 0
    session_id: str = "default_session"

@web_app.post("/api/chat")
async def chat(request: ChatRequest):
    try:
        session = await runner.session_service.get_session(
            app_name="app", session_id=request.session_id, user_id="user"
        )
        if not session:
            session = await runner.session_service.create_session(
                app_name="app", session_id=request.session_id, user_id="user"
            )
            
        bot_response = ""
        interrupt = None
        
        # Run ADK agent
        async for event in runner.run_async(
            user_id="user",
            session_id=session.id,
            new_message=types.Content(role="user", parts=[types.Part.from_text(text=request.message)]),
        ):
            # Check for interrupt/RequestInput
            if hasattr(event, "interrupt_id"):
                interrupt = {
                    "interrupt_id": getattr(event, "interrupt_id"),
                    "message": getattr(event, "message", "")
                }
            
            if event.output is not None:
                if isinstance(event.output, dict):
                    bot_response = event.output.get("message", str(event.output))
                else:
                    bot_response = str(event.output)
            elif event.content is not None:
                for part in event.content.parts:
                    if part.text:
                        bot_response += part.text
                        
        return {
            "response": bot_response,
            "session_id": session.id,
            "interrupt": interrupt
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@web_app.post("/api/workflow")
async def trigger_workflow(request: WorkflowActionRequest):
    try:
        session = await runner.session_service.get_session(
            app_name="app", session_id=request.session_id, user_id="user"
        )
        if not session:
            session = await runner.session_service.create_session(
                app_name="app", session_id=request.session_id, user_id="user"
            )
            
        # Construct UserInput payload
        user_input = UserInput(
            text=f"Triggering {request.action}",
            action=request.action,
            name=request.name,
            phone=request.phone,
            latitude=request.latitude,
            longitude=request.longitude,
            items=request.items,
            ngo_name=request.ngo_name,
            item_name=request.item_name,
            quantity=request.quantity
        )
        
        bot_response = ""
        interrupt = None
        
        # Run ADK agent workflow with structured input payload
        async for event in runner.run_async(
            user_id="user",
            session_id=session.id,
            new_message=user_input,  # ADK 2.0 accepts Pydantic models directly as new_message
        ):
            if hasattr(event, "interrupt_id"):
                interrupt = {
                    "interrupt_id": getattr(event, "interrupt_id"),
                    "message": getattr(event, "message", "")
                }
                
            if event.output is not None:
                if isinstance(event.output, dict):
                    bot_response = event.output.get("message", str(event.output))
                else:
                    bot_response = str(event.output)
            elif event.content is not None:
                for part in event.content.parts:
                    if part.text:
                        bot_response += part.text
                        
        return {
            "response": bot_response,
            "session_id": session.id,
            "interrupt": interrupt
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# Database APIs
@web_app.get("/api/inventory")
def list_inventory():
    return database.get_inventory()

@web_app.get("/api/ngos")
def list_ngos():
    return database.get_ngos()

@web_app.get("/api/requests")
def list_requests():
    return database.get_help_requests()

# Mount Static Frontend
static_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "app", "static")
os.makedirs(static_dir, exist_ok=True)
web_app.mount("/", StaticFiles(directory=static_dir, html=True), name="static")

if __name__ == "__main__":
    uvicorn.run(web_app, host="127.0.0.1", port=18081)
