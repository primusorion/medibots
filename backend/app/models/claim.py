from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any
from datetime import datetime
from enum import Enum


class ClaimStatus(str, Enum):
    DRAFT = "draft"
    SUBMITTED = "submitted"
    PENDING = "pending"
    IN_PROCESS = "in_process"
    APPROVED = "approved"
    PARTIALLY_APPROVED = "partially_approved"
    DENIED = "denied"
    APPEALED = "appealed"
    PAID = "paid"
    ADJUSTED = "adjusted"
    VOID = "void"


class DenialReason(str, Enum):
    ELIGIBILITY = "eligibility_issue"
    PRIOR_AUTH = "prior_auth_required"
    CODING_ERROR = "coding_error"
    DUPLICATE = "duplicate_claim"
    TIMELY_FILING = "timely_filing"
    NOT_COVERED = "not_covered"
    MEDICAL_NECESSITY = "medical_necessity"
    DOCUMENTATION = "missing_documentation"
    COORDINATION = "coordination_of_benefits"
    OTHER = "other"


class DiagnosisCode(BaseModel):
    code: str  # ICD-10
    description: str
    type: str = "principal"  # principal, secondary, admitting


class ProcedureCode(BaseModel):
    code: str  # CPT/HCPCS
    description: str
    quantity: int = 1
    unit_charge: float
    modifiers: List[str] = []
    service_date: str
    rendering_provider: str
    place_of_service: str = "11"  # office


class ClaimLine(BaseModel):
    line_number: int
    procedure: ProcedureCode
    diagnosis_pointers: List[str]
    billed_amount: float
    allowed_amount: Optional[float] = None
    paid_amount: Optional[float] = None
    adjustment_amount: float = 0.0
    patient_responsibility: float = 0.0
    status: str = "pending"
    denial_reason: Optional[str] = None
    remark_codes: List[str] = []


class AIAnalysis(BaseModel):
    denial_probability: float = 0.0
    denial_risk_factors: List[str] = []
    suggested_codes: List[str] = []
    coding_confidence: float = 0.0
    estimated_reimbursement: float = 0.0
    prior_auth_required: bool = False
    eligibility_verified: bool = False
    compliance_flags: List[str] = []
    optimized_at: Optional[datetime] = None


class Claim(BaseModel):
    id: Optional[str] = Field(None, alias="_id")
    claim_number: str
    patient_id: str
    encounter_id: str
    facility: str
    billing_provider: str
    rendering_provider: str
    payer_id: str
    payer_name: str
    insurance_member_id: str
    prior_auth_number: Optional[str] = None
    service_date: str
    discharge_date: Optional[str] = None
    admission_type: Optional[str] = None

    # Codes
    diagnosis_codes: List[DiagnosisCode]
    procedure_codes: List[ClaimLine]

    # Financial
    total_billed: float
    total_allowed: float = 0.0
    total_paid: float = 0.0
    total_adjustments: float = 0.0
    patient_balance: float = 0.0
    insurance_balance: float = 0.0

    # Status & Tracking
    status: ClaimStatus = ClaimStatus.DRAFT
    denial_reason: Optional[DenialReason] = None
    denial_date: Optional[datetime] = None
    denial_codes: List[str] = []
    appeal_deadline: Optional[str] = None
    appeal_submitted: bool = False
    appeal_date: Optional[datetime] = None
    appeal_reason: Optional[str] = None

    # AI Analysis
    ai_analysis: Optional[AIAnalysis] = None

    # Submission
    submitted_at: Optional[datetime] = None
    cleared_at: Optional[datetime] = None
    remit_date: Optional[datetime] = None
    days_in_ar: int = 0

    # Metadata
    notes: List[Dict[str, Any]] = []
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)
    created_by: str = "system"

    class Config:
        populate_by_name = True
        json_encoders = {datetime: lambda v: v.isoformat()}
        use_enum_values = True


class ClaimCreate(BaseModel):
    patient_id: str
    encounter_id: str
    facility: str
    billing_provider: str
    rendering_provider: str
    payer_id: str
    payer_name: str
    insurance_member_id: str
    service_date: str
    diagnosis_codes: List[DiagnosisCode]
    procedure_codes: List[ClaimLine]
    total_billed: float


class ClaimUpdate(BaseModel):
    status: Optional[ClaimStatus] = None
    denial_reason: Optional[DenialReason] = None
    total_paid: Optional[float] = None
    notes: Optional[List[Dict[str, Any]]] = None
    prior_auth_number: Optional[str] = None
