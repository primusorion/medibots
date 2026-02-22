from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any
from datetime import datetime
from enum import Enum


class TaskType(str, Enum):
    ELIGIBILITY_CHECK = "eligibility_check"
    CLAIM_SUBMISSION = "claim_submission"
    PRIOR_AUTH_REQUEST = "prior_auth_request"
    DENIAL_APPEAL = "denial_appeal"
    PAYMENT_POSTING = "payment_posting"
    REMITTANCE_PROCESSING = "remittance_processing"
    PATIENT_STATEMENT = "patient_statement"
    FOLLOW_UP = "follow_up"
    CODE_VALIDATION = "code_validation"
    ELIGIBILITY_REVERIFY = "eligibility_reverify"
    AR_FOLLOW_UP = "ar_follow_up"


class TaskStatus(str, Enum):
    QUEUED = "queued"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"
    RETRYING = "retrying"
    CANCELLED = "cancelled"
    SCHEDULED = "scheduled"


class TaskPriority(str, Enum):
    CRITICAL = "critical"
    HIGH = "high"
    NORMAL = "normal"
    LOW = "low"


class TaskStep(BaseModel):
    step_number: int
    name: str
    status: str = "pending"
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    result: Optional[str] = None
    error: Optional[str] = None


class RPATask(BaseModel):
    id: Optional[str] = Field(None, alias="_id")
    task_id: str
    task_type: TaskType
    priority: TaskPriority = TaskPriority.NORMAL
    entity_id: str  # claim_id or patient_id
    entity_type: str  # "claim" or "patient"
    status: TaskStatus = TaskStatus.QUEUED
    steps: List[TaskStep] = []
    payload: Dict[str, Any] = {}
    result: Optional[Dict[str, Any]] = None
    error_message: Optional[str] = None
    retry_count: int = 0
    max_retries: int = 3
    scheduled_at: Optional[datetime] = None
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    duration_seconds: Optional[float] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)
    created_by: str = "system"

    class Config:
        populate_by_name = True
        json_encoders = {datetime: lambda v: v.isoformat()}
        use_enum_values = True
