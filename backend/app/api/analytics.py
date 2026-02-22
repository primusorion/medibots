"""Analytics API endpoints."""
from fastapi import APIRouter, Depends
from app.services.analytics_service import AnalyticsService
from app.database import get_db

router = APIRouter(prefix="/analytics", tags=["Analytics"])


@router.get("/dashboard")
async def get_dashboard():
    """Get main dashboard KPIs."""
    return await AnalyticsService.get_dashboard_kpis()


@router.get("/revenue-trend")
async def get_revenue_trend(days: int = 30):
    """Get daily revenue trend for N days."""
    return await AnalyticsService.get_revenue_trend(days)


@router.get("/payer-performance")
async def get_payer_performance():
    """Get performance metrics by payer."""
    return await AnalyticsService.get_payer_performance()


@router.get("/denial-analysis")
async def get_denial_analysis():
    """Get denial breakdown and root cause analysis."""
    return await AnalyticsService.get_denial_analysis()


@router.get("/ar-aging")
async def get_ar_aging():
    """Get accounts receivable aging buckets."""
    return await AnalyticsService.get_ar_aging()


@router.get("/agent-insights")
async def get_agent_insights():
    """Real AI agent results aggregated from claim records."""
    from datetime import datetime
    db = get_db()

    # High-risk claims (denial_probability > 0.5, not already denied/paid)
    high_risk_cursor = db.claims.find(
        {"ai_analysis.denial_probability": {"$gt": 0.5}},
        {"claim_number": 1, "patient_id": 1, "payer_name": 1, "total_billed": 1,
         "status": 1, "ai_analysis": 1, "denial_risk_score": 1, "service_date": 1,
         "prior_auth_required": 1, "created_at": 1}
    ).sort("ai_analysis.denial_probability", -1).limit(15)
    high_risk = await high_risk_cursor.to_list(15)

    # Risk distribution — single aggregation instead of 4 separate count queries
    dist_pipe = await db.claims.aggregate([
        {"$match": {"ai_analysis.denial_probability": {"$gt": 0}}},
        {"$group": {
            "_id": {"$switch": {"branches": [
                {"case": {"$lte": ["$ai_analysis.denial_probability", 0.25]}, "then": "low"},
                {"case": {"$lte": ["$ai_analysis.denial_probability", 0.50]}, "then": "med"},
                {"case": {"$lte": ["$ai_analysis.denial_probability", 0.75]}, "then": "high"},
            ], "default": "crit"}},
            "count": {"$sum": 1},
        }},
    ]).to_list(4)
    dist_map = {r["_id"]: r["count"] for r in dist_pipe}
    low, med, high, crit = dist_map.get("low", 0), dist_map.get("med", 0), dist_map.get("high", 0), dist_map.get("crit", 0)
    total_scored = low + med + high + crit

    # Average coding confidence
    coding_pipe = await db.claims.aggregate([
        {"$match": {"ai_analysis.coding_confidence": {"$gt": 0}}},
        {"$group": {"_id": None,
                    "avg": {"$avg": "$ai_analysis.coding_confidence"},
                    "count": {"$sum": 1}}},
    ]).to_list(1)
    coding_stats = coding_pipe[0] if coding_pipe else {"avg": 0, "count": 0}

    # Prior auth stats
    prior_required  = await db.claims.count_documents({"ai_analysis.prior_auth_required": True})
    prior_total     = await db.claims.count_documents({"ai_analysis.denial_probability": {"$exists": True}})

    # Eligibility verified
    elig_verified   = await db.claims.count_documents({"ai_analysis.eligibility_verified": True})

    # Top denial risk factors across all claims
    rf_pipe = await db.claims.aggregate([
        {"$match": {"ai_analysis.denial_risk_factors": {"$exists": True, "$ne": []}}},
        {"$unwind": "$ai_analysis.denial_risk_factors"},
        {"$group": {"_id": "$ai_analysis.denial_risk_factors", "count": {"$sum": 1}}},
        {"$sort": {"count": -1}},
        {"$limit": 8},
    ]).to_list(8)

    return {
        "high_risk_claims": [
            {
                "claim_number": c["claim_number"],
                "patient_id": c.get("patient_id", "—"),
                "payer_name": c.get("payer_name", "—"),
                "total_billed": c.get("total_billed", 0),
                "status": c.get("status", "unknown"),
                "denial_probability": round(c.get("ai_analysis", {}).get("denial_probability", 0), 3),
                "coding_confidence": round(c.get("ai_analysis", {}).get("coding_confidence", 0), 3),
                "prior_auth_required": c.get("ai_analysis", {}).get("prior_auth_required", False),
                "eligibility_verified": c.get("ai_analysis", {}).get("eligibility_verified", False),
                "service_date": c.get("service_date", ""),
            }
            for c in high_risk
        ],
        "risk_distribution": [
            {"label": "Low (0–25%)",    "count": low,  "color": "#22c55e"},
            {"label": "Medium (26–50%)", "count": med,  "color": "#f59e0b"},
            {"label": "High (51–75%)",  "count": high, "color": "#f97316"},
            {"label": "Critical (76%+)","count": crit, "color": "#ef4444"},
        ],
        "total_scored": total_scored,
        "coding": {
            "avg_confidence": round(coding_stats.get("avg", 0) * 100, 1),
            "claims_coded": coding_stats.get("count", 0),
        },
        "prior_auth": {
            "required": prior_required,
            "total": prior_total,
            "pass_rate": round((prior_total - prior_required) / max(prior_total, 1) * 100, 1),
        },
        "eligibility": {
            "verified": elig_verified,
            "total": prior_total,
            "rate": round(elig_verified / max(prior_total, 1) * 100, 1),
        },
        "top_risk_factors": [{"factor": r["_id"], "count": r["count"]} for r in rf_pipe],
    }
