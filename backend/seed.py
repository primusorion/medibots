"""
Seed script to populate MediFlow RCM with realistic demo data.
Run: python seed.py
"""
import asyncio
import os
import random
import uuid
from datetime import datetime, timedelta
from motor.motor_asyncio import AsyncIOMotorClient
from faker import Faker
import sys, os
# ensure backend/ is on sys.path so "from app.constants import ..." resolves
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from app.constants import PAYERS, PROVIDERS, FACILITIES, DIAGNOSES, PROCEDURES

fake = Faker()

MONGO_URL = os.getenv("MONGODB_URL", "mongodb://localhost:27017")
DB_NAME = os.getenv("MONGODB_DB", "mediflow_rcm")
DENIAL_REASONS = ["coding_error", "prior_auth_required", "medical_necessity", "eligibility_issue", "timely_filing", None, None, None, None, None]
STATUSES = ["submitted", "pending", "in_process", "approved", "paid", "denied", "appealed"]
WEIGHTS = [0.15, 0.10, 0.20, 0.15, 0.25, 0.12, 0.03]


def random_date(days_back=365):
    return datetime.utcnow() - timedelta(days=random.randint(0, days_back))


async def seed():
    client = AsyncIOMotorClient(MONGO_URL)
    db = client[DB_NAME]

    print("🌱 Seeding MediFlow RCM database...")

    # Clear existing data
    for col in ["patients", "claims", "payments", "rpa_tasks"]:
        await db[col].delete_many({})
    print("✓ Cleared existing data")

    # ── Patients ───────────────────────────────────────────────────────────────
    patients = []
    for _ in range(200):
        payer = random.choice(PAYERS)
        patient = {
            "mrn": f"MRN-{uuid.uuid4().hex[:8].upper()}",
            "first_name": fake.first_name(),
            "last_name": fake.last_name(),
            "date_of_birth": fake.date_of_birth(minimum_age=18, maximum_age=90).strftime("%Y-%m-%d"),
            "gender": random.choice(["Male", "Female", "Non-binary"]),
            "ssn_last4": str(random.randint(1000, 9999)),
            "email": fake.email(),
            "phone": fake.phone_number(),
            "address": {
                "street": fake.street_address(),
                "city": fake.city(),
                "state": fake.state_abbr(),
                "zip_code": fake.zipcode(),
                "country": "US",
            },
            "insurance": [{
                "payer_name": payer["name"],
                "payer_id": payer["id"],
                "plan_name": f"{payer['name']} PPO Gold",
                "group_number": f"GRP{random.randint(10000, 99999)}",
                "member_id": f"MBR{random.randint(1000000, 9999999)}",
                "insurance_type": "primary",
                "copay": random.choice([20, 30, 40, 50]),
                "deductible": random.choice([500, 1000, 1500, 2000, 3000]),
                "deductible_met": random.uniform(0, 1500),
                "out_of_pocket_max": random.choice([3000, 5000, 7000, 8700]),
                "out_of_pocket_met": random.uniform(0, 3000),
                "effective_date": "2024-01-01",
                "verified": random.random() > 0.2,
                "verified_at": datetime.utcnow().isoformat() if random.random() > 0.3 else None,
            }],
            "primary_provider": random.choice(PROVIDERS),
            "facility": random.choice(FACILITIES),
            "registration_date": random_date(400).isoformat(),
            "is_active": True,
            "created_at": random_date(400),
            "updated_at": datetime.utcnow(),
        }
        patients.append(patient)

    await db.patients.insert_many(patients)
    print(f"✓ Inserted {len(patients)} patients")

    # ── Claims ─────────────────────────────────────────────────────────────────
    claims = []
    for i in range(500):
        patient = random.choice(patients)
        payer = next((p for p in PAYERS if p["id"] == patient["insurance"][0]["payer_id"]), PAYERS[0])
        procedure = random.choice(PROCEDURES)
        diagnosis = random.choice(DIAGNOSES)
        status = random.choices(STATUSES, weights=WEIGHTS, k=1)[0]
        denial = random.choice(DENIAL_REASONS) if status == "denied" else None
        billed = procedure["charge"] * random.randint(1, 3)
        paid = billed * random.uniform(0.65, 0.88) if status == "paid" else 0
        service_date = random_date(180)
        created_at = service_date + timedelta(days=random.randint(1, 5))

        claim = {
            "claim_number": f"CLM-{uuid.uuid4().hex[:10].upper()}",
            "patient_id": patient["mrn"],
            "encounter_id": f"ENC-{uuid.uuid4().hex[:8].upper()}",
            "facility": random.choice(FACILITIES),
            "billing_provider": random.choice(PROVIDERS),
            "rendering_provider": random.choice(PROVIDERS),
            "payer_id": payer["id"],
            "payer_name": payer["name"],
            "insurance_member_id": patient["insurance"][0]["member_id"],
            "service_date": service_date.strftime("%Y-%m-%d"),
            "diagnosis_codes": [{"code": diagnosis["code"], "description": diagnosis["description"], "type": "principal"}],
            "procedure_codes": [{
                "line_number": 1,
                "procedure": {
                    "code": procedure["code"],
                    "description": procedure["desc"],
                    "quantity": 1,
                    "unit_charge": procedure["charge"],
                    "modifiers": [],
                    "service_date": service_date.strftime("%Y-%m-%d"),
                    "rendering_provider": random.choice(PROVIDERS),
                    "place_of_service": "11",
                },
                "diagnosis_pointers": ["1"],
                "billed_amount": procedure["charge"],
                "allowed_amount": procedure["charge"] * 0.82 if status in ["paid", "approved"] else None,
                "paid_amount": procedure["charge"] * 0.72 if status == "paid" else None,
                "status": status,
            }],
            "total_billed": round(billed, 2),
            "total_allowed": round(billed * 0.82, 2) if status in ["paid", "approved"] else 0,
            "total_paid": round(paid, 2),
            "patient_balance": round(billed * 0.15, 2) if status == "paid" else 0,
            "insurance_balance": round(billed * 0.85, 2) if status == "submitted" else 0,
            "status": status,
            "denial_reason": denial,
            "denial_date": (service_date + timedelta(days=30)).isoformat() if denial else None,
            "denial_codes": ["CO-4", "CO-97"] if denial else [],
            "appeal_deadline": (service_date + timedelta(days=90)).strftime("%Y-%m-%d") if denial else None,
            "appeal_submitted": random.random() > 0.7 if denial else False,
            "days_in_ar": random.randint(0, 120) if status not in ["paid", "void"] else 0,
            "submitted_at": (created_at + timedelta(days=random.randint(1, 3))).isoformat() if status != "draft" else None,
            "ai_analysis": {
                "denial_probability": round(random.uniform(0.05, 0.45), 3),
                "denial_risk_factors": random.sample(["missing_prior_auth", "out_of_network", "high_value"], k=random.randint(0, 2)),
                "coding_confidence": round(random.uniform(0.75, 0.98), 3),
                "estimated_reimbursement": round(billed * random.uniform(0.65, 0.85), 2),
                "prior_auth_required": random.random() > 0.75,
                "eligibility_verified": random.random() > 0.15,
            },
            "notes": [],
            "created_at": created_at,
            "updated_at": datetime.utcnow(),
            "created_by": "system",
        }
        claims.append(claim)

    await db.claims.insert_many(claims)
    print(f"✓ Inserted {len(claims)} claims")

    # ── Payments ───────────────────────────────────────────────────────────────
    paid_claims = [c for c in claims if c["status"] == "paid"]
    payments = []
    for claim in paid_claims:
        payment = {
            "payment_id": f"PMT-{uuid.uuid4().hex[:8].upper()}",
            "claim_id": claim["claim_number"],
            "patient_id": claim["patient_id"],
            "payer_id": claim["payer_id"],
            "payment_type": random.choice(["electronic_funds_transfer", "check", "electronic_remittance_advice"]),
            "payment_date": datetime.utcnow() - timedelta(days=random.randint(1, 60)),
            "check_number": f"CHK{random.randint(100000, 999999)}",
            "payment_amount": claim["total_paid"],
            "applied_amount": claim["total_paid"],
            "unapplied_amount": 0.0,
            "adjustment_codes": [{
                "group_code": "CO",
                "reason_code": "45",
                "amount": round(claim["total_billed"] - claim["total_paid"], 2),
                "description": "Charges exceed fee schedule/maximum allowable",
            }],
            "status": "posted",
            "posted_at": datetime.utcnow(),
            "posted_by": "rpa_bot",
            "created_at": datetime.utcnow(),
        }
        payments.append(payment)

    if payments:
        await db.payments.insert_many(payments)
    print(f"✓ Inserted {len(payments)} payments")

    # ── RPA Tasks ──────────────────────────────────────────────────────────────
    task_types = ["eligibility_check", "claim_submission", "payment_posting", "prior_auth_request", "ar_follow_up", "denial_appeal"]
    task_statuses = ["completed", "completed", "completed", "failed", "queued", "running"]
    rpa_tasks = []
    for _ in range(150):
        task_type = random.choice(task_types)
        status = random.choice(task_statuses)
        created = random_date(30)
        duration = random.uniform(0.5, 8.0) if status == "completed" else None
        rpa_tasks.append({
            "task_id": f"RPA-{uuid.uuid4().hex[:8].upper()}",
            "task_type": task_type,
            "priority": random.choice(["critical", "high", "normal", "low"]),
            "entity_id": random.choice(claims)["claim_number"],
            "entity_type": "claim",
            "status": status,
            "payload": {"claim_id": "CLM-DEMO"},
            "result": {"success": True} if status == "completed" else None,
            "error_message": "Connection timeout to payer portal" if status == "failed" else None,
            "retry_count": random.randint(0, 2) if status == "failed" else 0,
            "max_retries": 3,
            "duration_seconds": round(duration, 2) if duration else None,
            "started_at": created.isoformat() if status != "queued" else None,
            "completed_at": (created + timedelta(seconds=duration)).isoformat() if duration else None,
            "created_at": created,
            "created_by": "system",
        })

    await db.rpa_tasks.insert_many(rpa_tasks)
    print(f"✓ Inserted {len(rpa_tasks)} RPA tasks")

    print("\n" + "=" * 50)
    print("✅ Database seeded successfully!")
    print(f"   Patients: {len(patients)}")
    print(f"   Claims:   {len(claims)}")
    print(f"   Payments: {len(payments)}")
    print(f"   RPA Tasks:{len(rpa_tasks)}")
    print("=" * 50)

    client.close()


if __name__ == "__main__":
    asyncio.run(seed())
