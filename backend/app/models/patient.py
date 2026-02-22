from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime
from enum import Enum


class InsuranceType(str, Enum):
    PRIMARY = "primary"
    SECONDARY = "secondary"
    TERTIARY = "tertiary"


class InsuranceInfo(BaseModel):
    payer_name: str
    payer_id: str
    plan_name: str
    group_number: str
    member_id: str
    insurance_type: InsuranceType = InsuranceType.PRIMARY
    copay: float = 0.0
    deductible: float = 0.0
    deductible_met: float = 0.0
    out_of_pocket_max: float = 0.0
    out_of_pocket_met: float = 0.0
    effective_date: str
    termination_date: Optional[str] = None
    verified: bool = False
    verified_at: Optional[datetime] = None


class Address(BaseModel):
    street: str
    city: str
    state: str
    zip_code: str
    country: str = "US"


class Patient(BaseModel):
    id: Optional[str] = Field(None, alias="_id")
    mrn: str  # Medical Record Number
    first_name: str
    last_name: str
    date_of_birth: str
    gender: str
    ssn_last4: str
    email: Optional[str] = None
    phone: str
    address: Address
    insurance: List[InsuranceInfo] = []
    referring_provider: Optional[str] = None
    primary_provider: str
    facility: str
    symptoms: List[str] = []
    triage_level: Optional[str] = None   # "routine" | "urgent" | "emergency"
    ai_diagnosis: Optional[dict] = None  # result from SymptomAnalysisAgent
    registration_date: datetime = Field(default_factory=datetime.utcnow)
    is_active: bool = True
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

    class Config:
        populate_by_name = True
        json_encoders = {datetime: lambda v: v.isoformat()}


class PatientCreate(BaseModel):
    first_name: str
    last_name: str
    date_of_birth: str
    gender: str
    ssn_last4: str
    email: Optional[str] = None
    phone: str
    address: Address
    insurance: List[InsuranceInfo] = []
    referring_provider: Optional[str] = None
    primary_provider: str
    facility: str
    symptoms: List[str] = []


class PatientUpdate(BaseModel):
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[Address] = None
    insurance: Optional[List[InsuranceInfo]] = None
    is_active: Optional[bool] = None
    symptoms: Optional[List[str]] = None
    triage_level: Optional[str] = None
    ai_diagnosis: Optional[dict] = None
