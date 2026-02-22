"""Automation pipeline API — status, live feed, run history, manual trigger."""
from fastapi import APIRouter, Query
from typing import Optional
from app.database import get_db
from app.automation import get_live_events, run_automation_pipeline, scheduler

router = APIRouter(prefix="/automation", tags=["Automation"])


@router.get("/feed")
async def live_feed(since: int = Query(0, ge=0)):
    """
    Poll-based live event feed.
    Pass `since=N` to only get events after index N.
    Returns events list + current run status.
    """
    return get_live_events(since_index=since)


@router.get("/runs")
async def list_runs(limit: int = Query(20, le=100)):
    """Return last N automation run summaries from MongoDB."""
    db = get_db()
    cursor = db.automation_runs.find({}, {"_id": 0}).sort("started_at", -1).limit(limit)
    runs = await cursor.to_list(length=limit)
    # Convert datetime objects to ISO strings for JSON serialisation
    for run in runs:
        for k, v in run.items():
            if hasattr(v, "isoformat"):
                run[k] = v.isoformat()
    return {"runs": runs, "total": len(runs)}


@router.post("/trigger")
async def trigger_run(batch_size: int = Query(100, ge=10, le=500)):
    """Manually trigger an automation run (non-blocking)."""
    import asyncio
    asyncio.create_task(run_automation_pipeline(batch_size=batch_size))
    return {"message": f"Automation run triggered — generating {batch_size} patients", "status": "started"}


@router.get("/status")
async def scheduler_status():
    """Return scheduler status and next scheduled run time."""
    jobs = []
    for job in scheduler.get_jobs():
        jobs.append({
            "id": job.id,
            "next_run": job.next_run_time.isoformat() if job.next_run_time else None,
        })
    return {
        "scheduler_running": scheduler.running,
        "jobs": jobs,
    }
