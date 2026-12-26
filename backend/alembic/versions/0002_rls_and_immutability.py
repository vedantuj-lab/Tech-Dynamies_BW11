"""Enable PostgreSQL Row-Level Security (RLS) tenant isolation and append-only Evidence Vault triggers.

Revision ID: 0002_rls_and_immutability
Revises: 0001_initial_schema
Create Date: 2026-12-25
"""

from alembic import op

revision = "0002_rls_and_immutability"
down_revision = "0001_initial_schema"
branch_labels = None
depends_on = None

# Strict tenant-scoped tables (non-nullable tenant_org_id)
STRICT_TENANT_TABLES = [
    "organization_memberships",
    "projects",
    "project_memberships",
    "workers",
    "worker_identifiers",
    "issuers",
    "issuer_keys",
    "credentials",
    "credential_claims",
    "credential_status",
    "credential_presentations",
    "data_requests",
    "disclosure_receipts",
    "authorizations",
    "deletion_tasks",
    "evidence_records",
    "evidence_versions",
    "audit_events",
    "anomaly_events",
    "grievances",
    "compliance_assessments",
    "remediation_tasks",
]

# Hybrid tables supporting platform-wide baseline rows (tenant_org_id IS NULL) + org overrides
HYBRID_TENANT_TABLES = [
    "credential_templates",
    "authorization_policies",
    "retention_policies",
]

IMMUTABLE_TABLES = [
    "evidence_records",
    "evidence_versions",
    "audit_events",
]


def upgrade() -> None:
    # 1. Organizations table self-isolation (read/update own org or oversight roles)
    op.execute("ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;")
    op.execute("ALTER TABLE organizations FORCE ROW LEVEL SECURITY;")
    op.execute(
        """
        CREATE POLICY org_self_or_oversight_select ON organizations
        FOR SELECT
        USING (
          current_setting('app.current_role', true) IN ('platform_super_admin', 'auditor', 'security_officer', 'privacy_officer')
          OR id = NULLIF(current_setting('app.current_tenant_org_id', true), '')::uuid
        );
        """
    )
    op.execute(
        """
        CREATE POLICY org_self_or_admin_write ON organizations
        FOR ALL
        USING (
          current_setting('app.current_role', true) = 'platform_super_admin'
          OR id = NULLIF(current_setting('app.current_tenant_org_id', true), '')::uuid
        )
        WITH CHECK (
          current_setting('app.current_role', true) = 'platform_super_admin'
          OR id = NULLIF(current_setting('app.current_tenant_org_id', true), '')::uuid
        );
        """
    )

    # 2. Strict tenant-scoped tables (fail-closed NULLIF UUID match + oversight read-only)
    for tbl in STRICT_TENANT_TABLES:
        op.execute(f"ALTER TABLE {tbl} ENABLE ROW LEVEL SECURITY;")
        op.execute(f"ALTER TABLE {tbl} FORCE ROW LEVEL SECURITY;")
        op.execute(
            f"""
            CREATE POLICY tenant_select_{tbl} ON {tbl}
            FOR SELECT
            USING (
              current_setting('app.current_role', true) IN ('platform_super_admin', 'auditor', 'security_officer', 'privacy_officer')
              OR tenant_org_id = NULLIF(current_setting('app.current_tenant_org_id', true), '')::uuid
            );
            """
        )
        op.execute(
            f"""
            CREATE POLICY tenant_write_{tbl} ON {tbl}
            FOR INSERT
            WITH CHECK (
              current_setting('app.current_role', true) = 'platform_super_admin'
              OR tenant_org_id = NULLIF(current_setting('app.current_tenant_org_id', true), '')::uuid
            );
            """
        )
        op.execute(
            f"""
            CREATE POLICY tenant_modify_{tbl} ON {tbl}
            FOR UPDATE
            USING (
              current_setting('app.current_role', true) IN ('platform_super_admin', 'privacy_officer', 'security_officer')
              OR tenant_org_id = NULLIF(current_setting('app.current_tenant_org_id', true), '')::uuid
            )
            WITH CHECK (
              current_setting('app.current_role', true) IN ('platform_super_admin', 'privacy_officer', 'security_officer')
              OR tenant_org_id = NULLIF(current_setting('app.current_tenant_org_id', true), '')::uuid
            );
            """
        )

    # 3. Hybrid tables (global baseline rows readable by all tenants; writes scoped to tenant or admin)
    for tbl in HYBRID_TENANT_TABLES:
        op.execute(f"ALTER TABLE {tbl} ENABLE ROW LEVEL SECURITY;")
        op.execute(f"ALTER TABLE {tbl} FORCE ROW LEVEL SECURITY;")
        op.execute(
            f"""
            CREATE POLICY hybrid_select_{tbl} ON {tbl}
            FOR SELECT
            USING (
              tenant_org_id IS NULL
              OR current_setting('app.current_role', true) IN ('platform_super_admin', 'auditor', 'security_officer', 'privacy_officer')
              OR tenant_org_id = NULLIF(current_setting('app.current_tenant_org_id', true), '')::uuid
            );
            """
        )
        op.execute(
            f"""
            CREATE POLICY hybrid_write_{tbl} ON {tbl}
            FOR ALL
            USING (
              current_setting('app.current_role', true) = 'platform_super_admin'
              OR tenant_org_id = NULLIF(current_setting('app.current_tenant_org_id', true), '')::uuid
            )
            WITH CHECK (
              current_setting('app.current_role', true) = 'platform_super_admin'
              OR tenant_org_id = NULLIF(current_setting('app.current_tenant_org_id', true), '')::uuid
            );
            """
        )

    # 4. Append-only immutability trigger on Cryptographic Evidence Vault & Audit Trail
    op.execute(
        """
        CREATE OR REPLACE FUNCTION niyamsetu_prevent_mutation()
        RETURNS TRIGGER AS $$
        BEGIN
            RAISE EXCEPTION 'Append-only NIYAMSETU table % does not permit % operations.', TG_TABLE_NAME, TG_OP;
        END;
        $$ LANGUAGE plpgsql;
        """
    )
    for tbl in IMMUTABLE_TABLES:
        op.execute(
            f"""
            CREATE TRIGGER trg_immutable_{tbl}
            BEFORE UPDATE OR DELETE ON {tbl}
            FOR EACH ROW
            EXECUTE FUNCTION niyamsetu_prevent_mutation();
            """
        )


def downgrade() -> None:
    for tbl in IMMUTABLE_TABLES:
        op.execute(f"DROP TRIGGER IF EXISTS trg_immutable_{tbl} ON {tbl};")
    op.execute("DROP FUNCTION IF EXISTS niyamsetu_prevent_mutation();")

    for tbl in HYBRID_TENANT_TABLES:
        op.execute(f"DROP POLICY IF EXISTS hybrid_write_{tbl} ON {tbl};")
        op.execute(f"DROP POLICY IF EXISTS hybrid_select_{tbl} ON {tbl};")
        op.execute(f"ALTER TABLE {tbl} NO FORCE ROW LEVEL SECURITY;")
        op.execute(f"ALTER TABLE {tbl} DISABLE ROW LEVEL SECURITY;")

    for tbl in STRICT_TENANT_TABLES:
        op.execute(f"DROP POLICY IF EXISTS tenant_modify_{tbl} ON {tbl};")
        op.execute(f"DROP POLICY IF EXISTS tenant_write_{tbl} ON {tbl};")
        op.execute(f"DROP POLICY IF EXISTS tenant_select_{tbl} ON {tbl};")
        op.execute(f"ALTER TABLE {tbl} NO FORCE ROW LEVEL SECURITY;")
        op.execute(f"ALTER TABLE {tbl} DISABLE ROW LEVEL SECURITY;")

    op.execute("DROP POLICY IF EXISTS org_self_or_admin_write ON organizations;")
    op.execute("DROP POLICY IF EXISTS org_self_or_oversight_select ON organizations;")
    op.execute("ALTER TABLE organizations NO FORCE ROW LEVEL SECURITY;")
    op.execute("ALTER TABLE organizations DISABLE ROW LEVEL SECURITY;")
