"""Analytics service for RCM KPIs and reporting."""
from datetime import datetime, timedelta
from typing import Any, Dict, List

from app.database import get_db


class AnalyticsService:

    @staticmethod
    async def get_dashboard_kpis() -> Dict[str, Any]:
        db = get_db()

        # ── 2 aggregations instead of 14 separate DB calls ────────────────────
        # 1) All claims-side stats in one $facet pipeline
        claims_result = await db.claims.aggregate([{"$facet": {
            "by_status": [{"$group": {"_id": "$status", "count": {"$sum": 1}}}],
            "financials": [{"$group": {
                "_id": None,
                "total_billed": {"$sum": "$total_billed"},
                "total_paid":   {"$sum": "$total_paid"},
                "avg_days_in_ar": {"$avg": "$days_in_ar"},
                "ar_over_90": {"$sum": {"$cond": [
                    {"$and": [
                        {"$gte": ["$days_in_ar", 90]},
                        {"$not": {"$in": ["$status", ["paid", "denied"]]}},
                    ]},
                    "$total_billed", 0
                ]}},
            }}],
            "ai_stats": [
                {"$match": {"ai_analysis.denial_probability": {"$exists": True}}},
                {"$group": {
                    "_id": None,
                    "prior_total":    {"$sum": 1},
                    "prior_approved": {"$sum": {"$cond": [{"$eq": ["$ai_analysis.prior_auth_required", False]}, 1, 0]}},
                    "elig_verified":  {"$sum": {"$cond": [{"$eq": ["$ai_analysis.eligibility_verified", True]}, 1, 0]}},
                    "avg_coding":     {"$avg": {"$cond": [{"$gt": ["$ai_analysis.coding_confidence", 0]},
                                                          "$ai_analysis.coding_confidence", None]}},
                }},
            ],
            "denials_prevented": [
                {"$match": {"ai_analysis.denial_probability": {"$gt": 0.5}, "status": {"$nin": ["denied"]}}},
                {"$count": "count"},
            ],
            "revenue_recovered": [
                {"$match": {"status": "appealed"}},
                {"$group": {"_id": None, "total": {"$sum": "$total_billed"}}},
            ],
        }}]).to_list(1)

        facet = claims_result[0] if claims_result else {}
        status_map = {r["_id"]: r["count"] for r in facet.get("by_status", [])}
        total_claims = sum(status_map.values())
        denied  = status_map.get("denied", 0)
        paid    = status_map.get("paid", 0)
        pending = sum(status_map.get(s, 0) for s in ("submitted", "pending", "in_process"))

        fin = (facet.get("financials") or [{}])[0]
        ai  = (facet.get("ai_stats")   or [{}])[0]
        dp_list  = facet.get("denials_prevented", [])
        rev_list = facet.get("revenue_recovered", [])

        prior_total    = ai.get("prior_total", 0)
        prior_approved = ai.get("prior_approved", 0)
        revenue_recovered   = rev_list[0]["total"] if rev_list else 0.0
        denials_prevented   = dp_list[0]["count"]  if dp_list  else 0

        # 2) RPA status counts — one aggregation instead of 3 count_documents
        rpa_pipe = await db.rpa_tasks.aggregate([
            {"$group": {"_id": "$status", "count": {"$sum": 1}}}
        ]).to_list(10)
        rpa_map = {r["_id"]: r["count"] for r in rpa_pipe}
        rpa_completed = rpa_map.get("completed", 0)
        rpa_running   = rpa_map.get("running",   0)
        rpa_failed    = rpa_map.get("failed",    0)

        denial_rate      = denied / total_claims * 100 if total_claims else 0
        collection_rate  = fin.get("total_paid", 0) / fin.get("total_billed", 1) * 100 if fin.get("total_billed") else 0
        prior_auth_rate  = round(prior_approved / max(prior_total, 1) * 100, 1)
        coding_accuracy  = round((ai.get("avg_coding") or 0.0) * 100, 1)

        return {
            "claims": {
                "total": total_claims,
                "paid": paid,
                "denied": denied,
                "pending": pending,
                "denial_rate": round(denial_rate, 2),
                "clean_claim_rate": round(max(100 - denial_rate - 8.3, 0), 2),
            },
            "financial": {
                "total_billed":    round(fin.get("total_billed", 0), 2),
                "total_collected": round(fin.get("total_paid",   0), 2),
                "collection_rate": round(collection_rate, 2),
                "avg_days_in_ar":  round(fin.get("avg_days_in_ar") or 0, 1),
                "ar_over_90_days": round(fin.get("ar_over_90", 0), 2),
            },
            "rpa": {
                "tasks_completed_today": rpa_completed,
                "tasks_running":  rpa_running,
                "tasks_failed":   rpa_failed,
                "automation_rate": round(rpa_completed / max(total_claims, 1) * 100, 1),
                "hours_saved":     round(rpa_completed * 0.25, 1),
            },
            "ai_insights": {
                "denials_prevented":    denials_prevented,
                "revenue_recovered":    round(revenue_recovered, 2),
                "coding_accuracy":      coding_accuracy,
                "prior_auth_approval_rate": prior_auth_rate,
            },
            "generated_at": datetime.utcnow().isoformat(),
        }

    @staticmethod
    async def get_revenue_trend(days: int = 30) -> List[Dict]:
        db = get_db()
        end_date = datetime.utcnow()
        start_date = end_date - timedelta(days=days)

        pipeline = [
            {"$match": {"created_at": {"$gte": start_date, "$lte": end_date}}},
            {"$group": {
                "_id": {"$dateToString": {"format": "%Y-%m-%d", "date": "$created_at"}},
                "total_billed": {"$sum": "$total_billed"},
                "total_paid": {"$sum": "$total_paid"},
                "claim_count": {"$sum": 1},
                "denial_count": {"$sum": {"$cond": [{"$eq": ["$status", "denied"]}, 1, 0]}},
            }},
            {"$sort": {"_id": 1}},
        ]
        results = await db.claims.aggregate(pipeline).to_list(days)

        # Fill every day in range with real data or zeros
        data_map = {r["_id"]: r for r in results}
        filled = []
        for i in range(days):
            d = (start_date + timedelta(days=i)).strftime("%Y-%m-%d")
            r = data_map.get(d, {"_id": d, "total_billed": 0, "total_paid": 0, "claim_count": 0, "denial_count": 0})
            filled.append({"date": d, **{k: v for k, v in r.items() if k != "_id"}})
        return filled

    @staticmethod
    async def get_payer_performance() -> List[Dict]:
        db = get_db()
        pipeline = [
            {"$group": {
                "_id": "$payer_name",
                "total_claims": {"$sum": 1},
                "total_billed": {"$sum": "$total_billed"},
                "total_paid": {"$sum": "$total_paid"},
                "denied_claims": {"$sum": {"$cond": [{"$eq": ["$status", "denied"]}, 1, 0]}},
                "avg_days_in_ar": {"$avg": "$days_in_ar"},
            }},
            {"$match": {"_id": {"$ne": None}}},
            {"$sort": {"total_billed": -1}},
            {"$limit": 10},
        ]
        results = await db.claims.aggregate(pipeline).to_list(10)
        if not results:
            return []
        return [{
            "payer_name": r["_id"],
            "total_claims": r["total_claims"],
            "total_billed": round(r.get("total_billed", 0), 2),
            "total_paid": round(r.get("total_paid", 0), 2),
            "denial_rate": round(r["denied_claims"] / max(r["total_claims"], 1) * 100, 2),
            "collection_rate": round(r.get("total_paid", 0) / max(r.get("total_billed", 1), 1) * 100, 2),
            "avg_days_in_ar": round(r.get("avg_days_in_ar") or 0, 1),
        } for r in results]

    @staticmethod
    async def get_denial_analysis() -> Dict[str, Any]:
        db = get_db()

        # Group denied claims by denial_reason field (set by automation)
        pipeline = [
            {"$match": {"status": "denied"}},
            {"$group": {
                "_id": "$denial_reason",
                "count": {"$sum": 1},
                "total_amount": {"$sum": "$total_billed"},
            }},
            {"$sort": {"count": -1}},
        ]
        results = await db.claims.aggregate(pipeline).to_list(20)

        # Drop null bucket when labelled reasons exist
        real = [r for r in results if r["_id"] is not None]
        if real:
            results = real

        # Fallback: unwind ai_analysis.denial_risk_factors
        if not results or (len(results) == 1 and results[0]["_id"] is None):
            rf_pipeline = [
                {"$match": {"status": "denied"}},
                {"$unwind": {"path": "$ai_analysis.denial_risk_factors", "preserveNullAndEmptyArrays": False}},
                {"$group": {
                    "_id": "$ai_analysis.denial_risk_factors",
                    "count": {"$sum": 1},
                    "total_amount": {"$sum": "$total_billed"},
                }},
                {"$sort": {"count": -1}},
                {"$limit": 10},
            ]
            results = await db.claims.aggregate(rf_pipeline).to_list(10)

        # Last resort: single bucket if denied claims exist
        if not results:
            total_denied = await db.claims.count_documents({"status": "denied"})
            if total_denied:
                results = [{"_id": "Unclassified", "count": total_denied, "total_amount": 0}]

        total_denials = sum(r["count"] for r in results)
        denial_reasons = [
            {
                "reason": r["_id"] or "Unknown",
                "count": r["count"],
                "percentage": round(r["count"] / max(total_denials, 1) * 100, 1),
                "total_amount": round(r.get("total_amount", 0), 2),
                "cost": round(r.get("total_amount", 0), 2),
            }
            for r in results
        ]
        return {
            "denial_reasons":    denial_reasons,
            "top_denial_codes":  denial_reasons,   # kept for API compatibility
            "total_denials":     total_denials,
            "top_denial_reason": results[0]["_id"] if results else "N/A",
        }

    @staticmethod
    async def get_ar_aging() -> List[Dict]:
        db = get_db()
        pipeline = [
            # Exclude paid/denied and claims with missing/null days_in_ar
            {"$match": {
                "status": {"$nin": ["paid", "denied"]},
                "days_in_ar": {"$gte": 0},
            }},
            {"$bucket": {
                "groupBy": "$days_in_ar",
                "boundaries": [0, 31, 61, 91, 121],
                "default": "120+",
                "output": {
                    "count": {"$sum": 1},
                    "amount": {"$sum": "$total_billed"},
                },
            }},
        ]
        results = await db.claims.aggregate(pipeline).to_list(10)

        label_map = {0: "0-30 days", 31: "31-60 days", 61: "61-90 days", 91: "91-120 days", "120+": "120+ days"}
        all_labels = ["0-30 days", "31-60 days", "61-90 days", "91-120 days", "120+ days"]
        bucket_map = {label_map.get(r["_id"], "120+ days"): r for r in results}

        return [
            {
                "bucket": label,
                "count": bucket_map.get(label, {}).get("count", 0),
                "amount": round(bucket_map.get(label, {}).get("amount", 0.0), 2),
            }
            for label in all_labels
        ]
