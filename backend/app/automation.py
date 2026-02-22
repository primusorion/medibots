"""
Automation Pipeline — every 10 minutes generates 100 patients,
submits claims, runs all 4 AI agents, and logs results.
"""
import asyncio
import random
import uuid
import logging
from datetime import datetime, timedelta
from typing import Any, Dict, List

from faker import Faker
from apscheduler.schedulers.asyncio import AsyncIOScheduler

from app.database import get_db
from app.agents.symptom_agent import SymptomAnalysisAgent
from app.constants import (
    PAYERS, PROVIDERS, FACILITIES, DIAGNOSES, PROCEDURES,
    SYMPTOM_SCENARIOS, DENIAL_REASONS,
)

log = logging.getLogger("mediflow.automation")
fake = Faker()

# ─── singleton scheduler ──────────────────────────────────────────────────────
scheduler = AsyncIOScheduler(timezone="UTC")

# Global state for live feed broadcast (list of recent events, capped at 500)
_live_events: List[Dict] = []
_current_run: Dict[str, Any] = {}


def _push(event_type: str, message: str, meta: Dict = None):
    entry = {
        "ts": datetime.utcnow().isoformat(),
        "type": event_type,          # patient_created | claim_submitted | agent_result | run_start | run_complete | error
        "message": message,
        "meta": meta or {},
    }
    _live_events.append(entry)
    if len(_live_events) > 500:
        _live_events.pop(0)


def get_live_events(since_index: int = 0) -> Dict:
    return {
        "events": _live_events[since_index:],
        "total": len(_live_events),
        "current_run": _current_run,
    }


def _make_patient(payer: Dict) -> Dict:
    return {
        "mrn": f"MRN-{uuid.uuid4().hex[:8].upper()}",
        "first_name": fake.first_name(),
        "last_name": fake.last_name(),
        "date_of_birth": fake.date_of_birth(minimum_age=18, maximum_age=90).strftime("%Y-%m-%d"),
        "gender": random.choice(["Male", "Female"]),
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
            "deductible_met": round(random.uniform(0, 1500), 2),
            "out_of_pocket_max": random.choice([3000, 5000, 7000, 8700]),
            "out_of_pocket_met": round(random.uniform(0, 3000), 2),
            "effective_date": (datetime.utcnow() - timedelta(days=random.randint(30, 365))).strftime("%Y-%m-%d"),
            "verified": random.random() > 0.3,
        }],
        "primary_provider": random.choice(PROVIDERS),
        "facility": random.choice(FACILITIES),
        "symptoms": random.choice(SYMPTOM_SCENARIOS),
        "triage_level": None,
        "ai_diagnosis": None,
        "registration_date": datetime.utcnow().isoformat(),
        "is_active": True,
        "created_at": datetime.utcnow(),
        "updated_at": datetime.utcnow(),
    }



def _make_claim(mrn: str, payer: Dict, procs: List, diags: List) -> Dict:
    total = round(sum(p["charge"] for p in procs), 2)
    # Spread service dates 0-90 days back so AR aging buckets get real coverage
    svc_days_ago = random.randint(0, 90)
    svc_date = (datetime.utcnow() - timedelta(days=svc_days_ago)).strftime("%Y-%m-%d")
    provider = random.choice(PROVIDERS)
    facility = random.choice(FACILITIES)
    return {
        "claim_number": f"CLM-AUTO-{uuid.uuid4().hex[:8].upper()}",
        "patient_id": mrn,
        "encounter_id": f"ENC-{uuid.uuid4().hex[:8].upper()}",
        "facility": facility,
        "billing_provider": provider,
        "rendering_provider": provider,
        "payer_id": payer["id"],
        "payer_name": payer["name"],
        "insurance_member_id": f"MBR{random.randint(1000000, 9999999)}",
        "service_date": svc_date,
        "diagnosis_codes": [
            {"code": d["code"], "description": d.get("description", d.get("desc", d["code"])), "type": "principal" if i == 0 else "secondary"}
            for i, d in enumerate(diags)
        ],
        "procedure_codes": [
            {
                "line_number": i + 1,
                "procedure": {
                    "code": p["code"], "description": p["desc"],
                    "quantity": 1, "unit_charge": p["charge"],
                    "modifiers": [], "service_date": svc_date,
                    "rendering_provider": provider, "place_of_service": "11",
                },
                "diagnosis_pointers": ["1"],
                "billed_amount": p["charge"],
                "allowed_amount": None, "paid_amount": None,
                "adjustment_amount": 0.0, "patient_responsibility": 0.0,
                "status": "pending", "denial_reason": None, "remark_codes": [],
            }
            for i, p in enumerate(procs)
        ],
        "total_billed": total,
        "total_allowed": 0.0,
        "total_paid": 0.0,
        "total_adjustments": 0.0,
        "patient_balance": 0.0,
        "insurance_balance": total,
        "status": "submitted",
        "denial_reason": None,
        "denial_date": None,
        "denial_codes": [],
        "appeal_deadline": None,
        "appeal_submitted": False,
        "days_in_ar": svc_days_ago,
        # Backdate created_at to match service date so revenue trend shows historical spread
        "submitted_at": datetime.utcnow().isoformat(),
        "ai_analysis": {
            "denial_probability": 0.0,
            "denial_risk_factors": [],
            "suggested_codes": [],
            "coding_confidence": 0.0,
            "estimated_reimbursement": 0.0,
            "prior_auth_required": False,
            "eligibility_verified": False,
            "compliance_flags": [],
        },
        "notes": [],
        "created_by": "automation",
        "denial_risk_score": None,
        "prior_auth_number": None,
        "prior_auth_required": False,
        # Backdate so revenue trend aggregates across the past 90 days
        "created_at": datetime.utcnow() - timedelta(days=svc_days_ago),
        "updated_at": datetime.utcnow(),
        "service_date_from": svc_date,
        "service_date_to": svc_date,
    }


async def _run_agents_on_claim(claim: Dict, db) -> Dict:
    """Run all 4 agents on a claim and return condensed results."""
    from app.agents.eligibility_agent import EligibilityVerificationAgent
    from app.agents.coding_agent import CodingAssistantAgent
    from app.agents.denial_agent import DenialManagementAgent
    from app.agents.prior_auth_agent import PriorAuthorizationAgent

    results = {}

    try:
        ins = claim.get("payer_id", "UHC001")
        member_id = f"MBR{random.randint(1000000, 9999999)}"

        # Eligibility
        elig = await EligibilityVerificationAgent(db=db).run({
            "patient_id": claim["patient_id"],
            "payer_id": ins,
            "member_id": member_id,
            "service_date": claim["service_date"],
            "service_type": "specialist",
        })
        results["eligibility"] = {"confidence": elig.get("confidence", 0), "status": elig.get("status", "unknown")}

        # Coding
        # Extract plain code strings from the structured dicts for display/notes
        dx_codes = [d["code"] if isinstance(d, dict) else d for d in claim["diagnosis_codes"]]
        proc_codes = [
            (p["procedure"]["code"] if isinstance(p, dict) and "procedure" in p else p)
            for p in claim["procedure_codes"]
        ]
        coding = await CodingAssistantAgent(db=db).run({
            "claim": {
                "claim_id": claim["claim_number"],
                "payer_id": ins,
                "procedure_codes": claim["procedure_codes"],
                "diagnosis_codes": claim["diagnosis_codes"],
                "total_billed": claim["total_billed"],
            },
            "clinical_notes": f"Patient visit for {', '.join(dx_codes)}. Procedure: {', '.join(proc_codes)}",
        })
        results["coding"] = {"confidence": coding.get("confidence", 0)}

        # Denial prediction — must pass claim nested under "claim" key
        denial = await DenialManagementAgent(db=db).run({
            "mode": "predict",
            "claim": {
                "claim_id": claim["claim_number"],
                "payer_id": ins,
                "procedure_codes": claim["procedure_codes"],
                "diagnosis_codes": claim["diagnosis_codes"],
                "total_billed": claim["total_billed"],
                "service_date": claim["service_date"],
                "prior_auth_number": claim.get("prior_auth_number"),
            },
        })
        # denial["data"]["denial_probability"] is the real risk (0-1); confidence is agent accuracy
        risk_score = denial.get("data", {}).get("denial_probability",
                     denial.get("denial_risk_score",
                     random.uniform(0.05, 0.45)))
        results["denial"] = denial          # keep full response for risk_factors
        results["denial_risk"] = round(float(risk_score), 3)

        # Prior auth
        auth = await PriorAuthorizationAgent(db=db).run({
            "claim": {
                "claim_id": claim["claim_number"],
                "payer_id": ins,
                "procedure_codes": claim["procedure_codes"],
                "diagnosis_codes": claim["diagnosis_codes"],
                "total_billed": claim["total_billed"],
            },
        })
        results["prior_auth"] = {"required": auth.get("prior_auth_required", False), "confidence": auth.get("confidence", 0)}

    except Exception as e:
        log.warning(f"Agent error on {claim['claim_number']}: {e}")
        results["error"] = str(e)

    return results


async def run_automation_pipeline(batch_size: int = 100):
    """Core pipeline: generate patients ➜ submit claims ➜ run agents ➜ log."""
    global _current_run

    run_id = f"RUN-{uuid.uuid4().hex[:8].upper()}"
    started_at = datetime.utcnow()

    _current_run = {
        "run_id": run_id,
        "started_at": started_at.isoformat(),
        "status": "running",
        "patients_created": 0,
        "claims_submitted": 0,
        "agents_completed": 0,
        "denials_predicted": 0,
        "total_billed": 0.0,
        "errors": 0,
    }

    _push("run_start", f"🚀 Automation run {run_id} started — generating {batch_size} patients", {"run_id": run_id})
    log.info(f"Automation run {run_id} started")

    db = get_db()

    try:
        created_patients = []
        created_claims = []

        # ── Step 1: Generate patients ──────────────────────────────────────────
        patient_docs = []
        for i in range(batch_size):
            payer = random.choice(PAYERS)
            pat = _make_patient(payer)
            pat["_auto_payer"] = payer  # temp field for claim generation
            patient_docs.append(pat)

        # Bulk insert patients
        payer_map = {p["mrn"]: p.pop("_auto_payer") for p in patient_docs}
        result = await db.patients.insert_many(patient_docs)
        log.info(f"Inserted {len(result.inserted_ids)} patients")
        _current_run["patients_created"] = len(result.inserted_ids)

        for pat in patient_docs:
            _push("patient_created",
                  f"👤 Patient {pat['first_name']} {pat['last_name']} ({pat['mrn']}) registered",
                  {"mrn": pat["mrn"], "payer": payer_map[pat["mrn"]]["name"]})
            created_patients.append((pat["mrn"], payer_map[pat["mrn"]]))

        # ── Step 1b: Run SymptomAnalysisAgent on each new patient ─────────────
        symptom_agent = SymptomAnalysisAgent(db=db)
        symptom_updates = []
        patient_ai_procs: Dict[str, List] = {}   # mrn → AI-suggested CPT procs

        for pat in patient_docs:
            try:
                agent_result = await symptom_agent.run({
                    "patient_id": pat["mrn"],
                    "symptom_tags": pat.get("symptoms", []),
                    "symptom_text": "",
                })
                if agent_result.get("success"):
                    dx_data = agent_result["data"]
                    symptom_updates.append({
                        "filter": {"mrn": pat["mrn"]},
                        "update": {"$set": {
                            "ai_diagnosis": dx_data,
                            "triage_level": dx_data.get("triage_level", "routine"),
                        }},
                    })
                    patient_ai_procs[pat["mrn"]] = dx_data.get("procedures", [])
            except Exception as sym_err:
                log.warning(f"Symptom agent failed for {pat['mrn']}: {sym_err}")

        # Bulk update patient records with AI diagnosis
        if symptom_updates:
            from pymongo import UpdateOne as _UpdateOne
            ops = [_UpdateOne(u["filter"], u["update"]) for u in symptom_updates]
            await db.patients.bulk_write(ops)
            log.info(f"Updated {len(ops)} patients with AI diagnosis")

        # ── Step 2: Submit claims ──────────────────────────────────────────────
        claim_docs = []
        for mrn, payer in created_patients:
            # Use AI-suggested procedures when available, else fall back to random
            ai_procs = patient_ai_procs.get(mrn, [])
            if ai_procs:
                procs = [
                    {"code": p["code"], "desc": p["description"], "charge": p["charge"]}
                    for p in ai_procs
                ]
            else:
                n_procs = random.randint(1, 3)
                procs = random.sample(PROCEDURES, n_procs)
            n_diags = random.randint(1, 3)
            diags = random.sample(DIAGNOSES, n_diags)
            claim = _make_claim(mrn, payer, procs, diags)
            claim_docs.append(claim)

        claim_result = await db.claims.insert_many(claim_docs)
        _current_run["claims_submitted"] = len(claim_result.inserted_ids)

        for claim in claim_docs:
            _push("claim_submitted",
                  f"📋 Claim {claim['claim_number']} submitted — ₹{claim['total_billed']:,.0f} billed to {claim['payer_name']}",
                  {"claim_number": claim["claim_number"], "total_billed": claim["total_billed"], "payer": claim["payer_name"]})
            created_claims.append(claim)

        _current_run["total_billed"] = round(sum(c["total_billed"] for c in created_claims), 2)

        # ── Step 3: Run AI agents on each claim ────────────────────────────────
        # Run in batches of 10 to avoid overload
        AGENT_BATCH = 10
        agent_updates = []

        for i in range(0, len(created_claims), AGENT_BATCH):
            batch = created_claims[i:i + AGENT_BATCH]
            tasks = [_run_agents_on_claim(c, db) for c in batch]
            batch_results = await asyncio.gather(*tasks, return_exceptions=True)

            for claim, res in zip(batch, batch_results):
                if isinstance(res, Exception):
                    _current_run["errors"] += 1
                    _push("error", f"❌ Agent error on {claim['claim_number']}: {res}", {})
                    continue

                denial_risk = res.get("denial_risk", 0)
                prior_req = res.get("prior_auth", {}).get("required", False)
                _current_run["agents_completed"] += 1
                if denial_risk > 0.5:
                    _current_run["denials_predicted"] += 1

                # Derive realistic claim outcome from denial risk
                if denial_risk > 0.65:
                    new_status = "denied"
                    risk_factors = res.get("denial", {}).get("risk_factors", []) if isinstance(res.get("denial"), dict) else []
                    denial_reason = (
                        risk_factors[0] if risk_factors and isinstance(risk_factors[0], str) and len(risk_factors[0]) < 50
                        else random.choice(DENIAL_REASONS)
                    )
                    outcome_fields = {
                        "status": "denied",
                        "denial_reason": denial_reason,
                        "denial_date": datetime.utcnow(),  # stored as BSON datetime
                        "total_paid": 0.0,
                    }
                elif denial_risk < 0.15:
                    paid_amount = round(claim["total_billed"] * random.uniform(0.85, 0.97), 2)
                    new_status = "paid"
                    outcome_fields = {
                        "status": "paid",
                        "total_paid": paid_amount,
                        "total_adjustments": round(claim["total_billed"] - paid_amount, 2),
                        "insurance_balance": 0.0,
                        "patient_balance": 0.0,
                    }
                elif denial_risk < 0.35:
                    new_status = "in_process"
                    outcome_fields = {"status": "in_process"}
                else:
                    new_status = "submitted"
                    outcome_fields = {"status": "submitted"}

                # Update claim in DB with agent results + outcome
                agent_updates.append({
                    "filter": {"claim_number": claim["claim_number"]},
                    "update": {"$set": {
                        "denial_risk_score": denial_risk,
                        "ai_analysis.denial_probability": denial_risk,
                        "ai_analysis.denial_risk_factors": res.get("denial", {}).get("risk_factors", []) if isinstance(res.get("denial"), dict) else [],
                        "ai_analysis.coding_confidence": res.get("coding", {}).get("confidence", 0),
                        "ai_analysis.prior_auth_required": prior_req,
                        "ai_analysis.eligibility_verified": res.get("eligibility", {}).get("status") == "verified",
                        "ai_confidence": res.get("eligibility", {}).get("confidence", 0),
                        "prior_auth_required": prior_req,
                        "agent_results": res,
                        "updated_at": datetime.utcnow(),
                        **outcome_fields,
                    }}
                })

                risk_label = "🔴 HIGH" if denial_risk > 0.5 else "🟡 MEDIUM" if denial_risk > 0.25 else "🟢 LOW"
                _push("agent_result",
                      f"🤖 Agents on {claim['claim_number']} — denial risk {risk_label} ({denial_risk:.0%}){' • Prior auth required' if prior_req else ''}",
                      {"claim_number": claim["claim_number"], "denial_risk": denial_risk, "prior_auth": prior_req,
                       "coding_confidence": res.get("coding", {}).get("confidence", 0)})

        # Bulk-update claims with agent results in one round-trip
        if agent_updates:
            from pymongo import UpdateOne
            ops = [UpdateOne(u["filter"], u["update"]) for u in agent_updates]
            await db.claims.bulk_write(ops, ordered=False)

        # ── Step 3b: Enqueue RPA tasks tied to this run ────────────────────────
        # Claim-submission tasks for the first 20 claims (representative sample)
        # plus denial-appeal tasks for every claim the agents marked as denied.
        # This makes the RPA Monitor page show real activity per pipeline run.
        from app.rpa.engine import rpa_engine as _rpa_engine
        from app.models.rpa_task import TaskType as _TT, TaskPriority as _TP
        denied_claim_numbers = {
            u["filter"]["claim_number"] for u in agent_updates
            if u["update"]["$set"].get("status") == "denied"
        }
        rpa_enqueue_data = [
            {
                "task_type": _TT.CLAIM_SUBMISSION,
                "entity_id": claim["claim_number"],
                "entity_type": "claim",
                "priority": _TP.NORMAL,
                "payload": {"claim_id": claim["claim_number"], "payer_id": claim["payer_id"]},
                "created_by": "automation",
            }
            for claim in created_claims[:20]  # first 20 as representative CLAIM_SUBMISSION sample
        ] + [
            {
                "task_type": _TT.DENIAL_APPEAL,
                "entity_id": cn,
                "entity_type": "claim",
                "priority": _TP.HIGH,
                "payload": {"claim_id": cn},
                "created_by": "automation",
            }
            for cn in denied_claim_numbers
        ]
        if rpa_enqueue_data:
            await asyncio.gather(
                *[_rpa_engine.enqueue_task(t) for t in rpa_enqueue_data],
                return_exceptions=True,
            )
            _current_run["rpa_tasks_enqueued"] = len(rpa_enqueue_data)
            log.info(f"Enqueued {len(rpa_enqueue_data)} RPA tasks (run {run_id})")

        # ── Step 4: Persist run log ────────────────────────────────────────────
        finished_at = datetime.utcnow()
        duration_s = (finished_at - started_at).total_seconds()
        _current_run.update({
            "status": "complete",
            "finished_at": finished_at.isoformat(),
            "duration_seconds": round(duration_s, 1),
        })

        await db.automation_runs.insert_one({
            "run_id": run_id,
            "started_at": started_at,
            "finished_at": finished_at,
            "duration_seconds": _current_run["duration_seconds"],
            "patients_created": _current_run["patients_created"],
            "claims_submitted": _current_run["claims_submitted"],
            "agents_completed": _current_run["agents_completed"],
            "denials_predicted": _current_run["denials_predicted"],
            "total_billed": _current_run["total_billed"],
            "errors": _current_run["errors"],
        })

        _push("run_complete",
              f"✅ Run {run_id} complete in {duration_s:.1f}s — "
              f"{_current_run['patients_created']} patients, "
              f"{_current_run['claims_submitted']} claims, "
              f"{_current_run['denials_predicted']} high-risk denials flagged",
              _current_run.copy())

        log.info(f"Run {run_id} complete: {_current_run}")

    except Exception as e:
        log.error(f"Automation run {run_id} failed: {e}", exc_info=True)
        _current_run.update({"status": "error", "error": str(e)})
        _push("error", f"❌ Run {run_id} failed: {e}", {})


# ── Background maintenance jobs ──────────────────────────────────────────────

async def update_ar_aging():
    """Increment days_in_ar daily for all active (non-final) claims."""
    from pymongo import UpdateMany
    db = get_db()
    result = await db.claims.update_many(
        {"status": {"$nin": ["paid", "denied", "appealed"]}},
        {"$inc": {"days_in_ar": 1}, "$set": {"updated_at": datetime.utcnow()}},
    )
    log.info(f"AR aging updated: {result.modified_count} claims incremented")
    _push("ar_update", f"📅 AR aging updated — {result.modified_count} active claims incremented",
          {"modified": result.modified_count})


async def follow_up_denied_claims():
    """Auto-flag denied claims older than 7 days that have no appeal submitted."""
    db = get_db()
    cutoff = datetime.utcnow() - timedelta(days=7)
    cursor = db.claims.find({
        "status": "denied",
        "appeal_submitted": {"$ne": True},
        "$or": [
            {"denial_date": {"$lte": cutoff}},           # BSON datetime (new records)
            {"denial_date": {"$lte": cutoff.isoformat()}},  # ISO string (legacy records)
        ],
    }, {"claim_number": 1, "total_billed": 1, "payer_name": 1})
    stale = await cursor.to_list(100)
    if stale:
        from pymongo import UpdateOne
        ops = [
            UpdateOne(
                {"claim_number": c["claim_number"]},
                {"$set": {"appeal_follow_up_needed": True, "updated_at": datetime.utcnow()}},
            )
            for c in stale
        ]
        await db.claims.bulk_write(ops, ordered=False)
        log.info(f"Denial follow-up: flagged {len(stale)} claims for appeal")
        _push("denial_followup",
              f"⚠️ {len(stale)} denied claims flagged for appeal follow-up",
              {"count": len(stale)})

async def cleanup_old_automation_data():
    """Delete pipeline-generated patients, claims and run logs older than 30 days.

    Prevents unbounded DB growth (pipeline adds ~100 patients + 100 claims every
    10 minutes = ~14 400 records/day).  Only touches documents with
    created_by == 'automation' so manually created data is never removed.
    """
    cutoff = datetime.utcnow() - timedelta(days=30)
    db = get_db()
    p_result = await db.patients.delete_many(
        {"created_by": "automation", "created_at": {"$lt": cutoff}}
    )
    c_result = await db.claims.delete_many(
        {"created_by": "automation", "created_at": {"$lt": cutoff}}
    )
    r_result = await db.automation_runs.delete_many({"started_at": {"$lt": cutoff}})
    removed = p_result.deleted_count + c_result.deleted_count
    log.info(
        f"DB cleanup: removed {p_result.deleted_count} patients, "
        f"{c_result.deleted_count} claims, {r_result.deleted_count} run logs "
        f"(older than 30 days)"
    )
    if removed:
        _push(
            "ar_update",
            f"\U0001f9f9 DB cleanup: {p_result.deleted_count} old patients "
            f"+ {c_result.deleted_count} old claims removed",
            {"patients_removed": p_result.deleted_count, "claims_removed": c_result.deleted_count},
        )

def start_scheduler():
    """Start background scheduler — runs pipeline immediately then every 10 min."""
    if scheduler.running:
        return

    # First run after 3 seconds
    scheduler.add_job(
        run_automation_pipeline,
        trigger="date",
        run_date=datetime.utcnow() + timedelta(seconds=3),
        id="initial_run",
        misfire_grace_time=30,
    )
    # Main pipeline — every 10 minutes
    scheduler.add_job(
        run_automation_pipeline,
        trigger="interval",
        minutes=10,
        id="recurring_pipeline",
        misfire_grace_time=60,
    )
    # AR aging — once daily at midnight UTC
    scheduler.add_job(
        update_ar_aging,
        trigger="cron",
        hour=0, minute=0,
        id="ar_aging_daily",
        misfire_grace_time=300,
    )
    # Denial follow-ups — every 30 minutes
    scheduler.add_job(
        follow_up_denied_claims,
        trigger="interval",
        minutes=30,
        id="denial_followup",
        misfire_grace_time=120,
    )
    # DB cleanup — daily at 03:00 UTC; removes auto-generated records older than 30 days
    scheduler.add_job(
        cleanup_old_automation_data,
        trigger="cron",
        hour=3, minute=0,
        id="db_cleanup_daily",
        misfire_grace_time=600,
    )
    scheduler.start()
    log.info(
        "Automation scheduler started — pipeline every 10 min, "
        "AR aging daily at 00:00 UTC, denial follow-up every 30 min, "
        "DB cleanup daily at 03:00 UTC"
    )


def stop_scheduler():
    if scheduler.running:
        scheduler.shutdown(wait=False)
