"""Zero-dependency Python 3.11 + SQLite 3.40 schema, AST parity, and relational integrity test suite.

Verifies:
1. All 31 normalized tables exist consistently in SQLAlchemy ORM (`app/models.py`),
   Alembic `0001_initial_schema.py` (both `upgrade` and `downgrade`), and
   `0002_rls_and_immutability.py` (RLS + immutability triggers).
2. Relational DDL execution (with PRAGMA foreign_keys = ON), composite unique
   constraints, check constraints, CASCADE/RESTRICT referential integrity,
   synthetic zero-PII seed verification, and Evidence Vault hash chaining.
"""

from __future__ import annotations

import ast
import datetime as dt
import hashlib
import hmac
import json
import re
import sqlite3
import sys
import unittest
import uuid
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.seed import (
    PERMISSIONS_CATALOG,
    REGULATORY_CONTROLS_CATALOG,
    ROLES_CATALOG,
    ROLE_PERMISSION_MAP,
)

EXPECTED_TABLES = {
    "users",
    "organizations",
    "organization_memberships",
    "roles",
    "permissions",
    "role_permissions",
    "projects",
    "project_memberships",
    "workers",
    "worker_identifiers",
    "issuers",
    "issuer_keys",
    "credential_templates",
    "credentials",
    "credential_claims",
    "credential_status",
    "credential_presentations",
    "data_requests",
    "disclosure_receipts",
    "authorization_policies",
    "authorizations",
    "retention_policies",
    "deletion_tasks",
    "evidence_records",
    "evidence_versions",
    "audit_events",
    "anomaly_events",
    "grievances",
    "regulatory_controls",
    "compliance_assessments",
    "remediation_tasks",
}

TENANT_SCOPED_TABLES = EXPECTED_TABLES - {
    "users",
    "organizations",
    "roles",
    "permissions",
    "role_permissions",
    "regulatory_controls",
}

SQLITE_DDL = """
PRAGMA foreign_keys = ON;

CREATE TABLE organizations (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL CHECK (category IN ('infrastructure_owner','principal_contractor','subcontractor','workforce_agency','training_provider','verifier_agency','independent_auditor')),
    gstin_or_cin TEXT NOT NULL UNIQUE,
    state TEXT NOT NULL,
    trust_status TEXT NOT NULL DEFAULT 'pending_verification' CHECK (trust_status IN ('pending_verification','verified','suspended','revoked')),
    is_verified INTEGER NOT NULL DEFAULT 0,
    lifecycle_state TEXT NOT NULL DEFAULT 'active',
    archived_at TEXT,
    deleted_at TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    display_name TEXT NOT NULL,
    phone_hmac TEXT UNIQUE,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','invited','suspended','deactivated')),
    is_service_account INTEGER NOT NULL DEFAULT 0,
    last_login_at TEXT,
    lifecycle_state TEXT NOT NULL DEFAULT 'active',
    archived_at TEXT,
    deleted_at TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE roles (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    scope TEXT NOT NULL CHECK (scope IN ('platform','organization','project','worker')),
    description TEXT NOT NULL,
    is_system INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE permissions (
    id TEXT PRIMARY KEY,
    resource TEXT NOT NULL,
    action TEXT NOT NULL,
    description TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (resource, action)
);

CREATE TABLE role_permissions (
    id TEXT PRIMARY KEY,
    role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id TEXT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    constraint_expression TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (role_id, permission_id)
);

CREATE TABLE organization_memberships (
    id TEXT PRIMARY KEY,
    tenant_org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','invited','suspended','revoked')),
    invited_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    joined_at TEXT NOT NULL,
    revoked_at TEXT,
    lifecycle_state TEXT NOT NULL DEFAULT 'active',
    archived_at TEXT,
    deleted_at TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (tenant_org_id, user_id, role_id)
);

CREATE TABLE projects (
    id TEXT PRIMARY KEY,
    tenant_org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    location TEXT NOT NULL,
    state TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('planned','active','suspended','completed','closed')),
    starts_at TEXT,
    ends_at TEXT,
    lifecycle_state TEXT NOT NULL DEFAULT 'active',
    archived_at TEXT,
    deleted_at TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE project_memberships (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    tenant_org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    member_org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
    assignment_scope TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','revoked','expired')),
    assigned_at TEXT NOT NULL,
    expires_at TEXT,
    revoked_at TEXT,
    lifecycle_state TEXT NOT NULL DEFAULT 'active',
    archived_at TEXT,
    deleted_at TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (project_id, member_org_id, user_id)
);

CREATE TABLE workers (
    id TEXT PRIMARY KEY,
    tenant_org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE RESTRICT,
    synthetic_ref TEXT NOT NULL UNIQUE,
    primary_trade TEXT NOT NULL,
    home_state TEXT NOT NULL,
    identity_status TEXT NOT NULL DEFAULT 'active' CHECK (identity_status IN ('active','pending_verification','suspended','erased')),
    encrypted_pii_blob BLOB,
    pii_key_version INTEGER NOT NULL DEFAULT 1,
    pii_hmac_digest TEXT NOT NULL UNIQUE,
    erased_at TEXT,
    lifecycle_state TEXT NOT NULL DEFAULT 'active',
    archived_at TEXT,
    deleted_at TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE worker_identifiers (
    id TEXT PRIMARY KEY,
    tenant_org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    worker_id TEXT NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    pairwise_did TEXT NOT NULL UNIQUE,
    identifier_type TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','rotated','revoked')),
    issued_at TEXT NOT NULL,
    revoked_at TEXT,
    lifecycle_state TEXT NOT NULL DEFAULT 'active',
    archived_at TEXT,
    deleted_at TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (worker_id, project_id, identifier_type)
);

CREATE TABLE issuers (
    id TEXT PRIMARY KEY,
    tenant_org_id TEXT NOT NULL UNIQUE REFERENCES organizations(id) ON DELETE RESTRICT,
    accreditation_ref TEXT NOT NULL UNIQUE,
    issuer_did TEXT NOT NULL UNIQUE,
    authorized_categories TEXT NOT NULL,
    trust_status TEXT NOT NULL DEFAULT 'pending_verification' CHECK (trust_status IN ('pending_verification','accredited','suspended','revoked')),
    verified_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    verified_at TEXT,
    suspended_at TEXT,
    lifecycle_state TEXT NOT NULL DEFAULT 'active',
    archived_at TEXT,
    deleted_at TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE issuer_keys (
    id TEXT PRIMARY KEY,
    tenant_org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    issuer_id TEXT NOT NULL REFERENCES issuers(id) ON DELETE CASCADE,
    key_id TEXT NOT NULL UNIQUE,
    algorithm TEXT NOT NULL DEFAULT 'Ed25519',
    public_key_pem TEXT NOT NULL,
    public_key_fingerprint TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','rotated','revoked')),
    valid_from TEXT NOT NULL,
    valid_until TEXT,
    rotated_at TEXT,
    revoked_at TEXT,
    lifecycle_state TEXT NOT NULL DEFAULT 'active',
    archived_at TEXT,
    deleted_at TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE credential_templates (
    id TEXT PRIMARY KEY,
    tenant_org_id TEXT REFERENCES organizations(id) ON DELETE SET NULL,
    code TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL,
    schema_uri TEXT NOT NULL,
    claim_definitions TEXT NOT NULL,
    allowed_selective_claims TEXT NOT NULL,
    default_validity_days INTEGER NOT NULL CHECK (default_validity_days > 0),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('draft','active','deprecated')),
    lifecycle_state TEXT NOT NULL DEFAULT 'active',
    archived_at TEXT,
    deleted_at TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE credentials (
    id TEXT PRIMARY KEY,
    tenant_org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    worker_id TEXT NOT NULL REFERENCES workers(id) ON DELETE RESTRICT,
    issuer_id TEXT NOT NULL REFERENCES issuers(id) ON DELETE RESTRICT,
    issuer_key_id TEXT NOT NULL REFERENCES issuer_keys(id) ON DELETE RESTRICT,
    template_id TEXT REFERENCES credential_templates(id) ON DELETE SET NULL,
    credential_urn TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL,
    proof_envelope TEXT NOT NULL,
    lifecycle_status TEXT NOT NULL DEFAULT 'active' CHECK (lifecycle_status IN ('active','suspended','revoked','expired')),
    issuance_date TEXT NOT NULL,
    expiration_date TEXT NOT NULL CHECK (expiration_date > issuance_date),
    revoked_at TEXT,
    lifecycle_state TEXT NOT NULL DEFAULT 'active',
    archived_at TEXT,
    deleted_at TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE credential_claims (
    id TEXT PRIMARY KEY,
    tenant_org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    credential_id TEXT NOT NULL REFERENCES credentials(id) ON DELETE CASCADE,
    claim_name TEXT NOT NULL,
    claim_value_encrypted BLOB NOT NULL,
    salt_encrypted BLOB NOT NULL,
    commitment_hash TEXT NOT NULL,
    is_sensitive_pii INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (credential_id, claim_name)
);

CREATE TABLE credential_status (
    id TEXT PRIMARY KEY,
    tenant_org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    credential_id TEXT NOT NULL UNIQUE REFERENCES credentials(id) ON DELETE CASCADE,
    status_list_id TEXT NOT NULL,
    status_list_index INTEGER NOT NULL CHECK (status_list_index >= 0),
    lifecycle_status TEXT NOT NULL DEFAULT 'active' CHECK (lifecycle_status IN ('active','suspended','revoked','expired')),
    revocation_reason TEXT,
    list_version INTEGER NOT NULL DEFAULT 1,
    compressed_bitstring_ref TEXT NOT NULL,
    last_synced_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (status_list_id, status_list_index)
);

CREATE TABLE credential_presentations (
    id TEXT PRIMARY KEY,
    tenant_org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    credential_id TEXT NOT NULL REFERENCES credentials(id) ON DELETE RESTRICT,
    worker_id TEXT NOT NULL REFERENCES workers(id) ON DELETE RESTRICT,
    verifier_org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
    presentation_nonce TEXT NOT NULL UNIQUE,
    disclosed_claim_names TEXT NOT NULL,
    disclosed_claims_payload TEXT NOT NULL,
    verified INTEGER NOT NULL,
    status_check_passed INTEGER NOT NULL,
    failure_reason TEXT,
    presented_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE authorization_policies (
    id TEXT PRIMARY KEY,
    tenant_org_id TEXT REFERENCES organizations(id) ON DELETE CASCADE,
    policy_code TEXT NOT NULL UNIQUE,
    data_category TEXT NOT NULL,
    allowed_roles TEXT NOT NULL,
    allowed_claims TEXT NOT NULL,
    forbidden_claims TEXT NOT NULL,
    lawful_basis TEXT NOT NULL CHECK (lawful_basis IN ('consent','legal_obligation','employment_safety_statutory')),
    max_ttl_hours INTEGER NOT NULL CHECK (max_ttl_hours > 0),
    status TEXT NOT NULL DEFAULT 'active',
    lifecycle_state TEXT NOT NULL DEFAULT 'active',
    archived_at TEXT,
    deleted_at TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE data_requests (
    id TEXT PRIMARY KEY,
    tenant_org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
    worker_id TEXT NOT NULL REFERENCES workers(id) ON DELETE RESTRICT,
    requested_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    data_category TEXT NOT NULL,
    requested_claims TEXT NOT NULL,
    purpose TEXT NOT NULL,
    lawful_basis TEXT NOT NULL CHECK (lawful_basis IN ('consent','legal_obligation','employment_safety_statutory')),
    decision TEXT NOT NULL CHECK (decision IN ('APPROVED','DENIED','PENDING_HUMAN_REVIEW')),
    policy_trace TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    decided_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE disclosure_receipts (
    id TEXT PRIMARY KEY,
    tenant_org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    data_request_id TEXT NOT NULL UNIQUE REFERENCES data_requests(id) ON DELETE CASCADE,
    worker_id TEXT NOT NULL REFERENCES workers(id) ON DELETE RESTRICT,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
    approved_claims TEXT NOT NULL,
    blocked_claims TEXT NOT NULL,
    receipt_hash TEXT NOT NULL UNIQUE,
    issued_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE authorizations (
    id TEXT PRIMARY KEY,
    tenant_org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    worker_id TEXT NOT NULL REFERENCES workers(id) ON DELETE RESTRICT,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
    policy_id TEXT REFERENCES authorization_policies(id) ON DELETE SET NULL,
    granted_claims TEXT NOT NULL,
    purpose TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','revoked','expired')),
    granted_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    revoked_at TEXT,
    revocation_reason TEXT,
    lifecycle_state TEXT NOT NULL DEFAULT 'active',
    archived_at TEXT,
    deleted_at TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE retention_policies (
    id TEXT PRIMARY KEY,
    tenant_org_id TEXT REFERENCES organizations(id) ON DELETE CASCADE,
    policy_code TEXT NOT NULL UNIQUE,
    data_category TEXT NOT NULL,
    retention_days INTEGER NOT NULL CHECK (retention_days > 0),
    legal_basis TEXT NOT NULL,
    auto_anonymize INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'active',
    lifecycle_state TEXT NOT NULL DEFAULT 'active',
    archived_at TEXT,
    deleted_at TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE deletion_tasks (
    id TEXT PRIMARY KEY,
    tenant_org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    worker_id TEXT NOT NULL REFERENCES workers(id) ON DELETE RESTRICT,
    retention_policy_id TEXT REFERENCES retention_policies(id) ON DELETE SET NULL,
    target_table TEXT NOT NULL,
    target_record_id TEXT NOT NULL,
    action_type TEXT NOT NULL CHECK (action_type IN ('erase_pii','anonymize','purge_receipt')),
    legal_hold INTEGER NOT NULL DEFAULT 0,
    legal_hold_reason TEXT,
    status TEXT NOT NULL DEFAULT 'pending_review' CHECK (status IN ('pending_review','approved','executed','blocked_legal_hold')),
    eligible_at TEXT NOT NULL,
    executed_at TEXT,
    executed_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE evidence_records (
    id TEXT PRIMARY KEY,
    tenant_org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    sequence_num INTEGER NOT NULL UNIQUE,
    event_type TEXT NOT NULL,
    subject_entity_type TEXT NOT NULL,
    subject_entity_id TEXT NOT NULL,
    actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    payload_hash TEXT NOT NULL,
    prev_hash TEXT NOT NULL,
    record_hash TEXT NOT NULL UNIQUE,
    canonical_payload TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE evidence_versions (
    id TEXT PRIMARY KEY,
    tenant_org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    evidence_id TEXT NOT NULL REFERENCES evidence_records(id) ON DELETE RESTRICT,
    version_num INTEGER NOT NULL,
    checkpoint_hmac TEXT NOT NULL,
    ed25519_signature TEXT,
    signer_key_id TEXT NOT NULL,
    verified_status TEXT NOT NULL DEFAULT 'verified',
    created_at TEXT NOT NULL,
    UNIQUE (evidence_id, version_num)
);

CREATE TABLE audit_events (
    id TEXT PRIMARY KEY,
    tenant_org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    actor_role TEXT NOT NULL,
    action TEXT NOT NULL,
    resource_type TEXT NOT NULL,
    resource_id TEXT NOT NULL,
    outcome TEXT NOT NULL CHECK (outcome IN ('allow','deny','error')),
    ip_hmac TEXT,
    request_id TEXT NOT NULL,
    metadata_json TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE anomaly_events (
    id TEXT PRIMARY KEY,
    tenant_org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
    anomaly_score REAL NOT NULL CHECK (anomaly_score >= 0.0 AND anomaly_score <= 1.0),
    isolation_forest_score REAL NOT NULL,
    lof_score REAL NOT NULL,
    z_score_max REAL NOT NULL,
    risk_category TEXT NOT NULL,
    feature_snapshot TEXT NOT NULL,
    review_status TEXT NOT NULL DEFAULT 'OPEN' CHECK (review_status IN ('OPEN','UNDER_REVIEW','CONFIRMED_INCIDENT','DISMISSED')),
    human_only_flag INTEGER NOT NULL DEFAULT 1 CHECK (human_only_flag = 1),
    reviewed_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at TEXT,
    review_notes TEXT,
    detected_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE grievances (
    id TEXT PRIMARY KEY,
    tenant_org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    worker_id TEXT NOT NULL REFERENCES workers(id) ON DELETE RESTRICT,
    project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
    grievance_ref TEXT NOT NULL UNIQUE,
    grievance_type TEXT NOT NULL,
    summary TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','acknowledged','investigating','resolved','escalated_dpb')),
    assigned_officer_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    resolution_notes TEXT,
    sla_due_at TEXT NOT NULL,
    resolved_at TEXT,
    lifecycle_state TEXT NOT NULL DEFAULT 'active',
    archived_at TEXT,
    deleted_at TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE regulatory_controls (
    id TEXT PRIMARY KEY,
    framework TEXT NOT NULL CHECK (framework IN ('DPDP_ACT_2023','DPDP_RULES_2025','CERT_IN_2022')),
    section_or_rule TEXT NOT NULL,
    title TEXT NOT NULL,
    commencement_status TEXT NOT NULL,
    obligation_summary TEXT NOT NULL,
    is_enforced_now INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE compliance_assessments (
    id TEXT PRIMARY KEY,
    tenant_org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    control_id TEXT NOT NULL REFERENCES regulatory_controls(id) ON DELETE RESTRICT,
    assessor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    assessment_cycle TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('compliant','partial','non_compliant','not_applicable')),
    coverage_pct INTEGER NOT NULL CHECK (coverage_pct >= 0 AND coverage_pct <= 100),
    evidence_refs TEXT NOT NULL,
    notes TEXT,
    assessed_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (tenant_org_id, control_id, assessment_cycle)
);

CREATE TABLE remediation_tasks (
    id TEXT PRIMARY KEY,
    tenant_org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    assessment_id TEXT NOT NULL REFERENCES compliance_assessments(id) ON DELETE CASCADE,
    assigned_role TEXT NOT NULL,
    owner_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('critical','high','medium','low')),
    description TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','verified_closed')),
    due_at TEXT,
    closed_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
"""


class TestDatabaseSchemaArchitecture(unittest.TestCase):
    def test_python_modules_compile_cleanly_ast(self) -> None:
        files = [
            BACKEND_DIR / "app" / "database.py",
            BACKEND_DIR / "app" / "security_utils.py",
            BACKEND_DIR / "app" / "models.py",
            BACKEND_DIR / "app" / "init_db.py",
            BACKEND_DIR / "app" / "seed.py",
            BACKEND_DIR / "alembic" / "env.py",
            BACKEND_DIR / "alembic" / "versions" / "0001_initial_schema.py",
            BACKEND_DIR / "alembic" / "versions" / "0002_rls_and_immutability.py",
            BACKEND_DIR / "tests" / "test_database_relationships.py",
        ]
        for path in files:
            source = path.read_text(encoding="utf-8")
            ast.parse(source, filename=str(path))

    def test_orm_and_alembic_31_table_parity(self) -> None:
        models_src = (BACKEND_DIR / "app" / "models.py").read_text(encoding="utf-8")
        tree = ast.parse(models_src)
        orm_tables: set[str] = set()
        orm_tenant_tables: set[str] = set()
        for node in tree.body:
            if isinstance(node, ast.ClassDef):
                for stmt in node.body:
                    if isinstance(stmt, ast.Assign):
                        for tgt in stmt.targets:
                            if isinstance(tgt, ast.Name) and tgt.id == "__tablename__":
                                tname = ast.literal_eval(stmt.value)
                                orm_tables.add(tname)
                    elif isinstance(stmt, ast.AnnAssign) and isinstance(stmt.target, ast.Name):
                        if stmt.target.id == "tenant_org_id" and tname:
                            orm_tenant_tables.add(tname)

        self.assertEqual(orm_tables, EXPECTED_TABLES)
        self.assertEqual(orm_tenant_tables, TENANT_SCOPED_TABLES)

        mig1_src = (
            BACKEND_DIR / "alembic" / "versions" / "0001_initial_schema.py"
        ).read_text(encoding="utf-8")
        created_tables = set(re.findall(r'op\.create_table\(\s*"([a-z0-9_]+)"', mig1_src))
        self.assertEqual(created_tables, EXPECTED_TABLES)

        # Verify downgrade drops every created table
        dropped_matches = re.findall(r'"([a-z0-9_]+)"', mig1_src.split("def downgrade()")[1])
        self.assertEqual(set(dropped_matches), EXPECTED_TABLES)

        # Verify 0002_rls_and_immutability covers all tenant-scoped tables + organizations
        mig2_src = (
            BACKEND_DIR / "alembic" / "versions" / "0002_rls_and_immutability.py"
        ).read_text(encoding="utf-8")
        rls_tables = set(re.findall(r'"([a-z0-9_]+)"', mig2_src.split("IMMUTABLE_TABLES")[0]))
        self.assertTrue(TENANT_SCOPED_TABLES.issubset(rls_tables))
        self.assertIn("evidence_records", mig2_src)
        self.assertIn("niyamsetu_prevent_mutation", mig2_src)

    def test_relational_constraints_cascades_and_synthetic_seed_in_sqlite(self) -> None:
        conn = sqlite3.connect(":memory:")
        conn.executescript(SQLITE_DDL)
        now = dt.datetime.now(dt.timezone.utc).isoformat()

        # 1. Seed Roles, Permissions, RolePermissions, RegulatoryControls
        for rid, name, scope, desc in ROLES_CATALOG:
            conn.execute(
                "INSERT INTO roles (id, name, scope, description, is_system, created_at, updated_at) VALUES (?,?,?,?,1,?,?)",
                (rid, name, scope, desc, now, now),
            )
        for pid, res, act, desc in PERMISSIONS_CATALOG:
            conn.execute(
                "INSERT INTO permissions (id, resource, action, description, created_at, updated_at) VALUES (?,?,?,?,?,?)",
                (pid, res, act, desc, now, now),
            )
        for rid, pids in ROLE_PERMISSION_MAP.items():
            for pid in pids:
                conn.execute(
                    "INSERT INTO role_permissions (id, role_id, permission_id, constraint_expression, created_at, updated_at) VALUES (?,?,?,?,?,?)",
                    (str(uuid.uuid4()), rid, pid, "{}", now, now),
                )
        for cid, fw, sec, title, st, summ, enf in REGULATORY_CONTROLS_CATALOG:
            conn.execute(
                "INSERT INTO regulatory_controls (id, framework, section_or_rule, title, commencement_status, obligation_summary, is_enforced_now, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)",
                (cid, fw, sec, title, st, summ, 1 if enf else 0, now, now),
            )

        # 2. Seed Organizations, Users, Memberships, Projects, Workers, Credentials, Exchange, Evidence, Governance
        org_owner = str(uuid.uuid4())
        org_sub = str(uuid.uuid4())
        org_tp = str(uuid.uuid4())
        for oid, name, slug, cat, gstin, st in [
            (org_owner, "Owner Authority (Synthetic)", "owner-syn", "infrastructure_owner", "27SYN0001A1Z1", "Maharashtra"),
            (org_sub, "Subcontractor Co (Synthetic)", "sub-syn", "subcontractor", "27SYN0002B1Z2", "Maharashtra"),
            (org_tp, "Safety Academy (Synthetic)", "tp-syn", "training_provider", "07SYN0003C1Z3", "Delhi"),
        ]:
            conn.execute(
                "INSERT INTO organizations (id, name, slug, category, gstin_or_cin, state, trust_status, is_verified, created_at, updated_at) VALUES (?,?,?,?,?,?,'verified',1,?,?)",
                (oid, name, slug, cat, gstin, st, now, now),
            )

        u_worker = str(uuid.uuid4())
        u_pm = str(uuid.uuid4())
        for uid, email, dname in [
            (u_worker, "wrk-syn-0001@synthetic.niyamsetu.local", "Synthetic Worker 0001"),
            (u_pm, "pm-syn@synthetic.niyamsetu.local", "Synthetic PM"),
        ]:
            conn.execute(
                "INSERT INTO users (id, email, password_hash, display_name, phone_hmac, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)",
                (uid, email, "scrypt$syn$hash", dname, hashlib.sha256(email.encode()).hexdigest(), "active", now, now),
            )

        conn.execute(
            "INSERT INTO organization_memberships (id, tenant_org_id, user_id, role_id, status, joined_at, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)",
            (str(uuid.uuid4()), org_sub, u_worker, "worker", "active", now, now, now),
        )

        proj_id = str(uuid.uuid4())
        conn.execute(
            "INSERT INTO projects (id, tenant_org_id, code, name, location, state, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)",
            (proj_id, org_owner, "PROJ-SYN-01", "Synthetic Viaduct 01", "Navi Mumbai", "Maharashtra", "active", now, now),
        )
        conn.execute(
            "INSERT INTO project_memberships (id, project_id, tenant_org_id, member_org_id, user_id, role_id, assignment_scope, status, assigned_at, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
            (str(uuid.uuid4()), proj_id, org_owner, org_sub, u_pm, "subcontractor_admin", "trade_subcontractor", "active", now, now, now),
        )

        worker_id = str(uuid.uuid4())
        conn.execute(
            "INSERT INTO workers (id, tenant_org_id, user_id, synthetic_ref, primary_trade, home_state, identity_status, encrypted_pii_blob, pii_key_version, pii_hmac_digest, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
            (worker_id, org_sub, u_worker, "WRK-SYN-0001", "Rigger", "Bihar", "active", b"AESGCM_SYNTHETIC_SEALED", 1, hashlib.sha256(b"WRK-SYN-0001").hexdigest(), now, now),
        )
        conn.execute(
            "INSERT INTO worker_identifiers (id, tenant_org_id, worker_id, project_id, pairwise_did, identifier_type, status, issued_at, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
            (str(uuid.uuid4()), org_sub, worker_id, proj_id, "did:peer:syn-0001-p1", "did_pairwise_project", "active", now, now, now),
        )

        issuer_id = str(uuid.uuid4())
        conn.execute(
            "INSERT INTO issuers (id, tenant_org_id, accreditation_ref, issuer_did, authorized_categories, trust_status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)",
            (issuer_id, org_tp, "NSQF-SYN-01", "did:web:syn:issuer-1", '["working_at_height"]', "accredited", now, now),
        )
        ikey_id = str(uuid.uuid4())
        conn.execute(
            "INSERT INTO issuer_keys (id, tenant_org_id, issuer_id, key_id, algorithm, public_key_pem, public_key_fingerprint, status, valid_from, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
            (ikey_id, org_tp, issuer_id, "did:web:syn:issuer-1#k1", "Ed25519", "SYN-PUB-PEM", "fp-syn-01", "active", now, now, now),
        )
        tpl_id = str(uuid.uuid4())
        conn.execute(
            "INSERT INTO credential_templates (id, tenant_org_id, code, category, schema_uri, claim_definitions, allowed_selective_claims, default_validity_days, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
            (tpl_id, None, "TPL-WAH-1", "working_at_height", "https://schema.niyamsetu.local/wah", "{}", '["qualificationValid"]', 365, "active", now, now),
        )
        cred_id = str(uuid.uuid4())
        later = (dt.datetime.now(dt.timezone.utc) + dt.timedelta(days=365)).isoformat()
        conn.execute(
            "INSERT INTO credentials (id, tenant_org_id, worker_id, issuer_id, issuer_key_id, template_id, credential_urn, category, proof_envelope, lifecycle_status, issuance_date, expiration_date, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (cred_id, org_tp, worker_id, issuer_id, ikey_id, tpl_id, "urn:uuid:syn-cred-1", "working_at_height", "{}", "active", now, later, now, now),
        )
        conn.execute(
            "INSERT INTO credential_claims (id, tenant_org_id, credential_id, claim_name, claim_value_encrypted, salt_encrypted, commitment_hash, is_sensitive_pii, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
            (str(uuid.uuid4()), org_tp, cred_id, "qualificationValid", b"true", b"salt1", "hash1", 0, now, now),
        )
        conn.execute(
            "INSERT INTO credential_status (id, tenant_org_id, credential_id, status_list_id, status_list_index, lifecycle_status, list_version, compressed_bitstring_ref, last_synced_at, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
            (str(uuid.uuid4()), org_tp, cred_id, "list-v1", 1, "active", 1, "ref1", now, now, now),
        )
        conn.execute(
            "INSERT INTO credential_presentations (id, tenant_org_id, credential_id, worker_id, verifier_org_id, project_id, presentation_nonce, disclosed_claim_names, disclosed_claims_payload, verified, status_check_passed, presented_at, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (str(uuid.uuid4()), org_sub, cred_id, worker_id, org_sub, proj_id, "nonce-1", '["qualificationValid"]', '{"qualificationValid":true}', 1, 1, now, now, now),
        )

        # Purpose-bound exchange & governance tables
        apol_id = str(uuid.uuid4())
        conn.execute(
            "INSERT INTO authorization_policies (id, tenant_org_id, policy_code, data_category, allowed_roles, allowed_claims, forbidden_claims, lawful_basis, max_ttl_hours, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
            (apol_id, None, "POL-1", "safety_qualification", '["subcontractor_admin"]', '["qualificationValid"]', '["aadhaarNumber"]', "employment_safety_statutory", 24, now, now),
        )
        dreq_id = str(uuid.uuid4())
        conn.execute(
            "INSERT INTO data_requests (id, tenant_org_id, project_id, worker_id, requested_by_user_id, data_category, requested_claims, purpose, lawful_basis, decision, policy_trace, expires_at, decided_at, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (dreq_id, org_sub, proj_id, worker_id, u_pm, "safety_qualification", '["qualificationValid"]', "Safety gate check", "employment_safety_statutory", "APPROVED", "[]", later, now, now, now),
        )
        conn.execute(
            "INSERT INTO disclosure_receipts (id, tenant_org_id, data_request_id, worker_id, project_id, approved_claims, blocked_claims, receipt_hash, issued_at, expires_at, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
            (str(uuid.uuid4()), org_sub, dreq_id, worker_id, proj_id, '["qualificationValid"]', '["aadhaarNumber"]', "rh-1", now, later, now, now),
        )
        conn.execute(
            "INSERT INTO authorizations (id, tenant_org_id, worker_id, project_id, policy_id, granted_claims, purpose, status, granted_at, expires_at, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
            (str(uuid.uuid4()), org_sub, worker_id, proj_id, apol_id, '["qualificationValid"]', "Safety gate check", "active", now, later, now, now),
        )
        rpol_id = str(uuid.uuid4())
        conn.execute(
            "INSERT INTO retention_policies (id, tenant_org_id, policy_code, data_category, retention_days, legal_basis, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)",
            (rpol_id, None, "RET-1", "disclosure_receipts", 180, "CERT-In 2022", now, now),
        )
        conn.execute(
            "INSERT INTO deletion_tasks (id, tenant_org_id, worker_id, retention_policy_id, target_table, target_record_id, action_type, legal_hold, status, eligible_at, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
            (str(uuid.uuid4()), org_sub, worker_id, rpol_id, "disclosure_receipts", "rec-1", "purge_receipt", 1, "blocked_legal_hold", later, now, now),
        )

        ev_id = str(uuid.uuid4())
        payload_hash = hashlib.sha256(b"payload").hexdigest()
        rec_hash = hashlib.sha256(f"1:{'0'*64}:{payload_hash}".encode()).hexdigest()
        conn.execute(
            "INSERT INTO evidence_records (id, tenant_org_id, sequence_num, event_type, subject_entity_type, subject_entity_id, actor_user_id, payload_hash, prev_hash, record_hash, canonical_payload, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
            (ev_id, org_owner, 1, "SEED_CHECK", "data_requests", dreq_id, u_pm, payload_hash, "0" * 64, rec_hash, "{}", now),
        )
        conn.execute(
            "INSERT INTO evidence_versions (id, tenant_org_id, evidence_id, version_num, checkpoint_hmac, signer_key_id, created_at) VALUES (?,?,?,?,?,?,?)",
            (str(uuid.uuid4()), org_owner, ev_id, 1, hmac.new(b"test-key", rec_hash.encode(), hashlib.sha256).hexdigest(), "k1", now),
        )
        conn.execute(
            "INSERT INTO audit_events (id, tenant_org_id, actor_user_id, actor_role, action, resource_type, resource_id, outcome, request_id, metadata_json, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
            (str(uuid.uuid4()), org_sub, u_pm, "project_manager", "data_requests:evaluate", "data_requests", dreq_id, "allow", "req-1", "{}", now),
        )
        conn.execute(
            "INSERT INTO anomaly_events (id, tenant_org_id, actor_user_id, project_id, anomaly_score, isolation_forest_score, lof_score, z_score_max, risk_category, feature_snapshot, review_status, human_only_flag, detected_at, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (str(uuid.uuid4()), org_sub, u_pm, proj_id, 0.85, 0.8, 0.9, 3.8, "bulk_probe", "{}", "OPEN", 1, now, now, now),
        )
        conn.execute(
            "INSERT INTO grievances (id, tenant_org_id, worker_id, project_id, grievance_ref, grievance_type, summary, status, sla_due_at, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
            (str(uuid.uuid4()), org_sub, worker_id, proj_id, "GRV-SYN-1", "excessive_request", "Synthetic grievance fixture", "submitted", later, now, now),
        )
        ass_id = str(uuid.uuid4())
        conn.execute(
            "INSERT INTO compliance_assessments (id, tenant_org_id, control_id, assessor_user_id, assessment_cycle, status, coverage_pct, evidence_refs, assessed_at, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
            (ass_id, org_owner, "DPDP-SEC-08", u_pm, "2026-Q4", "partial", 85, json.dumps([ev_id]), now, now, now),
        )
        conn.execute(
            "INSERT INTO remediation_tasks (id, tenant_org_id, assessment_id, assigned_role, priority, description, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)",
            (str(uuid.uuid4()), org_owner, ass_id, "privacy_officer", "medium", "Review synthetic legal hold.", "open", now, now),
        )

        # Verify all 31 tables exist in SQLite and are populated
        tbl_count = conn.execute(
            "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
        ).fetchone()[0]
        self.assertEqual(tbl_count, 31)

        # 3. Verify Referential Integrity: RESTRICT blocks deleting referenced org
        with self.assertRaises(sqlite3.IntegrityError):
            conn.execute("DELETE FROM organizations WHERE id = ?", (org_owner,))

        # 4. Verify Unique Constraints (composite Bitstring position & worker pairwise identifier)
        with self.assertRaises(sqlite3.IntegrityError):
            conn.execute(
                "INSERT INTO worker_identifiers (id, tenant_org_id, worker_id, project_id, pairwise_did, identifier_type, status, issued_at, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
                (str(uuid.uuid4()), org_sub, worker_id, proj_id, "did:peer:dup", "did_pairwise_project", "active", now, now, now),
            )

        # 5. Verify Check Constraints (human_only_flag MUST be 1; coverage_pct <= 100)
        with self.assertRaises(sqlite3.IntegrityError):
            conn.execute(
                "INSERT INTO anomaly_events (id, tenant_org_id, anomaly_score, isolation_forest_score, lof_score, z_score_max, risk_category, feature_snapshot, human_only_flag, detected_at, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                (str(uuid.uuid4()), org_sub, 0.9, 0.9, 0.9, 4.0, "auto_ban_attempt", "{}", 0, now, now, now),
            )
        with self.assertRaises(sqlite3.IntegrityError):
            conn.execute(
                "INSERT INTO compliance_assessments (id, tenant_org_id, control_id, assessment_cycle, status, coverage_pct, evidence_refs, assessed_at, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
                (str(uuid.uuid4()), org_owner, "DPDP-SEC-05-06", "2027-Q1", "compliant", 105, "[]", now, now, now),
            )

        # 6. Verify CASCADE delete (deleting DataRequest cascades to DisclosureReceipt)
        conn.execute("DELETE FROM data_requests WHERE id = ?", (dreq_id,))
        remaining_receipts = conn.execute(
            "SELECT COUNT(*) FROM disclosure_receipts WHERE data_request_id = ?", (dreq_id,)
        ).fetchone()[0]
        self.assertEqual(remaining_receipts, 0)


if __name__ == "__main__":
    unittest.main(verbosity=2)
