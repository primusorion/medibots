"""RPA task management API endpoints."""
from typing import Optional
from fastapi import APIRouter, HTTPException, Query
from app.database import get_db
from app.models.rpa_task import TaskType, TaskPriority
from app.rpa.engine import rpa_engine

router = APIRouter(prefix="/rpa", tags=["RPA"])


@router.get("/tasks")
async def list_tasks(
    status: Optional[str] = Query(None),
    task_type: Optional[str] = Query(None),
    skip: int = 0,
    limit: int = 25,
):
    db = get_db()
    query = {}
    if status:
        query["status"] = status
    if task_type:
        query["task_type"] = task_type

    cursor = db.rpa_tasks.find(query).sort("created_at", -1).skip(skip).limit(limit)
    tasks = await cursor.to_list(limit)
    total = await db.rpa_tasks.count_documents(query)
    for t in tasks:
        t["_id"] = str(t["_id"])
    return {"tasks": tasks, "total": total}


@router.get("/tasks/{task_id}")
async def get_task(task_id: str):
    db = get_db()
    task = await db.rpa_tasks.find_one({"task_id": task_id})
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    task["_id"] = str(task["_id"])
    return task


@router.post("/tasks")
async def create_task(
    task_type: str,
    entity_id: str,
    entity_type: str = "claim",
    priority: str = "normal",
):
    """Manually enqueue an RPA task."""
    try:
        t_type = TaskType(task_type)
        t_priority = TaskPriority(priority)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    task = await rpa_engine.enqueue_task({
        "task_type": t_type,
        "entity_id": entity_id,
        "entity_type": entity_type,
        "priority": t_priority,
        "payload": {"entity_id": entity_id},
        "created_by": "api",
    })
    return {"task_id": task.task_id, "status": task.status, "message": "Task enqueued"}


@router.get("/engine/stats")
async def get_engine_stats():
    """Get current RPA engine metrics."""
    return rpa_engine.get_engine_stats()


@router.get("/stats/summary")
async def get_rpa_summary():
    db = get_db()
    pipeline = [
        {"$group": {
            "_id": "$status",
            "count": {"$sum": 1},
            "avg_duration": {"$avg": "$duration_seconds"},
        }},
    ]
    results = await db.rpa_tasks.aggregate(pipeline).to_list(20)
    by_type_pipeline = [
        {"$group": {"_id": "$task_type", "count": {"$sum": 1}}},
        {"$sort": {"count": -1}},
    ]
    by_type = await db.rpa_tasks.aggregate(by_type_pipeline).to_list(20)
    return {
        "by_status": [{"status": r["_id"], "count": r["count"], "avg_duration_seconds": round(r.get("avg_duration") or 0, 2)} for r in results],
        "by_type": [{"type": r["_id"], "count": r["count"]} for r in by_type],
    }
