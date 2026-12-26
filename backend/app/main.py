from __future__ import annotations

from fastapi import Depends, Header, HTTPException, FastAPI
from pydantic import BaseModel, EmailStr, Field

from app.auth_service import AuthUser, FastApiAuthError, auth_manager
from app.rbac import AbacContext, evaluate_abac
from app.schemas import BehavioralObservationInput, DataRequestEvaluationInput, OrganizationCreate
from app.services.ml_service import detect_behavioral_anomalies

app = FastAPI(
    title="NIYAMSETU – SITE TRUST API",
    version="1.0.0",
    description="Privacy-preserving workforce credential exchange & DPDP governance platform.",
)


class BootstrapAdminInput(BaseModel):
    email: EmailStr
    display_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=12, max_length=128)


class RegisterInput(BaseModel):
    email: EmailStr
    display_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=12, max_length=128)
    role: str
    org_id: str = "org-sub-01"
    project_ids: list[str] = Field(default_factory=lambda: ["PROJ-MUM-01"])


class LoginInput(BaseModel):
    email: EmailStr
    password: str


class DemoLoginInput(BaseModel):
    persona: str


class RefreshInput(BaseModel):
    refresh_token: str


class StatusUpdateInput(BaseModel):
    status: str


def get_current_auth(authorization: str | None = Header(default=None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Bearer token required.")
    token = authorization[len("Bearer "):].strip()
    try:
        return auth_manager.authenticate_access(token)
    except FastApiAuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok", "service": "niyamsetu-fastapi"}


@app.post("/api/auth/bootstrap-admin", status_code=201)
def bootstrap_admin(payload: BootstrapAdminInput) -> dict:
    try:
        res = auth_manager.bootstrap_admin(payload.email, payload.display_name, payload.password)
        return {"user_id": res["user"].id, "role": res["user"].role, "access_token": res["access_token"], "refresh_token": res["refresh_token"]}
    except FastApiAuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@app.post("/api/auth/register", status_code=201)
def register(payload: RegisterInput) -> dict:
    try:
        res = auth_manager.register(
            payload.email, payload.display_name, payload.password, payload.role, payload.org_id, payload.project_ids
        )
        return {"user_id": res["user"].id, "role": res["user"].role, "access_token": res["access_token"], "refresh_token": res["refresh_token"]}
    except FastApiAuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@app.post("/api/auth/login")
def login(payload: LoginInput) -> dict:
    try:
        res = auth_manager.login(payload.email, payload.password)
        return {"user_id": res["user"].id, "role": res["user"].role, "access_token": res["access_token"], "refresh_token": res["refresh_token"]}
    except FastApiAuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@app.post("/api/auth/demo-login")
def demo_login(payload: DemoLoginInput) -> dict:
    try:
        res = auth_manager.login_demo_persona(payload.persona)
        return {"user_id": res["user"].id, "role": res["user"].role, "access_token": res["access_token"], "refresh_token": res["refresh_token"]}
    except FastApiAuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@app.post("/api/auth/refresh")
def refresh(payload: RefreshInput) -> dict:
    try:
        res = auth_manager.refresh(payload.refresh_token)
        return {"access_token": res["access_token"], "refresh_token": res["refresh_token"]}
    except FastApiAuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@app.post("/api/auth/logout")
def logout(auth_ctx=Depends(get_current_auth)) -> dict:
    _, session = auth_ctx
    auth_manager.logout(session.id)
    return {"ok": True}


@app.patch("/api/auth/users/{user_id}/status")
def update_user_status(user_id: str, payload: StatusUpdateInput, auth_ctx=Depends(get_current_auth)) -> dict:
    user, _ = auth_ctx
    try:
        updated = auth_manager.set_account_status(user, user_id, payload.status)
        return {"user_id": updated.id, "status": updated.status}
    except FastApiAuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@app.post("/api/organizations", status_code=201)
def register_organization(payload: OrganizationCreate, auth_ctx=Depends(get_current_auth)) -> dict:
    user: AuthUser = auth_ctx[0]
    try:
        auth_manager.require_permission(user, "organizations:register")
    except FastApiAuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
    return {
        "name": payload.name,
        "category": payload.category,
        "trust_status": "pending_verification",
    }


@app.post("/api/data-requests/evaluate")
def evaluate_data_request(payload: DataRequestEvaluationInput, auth_ctx=Depends(get_current_auth)) -> dict:
    user: AuthUser = auth_ctx[0]
    try:
        auth_manager.require_permission(user, "data_requests:evaluate")
    except FastApiAuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    allowed, reason = evaluate_abac(
        AbacContext(
            actor_user_id=user.id,
            actor_role=user.role,
            actor_org_id=user.org_id,
            actor_project_ids=tuple(user.project_ids),
            account_status=user.status,
            target_org_id=payload.requester_org_id,
            target_project_id=payload.project_id,
            operation="write",
        )
    )
    if not allowed:
        raise HTTPException(status_code=403, detail=reason)

    excessive = {"aadhaarNumber", "panNumber", "homeAddress", "bankAccountNumber"}
    approved = [c for c in payload.requested_claims if c not in excessive]
    blocked = [c for c in payload.requested_claims if c in excessive]
    return {
        "decision": "APPROVED" if approved else "DENIED",
        "approved_claims": approved,
        "blocked_claims": blocked,
        "lawful_basis": payload.lawful_basis,
    }


@app.post("/api/security/anomalies/analyze")
def analyze_anomalies(observations: list[BehavioralObservationInput], auth_ctx=Depends(get_current_auth)) -> dict:
    user: AuthUser = auth_ctx[0]
    try:
        auth_manager.require_permission(user, "anomalies:review")
    except FastApiAuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
    signals = detect_behavioral_anomalies([o.model_dump() for o in observations])
    return {"signals": signals}
