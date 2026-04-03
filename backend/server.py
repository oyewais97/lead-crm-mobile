from fastapi import FastAPI, APIRouter, HTTPException, Request, Response, Depends
from fastapi.responses import JSONResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import uuid
import json
import httpx
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
from datetime import datetime, timezone, timedelta
from bson import ObjectId
import bcrypt
import jwt

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
db_name = os.environ.get('DB_NAME', 'test_database')
client = AsyncIOMotorClient(mongo_url)
db = client[db_name]

# JWT Config
JWT_SECRET = os.environ.get('JWT_SECRET', 'crm-lead-gen-secret-key-2024')
JWT_ALGORITHM = "HS256"
JWT_EXPIRATION_HOURS = 168  # 7 days

# Emergent LLM Key
EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY', '')

app = FastAPI(title="Lead Generation CRM API")
api_router = APIRouter(prefix="/api")

# Configure logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# ============ PYDANTIC MODELS ============

class UserRegister(BaseModel):
    email: str
    password: str
    name: str

class UserLogin(BaseModel):
    email: str
    password: str

class UserResponse(BaseModel):
    user_id: str
    email: str
    name: str
    picture: Optional[str] = None

class LeadCreate(BaseModel):
    first_name: str
    last_name: str
    email: str
    phone: Optional[str] = None
    company: Optional[str] = None
    job_title: Optional[str] = None
    source: Optional[str] = "manual"
    score: Optional[int] = 0
    lifecycle_stage: Optional[str] = "subscriber"
    status: Optional[str] = "new"
    notes: Optional[str] = None
    custom_properties: Optional[Dict[str, Any]] = {}

class LeadUpdate(BaseModel):
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    company: Optional[str] = None
    job_title: Optional[str] = None
    source: Optional[str] = None
    score: Optional[int] = None
    lifecycle_stage: Optional[str] = None
    status: Optional[str] = None
    notes: Optional[str] = None
    custom_properties: Optional[Dict[str, Any]] = None

class CallCreate(BaseModel):
    lead_id: str
    direction: str = "outbound"  # inbound/outbound
    provider: str = "vapi"  # vapi/twilio
    phone_number: Optional[str] = None

class CallOutcomeUpdate(BaseModel):
    outcome: str  # answered, voicemail, interested, not_interested, callback_scheduled
    callback_date: Optional[str] = None
    notes: Optional[str] = None

class ActivityCreate(BaseModel):
    lead_id: str
    activity_type: str  # call, email, form_fill, note, meeting, task
    title: str
    description: Optional[str] = None
    metadata: Optional[Dict[str, Any]] = {}

class IntegrationConfig(BaseModel):
    provider: str  # hubspot, vapi, twilio
    config: Dict[str, str]

class HubSpotSyncRequest(BaseModel):
    direction: str = "both"  # from_hubspot, to_hubspot, both

# ============ AUTH HELPERS ============

def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode('utf-8'), hashed.encode('utf-8'))

def create_jwt_token(user_id: str, email: str) -> str:
    payload = {
        "user_id": user_id,
        "email": email,
        "exp": datetime.now(timezone.utc) + timedelta(hours=JWT_EXPIRATION_HOURS),
        "iat": datetime.now(timezone.utc)
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

async def get_current_user(request: Request) -> dict:
    # Check cookie first
    session_token = request.cookies.get("session_token")
    if session_token:
        session = await db.user_sessions.find_one(
            {"session_token": session_token},
            {"_id": 0}
        )
        if session:
            expires_at = session["expires_at"]
            if isinstance(expires_at, str):
                expires_at = datetime.fromisoformat(expires_at)
            if expires_at.tzinfo is None:
                expires_at = expires_at.replace(tzinfo=timezone.utc)
            if expires_at > datetime.now(timezone.utc):
                user = await db.users.find_one(
                    {"user_id": session["user_id"]},
                    {"_id": 0}
                )
                if user:
                    return user

    # Check Authorization header (JWT)
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        token = auth_header.split(" ")[1]
        # Check if it's a session token
        session = await db.user_sessions.find_one(
            {"session_token": token},
            {"_id": 0}
        )
        if session:
            expires_at = session["expires_at"]
            if isinstance(expires_at, str):
                expires_at = datetime.fromisoformat(expires_at)
            if expires_at.tzinfo is None:
                expires_at = expires_at.replace(tzinfo=timezone.utc)
            if expires_at > datetime.now(timezone.utc):
                user = await db.users.find_one(
                    {"user_id": session["user_id"]},
                    {"_id": 0}
                )
                if user:
                    return user
        # Try JWT decode
        try:
            payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
            user = await db.users.find_one(
                {"user_id": payload["user_id"]},
                {"_id": 0}
            )
            if user:
                return user
        except jwt.ExpiredSignatureError:
            pass
        except jwt.InvalidTokenError:
            pass

    raise HTTPException(status_code=401, detail="Not authenticated")

# ============ AUTH ROUTES ============

@api_router.post("/auth/register")
async def register(data: UserRegister):
    existing = await db.users.find_one({"email": data.email}, {"_id": 0})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    user_id = f"user_{uuid.uuid4().hex[:12]}"
    hashed = hash_password(data.password)
    
    user_doc = {
        "user_id": user_id,
        "email": data.email,
        "name": data.name,
        "password": hashed,
        "picture": None,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.users.insert_one(user_doc)
    
    token = create_jwt_token(user_id, data.email)
    return {
        "token": token,
        "user": {"user_id": user_id, "email": data.email, "name": data.name}
    }

@api_router.post("/auth/login")
async def login(data: UserLogin):
    user = await db.users.find_one({"email": data.email}, {"_id": 0})
    if not user or not verify_password(data.password, user["password"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    token = create_jwt_token(user["user_id"], user["email"])
    return {
        "token": token,
        "user": {"user_id": user["user_id"], "email": user["email"], "name": user["name"]}
    }

@api_router.get("/auth/session")
async def exchange_session(request: Request, response: Response):
    session_id = request.headers.get("X-Session-ID") or request.query_params.get("session_id")
    if not session_id:
        raise HTTPException(status_code=400, detail="Missing session_id")
    
    async with httpx.AsyncClient() as http_client:
        resp = await http_client.get(
            "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
            headers={"X-Session-ID": session_id}
        )
        if resp.status_code != 200:
            raise HTTPException(status_code=401, detail="Invalid session")
        session_data = resp.json()

    email = session_data["email"]
    name = session_data.get("name", "")
    picture = session_data.get("picture", "")
    session_token = session_data.get("session_token", str(uuid.uuid4()))

    existing_user = await db.users.find_one({"email": email}, {"_id": 0})
    if existing_user:
        user_id = existing_user["user_id"]
        await db.users.update_one(
            {"email": email},
            {"$set": {"name": name, "picture": picture}}
        )
    else:
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        await db.users.insert_one({
            "user_id": user_id,
            "email": email,
            "name": name,
            "picture": picture,
            "password": None,
            "created_at": datetime.now(timezone.utc).isoformat()
        })

    await db.user_sessions.insert_one({
        "user_id": user_id,
        "session_token": session_token,
        "expires_at": (datetime.now(timezone.utc) + timedelta(days=7)).isoformat(),
        "created_at": datetime.now(timezone.utc).isoformat()
    })

    response.set_cookie(
        key="session_token",
        value=session_token,
        httponly=True,
        secure=True,
        samesite="none",
        path="/",
        max_age=7 * 24 * 3600
    )

    return {
        "user": {"user_id": user_id, "email": email, "name": name, "picture": picture},
        "token": session_token
    }

@api_router.get("/auth/me")
async def get_me(request: Request):
    user = await get_current_user(request)
    return {
        "user_id": user["user_id"],
        "email": user["email"],
        "name": user["name"],
        "picture": user.get("picture")
    }

@api_router.post("/auth/logout")
async def logout(request: Request, response: Response):
    session_token = request.cookies.get("session_token")
    if session_token:
        await db.user_sessions.delete_one({"session_token": session_token})
    response.delete_cookie("session_token", path="/")
    return {"message": "Logged out"}

# ============ LEADS ROUTES ============

@api_router.get("/leads")
async def get_leads(request: Request, search: Optional[str] = None, status: Optional[str] = None,
                    lifecycle_stage: Optional[str] = None, min_score: Optional[int] = None,
                    sort_by: Optional[str] = "created_at", sort_order: Optional[str] = "desc",
                    skip: int = 0, limit: int = 50):
    user = await get_current_user(request)
    query = {"owner_id": user["user_id"]}
    
    if search:
        query["$or"] = [
            {"first_name": {"$regex": search, "$options": "i"}},
            {"last_name": {"$regex": search, "$options": "i"}},
            {"email": {"$regex": search, "$options": "i"}},
            {"company": {"$regex": search, "$options": "i"}}
        ]
    if status:
        query["status"] = status
    if lifecycle_stage:
        query["lifecycle_stage"] = lifecycle_stage
    if min_score is not None:
        query["score"] = {"$gte": min_score}
    
    sort_dir = -1 if sort_order == "desc" else 1
    cursor = db.leads.find(query, {"_id": 0}).sort(sort_by, sort_dir).skip(skip).limit(limit)
    leads = await cursor.to_list(limit)
    total = await db.leads.count_documents(query)
    
    return {"leads": leads, "total": total, "skip": skip, "limit": limit}

@api_router.get("/leads/{lead_id}")
async def get_lead(lead_id: str, request: Request):
    user = await get_current_user(request)
    lead = await db.leads.find_one({"lead_id": lead_id, "owner_id": user["user_id"]}, {"_id": 0})
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    return lead

@api_router.post("/leads")
async def create_lead(data: LeadCreate, request: Request):
    user = await get_current_user(request)
    lead_id = f"lead_{uuid.uuid4().hex[:12]}"
    
    lead_doc = {
        "lead_id": lead_id,
        "owner_id": user["user_id"],
        "first_name": data.first_name,
        "last_name": data.last_name,
        "email": data.email,
        "phone": data.phone,
        "company": data.company,
        "job_title": data.job_title,
        "source": data.source,
        "score": data.score,
        "lifecycle_stage": data.lifecycle_stage,
        "status": data.status,
        "notes": data.notes,
        "custom_properties": data.custom_properties or {},
        "hubspot_id": None,
        "email_opens": 0,
        "meetings_count": 0,
        "tasks_count": 0,
        "calls_count": 0,
        "last_contacted": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    await db.leads.insert_one(lead_doc)
    
    # Log activity
    await _create_activity(lead_id, user["user_id"], "note", "Lead Created",
                           f"Lead {data.first_name} {data.last_name} created")
    
    lead_doc.pop("_id", None)
    return lead_doc

@api_router.put("/leads/{lead_id}")
async def update_lead(lead_id: str, data: LeadUpdate, request: Request):
    user = await get_current_user(request)
    update_data = {k: v for k, v in data.dict().items() if v is not None}
    update_data["updated_at"] = datetime.now(timezone.utc).isoformat()
    
    result = await db.leads.update_one(
        {"lead_id": lead_id, "owner_id": user["user_id"]},
        {"$set": update_data}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Lead not found")
    
    lead = await db.leads.find_one({"lead_id": lead_id}, {"_id": 0})
    return lead

@api_router.delete("/leads/{lead_id}")
async def delete_lead(lead_id: str, request: Request):
    user = await get_current_user(request)
    result = await db.leads.delete_one({"lead_id": lead_id, "owner_id": user["user_id"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Lead not found")
    # Clean up related data
    await db.activities.delete_many({"lead_id": lead_id})
    await db.calls.delete_many({"lead_id": lead_id})
    return {"message": "Lead deleted"}

# ============ CALLS ROUTES ============

@api_router.get("/calls")
async def get_calls(request: Request, lead_id: Optional[str] = None,
                    outcome: Optional[str] = None, search: Optional[str] = None,
                    skip: int = 0, limit: int = 50):
    user = await get_current_user(request)
    query = {"owner_id": user["user_id"]}
    if lead_id:
        query["lead_id"] = lead_id
    if outcome:
        query["outcome"] = outcome
    if search:
        query["$or"] = [
            {"transcript": {"$regex": search, "$options": "i"}},
            {"notes": {"$regex": search, "$options": "i"}},
            {"lead_name": {"$regex": search, "$options": "i"}}
        ]
    
    cursor = db.calls.find(query, {"_id": 0}).sort("created_at", -1).skip(skip).limit(limit)
    calls = await cursor.to_list(limit)
    total = await db.calls.count_documents(query)
    return {"calls": calls, "total": total}

@api_router.get("/calls/{call_id}")
async def get_call(call_id: str, request: Request):
    user = await get_current_user(request)
    call = await db.calls.find_one({"call_id": call_id, "owner_id": user["user_id"]}, {"_id": 0})
    if not call:
        raise HTTPException(status_code=404, detail="Call not found")
    return call

@api_router.post("/calls")
async def create_call(data: CallCreate, request: Request):
    user = await get_current_user(request)
    lead = await db.leads.find_one({"lead_id": data.lead_id, "owner_id": user["user_id"]}, {"_id": 0})
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    
    call_id = f"call_{uuid.uuid4().hex[:12]}"
    call_doc = {
        "call_id": call_id,
        "lead_id": data.lead_id,
        "lead_name": f"{lead['first_name']} {lead['last_name']}",
        "lead_email": lead["email"],
        "owner_id": user["user_id"],
        "direction": data.direction,
        "provider": data.provider,
        "phone_number": data.phone_number or lead.get("phone", ""),
        "status": "initiated",
        "outcome": None,
        "duration_seconds": 0,
        "transcript": None,
        "recording_url": None,
        "notes": None,
        "callback_date": None,
        "ai_summary": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    await db.calls.insert_one(call_doc)
    
    # Update lead calls count
    await db.leads.update_one(
        {"lead_id": data.lead_id},
        {"$inc": {"calls_count": 1}, "$set": {"last_contacted": datetime.now(timezone.utc).isoformat()}}
    )
    
    # Log activity
    await _create_activity(data.lead_id, user["user_id"], "call",
                           f"{data.direction.capitalize()} Call Initiated",
                           f"Call to {lead['first_name']} {lead['last_name']} via {data.provider}")
    
    call_doc.pop("_id", None)
    return call_doc

@api_router.put("/calls/{call_id}/outcome")
async def update_call_outcome(call_id: str, data: CallOutcomeUpdate, request: Request):
    user = await get_current_user(request)
    update = {
        "outcome": data.outcome,
        "notes": data.notes,
        "updated_at": datetime.now(timezone.utc).isoformat(),
        "status": "completed"
    }
    if data.callback_date:
        update["callback_date"] = data.callback_date
    
    result = await db.calls.update_one(
        {"call_id": call_id, "owner_id": user["user_id"]},
        {"$set": update}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Call not found")
    
    call = await db.calls.find_one({"call_id": call_id}, {"_id": 0})
    
    # Log activity
    await _create_activity(call["lead_id"], user["user_id"], "call",
                           f"Call Outcome: {data.outcome}",
                           data.notes or f"Call marked as {data.outcome}")
    return call

@api_router.put("/calls/{call_id}/transcript")
async def update_call_transcript(call_id: str, request: Request):
    user = await get_current_user(request)
    body = await request.json()
    update = {"updated_at": datetime.now(timezone.utc).isoformat()}
    if "transcript" in body:
        update["transcript"] = body["transcript"]
    if "recording_url" in body:
        update["recording_url"] = body["recording_url"]
    if "duration_seconds" in body:
        update["duration_seconds"] = body["duration_seconds"]
    if "ai_summary" in body:
        update["ai_summary"] = body["ai_summary"]
    if "status" in body:
        update["status"] = body["status"]
    
    result = await db.calls.update_one(
        {"call_id": call_id, "owner_id": user["user_id"]},
        {"$set": update}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Call not found")
    
    call = await db.calls.find_one({"call_id": call_id}, {"_id": 0})
    return call

# ============ ACTIVITIES ROUTES ============

async def _create_activity(lead_id: str, owner_id: str, activity_type: str,
                           title: str, description: str = "", metadata: dict = None):
    activity_id = f"act_{uuid.uuid4().hex[:12]}"
    activity_doc = {
        "activity_id": activity_id,
        "lead_id": lead_id,
        "owner_id": owner_id,
        "activity_type": activity_type,
        "title": title,
        "description": description,
        "metadata": metadata or {},
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.activities.insert_one(activity_doc)
    return activity_doc

@api_router.get("/activities")
async def get_activities(request: Request, lead_id: Optional[str] = None,
                         activity_type: Optional[str] = None,
                         skip: int = 0, limit: int = 50):
    user = await get_current_user(request)
    query = {"owner_id": user["user_id"]}
    if lead_id:
        query["lead_id"] = lead_id
    if activity_type:
        query["activity_type"] = activity_type
    
    cursor = db.activities.find(query, {"_id": 0}).sort("created_at", -1).skip(skip).limit(limit)
    activities = await cursor.to_list(limit)
    total = await db.activities.count_documents(query)
    return {"activities": activities, "total": total}

@api_router.post("/activities")
async def create_activity_endpoint(data: ActivityCreate, request: Request):
    user = await get_current_user(request)
    lead = await db.leads.find_one({"lead_id": data.lead_id, "owner_id": user["user_id"]}, {"_id": 0})
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    
    activity = await _create_activity(
        data.lead_id, user["user_id"], data.activity_type,
        data.title, data.description or "", data.metadata or {}
    )
    activity.pop("_id", None)
    return activity

# ============ INTEGRATION SETTINGS ROUTES ============

@api_router.get("/settings/integrations")
async def get_integrations(request: Request):
    user = await get_current_user(request)
    configs = await db.integration_configs.find(
        {"user_id": user["user_id"]}, {"_id": 0}
    ).to_list(10)
    
    result = {}
    for cfg in configs:
        provider = cfg["provider"]
        safe_config = {}
        for k, v in cfg.get("config", {}).items():
            if "key" in k.lower() or "token" in k.lower() or "secret" in k.lower() or "sid" in k.lower():
                safe_config[k] = v[:8] + "..." if len(v) > 8 else "***"
            else:
                safe_config[k] = v
        result[provider] = {
            "configured": True,
            "config": safe_config,
            "updated_at": cfg.get("updated_at")
        }
    
    for p in ["hubspot", "vapi", "twilio"]:
        if p not in result:
            result[p] = {"configured": False, "config": {}}
    
    return result

@api_router.post("/settings/integrations")
async def save_integration(data: IntegrationConfig, request: Request):
    user = await get_current_user(request)
    
    await db.integration_configs.update_one(
        {"user_id": user["user_id"], "provider": data.provider},
        {"$set": {
            "user_id": user["user_id"],
            "provider": data.provider,
            "config": data.config,
            "updated_at": datetime.now(timezone.utc).isoformat()
        }},
        upsert=True
    )
    return {"message": f"{data.provider} configuration saved", "provider": data.provider}

@api_router.delete("/settings/integrations/{provider}")
async def delete_integration(provider: str, request: Request):
    user = await get_current_user(request)
    await db.integration_configs.delete_one({"user_id": user["user_id"], "provider": provider})
    return {"message": f"{provider} configuration removed"}

# ============ HUBSPOT SYNC ROUTES ============

async def _get_hubspot_config(user_id: str):
    cfg = await db.integration_configs.find_one(
        {"user_id": user_id, "provider": "hubspot"}, {"_id": 0}
    )
    if not cfg or not cfg.get("config", {}).get("access_token"):
        return None
    return cfg["config"]

@api_router.post("/hubspot/sync")
async def hubspot_sync(data: HubSpotSyncRequest, request: Request):
    user = await get_current_user(request)
    hs_config = await _get_hubspot_config(user["user_id"])
    if not hs_config:
        raise HTTPException(status_code=400, detail="HubSpot not configured. Add your access token in Settings.")
    
    token = hs_config["access_token"]
    results = {"synced_contacts": 0, "synced_deals": 0, "errors": []}
    
    if data.direction in ["from_hubspot", "both"]:
        # Pull contacts from HubSpot
        try:
            async with httpx.AsyncClient() as http_client:
                resp = await http_client.get(
                    "https://api.hubapi.com/crm/v3/objects/contacts",
                    headers={"Authorization": f"Bearer {token}"},
                    params={"limit": 100, "properties": "firstname,lastname,email,phone,company,jobtitle,lifecyclestage,hs_lead_status"}
                )
                if resp.status_code == 200:
                    contacts_data = resp.json()
                    for contact in contacts_data.get("results", []):
                        props = contact.get("properties", {})
                        existing = await db.leads.find_one({
                            "hubspot_id": contact["id"],
                            "owner_id": user["user_id"]
                        })
                        lead_data = {
                            "first_name": props.get("firstname", ""),
                            "last_name": props.get("lastname", ""),
                            "email": props.get("email", ""),
                            "phone": props.get("phone", ""),
                            "company": props.get("company", ""),
                            "job_title": props.get("jobtitle", ""),
                            "lifecycle_stage": props.get("lifecyclestage", "subscriber"),
                            "status": props.get("hs_lead_status", "new"),
                            "hubspot_id": contact["id"],
                            "owner_id": user["user_id"],
                            "source": "hubspot",
                            "updated_at": datetime.now(timezone.utc).isoformat()
                        }
                        if existing:
                            await db.leads.update_one({"hubspot_id": contact["id"], "owner_id": user["user_id"]}, {"$set": lead_data})
                        else:
                            lead_data["lead_id"] = f"lead_{uuid.uuid4().hex[:12]}"
                            lead_data["score"] = 0
                            lead_data["custom_properties"] = {}
                            lead_data["email_opens"] = 0
                            lead_data["meetings_count"] = 0
                            lead_data["tasks_count"] = 0
                            lead_data["calls_count"] = 0
                            lead_data["last_contacted"] = None
                            lead_data["notes"] = None
                            lead_data["created_at"] = datetime.now(timezone.utc).isoformat()
                            await db.leads.insert_one(lead_data)
                        results["synced_contacts"] += 1
                else:
                    results["errors"].append(f"HubSpot contacts API error: {resp.status_code}")
        except Exception as e:
            results["errors"].append(f"Contact sync error: {str(e)}")
    
    if data.direction in ["to_hubspot", "both"]:
        # Push local leads to HubSpot
        try:
            local_leads = await db.leads.find(
                {"owner_id": user["user_id"], "hubspot_id": None},
                {"_id": 0}
            ).to_list(100)
            
            async with httpx.AsyncClient() as http_client:
                for lead in local_leads:
                    payload = {
                        "properties": {
                            "firstname": lead.get("first_name", ""),
                            "lastname": lead.get("last_name", ""),
                            "email": lead.get("email", ""),
                            "phone": lead.get("phone", ""),
                            "company": lead.get("company", ""),
                            "jobtitle": lead.get("job_title", "")
                        }
                    }
                    resp = await http_client.post(
                        "https://api.hubapi.com/crm/v3/objects/contacts",
                        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
                        json=payload
                    )
                    if resp.status_code in [200, 201]:
                        hs_id = resp.json().get("id")
                        await db.leads.update_one(
                            {"lead_id": lead["lead_id"]},
                            {"$set": {"hubspot_id": hs_id, "source": "hubspot"}}
                        )
                        results["synced_contacts"] += 1
                    else:
                        results["errors"].append(f"Push error for {lead.get('email')}: {resp.status_code}")
        except Exception as e:
            results["errors"].append(f"Push sync error: {str(e)}")
    
    # Log sync activity
    await _create_activity("system", user["user_id"], "hubspot_sync",
                           "HubSpot Sync Completed",
                           f"Synced {results['synced_contacts']} contacts, {results['synced_deals']} deals")
    
    return results

@api_router.get("/hubspot/status")
async def hubspot_status(request: Request):
    user = await get_current_user(request)
    hs_config = await _get_hubspot_config(user["user_id"])
    if not hs_config:
        return {"connected": False, "message": "HubSpot not configured"}
    
    try:
        async with httpx.AsyncClient() as http_client:
            resp = await http_client.get(
                "https://api.hubapi.com/crm/v3/objects/contacts",
                headers={"Authorization": f"Bearer {hs_config['access_token']}"},
                params={"limit": 1}
            )
            if resp.status_code == 200:
                return {"connected": True, "message": "HubSpot connected successfully"}
            else:
                return {"connected": False, "message": f"HubSpot API error: {resp.status_code}"}
    except Exception as e:
        return {"connected": False, "message": f"Connection error: {str(e)}"}

# ============ AI ORCHESTRATION ROUTES ============

@api_router.post("/ai/analyze-lead/{lead_id}")
async def ai_analyze_lead(lead_id: str, request: Request):
    user = await get_current_user(request)
    lead = await db.leads.find_one({"lead_id": lead_id, "owner_id": user["user_id"]}, {"_id": 0})
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    
    activities = await db.activities.find(
        {"lead_id": lead_id}, {"_id": 0}
    ).sort("created_at", -1).limit(20).to_list(20)
    
    calls = await db.calls.find(
        {"lead_id": lead_id}, {"_id": 0}
    ).sort("created_at", -1).limit(10).to_list(10)
    
    # Use OpenAI via emergentintegrations
    try:
        from emergentintegrations.llm.chat import LlmChat, UserMessage
        
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"lead_analysis_{lead_id}_{uuid.uuid4().hex[:8]}",
            system_message="You are an expert sales AI analyst. Analyze leads and provide actionable insights. Be concise and data-driven."
        )
        chat.with_model("openai", "gpt-5.2")
        
        prompt = f"""Analyze this lead and provide insights:

Lead: {lead.get('first_name')} {lead.get('last_name')}
Company: {lead.get('company', 'N/A')}
Score: {lead.get('score', 0)}
Lifecycle Stage: {lead.get('lifecycle_stage', 'unknown')}
Status: {lead.get('status', 'new')}
Source: {lead.get('source', 'unknown')}
Calls: {lead.get('calls_count', 0)}
Email Opens: {lead.get('email_opens', 0)}

Recent Activities: {json.dumps(activities[:5], default=str)}
Recent Calls: {json.dumps([{'outcome': c.get('outcome'), 'duration': c.get('duration_seconds'), 'summary': c.get('ai_summary')} for c in calls[:5]], default=str)}

Provide:
1. Lead quality score recommendation (1-100)
2. Suggested next action
3. Best time/approach for next contact
4. Risk assessment
5. Key talking points for next call

Format as JSON with keys: score_recommendation, next_action, contact_approach, risk_level, talking_points"""
        
        user_msg = UserMessage(text=prompt)
        response = await chat.send_message(user_msg)
        
        try:
            # Try to parse as JSON
            clean = response.strip()
            if clean.startswith("```"):
                clean = clean.split("\n", 1)[1].rsplit("```", 1)[0].strip()
            analysis = json.loads(clean)
        except json.JSONDecodeError:
            analysis = {"raw_analysis": response}
        
        # Store analysis
        await db.leads.update_one(
            {"lead_id": lead_id},
            {"$set": {"ai_analysis": analysis, "ai_analyzed_at": datetime.now(timezone.utc).isoformat()}}
        )
        
        return {"lead_id": lead_id, "analysis": analysis}
    except Exception as e:
        logger.error(f"AI analysis error: {str(e)}")
        return {"lead_id": lead_id, "analysis": {"error": str(e), "message": "AI analysis unavailable"}}

@api_router.post("/ai/suggest-call-flow/{lead_id}")
async def ai_suggest_call_flow(lead_id: str, request: Request):
    user = await get_current_user(request)
    lead = await db.leads.find_one({"lead_id": lead_id, "owner_id": user["user_id"]}, {"_id": 0})
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    
    try:
        from emergentintegrations.llm.chat import LlmChat, UserMessage
        
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"call_flow_{lead_id}_{uuid.uuid4().hex[:8]}",
            system_message="You are a sales call flow optimizer. Create personalized call scripts based on lead data."
        )
        chat.with_model("openai", "gpt-5.2")
        
        prompt = f"""Create a personalized call flow for this lead:

Name: {lead.get('first_name')} {lead.get('last_name')}
Company: {lead.get('company', 'N/A')}
Job Title: {lead.get('job_title', 'N/A')}
Score: {lead.get('score', 0)}
Stage: {lead.get('lifecycle_stage', 'subscriber')}
Previous Calls: {lead.get('calls_count', 0)}

Provide a JSON response with:
- opening_script: Opening line
- qualification_questions: List of 3 qualifying questions
- value_proposition: Key value prop
- objection_handlers: Common objections and responses
- closing_script: How to close/next steps"""
        
        user_msg = UserMessage(text=prompt)
        response = await chat.send_message(user_msg)
        
        try:
            clean = response.strip()
            if clean.startswith("```"):
                clean = clean.split("\n", 1)[1].rsplit("```", 1)[0].strip()
            flow = json.loads(clean)
        except json.JSONDecodeError:
            flow = {"raw_script": response}
        
        return {"lead_id": lead_id, "call_flow": flow}
    except Exception as e:
        logger.error(f"Call flow error: {str(e)}")
        return {"lead_id": lead_id, "call_flow": {"error": str(e)}}

# ============ REPORTING ROUTES ============

@api_router.get("/reports/dashboard")
async def get_dashboard_stats(request: Request):
    user = await get_current_user(request)
    uid = user["user_id"]
    
    total_leads = await db.leads.count_documents({"owner_id": uid})
    
    # Pipeline stages
    pipeline_stages = {}
    for stage in ["subscriber", "lead", "marketing_qualified", "sales_qualified", "opportunity", "customer", "evangelist"]:
        count = await db.leads.count_documents({"owner_id": uid, "lifecycle_stage": stage})
        pipeline_stages[stage] = count
    
    # Status distribution
    status_dist = {}
    for st in ["new", "contacted", "qualified", "proposal", "won", "lost"]:
        count = await db.leads.count_documents({"owner_id": uid, "status": st})
        status_dist[st] = count
    
    # Call stats
    total_calls = await db.calls.count_documents({"owner_id": uid})
    call_outcomes = {}
    for outcome in ["answered", "voicemail", "interested", "not_interested", "callback_scheduled"]:
        count = await db.calls.count_documents({"owner_id": uid, "outcome": outcome})
        call_outcomes[outcome] = count
    
    # Recent activities
    recent_activities = await db.activities.find(
        {"owner_id": uid}, {"_id": 0}
    ).sort("created_at", -1).limit(10).to_list(10)
    
    # Score distribution
    high_score = await db.leads.count_documents({"owner_id": uid, "score": {"$gte": 70}})
    mid_score = await db.leads.count_documents({"owner_id": uid, "score": {"$gte": 30, "$lt": 70}})
    low_score = await db.leads.count_documents({"owner_id": uid, "score": {"$lt": 30}})
    
    return {
        "total_leads": total_leads,
        "pipeline_stages": pipeline_stages,
        "status_distribution": status_dist,
        "total_calls": total_calls,
        "call_outcomes": call_outcomes,
        "recent_activities": recent_activities,
        "score_distribution": {"high": high_score, "medium": mid_score, "low": low_score}
    }

@api_router.get("/reports/calls")
async def get_call_reports(request: Request, period: str = "30d"):
    user = await get_current_user(request)
    days = int(period.replace("d", "")) if period.endswith("d") else 30
    since = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()
    
    calls = await db.calls.find(
        {"owner_id": user["user_id"], "created_at": {"$gte": since}},
        {"_id": 0}
    ).to_list(1000)
    
    total = len(calls)
    outcomes = {}
    total_duration = 0
    for call in calls:
        o = call.get("outcome", "pending")
        outcomes[o] = outcomes.get(o, 0) + 1
        total_duration += call.get("duration_seconds", 0)
    
    return {
        "period": period,
        "total_calls": total,
        "outcomes": outcomes,
        "avg_duration_seconds": total_duration / total if total > 0 else 0,
        "total_duration_seconds": total_duration
    }

@api_router.get("/reports/leads")
async def get_lead_reports(request: Request):
    user = await get_current_user(request)
    uid = user["user_id"]
    
    total = await db.leads.count_documents({"owner_id": uid})
    sources = {}
    source_cursor = db.leads.find({"owner_id": uid}, {"source": 1, "_id": 0})
    async for lead in source_cursor:
        src = lead.get("source", "unknown")
        sources[src] = sources.get(src, 0) + 1
    
    avg_score_pipeline = [
        {"$match": {"owner_id": uid}},
        {"$group": {"_id": None, "avg_score": {"$avg": "$score"}}}
    ]
    avg_result = await db.leads.aggregate(avg_score_pipeline).to_list(1)
    avg_score = avg_result[0]["avg_score"] if avg_result else 0
    
    return {
        "total_leads": total,
        "sources": sources,
        "average_score": round(avg_score, 1) if avg_score else 0
    }

# ============ SEED DATA ============

@api_router.post("/seed")
async def seed_data(request: Request):
    user = await get_current_user(request)
    uid = user["user_id"]
    
    # Check if already seeded
    existing = await db.leads.count_documents({"owner_id": uid})
    if existing > 0:
        return {"message": "Data already exists", "leads_count": existing}
    
    sample_leads = [
        {"first_name": "Sarah", "last_name": "Chen", "email": "sarah.chen@techcorp.io", "phone": "+1-555-0101", "company": "TechCorp", "job_title": "VP of Engineering", "source": "hubspot", "score": 85, "lifecycle_stage": "sales_qualified", "status": "qualified"},
        {"first_name": "Marcus", "last_name": "Johnson", "email": "mjohnson@globalinc.com", "phone": "+1-555-0102", "company": "Global Inc", "job_title": "CTO", "source": "website", "score": 72, "lifecycle_stage": "marketing_qualified", "status": "contacted"},
        {"first_name": "Elena", "last_name": "Rodriguez", "email": "elena.r@startupxyz.co", "phone": "+1-555-0103", "company": "StartupXYZ", "job_title": "Head of Product", "source": "referral", "score": 91, "lifecycle_stage": "opportunity", "status": "proposal"},
        {"first_name": "James", "last_name": "Williams", "email": "jwilliams@enterprise.net", "phone": "+1-555-0104", "company": "Enterprise Solutions", "job_title": "Director of Sales", "source": "linkedin", "score": 45, "lifecycle_stage": "lead", "status": "new"},
        {"first_name": "Aisha", "last_name": "Patel", "email": "apatel@innovate.tech", "phone": "+1-555-0105", "company": "Innovate Tech", "job_title": "CEO", "source": "conference", "score": 68, "lifecycle_stage": "marketing_qualified", "status": "contacted"},
        {"first_name": "David", "last_name": "Kim", "email": "dkim@cloudbase.io", "phone": "+1-555-0106", "company": "CloudBase", "job_title": "Engineering Manager", "source": "hubspot", "score": 33, "lifecycle_stage": "subscriber", "status": "new"},
        {"first_name": "Rachel", "last_name": "Thompson", "email": "rachel@mediaco.com", "phone": "+1-555-0107", "company": "MediaCo", "job_title": "Marketing Director", "source": "webinar", "score": 56, "lifecycle_stage": "lead", "status": "contacted"},
        {"first_name": "Alex", "last_name": "Novak", "email": "anovak@finserv.com", "phone": "+1-555-0108", "company": "FinServ", "job_title": "CFO", "source": "cold_email", "score": 78, "lifecycle_stage": "sales_qualified", "status": "qualified"},
    ]
    
    for lead_data in sample_leads:
        lead_id = f"lead_{uuid.uuid4().hex[:12]}"
        doc = {
            "lead_id": lead_id,
            "owner_id": uid,
            **lead_data,
            "notes": None,
            "custom_properties": {},
            "hubspot_id": None,
            "email_opens": int(lead_data["score"] * 0.3),
            "meetings_count": 1 if lead_data["score"] > 60 else 0,
            "tasks_count": 2 if lead_data["score"] > 50 else 1,
            "calls_count": 0,
            "last_contacted": None,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "updated_at": datetime.now(timezone.utc).isoformat()
        }
        await db.leads.insert_one(doc)
        
        # Add sample activities
        await _create_activity(lead_id, uid, "note", "Lead Added", f"Added from {lead_data['source']}")
        if lead_data["score"] > 50:
            await _create_activity(lead_id, uid, "email", "Welcome Email Sent", "Automated welcome sequence triggered")
        if lead_data["score"] > 70:
            await _create_activity(lead_id, uid, "call", "Discovery Call", "Initial discovery call completed")
    
    return {"message": "Sample data seeded", "leads_count": len(sample_leads)}

# ============ HEALTH CHECK ============

@api_router.get("/health")
async def health():
    return {"status": "healthy", "timestamp": datetime.now(timezone.utc).isoformat()}

# Include router
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
async def startup():
    # Create indexes
    await db.users.create_index("email", unique=True)
    await db.users.create_index("user_id", unique=True)
    await db.leads.create_index("lead_id", unique=True)
    await db.leads.create_index([("owner_id", 1), ("created_at", -1)])
    await db.leads.create_index([("owner_id", 1), ("score", -1)])
    await db.leads.create_index("hubspot_id")
    await db.calls.create_index("call_id", unique=True)
    await db.calls.create_index([("owner_id", 1), ("created_at", -1)])
    await db.calls.create_index([("lead_id", 1)])
    await db.activities.create_index("activity_id", unique=True)
    await db.activities.create_index([("lead_id", 1), ("created_at", -1)])
    await db.user_sessions.create_index("session_token")
    await db.integration_configs.create_index([("user_id", 1), ("provider", 1)], unique=True)
    logger.info("Database indexes created")

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
