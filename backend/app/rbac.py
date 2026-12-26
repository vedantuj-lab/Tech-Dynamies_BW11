"""11-Role RBAC and ABAC authorization policies for the NIYAMSETU FastAPI backend."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

USER_ROLES = (
    "platform_super_admin",
    "infrastructure_owner",
    "principal_contractor_admin",
    "subcontractor_admin",
    "training_provider",
    "credential_verifier",
    "project_manager",
    "security_officer",
    "privacy_officer",
    "auditor",
    "worker",
)

ELEVATED_GOVERNANCE_ROLES = {
    "platform_super_admin",
    "security_officer",
    "privacy_officer",
    "auditor",
}

SELF_REGISTER_ALLOWED_ROLES = set(USER_ROLES) - ELEVATED_GOVERNANCE_ROLES

ROLE_PERMISSIONS: dict[str, set[str]] = {
    "platform_super_admin": {
        "auth:manage_users", "auth:manage_org_users", "auth:manage_roles", "auth:manage_sessions",
        "organizations:register", "organizations:verify", "projects:manage",
        "credentials:issue", "credentials:revoke", "credentials:verify",
        "data_requests:evaluate", "evidence:read", "anomalies:review", "retention:execute", "grievances:resolve",
    },
    "infrastructure_owner": {
        "auth:manage_org_users", "organizations:register", "projects:manage",
        "credentials:verify", "data_requests:evaluate", "evidence:read",
    },
    "principal_contractor_admin": {
        "auth:manage_org_users", "organizations:register", "projects:manage",
        "credentials:verify", "data_requests:evaluate", "retention:execute", "evidence:read",
    },
    "subcontractor_admin": {
        "auth:manage_org_users", "credentials:verify", "data_requests:evaluate", "evidence:read",
    },
    "training_provider": {
        "auth:manage_org_users", "credentials:issue", "credentials:revoke", "credentials:verify", "evidence:read",
    },
    "credential_verifier": {
        "credentials:verify", "data_requests:evaluate",
    },
    "project_manager": {
        "projects:manage", "credentials:verify", "data_requests:evaluate",
    },
    "security_officer": {
        "auth:manage_sessions", "evidence:read", "anomalies:review",
    },
    "privacy_officer": {
        "evidence:read", "retention:execute", "grievances:resolve",
    },
    "auditor": {
        "evidence:read",
    },
    "worker": {
        "credentials:verify", "worker:view_own", "worker:submit_grievance",
    },
}


@dataclass(frozen=True)
class AbacContext:
    actor_user_id: str
    actor_role: str
    actor_org_id: str
    actor_project_ids: tuple[str, ...]
    account_status: str
    actor_worker_id: str | None = None
    target_org_id: str | None = None
    target_project_id: str | None = None
    target_worker_id: str | None = None
    shared_project_org_ids: tuple[str, ...] = ()
    operation: Literal["read", "write", "export"] = "read"


def has_permission(role: str, permission: str) -> bool:
    return permission in ROLE_PERMISSIONS.get(role, set())


def evaluate_abac(ctx: AbacContext) -> tuple[bool, str]:
    if ctx.account_status != "active":
        return False, f"Account status '{ctx.account_status}' is not active."

    if ctx.actor_role == "project_manager" and ctx.operation == "export":
        return False, "Project Managers are prohibited from bulk-exporting worker personal records."

    if ctx.actor_role == "auditor" and ctx.operation == "write":
        return False, "Auditor role is strictly read-only."

    if ctx.actor_role == "worker" and ctx.target_worker_id:
        if ctx.actor_worker_id != ctx.target_worker_id:
            return False, "Workers can only access their own records."

    oversight = ctx.actor_role in ELEVATED_GOVERNANCE_ROLES
    if ctx.target_org_id and not oversight and ctx.actor_role != "worker":
        same_org = ctx.actor_org_id == ctx.target_org_id
        shared = ctx.actor_org_id in ctx.shared_project_org_ids and ctx.target_org_id in ctx.shared_project_org_ids
        if not same_org and not shared:
            return False, f"Cross-tenant access denied for org '{ctx.actor_org_id}' -> '{ctx.target_org_id}'."

    if ctx.target_project_id and ctx.actor_role in {"project_manager", "credential_verifier", "subcontractor_admin"}:
        if ctx.target_project_id not in ctx.actor_project_ids:
            return False, f"Project-level permission denied for project '{ctx.target_project_id}'."

    return True, "RBAC and ABAC checks passed."
