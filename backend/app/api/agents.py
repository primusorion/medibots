"""AI Agents API - direct agent invocation endpoints."""
import asyncio
from fastapi import APIRouter, HTTPException
from typing import Any, Dict
from app.database import get_db
from app.agents.eligibility_agent import EligibilityVerificationAgent
from app.agents.coding_agent import CodingAssistantAgent
from app.agents.denial_agent import DenialManagementAgent
from app.agents.prior_auth_agent import PriorAuthorizationAgent

router = APIRouter(prefix="/agents", tags=["AI Agents"])


@router.post("/eligibility/verify")
async def verify_eligibility(payload: Dict[str, Any]):
    """Run the Eligibility Verification AI Agent."""
    db = get_db()
    agent = EligibilityVerificationAgent(db=db)
    result = await agent.run(payload)
    return result


@router.post("/coding/analyze")
async def analyze_coding(payload: Dict[str, Any]):
    """Run the AI Medical Coding Assistant Agent."""
    db = get_db()
    agent = CodingAssistantAgent(db=db)
    result = await agent.run(payload)
    return result


@router.post("/denial/predict")
async def predict_denial(payload: Dict[str, Any]):
    """Run the Denial Prediction AI Agent (pre-submission)."""
    db = get_db()
    agent = DenialManagementAgent(db=db)
    payload["mode"] = "predict"
    result = await agent.run(payload)
    return result


@router.post("/denial/appeal")
async def generate_appeal(payload: Dict[str, Any]):
    """Run the Denial Appeal AI Agent (post-denial)."""
    db = get_db()
    agent = DenialManagementAgent(db=db)
    payload["mode"] = "appeal"
    result = await agent.run(payload)
    return result


@router.post("/prior-auth/process")
async def process_prior_auth(payload: Dict[str, Any]):
    """Run the Prior Authorization AI Agent."""
    db = get_db()
    agent = PriorAuthorizationAgent(db=db)
    result = await agent.run(payload)
    return result


@router.post("/run-all")
async def run_all_agents(payload: Dict[str, Any]):
    """Run all agents sequentially for a complete claim analysis."""
    db = get_db()
    results = {}

    # Run all 4 agents concurrently for maximum throughput
    elig_agent = EligibilityVerificationAgent(db=db)
    coding_agent = CodingAssistantAgent(db=db)
    denial_agent = DenialManagementAgent(db=db)
    prior_auth = PriorAuthorizationAgent(db=db)
    payload_predict = {**payload, "mode": "predict"}

    (
        results["eligibility"],
        results["coding"],
        results["denial_prediction"],
        results["prior_auth"],
    ) = await asyncio.gather(
        elig_agent.run(payload),
        coding_agent.run(payload),
        denial_agent.run(payload_predict),
        prior_auth.run(payload),
    )

    # Aggregate insights
    all_insights = []
    for agent_name, result in results.items():
        for insight in result.get("insights", []):
            all_insights.append({"agent": agent_name, "insight": insight})

    overall_risk = sum([
        1 - results["eligibility"].get("confidence", 0.9),
        results["denial_prediction"].get("data", {}).get("denial_probability", 0.1),
    ]) / 2

    return {
        "agent_results": results,
        "all_insights": all_insights,
        "overall_risk_score": round(overall_risk, 3),
        "recommendation": "hold_for_review" if overall_risk > 0.4 else "clear_for_submission",
    }
