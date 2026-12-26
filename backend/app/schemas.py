from typing import Literal
from pydantic import BaseModel, Field


class OrganizationCreate(BaseModel):
    name: str = Field(min_length=3, max_length=160)
    category: Literal[
        "infrastructure_owner",
        "principal_contractor",
        "subcontractor",
        "training_provider",
        "workforce_agency",
    ]
    gstin_or_cin: str = Field(min_length=4, max_length=32)
    state: str = Field(min_length=2, max_length=80)


class DataRequestEvaluationInput(BaseModel):
    requester_org_id: str
    project_id: str
    worker_id: str
    requested_claims: list[str] = Field(min_length=1, max_length=12)
    data_category: Literal[
        "safety_qualification",
        "site_induction",
        "identity_pii",
        "medical_fitness",
        "financial_bank",
    ]
    purpose: str = Field(min_length=8, max_length=240)
    lawful_basis: Literal["consent", "legal_obligation", "employment_safety_statutory"]


class BehavioralObservationInput(BaseModel):
    org_id: str
    requests_per_hour: float
    records_accessed_per_req: float
    sensitive_pii_ratio: float = Field(ge=0.0, le=1.0)
    off_hours_ratio: float = Field(ge=0.0, le=1.0)
    denial_rate: float = Field(ge=0.0, le=1.0)
    cross_project_probe_count: int = Field(ge=0)
