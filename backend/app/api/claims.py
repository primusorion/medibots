"""Claims management API endpoints."""
import uuid
from typing import Optional
from fastapi import APIRouter, HTTPException, Query
from app.models.claim import Claim, ClaimCreate, ClaimUpdate, ClaimStatus
from app.database import get_db
from datetime import datetime

router = APIRouter(prefix="/claims", tags=["Claims"])


def generate_claim_number() -> str:
    return f"CLM-{uuid.uuid4().hex[:10].upper()}"


@router.post("/", response_model=dict, status_code=201)
async def create_claim(claim_data: ClaimCreate):
    db = get_db()
    claim = Claim(
        claim_number=generate_claim_number(),
        **claim_data.model_dump(),
        days_in_ar=0,
    )
    doc = claim.model_dump(by_alias=False)
    doc.pop("id", None)
    await db.claims.insert_one(doc)
    return {"claim_number": claim.claim_number, "message": "Claim created successfully"}


@router.get("/")
async def list_claims(
    status: Optional[str] = Query(None),
    payer_id: Optional[str] = Query(None),
    patient_id: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    skip: int = 0,
    limit: int = 25,
):
    db = get_db()
    query = {}
    if status:
        query["status"] = status
    if payer_id:
        query["payer_id"] = payer_id
    if patient_id:
        query["patient_id"] = patient_id
    if search:
        query["$or"] = [
            {"claim_number": {"$regex": search, "$options": "i"}},
            {"patient_id": {"$regex": search, "$options": "i"}},
            {"payer_name": {"$regex": search, "$options": "i"}},
        ]

    cursor = db.claims.find(query).sort("created_at", -1).skip(skip).limit(limit)
    claims = await cursor.to_list(limit)
    total = await db.claims.count_documents(query)
    for c in claims:
        c["_id"] = str(c["_id"])
    return {"claims": claims, "total": total, "skip": skip, "limit": limit}


@router.get("/{claim_number}")
async def get_claim(claim_number: str):
    db = get_db()
    claim = await db.claims.find_one({"claim_number": claim_number})
    if not claim:
        raise HTTPException(status_code=404, detail="Claim not found")
    claim["_id"] = str(claim["_id"])
    return claim


@router.put("/{claim_number}")
async def update_claim(claim_number: str, update: ClaimUpdate):
    db = get_db()
    update_data = {k: v for k, v in update.model_dump().items() if v is not None}
    update_data["updated_at"] = datetime.utcnow()
    result = await db.claims.update_one({"claim_number": claim_number}, {"$set": update_data})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Claim not found")
    return {"message": "Claim updated successfully"}


@router.post("/{claim_number}/submit")
async def submit_claim(claim_number: str):
    """Submit a claim for processing."""
    from app.rpa.engine import rpa_engine
    from app.models.rpa_task import TaskType, TaskPriority

    db = get_db()
    claim = await db.claims.find_one({"claim_number": claim_number})
    if not claim:
        raise HTTPException(status_code=404, detail="Claim not found")

    task = await rpa_engine.enqueue_task({
        "task_type": TaskType.CLAIM_SUBMISSION,
        "entity_id": claim_number,
        "entity_type": "claim",
        "priority": TaskPriority.HIGH,
        "payload": {"claim_id": claim_number, "payer_id": claim.get("payer_id")},
    })
    return {"message": "Claim submitted for processing", "task_id": task.task_id}


@router.post("/{claim_number}/appeal")
async def appeal_claim(claim_number: str, appeal_reason: str):
    """Initiate AI-powered denial appeal."""
    from app.rpa.engine import rpa_engine
    from app.models.rpa_task import TaskType, TaskPriority
    from datetime import datetime

    db = get_db()
    claim = await db.claims.find_one({"claim_number": claim_number})
    if not claim:
        raise HTTPException(status_code=404, detail="Claim not found")

    # Immediately mark claim as appealed so UI reflects it
    await db.claims.update_one(
        {"claim_number": claim_number},
        {"$set": {
            "status": "appealed",
            "appeal_submitted": True,
            "appeal_reason": appeal_reason,
            "appeal_date": datetime.utcnow().isoformat(),
            "updated_at": datetime.utcnow(),
        }}
    )

    task = await rpa_engine.enqueue_task({
        "task_type": TaskType.DENIAL_APPEAL,
        "entity_id": claim_number,
        "entity_type": "claim",
        "priority": TaskPriority.HIGH,
        "payload": {"claim_id": claim_number, "appeal_reason": appeal_reason},
    })
    return {"message": "Appeal initiated", "task_id": task.task_id, "status": "appealed"}


@router.get("/stats/summary")
async def get_claims_summary():
    db = get_db()
    pipeline = [
        {"$group": {
            "_id": "$status",
            "count": {"$sum": 1},
            "total_billed": {"$sum": "$total_billed"},
            "total_paid": {"$sum": "$total_paid"},
        }},
        {"$sort": {"count": -1}},
    ]
    results = await db.claims.aggregate(pipeline).to_list(20)
    for r in results:
        r["status"] = r.pop("_id")
        r["total_billed"] = round(r.get("total_billed", 0), 2)
        r["total_paid"] = round(r.get("total_paid", 0), 2)
    return {"summary": results}
