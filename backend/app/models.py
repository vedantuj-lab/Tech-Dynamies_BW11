"""Complete normalized 31-table SQLAlchemy 2.0 ORM for NIYAMSETU – SITE TRUST.

Covers all 29 domain modules with organization-level tenant isolation, composite unique
constraints, domain check constraints, lifecycle state tracking, encrypted/blind-indexed
sensitive data protection, and full relational navigation.
"""

from __future__ import annotations

import datetime as dt
import uuid
from typing import Any, Optional

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    JSON,
    LargeBinary,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

JSONB_VARIANT = JSONB().with_variant(JSON(), "sqlite")


def utc_now() -> dt.datetime:
    return dt.datetime.now(dt.timezone.utc)


class Base(DeclarativeBase):
    pass


class TimestampMixin:
    created_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, server_default=func.now(), nullable=False
    )
    updated_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        onupdate=utc_now,
        server_default=func.now(),
        nullable=False,
    )


class LifecycleMixin:
    lifecycle_state: Mapped[str] = mapped_column(
        String(32), default="active", server_default="active", nullable=False
    )
    archived_at: Mapped[Optional[dt.datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    deleted_at: Mapped[Optional[dt.datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    version: Mapped[int] = mapped_column(
        Integer, default=1, server_default="1", nullable=False
    )


# ---------------------------------------------------------------------------
# 1. Users, Organizations, Memberships, Roles & Permissions
# ---------------------------------------------------------------------------


class User(TimestampMixin, LifecycleMixin, Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint(
            "status IN ('active', 'invited', 'suspended', 'deactivated')",
            name="ck_users_status",
        ),
        Index("ix_users_status", "status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    email: Mapped[str] = mapped_column(String(254), unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    display_name: Mapped[str] = mapped_column(String(120), nullable=False)
    phone_hmac: Mapped[Optional[str]] = mapped_column(
        String(128), unique=True, nullable=True
    )
    status: Mapped[str] = mapped_column(
        String(32), default="active", server_default="active", nullable=False
    )
    is_service_account: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="false", nullable=False
    )
    last_login_at: Mapped[Optional[dt.datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    memberships: Mapped[list["OrganizationMembership"]] = relationship(
        back_populates="user",
        foreign_keys="OrganizationMembership.user_id",
        cascade="all, delete-orphan",
    )
    worker_profile: Mapped[Optional["Worker"]] = relationship(
        back_populates="user",
        uselist=False,
        foreign_keys="Worker.user_id",
    )


class Organization(TimestampMixin, LifecycleMixin, Base):
    __tablename__ = "organizations"
    __table_args__ = (
        CheckConstraint(
            "category IN ('infrastructure_owner', 'principal_contractor', 'subcontractor', "
            "'workforce_agency', 'training_provider', 'verifier_agency', 'independent_auditor')",
            name="ck_organizations_category",
        ),
        CheckConstraint(
            "trust_status IN ('pending_verification', 'verified', 'suspended', 'revoked')",
            name="ck_organizations_trust_status",
        ),
        Index("ix_organizations_category_state", "category", "state"),
        Index("ix_organizations_trust_status", "trust_status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    slug: Mapped[str] = mapped_column(String(96), unique=True, nullable=False)
    category: Mapped[str] = mapped_column(String(64), nullable=False)
    gstin_or_cin: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    state: Mapped[str] = mapped_column(String(80), nullable=False)
    trust_status: Mapped[str] = mapped_column(
        String(32),
        default="pending_verification",
        server_default="pending_verification",
        nullable=False,
    )
    is_verified: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="false", nullable=False
    )

    memberships: Mapped[list["OrganizationMembership"]] = relationship(
        back_populates="organization",
        foreign_keys="OrganizationMembership.tenant_org_id",
        cascade="all, delete-orphan",
    )
    projects: Mapped[list["Project"]] = relationship(
        back_populates="owner_organization",
        foreign_keys="Project.tenant_org_id",
    )
    issuer_profile: Mapped[Optional["Issuer"]] = relationship(
        back_populates="organization",
        uselist=False,
        foreign_keys="Issuer.tenant_org_id",
    )


class Role(TimestampMixin, Base):
    __tablename__ = "roles"
    __table_args__ = (
        CheckConstraint(
            "scope IN ('platform', 'organization', 'project', 'worker')",
            name="ck_roles_scope",
        ),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(96), unique=True, nullable=False)
    scope: Mapped[str] = mapped_column(String(32), nullable=False)
    description: Mapped[str] = mapped_column(String(240), nullable=False)
    is_system: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default="true", nullable=False
    )

    role_permissions: Mapped[list["RolePermission"]] = relationship(
        back_populates="role",
        cascade="all, delete-orphan",
    )


class Permission(TimestampMixin, Base):
    __tablename__ = "permissions"
    __table_args__ = (
        UniqueConstraint("resource", "action", name="uq_permissions_resource_action"),
        Index("ix_permissions_resource", "resource"),
    )

    id: Mapped[str] = mapped_column(String(96), primary_key=True)
    resource: Mapped[str] = mapped_column(String(64), nullable=False)
    action: Mapped[str] = mapped_column(String(64), nullable=False)
    description: Mapped[str] = mapped_column(String(240), nullable=False)

    role_permissions: Mapped[list["RolePermission"]] = relationship(
        back_populates="permission",
        cascade="all, delete-orphan",
    )


class RolePermission(TimestampMixin, Base):
    __tablename__ = "role_permissions"
    __table_args__ = (
        UniqueConstraint("role_id", "permission_id", name="uq_role_permissions_pair"),
        Index("ix_role_permissions_role_id", "role_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    role_id: Mapped[str] = mapped_column(
        ForeignKey("roles.id", ondelete="CASCADE"), nullable=False
    )
    permission_id: Mapped[str] = mapped_column(
        ForeignKey("permissions.id", ondelete="CASCADE"), nullable=False
    )
    constraint_expression: Mapped[dict[str, Any]] = mapped_column(
        JSONB_VARIANT, default=dict, nullable=False
    )

    role: Mapped["Role"] = relationship(back_populates="role_permissions")
    permission: Mapped["Permission"] = relationship(back_populates="role_permissions")


class OrganizationMembership(TimestampMixin, LifecycleMixin, Base):
    __tablename__ = "organization_memberships"
    __table_args__ = (
        UniqueConstraint(
            "tenant_org_id", "user_id", "role_id", name="uq_org_membership_user_role"
        ),
        CheckConstraint(
            "status IN ('active', 'invited', 'suspended', 'revoked')",
            name="ck_org_memberships_status",
        ),
        Index("ix_org_memberships_tenant_user", "tenant_org_id", "user_id"),
        Index("ix_org_memberships_user_id", "user_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_org_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    role_id: Mapped[str] = mapped_column(
        ForeignKey("roles.id", ondelete="RESTRICT"), nullable=False
    )
    status: Mapped[str] = mapped_column(
        String(32), default="active", server_default="active", nullable=False
    )
    invited_by_user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    joined_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, server_default=func.now(), nullable=False
    )
    revoked_at: Mapped[Optional[dt.datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    organization: Mapped["Organization"] = relationship(
        back_populates="memberships", foreign_keys=[tenant_org_id]
    )
    user: Mapped["User"] = relationship(
        back_populates="memberships", foreign_keys=[user_id]
    )
    role: Mapped["Role"] = relationship()


# ---------------------------------------------------------------------------
# 2. Projects & Project Memberships
# ---------------------------------------------------------------------------


class Project(TimestampMixin, LifecycleMixin, Base):
    __tablename__ = "projects"
    __table_args__ = (
        CheckConstraint(
            "status IN ('planned', 'active', 'suspended', 'completed', 'closed')",
            name="ck_projects_status",
        ),
        Index("ix_projects_tenant_status", "tenant_org_id", "status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_org_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False
    )
    code: Mapped[str] = mapped_column(String(48), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    location: Mapped[str] = mapped_column(String(120), nullable=False)
    state: Mapped[str] = mapped_column(String(80), nullable=False)
    status: Mapped[str] = mapped_column(
        String(32), default="active", server_default="active", nullable=False
    )
    starts_at: Mapped[Optional[dt.datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    ends_at: Mapped[Optional[dt.datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    owner_organization: Mapped["Organization"] = relationship(
        back_populates="projects", foreign_keys=[tenant_org_id]
    )
    memberships: Mapped[list["ProjectMembership"]] = relationship(
        back_populates="project", cascade="all, delete-orphan"
    )
    worker_identifiers: Mapped[list["WorkerIdentifier"]] = relationship(
        back_populates="project"
    )


class ProjectMembership(TimestampMixin, LifecycleMixin, Base):
    __tablename__ = "project_memberships"
    __table_args__ = (
        UniqueConstraint(
            "project_id",
            "member_org_id",
            "user_id",
            name="uq_project_membership_scope",
        ),
        CheckConstraint(
            "status IN ('active', 'suspended', 'revoked', 'expired')",
            name="ck_project_memberships_status",
        ),
        Index("ix_project_memberships_tenant", "tenant_org_id", "project_id"),
        Index("ix_project_memberships_member_org", "member_org_id", "status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    project_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), nullable=False
    )
    tenant_org_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False
    )
    member_org_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False
    )
    user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    role_id: Mapped[str] = mapped_column(
        ForeignKey("roles.id", ondelete="RESTRICT"), nullable=False
    )
    assignment_scope: Mapped[str] = mapped_column(
        String(48), default="organization_contractor", nullable=False
    )
    status: Mapped[str] = mapped_column(
        String(32), default="active", server_default="active", nullable=False
    )
    assigned_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, server_default=func.now(), nullable=False
    )
    expires_at: Mapped[Optional[dt.datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    revoked_at: Mapped[Optional[dt.datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    project: Mapped["Project"] = relationship(back_populates="memberships")
    member_organization: Mapped["Organization"] = relationship(
        foreign_keys=[member_org_id]
    )
    user: Mapped[Optional["User"]] = relationship(foreign_keys=[user_id])
    role: Mapped["Role"] = relationship()


# ---------------------------------------------------------------------------
# 3. Workers & Pairwise Worker Identifiers
# ---------------------------------------------------------------------------


class Worker(TimestampMixin, LifecycleMixin, Base):
    __tablename__ = "workers"
    __table_args__ = (
        CheckConstraint(
            "identity_status IN ('active', 'pending_verification', 'suspended', 'erased')",
            name="ck_workers_identity_status",
        ),
        Index("ix_workers_tenant_org", "tenant_org_id", "identity_status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_org_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), unique=True, nullable=False
    )
    synthetic_ref: Mapped[str] = mapped_column(
        String(48), unique=True, nullable=False
    )
    primary_trade: Mapped[str] = mapped_column(String(100), nullable=False)
    home_state: Mapped[str] = mapped_column(String(80), nullable=False)
    identity_status: Mapped[str] = mapped_column(
        String(32), default="active", server_default="active", nullable=False
    )
    encrypted_pii_blob: Mapped[Optional[bytes]] = mapped_column(
        LargeBinary, nullable=True
    )
    pii_key_version: Mapped[int] = mapped_column(
        Integer, default=1, server_default="1", nullable=False
    )
    pii_hmac_digest: Mapped[str] = mapped_column(
        String(128), unique=True, nullable=False
    )
    erased_at: Mapped[Optional[dt.datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    user: Mapped["User"] = relationship(
        back_populates="worker_profile", foreign_keys=[user_id]
    )
    identifiers: Mapped[list["WorkerIdentifier"]] = relationship(
        back_populates="worker", cascade="all, delete-orphan"
    )
    credentials: Mapped[list["Credential"]] = relationship(back_populates="worker")
    authorizations: Mapped[list["Authorization"]] = relationship(
        back_populates="worker"
    )
    grievances: Mapped[list["Grievance"]] = relationship(back_populates="worker")


class WorkerIdentifier(TimestampMixin, LifecycleMixin, Base):
    __tablename__ = "worker_identifiers"
    __table_args__ = (
        UniqueConstraint(
            "worker_id",
            "project_id",
            "identifier_type",
            name="uq_worker_identifier_project",
        ),
        CheckConstraint(
            "status IN ('active', 'rotated', 'revoked')",
            name="ck_worker_identifiers_status",
        ),
        Index("ix_worker_identifiers_tenant_project", "tenant_org_id", "project_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_org_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False
    )
    worker_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("workers.id", ondelete="CASCADE"), nullable=False
    )
    project_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), nullable=False
    )
    pairwise_did: Mapped[str] = mapped_column(
        String(200), unique=True, nullable=False
    )
    identifier_type: Mapped[str] = mapped_column(
        String(48), default="did_pairwise_project", nullable=False
    )
    status: Mapped[str] = mapped_column(
        String(32), default="active", server_default="active", nullable=False
    )
    issued_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, server_default=func.now(), nullable=False
    )
    revoked_at: Mapped[Optional[dt.datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    worker: Mapped["Worker"] = relationship(back_populates="identifiers")
    project: Mapped["Project"] = relationship(back_populates="worker_identifiers")


# ---------------------------------------------------------------------------
# 4. Issuers, Issuer Keys, Templates, Credentials, Claims, Status, Presentations
# ---------------------------------------------------------------------------


class Issuer(TimestampMixin, LifecycleMixin, Base):
    __tablename__ = "issuers"
    __table_args__ = (
        CheckConstraint(
            "trust_status IN ('pending_verification', 'accredited', 'suspended', 'revoked')",
            name="ck_issuers_trust_status",
        ),
        Index("ix_issuers_trust_status", "trust_status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_org_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="RESTRICT"), unique=True, nullable=False
    )
    accreditation_ref: Mapped[str] = mapped_column(
        String(80), unique=True, nullable=False
    )
    issuer_did: Mapped[str] = mapped_column(String(200), unique=True, nullable=False)
    authorized_categories: Mapped[list[str]] = mapped_column(
        JSONB_VARIANT, nullable=False
    )
    trust_status: Mapped[str] = mapped_column(
        String(32),
        default="pending_verification",
        server_default="pending_verification",
        nullable=False,
    )
    verified_by_user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    verified_at: Mapped[Optional[dt.datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    suspended_at: Mapped[Optional[dt.datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    organization: Mapped["Organization"] = relationship(
        back_populates="issuer_profile", foreign_keys=[tenant_org_id]
    )
    keys: Mapped[list["IssuerKey"]] = relationship(
        back_populates="issuer", cascade="all, delete-orphan"
    )
    credentials: Mapped[list["Credential"]] = relationship(back_populates="issuer")


class IssuerKey(TimestampMixin, LifecycleMixin, Base):
    __tablename__ = "issuer_keys"
    __table_args__ = (
        CheckConstraint(
            "status IN ('active', 'rotated', 'revoked')",
            name="ck_issuer_keys_status",
        ),
        Index("ix_issuer_keys_issuer_status", "issuer_id", "status"),
        Index("ix_issuer_keys_tenant", "tenant_org_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_org_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False
    )
    issuer_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("issuers.id", ondelete="CASCADE"), nullable=False
    )
    key_id: Mapped[str] = mapped_column(String(160), unique=True, nullable=False)
    algorithm: Mapped[str] = mapped_column(
        String(32), default="Ed25519", server_default="Ed25519", nullable=False
    )
    public_key_pem: Mapped[str] = mapped_column(Text, nullable=False)
    public_key_fingerprint: Mapped[str] = mapped_column(
        String(128), unique=True, nullable=False
    )
    status: Mapped[str] = mapped_column(
        String(32), default="active", server_default="active", nullable=False
    )
    valid_from: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, server_default=func.now(), nullable=False
    )
    valid_until: Mapped[Optional[dt.datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    rotated_at: Mapped[Optional[dt.datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    revoked_at: Mapped[Optional[dt.datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    issuer: Mapped["Issuer"] = relationship(back_populates="keys")


class CredentialTemplate(TimestampMixin, LifecycleMixin, Base):
    __tablename__ = "credential_templates"
    __table_args__ = (
        CheckConstraint(
            "default_validity_days > 0",
            name="ck_credential_templates_validity_positive",
        ),
        CheckConstraint(
            "status IN ('draft', 'active', 'deprecated')",
            name="ck_credential_templates_status",
        ),
        Index("ix_credential_templates_category", "category", "status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_org_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        ForeignKey("organizations.id", ondelete="SET NULL"), nullable=True
    )
    code: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    category: Mapped[str] = mapped_column(String(80), nullable=False)
    schema_uri: Mapped[str] = mapped_column(String(240), nullable=False)
    claim_definitions: Mapped[dict[str, Any]] = mapped_column(
        JSONB_VARIANT, nullable=False
    )
    allowed_selective_claims: Mapped[list[str]] = mapped_column(
        JSONB_VARIANT, nullable=False
    )
    default_validity_days: Mapped[int] = mapped_column(
        Integer, default=365, nullable=False
    )
    status: Mapped[str] = mapped_column(
        String(32), default="active", server_default="active", nullable=False
    )


class Credential(TimestampMixin, LifecycleMixin, Base):
    __tablename__ = "credentials"
    __table_args__ = (
        CheckConstraint(
            "expiration_date > issuance_date",
            name="ck_credentials_expiration_after_issuance",
        ),
        CheckConstraint(
            "lifecycle_status IN ('active', 'suspended', 'revoked', 'expired')",
            name="ck_credentials_lifecycle_status",
        ),
        Index("ix_credentials_tenant_worker", "tenant_org_id", "worker_id"),
        Index("ix_credentials_issuer_category", "issuer_id", "category"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_org_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False
    )
    worker_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("workers.id", ondelete="RESTRICT"), nullable=False
    )
    issuer_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("issuers.id", ondelete="RESTRICT"), nullable=False
    )
    issuer_key_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("issuer_keys.id", ondelete="RESTRICT"), nullable=False
    )
    template_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        ForeignKey("credential_templates.id", ondelete="SET NULL"), nullable=True
    )
    credential_urn: Mapped[str] = mapped_column(
        String(160), unique=True, nullable=False
    )
    category: Mapped[str] = mapped_column(String(80), nullable=False)
    proof_envelope: Mapped[dict[str, Any]] = mapped_column(
        JSONB_VARIANT, nullable=False
    )
    lifecycle_status: Mapped[str] = mapped_column(
        String(32), default="active", server_default="active", nullable=False
    )
    issuance_date: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    expiration_date: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    revoked_at: Mapped[Optional[dt.datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    worker: Mapped["Worker"] = relationship(back_populates="credentials")
    issuer: Mapped["Issuer"] = relationship(back_populates="credentials")
    issuer_key: Mapped["IssuerKey"] = relationship()
    template: Mapped[Optional["CredentialTemplate"]] = relationship()
    claims: Mapped[list["CredentialClaim"]] = relationship(
        back_populates="credential", cascade="all, delete-orphan"
    )
    status_entry: Mapped[Optional["CredentialStatus"]] = relationship(
        back_populates="credential", uselist=False, cascade="all, delete-orphan"
    )
    presentations: Mapped[list["CredentialPresentation"]] = relationship(
        back_populates="credential"
    )


class CredentialClaim(TimestampMixin, Base):
    __tablename__ = "credential_claims"
    __table_args__ = (
        UniqueConstraint(
            "credential_id", "claim_name", name="uq_credential_claims_name"
        ),
        Index("ix_credential_claims_tenant", "tenant_org_id", "credential_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_org_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False
    )
    credential_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("credentials.id", ondelete="CASCADE"), nullable=False
    )
    claim_name: Mapped[str] = mapped_column(String(80), nullable=False)
    claim_value_encrypted: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    salt_encrypted: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    commitment_hash: Mapped[str] = mapped_column(String(128), nullable=False)
    is_sensitive_pii: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="false", nullable=False
    )

    credential: Mapped["Credential"] = relationship(back_populates="claims")


class CredentialStatus(TimestampMixin, Base):
    __tablename__ = "credential_status"
    __table_args__ = (
        UniqueConstraint(
            "status_list_id",
            "status_list_index",
            name="uq_credential_status_list_position",
        ),
        CheckConstraint(
            "lifecycle_status IN ('active', 'suspended', 'revoked', 'expired')",
            name="ck_credential_status_lifecycle",
        ),
        CheckConstraint(
            "status_list_index >= 0",
            name="ck_credential_status_index_nonneg",
        ),
        Index("ix_credential_status_tenant", "tenant_org_id", "lifecycle_status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_org_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False
    )
    credential_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("credentials.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    status_list_id: Mapped[str] = mapped_column(
        String(120), default="niyamsetu-bitstring-2026-v1", nullable=False
    )
    status_list_index: Mapped[int] = mapped_column(Integer, nullable=False)
    lifecycle_status: Mapped[str] = mapped_column(
        String(32), default="active", server_default="active", nullable=False
    )
    revocation_reason: Mapped[Optional[str]] = mapped_column(
        String(240), nullable=True
    )
    list_version: Mapped[int] = mapped_column(
        Integer, default=1, server_default="1", nullable=False
    )
    compressed_bitstring_ref: Mapped[str] = mapped_column(String(128), nullable=False)
    last_synced_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, server_default=func.now(), nullable=False
    )

    credential: Mapped["Credential"] = relationship(back_populates="status_entry")


class CredentialPresentation(TimestampMixin, Base):
    __tablename__ = "credential_presentations"
    __table_args__ = (
        Index("ix_presentations_tenant_project", "tenant_org_id", "project_id"),
        Index("ix_presentations_worker", "worker_id", "presented_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_org_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False
    )
    credential_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("credentials.id", ondelete="RESTRICT"), nullable=False
    )
    worker_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("workers.id", ondelete="RESTRICT"), nullable=False
    )
    verifier_org_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False
    )
    project_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("projects.id", ondelete="RESTRICT"), nullable=False
    )
    presentation_nonce: Mapped[str] = mapped_column(
        String(128), unique=True, nullable=False
    )
    disclosed_claim_names: Mapped[list[str]] = mapped_column(
        JSONB_VARIANT, nullable=False
    )
    disclosed_claims_payload: Mapped[dict[str, Any]] = mapped_column(
        JSONB_VARIANT, nullable=False
    )
    verified: Mapped[bool] = mapped_column(Boolean, nullable=False)
    status_check_passed: Mapped[bool] = mapped_column(Boolean, nullable=False)
    failure_reason: Mapped[Optional[str]] = mapped_column(String(240), nullable=True)
    presented_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, server_default=func.now(), nullable=False
    )

    credential: Mapped["Credential"] = relationship(back_populates="presentations")
    verifier_organization: Mapped["Organization"] = relationship(
        foreign_keys=[verifier_org_id]
    )
    project: Mapped["Project"] = relationship()


# ---------------------------------------------------------------------------
# 5. Purpose-Bound Data Exchange, Authorizations & Receipts
# ---------------------------------------------------------------------------


class AuthorizationPolicy(TimestampMixin, LifecycleMixin, Base):
    __tablename__ = "authorization_policies"
    __table_args__ = (
        CheckConstraint(
            "lawful_basis IN ('consent', 'legal_obligation', 'employment_safety_statutory')",
            name="ck_auth_policies_lawful_basis",
        ),
        CheckConstraint(
            "max_ttl_hours > 0",
            name="ck_auth_policies_ttl_positive",
        ),
        Index("ix_auth_policies_tenant_cat", "tenant_org_id", "data_category"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_org_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), nullable=True
    )
    policy_code: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    data_category: Mapped[str] = mapped_column(String(64), nullable=False)
    allowed_roles: Mapped[list[str]] = mapped_column(JSONB_VARIANT, nullable=False)
    allowed_claims: Mapped[list[str]] = mapped_column(JSONB_VARIANT, nullable=False)
    forbidden_claims: Mapped[list[str]] = mapped_column(JSONB_VARIANT, nullable=False)
    lawful_basis: Mapped[str] = mapped_column(String(64), nullable=False)
    max_ttl_hours: Mapped[int] = mapped_column(Integer, default=24, nullable=False)
    status: Mapped[str] = mapped_column(
        String(32), default="active", server_default="active", nullable=False
    )


class DataRequest(TimestampMixin, Base):
    __tablename__ = "data_requests"
    __table_args__ = (
        CheckConstraint(
            "decision IN ('APPROVED', 'DENIED', 'PENDING_HUMAN_REVIEW')",
            name="ck_data_requests_decision",
        ),
        CheckConstraint(
            "lawful_basis IN ('consent', 'legal_obligation', 'employment_safety_statutory')",
            name="ck_data_requests_lawful_basis",
        ),
        Index("ix_data_requests_tenant_project", "tenant_org_id", "project_id"),
        Index("ix_data_requests_worker", "worker_id", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_org_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False
    )
    project_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("projects.id", ondelete="RESTRICT"), nullable=False
    )
    worker_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("workers.id", ondelete="RESTRICT"), nullable=False
    )
    requested_by_user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    data_category: Mapped[str] = mapped_column(String(64), nullable=False)
    requested_claims: Mapped[list[str]] = mapped_column(JSONB_VARIANT, nullable=False)
    purpose: Mapped[str] = mapped_column(String(240), nullable=False)
    lawful_basis: Mapped[str] = mapped_column(String(64), nullable=False)
    decision: Mapped[str] = mapped_column(String(32), nullable=False)
    policy_trace: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB_VARIANT, nullable=False
    )
    expires_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    decided_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, server_default=func.now(), nullable=False
    )

    disclosure_receipt: Mapped[Optional["DisclosureReceipt"]] = relationship(
        back_populates="data_request", uselist=False, cascade="all, delete-orphan"
    )
    worker: Mapped["Worker"] = relationship()
    project: Mapped["Project"] = relationship()


class DisclosureReceipt(TimestampMixin, Base):
    __tablename__ = "disclosure_receipts"
    __table_args__ = (
        Index("ix_disclosure_receipts_tenant_worker", "tenant_org_id", "worker_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_org_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False
    )
    data_request_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("data_requests.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    worker_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("workers.id", ondelete="RESTRICT"), nullable=False
    )
    project_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("projects.id", ondelete="RESTRICT"), nullable=False
    )
    approved_claims: Mapped[list[str]] = mapped_column(JSONB_VARIANT, nullable=False)
    blocked_claims: Mapped[list[str]] = mapped_column(JSONB_VARIANT, nullable=False)
    receipt_hash: Mapped[str] = mapped_column(String(128), unique=True, nullable=False)
    issued_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, server_default=func.now(), nullable=False
    )
    expires_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )

    data_request: Mapped["DataRequest"] = relationship(
        back_populates="disclosure_receipt"
    )


class Authorization(TimestampMixin, LifecycleMixin, Base):
    __tablename__ = "authorizations"
    __table_args__ = (
        CheckConstraint(
            "status IN ('active', 'revoked', 'expired')",
            name="ck_authorizations_status",
        ),
        Index(
            "ix_authorizations_worker_project",
            "worker_id",
            "project_id",
            "status",
        ),
        Index("ix_authorizations_tenant", "tenant_org_id", "status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_org_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False
    )
    worker_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("workers.id", ondelete="RESTRICT"), nullable=False
    )
    project_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("projects.id", ondelete="RESTRICT"), nullable=False
    )
    policy_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        ForeignKey("authorization_policies.id", ondelete="SET NULL"), nullable=True
    )
    granted_claims: Mapped[list[str]] = mapped_column(JSONB_VARIANT, nullable=False)
    purpose: Mapped[str] = mapped_column(String(240), nullable=False)
    status: Mapped[str] = mapped_column(
        String(32), default="active", server_default="active", nullable=False
    )
    granted_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, server_default=func.now(), nullable=False
    )
    expires_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    revoked_at: Mapped[Optional[dt.datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    revocation_reason: Mapped[Optional[str]] = mapped_column(
        String(240), nullable=True
    )

    worker: Mapped["Worker"] = relationship(back_populates="authorizations")
    project: Mapped["Project"] = relationship()
    policy: Mapped[Optional["AuthorizationPolicy"]] = relationship()


# ---------------------------------------------------------------------------
# 6. Retention Policies & Deletion Tasks
# ---------------------------------------------------------------------------


class RetentionPolicy(TimestampMixin, LifecycleMixin, Base):
    __tablename__ = "retention_policies"
    __table_args__ = (
        CheckConstraint(
            "retention_days > 0",
            name="ck_retention_policies_days_positive",
        ),
        Index("ix_retention_policies_tenant_cat", "tenant_org_id", "data_category"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_org_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), nullable=True
    )
    policy_code: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    data_category: Mapped[str] = mapped_column(String(120), nullable=False)
    retention_days: Mapped[int] = mapped_column(Integer, nullable=False)
    legal_basis: Mapped[str] = mapped_column(String(160), nullable=False)
    auto_anonymize: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default="true", nullable=False
    )
    status: Mapped[str] = mapped_column(
        String(32), default="active", server_default="active", nullable=False
    )


class DeletionTask(TimestampMixin, Base):
    __tablename__ = "deletion_tasks"
    __table_args__ = (
        CheckConstraint(
            "action_type IN ('erase_pii', 'anonymize', 'purge_receipt')",
            name="ck_deletion_tasks_action_type",
        ),
        CheckConstraint(
            "status IN ('pending_review', 'approved', 'executed', 'blocked_legal_hold')",
            name="ck_deletion_tasks_status",
        ),
        Index("ix_deletion_tasks_tenant_status", "tenant_org_id", "status"),
        Index("ix_deletion_tasks_worker", "worker_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_org_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False
    )
    worker_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("workers.id", ondelete="RESTRICT"), nullable=False
    )
    retention_policy_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        ForeignKey("retention_policies.id", ondelete="SET NULL"), nullable=True
    )
    target_table: Mapped[str] = mapped_column(String(64), nullable=False)
    target_record_id: Mapped[str] = mapped_column(String(64), nullable=False)
    action_type: Mapped[str] = mapped_column(String(64), nullable=False)
    legal_hold: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="false", nullable=False
    )
    legal_hold_reason: Mapped[Optional[str]] = mapped_column(
        String(240), nullable=True
    )
    status: Mapped[str] = mapped_column(
        String(32),
        default="pending_review",
        server_default="pending_review",
        nullable=False,
    )
    eligible_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    executed_at: Mapped[Optional[dt.datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    executed_by_user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    worker: Mapped["Worker"] = relationship(foreign_keys=[worker_id])
    retention_policy: Mapped[Optional["RetentionPolicy"]] = relationship()


# ---------------------------------------------------------------------------
# 7. Evidence Vault, Evidence Versions, Audit Events & Anomaly Events
# ---------------------------------------------------------------------------


class EvidenceRecord(Base):
    __tablename__ = "evidence_records"
    __table_args__ = (
        Index("ix_evidence_records_tenant_created", "tenant_org_id", "created_at"),
        Index("ix_evidence_records_event_type", "event_type"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_org_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False
    )
    sequence_num: Mapped[int] = mapped_column(BigInteger, unique=True, nullable=False)
    event_type: Mapped[str] = mapped_column(String(80), nullable=False)
    subject_entity_type: Mapped[str] = mapped_column(String(64), nullable=False)
    subject_entity_id: Mapped[str] = mapped_column(String(64), nullable=False)
    actor_user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    payload_hash: Mapped[str] = mapped_column(String(128), nullable=False)
    prev_hash: Mapped[str] = mapped_column(String(128), nullable=False)
    record_hash: Mapped[str] = mapped_column(String(128), unique=True, nullable=False)
    canonical_payload: Mapped[dict[str, Any]] = mapped_column(
        JSONB_VARIANT, nullable=False
    )
    created_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, server_default=func.now(), nullable=False
    )

    versions: Mapped[list["EvidenceVersion"]] = relationship(
        back_populates="evidence_record"
    )


class EvidenceVersion(Base):
    __tablename__ = "evidence_versions"
    __table_args__ = (
        UniqueConstraint(
            "evidence_id", "version_num", name="uq_evidence_versions_seq"
        ),
        Index("ix_evidence_versions_tenant", "tenant_org_id", "evidence_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_org_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False
    )
    evidence_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("evidence_records.id", ondelete="RESTRICT"), nullable=False
    )
    version_num: Mapped[int] = mapped_column(Integer, nullable=False)
    checkpoint_hmac: Mapped[str] = mapped_column(String(128), nullable=False)
    ed25519_signature: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    signer_key_id: Mapped[str] = mapped_column(String(120), nullable=False)
    verified_status: Mapped[str] = mapped_column(
        String(32), default="verified", server_default="verified", nullable=False
    )
    created_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, server_default=func.now(), nullable=False
    )

    evidence_record: Mapped["EvidenceRecord"] = relationship(
        back_populates="versions"
    )


class AuditEvent(Base):
    __tablename__ = "audit_events"
    __table_args__ = (
        CheckConstraint(
            "outcome IN ('allow', 'deny', 'error')",
            name="ck_audit_events_outcome",
        ),
        Index("ix_audit_events_tenant_created", "tenant_org_id", "created_at"),
        Index("ix_audit_events_action", "action"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_org_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False
    )
    actor_user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    actor_role: Mapped[str] = mapped_column(String(64), nullable=False)
    action: Mapped[str] = mapped_column(String(120), nullable=False)
    resource_type: Mapped[str] = mapped_column(String(64), nullable=False)
    resource_id: Mapped[str] = mapped_column(String(64), nullable=False)
    outcome: Mapped[str] = mapped_column(String(16), nullable=False)
    ip_hmac: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    request_id: Mapped[str] = mapped_column(String(64), nullable=False)
    metadata_json: Mapped[dict[str, Any]] = mapped_column(
        JSONB_VARIANT, default=dict, nullable=False
    )
    created_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, server_default=func.now(), nullable=False
    )


class AnomalyEvent(TimestampMixin, Base):
    __tablename__ = "anomaly_events"
    __table_args__ = (
        CheckConstraint(
            "anomaly_score >= 0.0 AND anomaly_score <= 1.0",
            name="ck_anomaly_events_score_range",
        ),
        CheckConstraint(
            "review_status IN ('OPEN', 'UNDER_REVIEW', 'CONFIRMED_INCIDENT', 'DISMISSED')",
            name="ck_anomaly_events_review_status",
        ),
        CheckConstraint(
            "human_only_flag = true",
            name="ck_anomaly_events_human_review_required",
        ),
        Index("ix_anomaly_events_tenant_status", "tenant_org_id", "review_status"),
        Index("ix_anomaly_events_detected", "detected_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_org_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False
    )
    actor_user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    project_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        ForeignKey("projects.id", ondelete="SET NULL"), nullable=True
    )
    anomaly_score: Mapped[float] = mapped_column(Float, nullable=False)
    isolation_forest_score: Mapped[float] = mapped_column(Float, nullable=False)
    lof_score: Mapped[float] = mapped_column(Float, nullable=False)
    z_score_max: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    risk_category: Mapped[str] = mapped_column(String(64), nullable=False)
    feature_snapshot: Mapped[dict[str, Any]] = mapped_column(
        JSONB_VARIANT, default=dict, nullable=False
    )
    review_status: Mapped[str] = mapped_column(
        String(32), default="OPEN", server_default="OPEN", nullable=False
    )
    human_only_flag: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default="true", nullable=False
    )
    reviewed_by_user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    reviewed_at: Mapped[Optional[dt.datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    review_notes: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    detected_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, server_default=func.now(), nullable=False
    )


# ---------------------------------------------------------------------------
# 8. Grievances & DPDP / CERT-In Regulatory Governance
# ---------------------------------------------------------------------------


class Grievance(TimestampMixin, LifecycleMixin, Base):
    __tablename__ = "grievances"
    __table_args__ = (
        CheckConstraint(
            "status IN ('submitted', 'acknowledged', 'investigating', 'resolved', 'escalated_dpb')",
            name="ck_grievances_status",
        ),
        Index("ix_grievances_tenant_status", "tenant_org_id", "status"),
        Index("ix_grievances_worker", "worker_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_org_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False
    )
    worker_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("workers.id", ondelete="RESTRICT"), nullable=False
    )
    project_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        ForeignKey("projects.id", ondelete="SET NULL"), nullable=True
    )
    grievance_ref: Mapped[str] = mapped_column(
        String(48), unique=True, nullable=False
    )
    grievance_type: Mapped[str] = mapped_column(String(64), nullable=False)
    summary: Mapped[str] = mapped_column(String(600), nullable=False)
    status: Mapped[str] = mapped_column(
        String(32), default="submitted", server_default="submitted", nullable=False
    )
    assigned_officer_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    resolution_notes: Mapped[Optional[str]] = mapped_column(
        String(600), nullable=True
    )
    sla_due_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    resolved_at: Mapped[Optional[dt.datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    worker: Mapped["Worker"] = relationship(
        back_populates="grievances", foreign_keys=[worker_id]
    )


class RegulatoryControl(TimestampMixin, Base):
    __tablename__ = "regulatory_controls"
    __table_args__ = (
        CheckConstraint(
            "framework IN ('DPDP_ACT_2023', 'DPDP_RULES_2025', 'CERT_IN_2022')",
            name="ck_regulatory_controls_framework",
        ),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    framework: Mapped[str] = mapped_column(String(48), nullable=False)
    section_or_rule: Mapped[str] = mapped_column(String(120), nullable=False)
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    commencement_status: Mapped[str] = mapped_column(String(160), nullable=False)
    obligation_summary: Mapped[str] = mapped_column(String(500), nullable=False)
    is_enforced_now: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default="true", nullable=False
    )

    assessments: Mapped[list["ComplianceAssessment"]] = relationship(
        back_populates="control"
    )


class ComplianceAssessment(TimestampMixin, Base):
    __tablename__ = "compliance_assessments"
    __table_args__ = (
        UniqueConstraint(
            "tenant_org_id",
            "control_id",
            "assessment_cycle",
            name="uq_compliance_assessment_cycle",
        ),
        CheckConstraint(
            "status IN ('compliant', 'partial', 'non_compliant', 'not_applicable')",
            name="ck_compliance_assessments_status",
        ),
        CheckConstraint(
            "coverage_pct >= 0 AND coverage_pct <= 100",
            name="ck_compliance_assessments_coverage",
        ),
        Index("ix_compliance_assessments_tenant", "tenant_org_id", "status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_org_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False
    )
    control_id: Mapped[str] = mapped_column(
        ForeignKey("regulatory_controls.id", ondelete="RESTRICT"), nullable=False
    )
    assessor_user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    assessment_cycle: Mapped[str] = mapped_column(String(32), nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False)
    coverage_pct: Mapped[int] = mapped_column(Integer, nullable=False)
    evidence_refs: Mapped[list[str]] = mapped_column(JSONB_VARIANT, nullable=False)
    notes: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    assessed_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, server_default=func.now(), nullable=False
    )

    control: Mapped["RegulatoryControl"] = relationship(back_populates="assessments")
    remediation_tasks: Mapped[list["RemediationTask"]] = relationship(
        back_populates="assessment", cascade="all, delete-orphan"
    )


class RemediationTask(TimestampMixin, Base):
    __tablename__ = "remediation_tasks"
    __table_args__ = (
        CheckConstraint(
            "priority IN ('critical', 'high', 'medium', 'low')",
            name="ck_remediation_tasks_priority",
        ),
        CheckConstraint(
            "status IN ('open', 'in_progress', 'verified_closed')",
            name="ck_remediation_tasks_status",
        ),
        Index("ix_remediation_tasks_tenant_status", "tenant_org_id", "status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_org_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False
    )
    assessment_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("compliance_assessments.id", ondelete="CASCADE"), nullable=False
    )
    assigned_role: Mapped[str] = mapped_column(String(64), nullable=False)
    owner_user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    priority: Mapped[str] = mapped_column(
        String(16), default="medium", server_default="medium", nullable=False
    )
    description: Mapped[str] = mapped_column(String(400), nullable=False)
    status: Mapped[str] = mapped_column(
        String(32), default="open", server_default="open", nullable=False
    )
    due_at: Mapped[Optional[dt.datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    closed_at: Mapped[Optional[dt.datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    assessment: Mapped["ComplianceAssessment"] = relationship(
        back_populates="remediation_tasks"
    )
