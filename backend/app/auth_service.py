"""Password validation, scrypt hashing, session lifecycle, token refresh rotation, and RBAC dependencies for FastAPI."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import time
import uuid
from dataclasses import dataclass, field
from typing import Optional

from app.rbac import ELEVATED_GOVERNANCE_ROLES, SELF_REGISTER_ALLOWED_ROLES, USER_ROLES, has_permission
from app.security_utils import hash_password, sha256_canonical, verify_password

WEAK_PATTERNS = ("password", "123456", "qwerty", "admin123", "letmein")


def validate_password_strength(password: str, email: str | None = None) -> list[str]:
    errors: list[str] = []
    if password != password.strip():
        errors.append("Password must not start or end with whitespace.")
    if len(password) < 12 or len(password) > 128:
        errors.append("Password must be between 12 and 128 characters.")
    if not re.search(r"[A-Z]", password):
        errors.append("Password must contain at least one uppercase letter.")
    if not re.search(r"[a-z]", password):
        errors.append("Password must contain at least one lowercase letter.")
    if not re.search(r"[0-9]", password):
        errors.append("Password must contain at least one digit.")
    if not re.search(r"[^A-Za-z0-9\s]", password):
        errors.append("Password must contain at least one special character.")
    lower = password.lower()
    if any(w in lower for w in WEAK_PATTERNS):
        errors.append("Password contains a common weak sequence.")
    return errors


class FastApiAuthError(Exception):
    def __init__(self, status_code: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message


@dataclass
class AuthUser:
    id: str
    email: str
    display_name: str
    password_hash: str
    role: str
    org_id: str
    project_ids: list[str] = field(default_factory=list)
    worker_id: str | None = None
    status: str = "active"


@dataclass
class AuthSession:
    id: str
    user_id: str
    role: str
    org_id: str
    status: str
    refresh_jti_hash: str
    access_exp: int
    refresh_exp: int


class FastApiAuthManager:
    def __init__(self, access_ttl: int = 900, refresh_ttl: int = 604800) -> None:
        env_secret = os.getenv("NIYAMSETU_AUTH_SECRET", "").strip()
        self._secret = (
            hashlib.sha256(env_secret.encode()).digest() if env_secret else secrets.token_bytes(32)
        )
        self._access_ttl = access_ttl
        self._refresh_ttl = refresh_ttl
        self._users: dict[str, AuthUser] = {}
        self._by_email: dict[str, str] = {}
        self._sessions: dict[str, AuthSession] = {}
        self.admin_claimed = False
        self.seed_default_accounts()

    def seed_default_accounts(self) -> None:
        defaults = [
            ("admin@niyamsetu.gov.in", "Platform Governance Super Admin", "GovAdmin!2026#Secure", "platform_super_admin", "org-owner-01", ["PROJ-MUM-01", "PROJ-DEL-02"]),
            ("contractor@bharatbuild.in", "BharatBuild Infra EPC Admin", "Contractor!2026#Secure", "principal_contractor_admin", "org-pc-01", ["PROJ-MUM-01", "PROJ-PUN-02"]),
            ("provider@ncsa.edu.in", "National Construction Safety Academy Admin", "TrainingProvider!2026#Secure", "training_provider", "org-tp-01", ["PROJ-MUM-01", "PROJ-PUN-02"]),
            ("worker@niyamsetu.in", "Ramesh Kumar (Certified Rigger)", "Worker!2026#Secure", "worker", "org-sub-01", ["PROJ-MUM-01"]),
        ]
        for email, name, pw, role, org_id, projs in defaults:
            uid = f"USR-SEED-{role.upper()[:6]}-01"
            user = AuthUser(
                id=uid,
                email=email,
                display_name=name,
                password_hash=hash_password(pw),
                role=role,
                org_id=org_id,
                project_ids=projs,
                worker_id="WRK-DEMO-0001" if role == "worker" else None,
            )
            self._users[uid] = user
            self._by_email[email] = uid

    def _sign(self, payload: dict) -> str:
        hdr = base64.urlsafe_b64encode(json.dumps({"alg": "HS256"}).encode()).rstrip(b"=").decode()
        body = base64.urlsafe_b64encode(json.dumps(payload).encode()).rstrip(b"=").decode()
        msg = f"{hdr}.{body}".encode()
        sig = base64.urlsafe_b64encode(hmac.new(self._secret, msg, hashlib.sha256).digest()).rstrip(b"=").decode()
        return f"{hdr}.{body}.{sig}"

    def _verify(self, token: str, expected_type: str) -> dict:
        try:
            hdr, body, sig_b64 = token.split(".")
        except ValueError as exc:
            raise FastApiAuthError(401, "INVALID_TOKEN", "Malformed token.") from exc

        expected_sig = base64.urlsafe_b64encode(
            hmac.new(self._secret, f"{hdr}.{body}".encode(), hashlib.sha256).digest()
        ).rstrip(b"=").decode()
        if not hmac.compare_digest(sig_b64, expected_sig):
            raise FastApiAuthError(401, "INVALID_SIGNATURE", "Invalid token signature.")

        padded = body + "=" * (-len(body) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded))
        if payload.get("type") != expected_type:
            raise FastApiAuthError(401, "INVALID_TOKEN_TYPE", "Unexpected token type.")
        if int(payload.get("exp", 0)) <= int(time.time()):
            raise FastApiAuthError(401, "TOKEN_EXPIRED", "Authentication token has expired.")
        return payload

    def _issue(self, user: AuthUser, existing_sid: Optional[str] = None) -> dict:
        now = int(time.time())
        sid = existing_sid or f"SES-{uuid.uuid4()}"
        refresh_jti = str(uuid.uuid4())
        access_exp = now + self._access_ttl
        refresh_exp = now + self._refresh_ttl

        self._sessions[sid] = AuthSession(
            id=sid,
            user_id=user.id,
            role=user.role,
            org_id=user.org_id,
            status="active",
            refresh_jti_hash=sha256_canonical(refresh_jti),
            access_exp=access_exp,
            refresh_exp=refresh_exp,
        )
        access_token = self._sign(
            {
                "type": "access",
                "sub": user.id,
                "sid": sid,
                "jti": str(uuid.uuid4()),
                "role": user.role,
                "org_id": user.org_id,
                "project_ids": user.project_ids,
                "iat": now,
                "exp": access_exp,
            }
        )
        refresh_token = self._sign(
            {
                "type": "refresh",
                "sub": user.id,
                "sid": sid,
                "jti": refresh_jti,
                "iat": now,
                "exp": refresh_exp,
            }
        )
        return {"access_token": access_token, "refresh_token": refresh_token, "session_id": sid}

    def bootstrap_admin(self, email: str, display_name: str, password: str) -> dict:
        if self.admin_claimed:
            raise FastApiAuthError(409, "ADMIN_ALREADY_CLAIMED", "Admin already claimed.")
        errs = validate_password_strength(password, email)
        if errs:
            raise FastApiAuthError(400, "WEAK_PASSWORD", errs[0])
        uid = f"USR-{uuid.uuid4().hex[:8].upper()}"
        user = AuthUser(
            id=uid,
            email=email.strip().lower(),
            display_name=display_name,
            password_hash=hash_password(password),
            role="platform_super_admin",
            org_id="org-owner-01",
            project_ids=["PROJ-MUM-01", "PROJ-DEL-02"],
        )
        self._users[uid] = user
        self._by_email[user.email] = uid
        self.admin_claimed = True
        return {"user": user, **self._issue(user)}

    def register(self, email: str, display_name: str, password: str, role: str, org_id: str, project_ids: list[str]) -> dict:
        if role not in USER_ROLES or role not in SELF_REGISTER_ALLOWED_ROLES or role in ELEVATED_GOVERNANCE_ROLES:
            raise FastApiAuthError(403, "PRIVILEGE_ESCALATION_DENIED", f"Role '{role}' cannot be self-assigned.")
        norm = email.strip().lower()
        if norm in self._by_email:
            raise FastApiAuthError(409, "EMAIL_EXISTS", "Email already registered.")
        errs = validate_password_strength(password, norm)
        if errs:
            raise FastApiAuthError(400, "WEAK_PASSWORD", errs[0])
        uid = f"USR-{uuid.uuid4().hex[:8].upper()}"
        user = AuthUser(
            id=uid,
            email=norm,
            display_name=display_name,
            password_hash=hash_password(password),
            role=role,
            org_id=org_id,
            project_ids=project_ids,
            worker_id="WRK-DEMO-0001" if role == "worker" else None,
        )
        self._users[uid] = user
        self._by_email[norm] = uid
        return {"user": user, **self._issue(user)}

    def login(self, email: str, password: str) -> dict:
        uid = self._by_email.get(email.strip().lower())
        user = self._users.get(uid) if uid else None
        if not user or not verify_password(password, user.password_hash):
            raise FastApiAuthError(401, "INVALID_CREDENTIALS", "Invalid email or password.")
        if user.status != "active":
            raise FastApiAuthError(403, f"ACCOUNT_{user.status.upper()}", f"Account is {user.status}.")
        return {"user": user, **self._issue(user)}

    def login_demo_persona(self, persona: str) -> dict:
        mapping = {
            "platform_admin": "admin@niyamsetu.gov.in",
            "organization_manager": "contractor@bharatbuild.in",
            "training_provider": "provider@ncsa.edu.in",
            "worker": "worker@niyamsetu.in",
        }
        target = mapping.get(persona)
        if not target:
            raise FastApiAuthError(400, "INVALID_DEMO_PERSONA", f"Unknown demo persona '{persona}'.")
        uid = self._by_email.get(target)
        user = self._users.get(uid) if uid else None
        if not user:
            raise FastApiAuthError(500, "DEMO_USER_NOT_SEEDED", f"Demo user '{target}' not seeded.")
        if user.status != "active":
            raise FastApiAuthError(403, "ACCOUNT_SUSPENDED", "Demo account is inactive.")
        return {"user": user, **self._issue(user)}

    def authenticate_access(self, token: str) -> tuple[AuthUser, AuthSession]:
        payload = self._verify(token, "access")
        session = self._sessions.get(payload["sid"])
        if not session or session.status != "active":
            raise FastApiAuthError(401, "SESSION_REVOKED", "Session is revoked or missing.")
        user = self._users.get(payload["sub"])
        if not user or user.status != "active":
            raise FastApiAuthError(403, "ACCOUNT_SUSPENDED", "Account is not active.")
        return user, session

    def refresh(self, refresh_token: str) -> dict:
        payload = self._verify(refresh_token, "refresh")
        session = self._sessions.get(payload["sid"])
        if not session or session.status != "active":
            raise FastApiAuthError(401, "SESSION_REVOKED", "Refresh session revoked.")
        if sha256_canonical(payload["jti"]) != session.refresh_jti_hash:
            session.status = "revoked"
            raise FastApiAuthError(401, "REFRESH_REUSE_DETECTED", "Refresh token reuse detected.")
        user = self._users.get(payload["sub"])
        if not user or user.status != "active":
            session.status = "revoked"
            raise FastApiAuthError(403, "ACCOUNT_SUSPENDED", "Account is suspended.")
        return {"user": user, **self._issue(user, existing_sid=session.id)}

    def logout(self, session_id: str) -> None:
        if session_id in self._sessions:
            self._sessions[session_id].status = "revoked"

    def set_account_status(self, actor: AuthUser, target_user_id: str, status: str) -> AuthUser:
        if actor.role not in {"platform_super_admin", "security_officer"}:
            raise FastApiAuthError(403, "FORBIDDEN", "Insufficient role for status management.")
        target = self._users.get(target_user_id)
        if not target:
            raise FastApiAuthError(404, "NOT_FOUND", "User not found.")
        if actor.id == target.id and status != "active":
            raise FastApiAuthError(403, "SELF_SUSPEND_DENIED", "Cannot suspend own account.")
        target.status = status
        if status != "active":
            for s in self._sessions.values():
                if s.user_id == target.id:
                    s.status = "revoked"
        return target

    def require_permission(self, user: AuthUser, permission: str) -> None:
        if not has_permission(user.role, permission):
            raise FastApiAuthError(403, "RBAC_FORBIDDEN", f"Role '{user.role}' lacks '{permission}'.")


auth_manager = FastApiAuthManager()
