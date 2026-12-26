"""Pytest SQLAlchemy ORM, Alembic migration, RLS, and relationship tests for PostgreSQL."""

from __future__ import annotations

import os
import re
import uuid

import pytest
from sqlalchemy import inspect, select, text
from sqlalchemy.exc import IntegrityError

from app.database import create_db_engine, create_session_factory, set_rls_context
from app.init_db import downgrade_to_base, init_tables_directly, upgrade_to_head
from app.models import (
    Base,
    ComplianceAssessment,
    Credential,
    DataRequest,
    EvidenceRecord,
    Grievance,
    Organization,
    Project,
    User,
    Worker,
)
from app.seed import seed_database

EXPECTED_31_TABLES = {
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


@pytest.fixture()
def db_session():
    pg_url = os.getenv("TEST_POSTGRES_URL") or os.getenv("DATABASE_URL")
    if pg_url and pg_url.startswith("postgresql"):
        upgrade_to_head(pg_url)
        engine = create_db_engine(pg_url)
    else:
        engine = create_db_engine("sqlite+pysqlite:///:memory:")
        init_tables_directly(engine)

    factory = create_session_factory(engine)
    with factory() as session:
        yield session, engine


def test_all_31_tables_registered_in_metadata():
    assert set(Base.metadata.tables.keys()) == EXPECTED_31_TABLES


def test_seed_relationships_and_zero_real_pii(db_session):
    session, _ = db_session
    summary = seed_database(session, include_workers=4)
    assert summary["workers"] == 4

    # Idempotency check
    seed_database(session, include_workers=4)

    set_rls_context(session, tenant_org_id=None, actor_role="platform_super_admin")

    users = session.scalars(select(User)).all()
    assert all(u.email.endswith("@synthetic.niyamsetu.local") for u in users)

    workers = session.scalars(select(Worker)).all()
    assert len(workers) >= 4
    for w in workers:
        assert w.synthetic_ref.startswith("WRK-SYN-")
        assert w.encrypted_pii_blob is not None
        assert not re.search(r"\b\d{12}\b", w.synthetic_ref)
        assert len(w.identifiers) >= 1
        assert len(w.credentials) >= 1

    cred = session.scalars(select(Credential)).first()
    assert cred is not None
    assert len(cred.claims) == 2
    assert cred.status_entry is not None
    assert cred.issuer.trust_status == "accredited"

    req = session.scalars(select(DataRequest)).first()
    assert req is not None
    assert req.disclosure_receipt is not None
    assert "aadhaarNumber" in req.disclosure_receipt.blocked_claims

    assessment = session.scalars(select(ComplianceAssessment)).first()
    assert assessment is not None
    assert len(assessment.remediation_tasks) >= 1


def test_postgres_rls_and_migrations_if_configured():
    pg_url = os.getenv("TEST_POSTGRES_URL")
    if not pg_url or not pg_url.startswith("postgresql"):
        pytest.skip("TEST_POSTGRES_URL not configured; skipping live PostgreSQL RLS & Alembic cycle.")

    # Verify full migration + rollback + re-upgrade
    upgrade_to_head(pg_url)
    downgrade_to_base(pg_url)
    upgrade_to_head(pg_url)

    engine = create_db_engine(pg_url)
    inspector = inspect(engine)
    assert EXPECTED_31_TABLES.issubset(set(inspector.get_table_names()))

    factory = create_session_factory(engine)
    with factory() as session:
        seed_database(session, include_workers=3)
        sub_org = session.scalar(
            select(Organization).where(Organization.slug == "konkan-rigging-syn")
        )
        owner_org = session.scalar(
            select(Organization).where(Organization.slug == "mumbai-metro-infra-syn")
        )
        assert sub_org is not None and owner_org is not None

        # As subcontractor tenant, owner's projects should be invisible via RLS
        set_rls_context(
            session,
            tenant_org_id=str(sub_org.id),
            actor_role="subcontractor_admin",
        )
        visible_projects = session.scalars(select(Project)).all()
        assert all(p.tenant_org_id == sub_org.id for p in visible_projects)

        # Evidence Vault must reject UPDATE at DB trigger level
        set_rls_context(session, tenant_org_id=None, actor_role="platform_super_admin")
        ev = session.scalars(select(EvidenceRecord)).first()
        assert ev is not None
        with pytest.raises(Exception):
            session.execute(
                text("UPDATE evidence_records SET event_type = 'TAMPERED' WHERE id = :id"),
                {"id": ev.id},
            )
            session.flush()
        session.rollback()
