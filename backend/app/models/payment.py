from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime
from enum import Enum


class PaymentType(str, Enum):
    EFT = "electronic_funds_transfer"
    CHECK = "check"
    ERA = "electronic_remittance_advice"
    PATIENT = "patient_payment"
    CREDIT_CARD = "credit_card"


class PaymentStatus(str, Enum):
    POSTED = "posted"
    RECONCILED = "reconciled"
    UNPOSTED = "unposted"
    REVERSED = "reversed"


class AdjustmentCode(BaseModel):
    group_code: str
    reason_code: str
    amount: float
    description: str


class Payment(BaseModel):
    id: Optional[str] = Field(None, alias="_id")
    payment_id: str
    claim_id: str
    patient_id: str
    payer_id: str
    payment_type: PaymentType
    payment_date: datetime
    check_number: Optional[str] = None
    eft_trace_number: Optional[str] = None
    payment_amount: float
    applied_amount: float
    unapplied_amount: float = 0.0
    adjustment_codes: List[AdjustmentCode] = []
    status: PaymentStatus = PaymentStatus.UNPOSTED
    posted_at: Optional[datetime] = None
    posted_by: Optional[str] = None
    notes: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)

    class Config:
        populate_by_name = True
        json_encoders = {datetime: lambda v: v.isoformat()}
        use_enum_values = True
