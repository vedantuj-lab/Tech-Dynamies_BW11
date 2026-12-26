"""Initial normalized 31-table NIYAMSETU – SITE TRUST PostgreSQL schema.

Revision ID: 0001_initial_schema
Revises: None
Create Date: 2026-12-25
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0001_initial_schema"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # 1. Organizations, Users, Roles, Permissions, Organization Memberships
    op.create_table(
        "organizations",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("name", sa.String(160), nullable=False),
        sa.Column("slug", sa.String(96), unique=True, nullable=False),
        sa.Column("category", sa.String(64), nullable=False),
        sa.Column("gstin_or_cin", sa.String(32), unique=True, nullable=False),
        sa.Column("state", sa.String(80), nullable=False),
        sa.Column("trust_status", sa.String(32), server_default="pending_verification", nullable=False),
        sa.Column("is_verified", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("lifecycle_state", sa.String(32), server_default="active", nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("version", sa.Integer(), server_default="1", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint(
            "category IN ('infrastructure_owner', 'principal_contractor', 'subcontractor', "
            "'workforce_agency', 'training_provider', 'verifier_agency', 'independent_auditor')",
            name="ck_organizations_category",
        ),
        sa.CheckConstraint(
            "trust_status IN ('pending_verification', 'verified', 'suspended', 'revoked')",
            name="ck_organizations_trust_status",
        ),
    )
    op.create_index("ix_organizations_category_state", "organizations", ["category", "state"])
    op.create_index("ix_organizations_trust_status", "organizations", ["trust_status"])

    op.create_table(
        "users",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("email", sa.String(254), unique=True, nullable=False),
        sa.Column("password_hash", sa.String(255), nullable=False),
        sa.Column("display_name", sa.String(120), nullable=False),
        sa.Column("phone_hmac", sa.String(128), unique=True, nullable=True),
        sa.Column("status", sa.String(32), server_default="active", nullable=False),
        sa.Column("is_service_account", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("last_login_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("lifecycle_state", sa.String(32), server_default="active", nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("version", sa.Integer(), server_default="1", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("status IN ('active', 'invited', 'suspended', 'deactivated')", name="ck_users_status"),
    )
    op.create_index("ix_users_status", "users", ["status"])

    op.create_table(
        "roles",
        sa.Column("id", sa.String(64), primary_key=True),
        sa.Column("name", sa.String(96), unique=True, nullable=False),
        sa.Column("scope", sa.String(32), nullable=False),
        sa.Column("description", sa.String(240), nullable=False),
        sa.Column("is_system", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("scope IN ('platform', 'organization', 'project', 'worker')", name="ck_roles_scope"),
    )

    op.create_table(
        "permissions",
        sa.Column("id", sa.String(96), primary_key=True),
        sa.Column("resource", sa.String(64), nullable=False),
        sa.Column("action", sa.String(64), nullable=False),
        sa.Column("description", sa.String(240), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("resource", "action", name="uq_permissions_resource_action"),
    )
    op.create_index("ix_permissions_resource", "permissions", ["resource"])

    op.create_table(
        "role_permissions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("role_id", sa.String(64), sa.ForeignKey("roles.id", ondelete="CASCADE"), nullable=False),
        sa.Column("permission_id", sa.String(96), sa.ForeignKey("permissions.id", ondelete="CASCADE"), nullable=False),
        sa.Column("constraint_expression", postgresql.JSONB(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("role_id", "permission_id", name="uq_role_permissions_pair"),
    )
    op.create_index("ix_role_permissions_role_id", "role_permissions", ["role_id"])

    op.create_table(
        "organization_memberships",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("tenant_org_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("role_id", sa.String(64), sa.ForeignKey("roles.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("status", sa.String(32), server_default="active", nullable=False),
        sa.Column("invited_by_user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("joined_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("lifecycle_state", sa.String(32), server_default="active", nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("version", sa.Integer(), server_default="1", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("tenant_org_id", "user_id", "role_id", name="uq_org_membership_user_role"),
        sa.CheckConstraint("status IN ('active', 'invited', 'suspended', 'revoked')", name="ck_org_memberships_status"),
    )
    op.create_index("ix_org_memberships_tenant_user", "organization_memberships", ["tenant_org_id", "user_id"])
    op.create_index("ix_org_memberships_user_id", "organization_memberships", ["user_id"])

    # 2. Projects & Project Memberships
    op.create_table(
        "projects",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("tenant_org_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("code", sa.String(48), unique=True, nullable=False),
        sa.Column("name", sa.String(160), nullable=False),
        sa.Column("location", sa.String(120), nullable=False),
        sa.Column("state", sa.String(80), nullable=False),
        sa.Column("status", sa.String(32), server_default="active", nullable=False),
        sa.Column("starts_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("ends_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("lifecycle_state", sa.String(32), server_default="active", nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("version", sa.Integer(), server_default="1", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("status IN ('planned', 'active', 'suspended', 'completed', 'closed')", name="ck_projects_status"),
    )
    op.create_index("ix_projects_tenant_status", "projects", ["tenant_org_id", "status"])

    op.create_table(
        "project_memberships",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("projects.id", ondelete="CASCADE"), nullable=False),
        sa.Column("tenant_org_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("member_org_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("role_id", sa.String(64), sa.ForeignKey("roles.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("assignment_scope", sa.String(48), nullable=False),
        sa.Column("status", sa.String(32), server_default="active", nullable=False),
        sa.Column("assigned_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("lifecycle_state", sa.String(32), server_default="active", nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("version", sa.Integer(), server_default="1", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("project_id", "member_org_id", "user_id", name="uq_project_membership_scope"),
        sa.CheckConstraint("status IN ('active', 'suspended', 'revoked', 'expired')", name="ck_project_memberships_status"),
    )
    op.create_index("ix_project_memberships_tenant", "project_memberships", ["tenant_org_id", "project_id"])
    op.create_index("ix_project_memberships_member_org", "project_memberships", ["member_org_id", "status"])

    # 3. Workers & Worker Identifiers
    op.create_table(
        "workers",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("tenant_org_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="RESTRICT"), unique=True, nullable=False),
        sa.Column("synthetic_ref", sa.String(48), unique=True, nullable=False),
        sa.Column("primary_trade", sa.String(100), nullable=False),
        sa.Column("home_state", sa.String(80), nullable=False),
        sa.Column("identity_status", sa.String(32), server_default="active", nullable=False),
        sa.Column("encrypted_pii_blob", sa.LargeBinary(), nullable=True),
        sa.Column("pii_key_version", sa.Integer(), server_default="1", nullable=False),
        sa.Column("pii_hmac_digest", sa.String(128), unique=True, nullable=False),
        sa.Column("erased_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("lifecycle_state", sa.String(32), server_default="active", nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("version", sa.Integer(), server_default="1", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("identity_status IN ('active', 'pending_verification', 'suspended', 'erased')", name="ck_workers_identity_status"),
    )
    op.create_index("ix_workers_tenant_org", "workers", ["tenant_org_id", "identity_status"])

    op.create_table(
        "worker_identifiers",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("tenant_org_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("worker_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("workers.id", ondelete="CASCADE"), nullable=False),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("projects.id", ondelete="CASCADE"), nullable=False),
        sa.Column("pairwise_did", sa.String(200), unique=True, nullable=False),
        sa.Column("identifier_type", sa.String(48), nullable=False),
        sa.Column("status", sa.String(32), server_default="active", nullable=False),
        sa.Column("issued_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("lifecycle_state", sa.String(32), server_default="active", nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("version", sa.Integer(), server_default="1", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("worker_id", "project_id", "identifier_type", name="uq_worker_identifier_project"),
        sa.CheckConstraint("status IN ('active', 'rotated', 'revoked')", name="ck_worker_identifiers_status"),
    )
    op.create_index("ix_worker_identifiers_tenant_project", "worker_identifiers", ["tenant_org_id", "project_id"])

    # 4. Issuers, Keys, Templates, Credentials, Claims, Status, Presentations
    op.create_table(
        "issuers",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("tenant_org_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="RESTRICT"), unique=True, nullable=False),
        sa.Column("accreditation_ref", sa.String(80), unique=True, nullable=False),
        sa.Column("issuer_did", sa.String(200), unique=True, nullable=False),
        sa.Column("authorized_categories", postgresql.JSONB(), nullable=False),
        sa.Column("trust_status", sa.String(32), server_default="pending_verification", nullable=False),
        sa.Column("verified_by_user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("suspended_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("lifecycle_state", sa.String(32), server_default="active", nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("version", sa.Integer(), server_default="1", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("trust_status IN ('pending_verification', 'accredited', 'suspended', 'revoked')", name="ck_issuers_trust_status"),
    )
    op.create_index("ix_issuers_trust_status", "issuers", ["trust_status"])

    op.create_table(
        "issuer_keys",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("tenant_org_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("issuer_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("issuers.id", ondelete="CASCADE"), nullable=False),
        sa.Column("key_id", sa.String(160), unique=True, nullable=False),
        sa.Column("algorithm", sa.String(32), server_default="Ed25519", nullable=False),
        sa.Column("public_key_pem", sa.Text(), nullable=False),
        sa.Column("public_key_fingerprint", sa.String(128), unique=True, nullable=False),
        sa.Column("status", sa.String(32), server_default="active", nullable=False),
        sa.Column("valid_from", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("valid_until", sa.DateTime(timezone=True), nullable=True),
        sa.Column("rotated_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("lifecycle_state", sa.String(32), server_default="active", nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("version", sa.Integer(), server_default="1", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("status IN ('active', 'rotated', 'revoked')", name="ck_issuer_keys_status"),
    )
    op.create_index("ix_issuer_keys_issuer_status", "issuer_keys", ["issuer_id", "status"])
    op.create_index("ix_issuer_keys_tenant", "issuer_keys", ["tenant_org_id"])

    op.create_table(
        "credential_templates",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("tenant_org_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="SET NULL"), nullable=True),
        sa.Column("code", sa.String(80), unique=True, nullable=False),
        sa.Column("category", sa.String(80), nullable=False),
        sa.Column("schema_uri", sa.String(240), nullable=False),
        sa.Column("claim_definitions", postgresql.JSONB(), nullable=False),
        sa.Column("allowed_selective_claims", postgresql.JSONB(), nullable=False),
        sa.Column("default_validity_days", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(32), server_default="active", nullable=False),
        sa.Column("lifecycle_state", sa.String(32), server_default="active", nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("version", sa.Integer(), server_default="1", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("default_validity_days > 0", name="ck_credential_templates_validity_positive"),
        sa.CheckConstraint("status IN ('draft', 'active', 'deprecated')", name="ck_credential_templates_status"),
    )
    op.create_index("ix_credential_templates_category", "credential_templates", ["category", "status"])

    op.create_table(
        "credentials",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("tenant_org_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("worker_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("workers.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("issuer_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("issuers.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("issuer_key_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("issuer_keys.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("template_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("credential_templates.id", ondelete="SET NULL"), nullable=True),
        sa.Column("credential_urn", sa.String(160), unique=True, nullable=False),
        sa.Column("category", sa.String(80), nullable=False),
        sa.Column("proof_envelope", postgresql.JSONB(), nullable=False),
        sa.Column("lifecycle_status", sa.String(32), server_default="active", nullable=False),
        sa.Column("issuance_date", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expiration_date", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("lifecycle_state", sa.String(32), server_default="active", nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("version", sa.Integer(), server_default="1", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("expiration_date > issuance_date", name="ck_credentials_expiration_after_issuance"),
        sa.CheckConstraint("lifecycle_status IN ('active', 'suspended', 'revoked', 'expired')", name="ck_credentials_lifecycle_status"),
    )
    op.create_index("ix_credentials_tenant_worker", "credentials", ["tenant_org_id", "worker_id"])
    op.create_index("ix_credentials_issuer_category", "credentials", ["issuer_id", "category"])

    op.create_table(
        "credential_claims",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("tenant_org_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("credential_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("credentials.id", ondelete="CASCADE"), nullable=False),
        sa.Column("claim_name", sa.String(80), nullable=False),
        sa.Column("claim_value_encrypted", sa.LargeBinary(), nullable=False),
        sa.Column("salt_encrypted", sa.LargeBinary(), nullable=False),
        sa.Column("commitment_hash", sa.String(128), nullable=False),
        sa.Column("is_sensitive_pii", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("credential_id", "claim_name", name="uq_credential_claims_name"),
    )
    op.create_index("ix_credential_claims_tenant", "credential_claims", ["tenant_org_id", "credential_id"])

    op.create_table(
        "credential_status",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("tenant_org_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("credential_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("credentials.id", ondelete="CASCADE"), unique=True, nullable=False),
        sa.Column("status_list_id", sa.String(120), nullable=False),
        sa.Column("status_list_index", sa.Integer(), nullable=False),
        sa.Column("lifecycle_status", sa.String(32), server_default="active", nullable=False),
        sa.Column("revocation_reason", sa.String(240), nullable=True),
        sa.Column("list_version", sa.Integer(), server_default="1", nullable=False),
        sa.Column("compressed_bitstring_ref", sa.String(128), nullable=False),
        sa.Column("last_synced_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("status_list_id", "status_list_index", name="uq_credential_status_list_position"),
        sa.CheckConstraint("lifecycle_status IN ('active', 'suspended', 'revoked', 'expired')", name="ck_credential_status_lifecycle"),
        sa.CheckConstraint("status_list_index >= 0", name="ck_credential_status_index_nonneg"),
    )
    op.create_index("ix_credential_status_tenant", "credential_status", ["tenant_org_id", "lifecycle_status"])

    op.create_table(
        "credential_presentations",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("tenant_org_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("credential_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("credentials.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("worker_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("workers.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("verifier_org_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("projects.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("presentation_nonce", sa.String(128), unique=True, nullable=False),
        sa.Column("disclosed_claim_names", postgresql.JSONB(), nullable=False),
        sa.Column("disclosed_claims_payload", postgresql.JSONB(), nullable=False),
        sa.Column("verified", sa.Boolean(), nullable=False),
        sa.Column("status_check_passed", sa.Boolean(), nullable=False),
        sa.Column("failure_reason", sa.String(240), nullable=True),
        sa.Column("presented_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_presentations_tenant_project", "credential_presentations", ["tenant_org_id", "project_id"])
    op.create_index("ix_presentations_worker", "credential_presentations", ["worker_id", "presented_at"])

    # 5. Authorization Policies, Data Requests, Disclosure Receipts, Authorizations
    op.create_table(
        "authorization_policies",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("tenant_org_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="CASCADE"), nullable=True),
        sa.Column("policy_code", sa.String(80), unique=True, nullable=False),
        sa.Column("data_category", sa.String(64), nullable=False),
        sa.Column("allowed_roles", postgresql.JSONB(), nullable=False),
        sa.Column("allowed_claims", postgresql.JSONB(), nullable=False),
        sa.Column("forbidden_claims", postgresql.JSONB(), nullable=False),
        sa.Column("lawful_basis", sa.String(64), nullable=False),
        sa.Column("max_ttl_hours", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(32), server_default="active", nullable=False),
        sa.Column("lifecycle_state", sa.String(32), server_default="active", nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("version", sa.Integer(), server_default="1", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("lawful_basis IN ('consent', 'legal_obligation', 'employment_safety_statutory')", name="ck_auth_policies_lawful_basis"),
        sa.CheckConstraint("max_ttl_hours > 0", name="ck_auth_policies_ttl_positive"),
    )
    op.create_index("ix_auth_policies_tenant_cat", "authorization_policies", ["tenant_org_id", "data_category"])

    op.create_table(
        "data_requests",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("tenant_org_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("projects.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("worker_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("workers.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("requested_by_user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("data_category", sa.String(64), nullable=False),
        sa.Column("requested_claims", postgresql.JSONB(), nullable=False),
        sa.Column("purpose", sa.String(240), nullable=False),
        sa.Column("lawful_basis", sa.String(64), nullable=False),
        sa.Column("decision", sa.String(32), nullable=False),
        sa.Column("policy_trace", postgresql.JSONB(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("decided_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("decision IN ('APPROVED', 'DENIED', 'PENDING_HUMAN_REVIEW')", name="ck_data_requests_decision"),
        sa.CheckConstraint("lawful_basis IN ('consent', 'legal_obligation', 'employment_safety_statutory')", name="ck_data_requests_lawful_basis"),
    )
    op.create_index("ix_data_requests_tenant_project", "data_requests", ["tenant_org_id", "project_id"])
    op.create_index("ix_data_requests_worker", "data_requests", ["worker_id", "created_at"])

    op.create_table(
        "disclosure_receipts",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("tenant_org_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("data_request_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("data_requests.id", ondelete="CASCADE"), unique=True, nullable=False),
        sa.Column("worker_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("workers.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("projects.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("approved_claims", postgresql.JSONB(), nullable=False),
        sa.Column("blocked_claims", postgresql.JSONB(), nullable=False),
        sa.Column("receipt_hash", sa.String(128), unique=True, nullable=False),
        sa.Column("issued_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_disclosure_receipts_tenant_worker", "disclosure_receipts", ["tenant_org_id", "worker_id"])

    op.create_table(
        "authorizations",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("tenant_org_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("worker_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("workers.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("projects.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("policy_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("authorization_policies.id", ondelete="SET NULL"), nullable=True),
        sa.Column("granted_claims", postgresql.JSONB(), nullable=False),
        sa.Column("purpose", sa.String(240), nullable=False),
        sa.Column("status", sa.String(32), server_default="active", nullable=False),
        sa.Column("granted_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("revocation_reason", sa.String(240), nullable=True),
        sa.Column("lifecycle_state", sa.String(32), server_default="active", nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("version", sa.Integer(), server_default="1", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("status IN ('active', 'revoked', 'expired')", name="ck_authorizations_status"),
    )
    op.create_index("ix_authorizations_worker_project", "authorizations", ["worker_id", "project_id", "status"])
    op.create_index("ix_authorizations_tenant", "authorizations", ["tenant_org_id", "status"])

    # 6. Retention Policies & Deletion Tasks
    op.create_table(
        "retention_policies",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("tenant_org_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="CASCADE"), nullable=True),
        sa.Column("policy_code", sa.String(80), unique=True, nullable=False),
        sa.Column("data_category", sa.String(120), nullable=False),
        sa.Column("retention_days", sa.Integer(), nullable=False),
        sa.Column("legal_basis", sa.String(160), nullable=False),
        sa.Column("auto_anonymize", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("status", sa.String(32), server_default="active", nullable=False),
        sa.Column("lifecycle_state", sa.String(32), server_default="active", nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("version", sa.Integer(), server_default="1", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("retention_days > 0", name="ck_retention_policies_days_positive"),
    )
    op.create_index("ix_retention_policies_tenant_cat", "retention_policies", ["tenant_org_id", "data_category"])

    op.create_table(
        "deletion_tasks",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("tenant_org_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("worker_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("workers.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("retention_policy_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("retention_policies.id", ondelete="SET NULL"), nullable=True),
        sa.Column("target_table", sa.String(64), nullable=False),
        sa.Column("target_record_id", sa.String(64), nullable=False),
        sa.Column("action_type", sa.String(64), nullable=False),
        sa.Column("legal_hold", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("legal_hold_reason", sa.String(240), nullable=True),
        sa.Column("status", sa.String(32), server_default="pending_review", nullable=False),
        sa.Column("eligible_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("executed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("executed_by_user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("action_type IN ('erase_pii', 'anonymize', 'purge_receipt')", name="ck_deletion_tasks_action_type"),
        sa.CheckConstraint("status IN ('pending_review', 'approved', 'executed', 'blocked_legal_hold')", name="ck_deletion_tasks_status"),
    )
    op.create_index("ix_deletion_tasks_tenant_status", "deletion_tasks", ["tenant_org_id", "status"])
    op.create_index("ix_deletion_tasks_worker", "deletion_tasks", ["worker_id"])

    # 7. Evidence Records, Evidence Versions, Audit Events, Anomaly Events
    op.create_table(
        "evidence_records",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("tenant_org_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("sequence_num", sa.BigInteger(), unique=True, nullable=False),
        sa.Column("event_type", sa.String(80), nullable=False),
        sa.Column("subject_entity_type", sa.String(64), nullable=False),
        sa.Column("subject_entity_id", sa.String(64), nullable=False),
        sa.Column("actor_user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("payload_hash", sa.String(128), nullable=False),
        sa.Column("prev_hash", sa.String(128), nullable=False),
        sa.Column("record_hash", sa.String(128), unique=True, nullable=False),
        sa.Column("canonical_payload", postgresql.JSONB(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_evidence_records_tenant_created", "evidence_records", ["tenant_org_id", "created_at"])
    op.create_index("ix_evidence_records_event_type", "evidence_records", ["event_type"])

    op.create_table(
        "evidence_versions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("tenant_org_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("evidence_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("evidence_records.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("version_num", sa.Integer(), nullable=False),
        sa.Column("checkpoint_hmac", sa.String(128), nullable=False),
        sa.Column("ed25519_signature", sa.Text(), nullable=True),
        sa.Column("signer_key_id", sa.String(120), nullable=False),
        sa.Column("verified_status", sa.String(32), server_default="verified", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("evidence_id", "version_num", name="uq_evidence_versions_seq"),
    )
    op.create_index("ix_evidence_versions_tenant", "evidence_versions", ["tenant_org_id", "evidence_id"])

    op.create_table(
        "audit_events",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("tenant_org_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("actor_user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("actor_role", sa.String(64), nullable=False),
        sa.Column("action", sa.String(120), nullable=False),
        sa.Column("resource_type", sa.String(64), nullable=False),
        sa.Column("resource_id", sa.String(64), nullable=False),
        sa.Column("outcome", sa.String(16), nullable=False),
        sa.Column("ip_hmac", sa.String(128), nullable=True),
        sa.Column("request_id", sa.String(64), nullable=False),
        sa.Column("metadata_json", postgresql.JSONB(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("outcome IN ('allow', 'deny', 'error')", name="ck_audit_events_outcome"),
    )
    op.create_index("ix_audit_events_tenant_created", "audit_events", ["tenant_org_id", "created_at"])
    op.create_index("ix_audit_events_action", "audit_events", ["action"])

    op.create_table(
        "anomaly_events",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("tenant_org_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("actor_user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("projects.id", ondelete="SET NULL"), nullable=True),
        sa.Column("anomaly_score", sa.Float(), nullable=False),
        sa.Column("isolation_forest_score", sa.Float(), nullable=False),
        sa.Column("lof_score", sa.Float(), nullable=False),
        sa.Column("z_score_max", sa.Float(), nullable=False),
        sa.Column("risk_category", sa.String(64), nullable=False),
        sa.Column("feature_snapshot", postgresql.JSONB(), nullable=False),
        sa.Column("review_status", sa.String(32), server_default="OPEN", nullable=False),
        sa.Column("human_only_flag", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("reviewed_by_user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("review_notes", sa.String(500), nullable=True),
        sa.Column("detected_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("anomaly_score >= 0.0 AND anomaly_score <= 1.0", name="ck_anomaly_events_score_range"),
        sa.CheckConstraint("review_status IN ('OPEN', 'UNDER_REVIEW', 'CONFIRMED_INCIDENT', 'DISMISSED')", name="ck_anomaly_events_review_status"),
        sa.CheckConstraint("human_only_flag = true", name="ck_anomaly_events_human_review_required"),
    )
    op.create_index("ix_anomaly_events_tenant_status", "anomaly_events", ["tenant_org_id", "review_status"])
    op.create_index("ix_anomaly_events_detected", "anomaly_events", ["detected_at"])

    # 8. Grievances & Regulatory Governance
    op.create_table(
        "grievances",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("tenant_org_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("worker_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("workers.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("projects.id", ondelete="SET NULL"), nullable=True),
        sa.Column("grievance_ref", sa.String(48), unique=True, nullable=False),
        sa.Column("grievance_type", sa.String(64), nullable=False),
        sa.Column("summary", sa.String(600), nullable=False),
        sa.Column("status", sa.String(32), server_default="submitted", nullable=False),
        sa.Column("assigned_officer_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("resolution_notes", sa.String(600), nullable=True),
        sa.Column("sla_due_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("lifecycle_state", sa.String(32), server_default="active", nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("version", sa.Integer(), server_default="1", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("status IN ('submitted', 'acknowledged', 'investigating', 'resolved', 'escalated_dpb')", name="ck_grievances_status"),
    )
    op.create_index("ix_grievances_tenant_status", "grievances", ["tenant_org_id", "status"])
    op.create_index("ix_grievances_worker", "grievances", ["worker_id"])

    op.create_table(
        "regulatory_controls",
        sa.Column("id", sa.String(64), primary_key=True),
        sa.Column("framework", sa.String(48), nullable=False),
        sa.Column("section_or_rule", sa.String(120), nullable=False),
        sa.Column("title", sa.String(180), nullable=False),
        sa.Column("commencement_status", sa.String(160), nullable=False),
        sa.Column("obligation_summary", sa.String(500), nullable=False),
        sa.Column("is_enforced_now", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("framework IN ('DPDP_ACT_2023', 'DPDP_RULES_2025', 'CERT_IN_2022')", name="ck_regulatory_controls_framework"),
    )

    op.create_table(
        "compliance_assessments",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("tenant_org_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("control_id", sa.String(64), sa.ForeignKey("regulatory_controls.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("assessor_user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("assessment_cycle", sa.String(32), nullable=False),
        sa.Column("status", sa.String(32), nullable=False),
        sa.Column("coverage_pct", sa.Integer(), nullable=False),
        sa.Column("evidence_refs", postgresql.JSONB(), nullable=False),
        sa.Column("notes", sa.String(500), nullable=True),
        sa.Column("assessed_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("tenant_org_id", "control_id", "assessment_cycle", name="uq_compliance_assessment_cycle"),
        sa.CheckConstraint("status IN ('compliant', 'partial', 'non_compliant', 'not_applicable')", name="ck_compliance_assessments_status"),
        sa.CheckConstraint("coverage_pct >= 0 AND coverage_pct <= 100", name="ck_compliance_assessments_coverage"),
    )
    op.create_index("ix_compliance_assessments_tenant", "compliance_assessments", ["tenant_org_id", "status"])

    op.create_table(
        "remediation_tasks",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("tenant_org_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("assessment_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("compliance_assessments.id", ondelete="CASCADE"), nullable=False),
        sa.Column("assigned_role", sa.String(64), nullable=False),
        sa.Column("owner_user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("priority", sa.String(16), server_default="medium", nullable=False),
        sa.Column("description", sa.String(400), nullable=False),
        sa.Column("status", sa.String(32), server_default="open", nullable=False),
        sa.Column("due_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("closed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("priority IN ('critical', 'high', 'medium', 'low')", name="ck_remediation_tasks_priority"),
        sa.CheckConstraint("status IN ('open', 'in_progress', 'verified_closed')", name="ck_remediation_tasks_status"),
    )
    op.create_index("ix_remediation_tasks_tenant_status", "remediation_tasks", ["tenant_org_id", "status"])


def downgrade() -> None:
    for tbl in [
        "remediation_tasks",
        "compliance_assessments",
        "regulatory_controls",
        "grievances",
        "anomaly_events",
        "audit_events",
        "evidence_versions",
        "evidence_records",
        "deletion_tasks",
        "retention_policies",
        "authorizations",
        "disclosure_receipts",
        "data_requests",
        "authorization_policies",
        "credential_presentations",
        "credential_status",
        "credential_claims",
        "credentials",
        "credential_templates",
        "issuer_keys",
        "issuers",
        "worker_identifiers",
        "workers",
        "project_memberships",
        "projects",
        "organization_memberships",
        "role_permissions",
        "permissions",
        "roles",
        "users",
        "organizations",
    ]:
        op.drop_table(tbl)
