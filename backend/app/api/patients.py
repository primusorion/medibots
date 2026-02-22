"""Patient management API endpoints."""
import uuid
import random
from typing import Optional, List
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel
from app.models.patient import Patient, PatientCreate, PatientUpdate
from app.database import get_db
from app.agents.symptom_agent import SymptomAnalysisAgent
from datetime import datetime

router = APIRouter(prefix="/patients", tags=["Patients"])


def generate_mrn() -> str:
    return f"MRN-{uuid.uuid4().hex[:8].upper()}"


@router.post("/", response_model=dict, status_code=201)
async def create_patient(patient_data: PatientCreate):
    db = get_db()
    patient = Patient(
        mrn=generate_mrn(),
        **patient_data.model_dump(),
    )
    doc = patient.model_dump(by_alias=False)
    doc.pop("id", None)
    await db.patients.insert_one(doc)
    return {"mrn": patient.mrn, "message": "Patient registered successfully"}


@router.get("/")
async def list_patients(
    search: Optional[str] = Query(None),
    skip: int = 0,
    limit: int = 25,
):
    db = get_db()
    query = {}
    if search:
        query = {"$or": [
            {"first_name": {"$regex": search, "$options": "i"}},
            {"last_name": {"$regex": search, "$options": "i"}},
            {"mrn": {"$regex": search, "$options": "i"}},
        ]}
    cursor = db.patients.find(query).sort("created_at", -1).skip(skip).limit(limit)
    patients = await cursor.to_list(limit)
    total = await db.patients.count_documents(query)
    for p in patients:
        p["_id"] = str(p["_id"])
    return {"patients": patients, "total": total, "skip": skip, "limit": limit}


@router.get("/{mrn}")
async def get_patient(mrn: str):
    db = get_db()
    patient = await db.patients.find_one({"mrn": mrn})
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")
    patient["_id"] = str(patient["_id"])
    return patient


@router.put("/{mrn}")
async def update_patient(mrn: str, update: PatientUpdate):
    db = get_db()
    update_data = {k: v for k, v in update.model_dump().items() if v is not None}
    update_data["updated_at"] = datetime.utcnow()
    result = await db.patients.update_one({"mrn": mrn}, {"$set": update_data})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Patient not found")
    return {"message": "Patient updated successfully"}


@router.delete("/{mrn}")
async def delete_patient(mrn: str):
    db = get_db()
    result = await db.patients.update_one({"mrn": mrn}, {"$set": {"is_active": False}})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Patient not found")
    return {"message": "Patient deactivated successfully"}


@router.get("/{mrn}/claims")
async def get_patient_claims(mrn: str):
    db = get_db()
    patient = await db.patients.find_one({"mrn": mrn})
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")
    claims = await db.claims.find({"patient_id": mrn}).sort("created_at", -1).to_list(100)
    for c in claims:
        c["_id"] = str(c["_id"])
    return {"claims": claims, "count": len(claims)}


# ── Request models ────────────────────────────────────────────────────────────

class AnalyzeSymptomsRequest(BaseModel):
    symptoms: List[str] = []
    symptom_text: str = ""


# ── Symptom Analysis Endpoints ────────────────────────────────────────────────

@router.post("/{mrn}/analyze-symptoms")
async def analyze_symptoms(mrn: str, body: AnalyzeSymptomsRequest):
    """Run SymptomAnalysisAgent on a patient's symptoms.
    Stores result in patient.ai_diagnosis + patient.triage_level."""
    db = get_db()
    patient = await db.patients.find_one({"mrn": mrn})
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")

    agent = SymptomAnalysisAgent(db=db)
    result = await agent.run({
        "patient_id": mrn,
        "symptom_tags": body.symptoms,
        "symptom_text": body.symptom_text,
    })

    if not result.get("success"):
        raise HTTPException(status_code=500, detail="Symptom analysis failed")

    diagnosis_data = result["data"]

    await db.patients.update_one(
        {"mrn": mrn},
        {"$set": {
            "symptoms": body.symptoms if body.symptoms else patient.get("symptoms", []),
            "ai_diagnosis": diagnosis_data,
            "triage_level": diagnosis_data.get("triage_level", "routine"),
            "updated_at": datetime.utcnow(),
        }},
    )

    return {
        "mrn": mrn,
        "triage_level": diagnosis_data.get("triage_level"),
        "diagnoses": diagnosis_data.get("diagnoses", []),
        "procedures": diagnosis_data.get("procedures", []),
        "estimated_bill": diagnosis_data.get("estimated_bill", 0),
        "flags": diagnosis_data.get("flags", []),
        "confidence": result.get("confidence"),
        "insights": result.get("insights", []),
    }


@router.post("/{mrn}/create-claim-from-diagnosis")
async def create_claim_from_diagnosis(mrn: str):
    """Create a billing claim from the stored AI diagnosis for this patient."""
    db = get_db()
    patient = await db.patients.find_one({"mrn": mrn})
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")

    ai_dx = patient.get("ai_diagnosis")
    if not ai_dx:
        raise HTTPException(
            status_code=400,
            detail="No AI diagnosis found. Run analyze-symptoms first.",
        )

    # Build claim document from AI diagnosis data
    diagnoses = ai_dx.get("diagnoses", [])
    procedures = ai_dx.get("procedures", [])
    estimated_bill = ai_dx.get("estimated_bill", 0.0)
    triage = ai_dx.get("triage_level", "routine")

    # Map AI triage → place of service + claim type
    place_map = {"emergency": "23", "urgent": "23", "routine": "11"}
    place_of_service = place_map.get(triage, "11")

    claim_number = f"CLM-{uuid.uuid4().hex[:10].upper()}"
    now = datetime.utcnow()

    ins = patient.get("insurance", [{}])
    primary_ins = ins[0] if ins else {}

    claim_doc = {
        "claim_number": claim_number,
        "patient_id": mrn,
        "patient_name": f"{patient.get('first_name', '')} {patient.get('last_name', '')}".strip(),
        "facility": patient.get("facility", ""),
        "rendering_provider": patient.get("primary_provider", ""),
        "payer_name": primary_ins.get("payer_name", "Unknown"),
        "payer_id": primary_ins.get("payer_id", "UNKN"),
        "insurance_type": primary_ins.get("insurance_type", "primary"),
        "member_id": primary_ins.get("member_id", ""),
        "place_of_service": place_of_service,
        "status": "draft",
        "claim_type": "professional",
        "diagnosis_codes": [
            {"code": d["code"], "description": d["description"]}
            for d in diagnoses
        ],
        "procedure_codes": [
            {
                "code": p["code"],
                "description": p["description"],
                "charge": p["charge"],
                "units": 1,
            }
            for p in procedures
        ],
        "total_billed": estimated_bill,
        "total_allowed": round(estimated_bill * random.uniform(0.70, 0.90), 2),
        "total_paid": 0.0,
        "patient_responsibility": 0.0,
        "ai_risk_score": 0.0,
        "ai_denial_risk": "low",
        "prior_auth_required": ai_dx.get("prior_auth_risk", False),
        "prior_auth_number": None,
        "source": "ai_symptom_analysis",
        "triage_level": triage,
        "service_date": now.strftime("%Y-%m-%d"),
        "submitted_date": None,
        "notes": f"Auto-generated from AI symptom analysis. Confidence: {ai_dx.get('confidence', 0)}",
        "created_at": now,
        "updated_at": now,
    }

    await db.claims.insert_one(claim_doc)

    return {
        "claim_number": claim_number,
        "status": "draft",
        "total_billed": estimated_bill,
        "diagnosis_count": len(diagnoses),
        "procedure_count": len(procedures),
        "message": f"Claim {claim_number} created from AI diagnosis",
    }
