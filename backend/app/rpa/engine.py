"""
Robotic Process Automation (RPA) Engine for Healthcare RCM.
Handles automated task execution, retry logic, scheduling, and monitoring.
"""
import asyncio
import uuid
import logging
import random
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional, Callable

from app.models.rpa_task import RPATask, TaskType, TaskStatus, TaskPriority, TaskStep
from app.database import get_db

logger = logging.getLogger(__name__)


class RPABot:
    """Individual RPA bot that executes a specific task type."""

    def __init__(self, bot_id: str, handler: Callable):
        self.bot_id = bot_id
        self.handler = handler
        self.executions = 0
        self.success_count = 0
        self.failure_count = 0

    @property
    def success_rate(self) -> float:
        if self.executions == 0:
            return 1.0
        return self.success_count / self.executions

    async def execute(self, task: RPATask) -> Dict[str, Any]:
        self.executions += 1
        try:
            result = await self.handler(task)
            self.success_count += 1
            return result
        except Exception as e:
            self.failure_count += 1
            raise e


class RPAEngine:
    """
    Core RPA Engine that manages bot registration, task orchestration,
    priority queuing, retry logic, and real-time monitoring.
    """

    def __init__(self):
        self.bots: Dict[str, RPABot] = {}
        self.running_tasks: Dict[str, RPATask] = {}
        self.task_queue: asyncio.Queue = asyncio.Queue()
        self._workers: List[asyncio.Task] = []
        self._running = False
        self._worker_count = 5
        self.logger = logging.getLogger("rpa.engine")

    def register_bot(self, task_type: TaskType, handler: Callable):
        bot_id = f"bot_{task_type.value}"
        self.bots[task_type.value] = RPABot(bot_id, handler)
        self.logger.info(f"Registered RPA bot: {bot_id}")

    async def start(self):
        self._running = True
        for i in range(self._worker_count):
            worker = asyncio.create_task(self._worker(f"worker-{i+1}"))
            self._workers.append(worker)
        self.logger.info(f"RPA Engine started with {self._worker_count} workers.")

    async def stop(self):
        self._running = False
        for worker in self._workers:
            worker.cancel()
        self._workers.clear()
        self.logger.info("RPA Engine stopped.")

    async def enqueue_task(self, task_data: Dict[str, Any]) -> RPATask:
        """Create and enqueue a new RPA task."""
        task = RPATask(
            task_id=f"RPA-{uuid.uuid4().hex[:8].upper()}",
            task_type=task_data.get("task_type"),
            priority=task_data.get("priority", TaskPriority.NORMAL),
            entity_id=task_data.get("entity_id", ""),
            entity_type=task_data.get("entity_type", "claim"),
            payload=task_data.get("payload", {}),
            created_by=task_data.get("created_by", "system"),
        )

        db = get_db()
        if db:
            await db.rpa_tasks.insert_one(task.model_dump(by_alias=False))

        priority_weight = {"critical": 0, "high": 1, "normal": 2, "low": 3}
        weight = priority_weight.get(task.priority, 2)
        await self.task_queue.put((weight, task))
        self.logger.info(f"Enqueued RPA task: {task.task_id} (type={task.task_type}, priority={task.priority})")
        return task

    async def _worker(self, worker_id: str):
        """Worker coroutine that processes tasks from the queue."""
        self.logger.info(f"RPA Worker {worker_id} started.")
        while self._running:
            try:
                priority, task = await asyncio.wait_for(self.task_queue.get(), timeout=1.0)
                await self._execute_task(task, worker_id)
                self.task_queue.task_done()
            except asyncio.TimeoutError:
                continue
            except asyncio.CancelledError:
                break
            except Exception as e:
                self.logger.error(f"Worker {worker_id} error: {e}")

    async def _execute_task(self, task: RPATask, worker_id: str):
        """Execute a single RPA task with full audit trail."""
        self.logger.info(f"[{worker_id}] Executing task {task.task_id} ({task.task_type})")
        self.running_tasks[task.task_id] = task
        db = get_db()

        bot = self.bots.get(task.task_type)
        if not bot:
            await self._fail_task(task, f"No bot registered for task type: {task.task_type}")
            return

        # Update status to running
        task.status = TaskStatus.RUNNING
        task.started_at = datetime.utcnow()
        if db:
            await db.rpa_tasks.update_one(
                {"task_id": task.task_id},
                {"$set": {"status": task.status, "started_at": task.started_at}},
            )

        try:
            result = await bot.execute(task)
            task.status = TaskStatus.COMPLETED
            task.result = result
            task.completed_at = datetime.utcnow()
            task.duration_seconds = (task.completed_at - task.started_at).total_seconds()

            if db:
                await db.rpa_tasks.update_one(
                    {"task_id": task.task_id},
                    {"$set": {
                        "status": task.status,
                        "result": task.result,
                        "completed_at": task.completed_at,
                        "duration_seconds": task.duration_seconds,
                    }},
                )
            self.logger.info(f"Task {task.task_id} completed in {task.duration_seconds:.2f}s")

        except Exception as e:
            if task.retry_count < task.max_retries:
                task.retry_count += 1
                task.status = TaskStatus.RETRYING
                self.logger.warning(f"Task {task.task_id} failed, retrying ({task.retry_count}/{task.max_retries}): {e}")
                await asyncio.sleep(2 ** task.retry_count)  # Exponential backoff
                await self.task_queue.put((0, task))  # Re-queue with high priority
            else:
                await self._fail_task(task, str(e))
        finally:
            self.running_tasks.pop(task.task_id, None)

    async def _fail_task(self, task: RPATask, error: str):
        task.status = TaskStatus.FAILED
        task.error_message = error
        task.completed_at = datetime.utcnow()
        db = get_db()
        if db:
            await db.rpa_tasks.update_one(
                {"task_id": task.task_id},
                {"$set": {"status": task.status, "error_message": error, "completed_at": task.completed_at}},
            )
        self.logger.error(f"Task {task.task_id} FAILED: {error}")

    def get_engine_stats(self) -> Dict[str, Any]:
        return {
            "workers": self._worker_count,
            "queue_size": self.task_queue.qsize(),
            "running_tasks": len(self.running_tasks),
            "registered_bots": list(self.bots.keys()),
            "bot_stats": {
                k: {"executions": v.executions, "success_rate": round(v.success_rate, 3)}
                for k, v in self.bots.items()
            },
            "engine_running": self._running,
        }


# Global engine instance
rpa_engine = RPAEngine()
