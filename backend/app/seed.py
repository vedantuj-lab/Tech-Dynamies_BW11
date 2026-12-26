"""Idempotent synthetic database seed generator for NIYAMSETU – SITE TRUST.

Strictly uses synthetic placeholder identifiers, non-personal test domains
(`@synthetic.niyamsetu.local`), blind HMAC digests, and AES-GCM/sealed synthetic
PII blobs. Zero real personal information (Aadhaar, PAN, phone, or real names) is ever stored.
"""

from __future__ import annotations

import datetime as dt
import os
import secrets
import uuid
from typing import Any

from app.security_utils import (
    compute_blind_index,
    compute_evidence_hmac,
    encrypt_pii_envelope,
    hash_password,
    sha256_canonical,
)

# Deterministic namespace UUIDs for idempotent synthetic seeding
NS = uuid.UUID("92111a26-2e9f-42ef-aded-829ee7834172")


def _det_uuid(label: str) -> uuid.UUID:
    return uuid.uuid5(NS, label)


ROLES_CATALOG = [
    ("platform_super_admin", "Platform Super Admin", "platform", "Governance oversight, policy baselines, and platform administration."),
    ("infrastructure_owner", "Infrastructure Owner", "organization", "Asset owner overseeing principal contractors and site governance."),
    ("principal_contractor_admin", "Principal Contractor Admin", "organization", "Primary contractor managing site compliance and subcontractor onboarding."),
    ("subcontractor_admin", "Subcontractor Admin", "organization", "Trade subcontractor managing assigned workers and site gate disclosures."),
    ("training_provider", "Training Provider", "organization", "Accredited skilling and safety institute issuing verifiable credentials."),
    ("credential_verifier", "Credential Verifier", "project", "Site gate verifier validating selective-disclosure presentations."),
    ("project_manager", "Project Manager", "project", "Project lead managing memberships without bulk personal record downloads."),
    ("security_officer", "Security Officer", "platform", "Monitors anomaly signals and incident response with human-only review."),
    ("privacy_officer", "Privacy Officer", "platform", "Oversees DPDP consent, minimization, retention, deletion, and grievances."),
    ("auditor", "Auditor", "platform", "Read-only inspection of cryptographic Evidence Vault and compliance posture."),
    ("worker", "Worker", "worker", "Worker controlling selective disclosures, authorizations, and privacy rights."),
]

PERMISSIONS_CATALOG = [
    ("organizations:register", "organizations", "register", "Register or manage organization metadata."),
    ("projects:manage", "projects", "manage", "Create and manage project memberships."),
    ("credentials:issue", "credentials", "issue", "Issue W3C verifiable credentials within accredited categories."),
    ("credentials:revoke", "credentials", "revoke", "Revoke issued credentials in Bitstring Status List."),
    ("credentials:verify", "credentials", "verify", "Verify selective-disclosure credential presentations."),
    ("data_requests:evaluate", "data_requests", "evaluate", "Submit and evaluate purpose-bound worker claim requests."),
    ("evidence:read", "evidence", "read", "Inspect append-only Evidence Vault chains and checkpoints."),
    ("anomalies:review", "anomalies", "review", "Perform human review on ML anomaly alerts."),
    ("retention:execute", "retention", "execute", "Review and execute eligible deletion/anonymization tasks."),
    ("grievances:resolve", "grievances", "resolve", "Investigate and resolve worker DPDP grievances."),
]

ROLE_PERMISSION_MAP = {
    "platform_super_admin": [p[0] for p in PERMISSIONS_CATALOG],
    "infrastructure_owner": ["organizations:register", "projects:manage", "credentials:verify", "data_requests:evaluate"],
    "principal_contractor_admin": ["projects:manage", "credentials:verify", "data_requests:evaluate"],
    "subcontractor_admin": ["credentials:verify", "data_requests:evaluate"],
    "training_provider": ["credentials:issue", "credentials:revoke"],
    "credential_verifier": ["credentials:verify"],
    "project_manager": ["projects:manage", "credentials:verify"],
    "security_officer": ["evidence:read", "anomalies:review"],
    "privacy_officer": ["evidence:read", "retention:execute", "grievances:resolve"],
    "auditor": ["evidence:read"],
    "worker": ["credentials:verify"],
}

REGULATORY_CONTROLS_CATALOG = [
    (
        "DPDP-SEC-05-06",
        "DPDP_ACT_2023",
        "Section 5 & Section 6",
        "Notice & Free, Specific, Informed Consent",
        "Commenced / Active Enforcement Baseline",
        "Itemized purpose notice and granular worker consent prior to non-statutory claim exchange.",
        True,
    ),
    (
        "DPDP-SEC-08",
        "DPDP_ACT_2023",
        "Section 8(4)-(7)",
        "Security Safeguards & Retention Erasure",
        "Commenced / Active Enforcement Baseline",
        "Reasonable security safeguards, breach prevention, and erasure once purpose is fulfilled.",
        True,
    ),
    (
        "DPDP-SEC-12-13",
        "DPDP_ACT_2023",
        "Section 12 & Section 13",
        "Data Principal Rights & Grievance Redressal",
        "Commenced / Active Enforcement Baseline",
        "Worker access, correction, authorization revocation, and tracked grievance SLA.",
        True,
    ),
    (
        "DPDP-RULE-2025-07",
        "DPDP_RULES_2025",
        "Rule 7 & Rule 8",
        "Breach Intimation & Retention Schedule",
        "Notified Nov 2025 / Phased Compliance Window",
        "72-hour breach reporting readiness and verifiable retention deletion workflows.",
        False,
    ),
    (
        "CERTIN-2022-LOGS",
        "CERT_IN_2022",
        "Directions Cl. 3 & 4",
        "NTP Sync, 6-Hour Incident Window & 180-Day Logs",
        "Enforced since June 2022",
        "Append-only ICT audit and evidence logs retained >= 180 days with NTP alignment.",
        True,
    ),
]


def _seal_synthetic_pii(worker_ref: str, trade: str, state: str, key_bytes: bytes | None = None) -> bytes:
    payload = {
        "synthetic_tag": "NON_PERSONAL_SYNTHETIC_FIXTURE",
        "worker_ref": worker_ref,
        "trade": trade,
        "home_state": state,
        "aadhaar_token": f"SYN-TOK-{worker_ref}",
    }
    try:
        return encrypt_pii_envelope(payload, key_bytes=key_bytes)
    except RuntimeError:
        # In pure stdlib environments lacking `cryptography`, store reversible-free sealed digest tag
        return f"SYNTHETIC_SEALED_SHA256:{sha256_canonical(payload)}".encode("utf-8")


def seed_database(session: Any, *, include_workers: int = 8) -> dict[str, int]:
    """Idempotently populate the SQLAlchemy database with zero-PII synthetic records."""
    from app.database import set_rls_context
    from app.models import (
        AnomalyEvent,
        AuditEvent,
        Authorization,
        AuthorizationPolicy,
        ComplianceAssessment,
        Credential,
        CredentialClaim,
        CredentialPresentation,
        CredentialStatus,
        CredentialTemplate,
        DataRequest,
        DeletionTask,
        DisclosureReceipt,
        EvidenceRecord,
        EvidenceVersion,
        Grievance,
        Issuer,
        IssuerKey,
        Organization,
        OrganizationMembership,
        Permission,
        Project,
        ProjectMembership,
        RegulatoryControl,
        RemediationTask,
        RetentionPolicy,
        Role,
        RolePermission,
        User,
        Worker,
        WorkerIdentifier,
    )

    now = dt.datetime.now(dt.timezone.utc)
    # Use platform_super_admin context when RLS is active on PostgreSQL
    set_rls_context(session, tenant_org_id=None, actor_role="platform_super_admin")

    # 1. Roles, Permissions, RolePermissions
    for role_id, name, scope, desc in ROLES_CATALOG:
        if not session.get(Role, role_id):
            session.add(Role(id=role_id, name=name, scope=scope, description=desc, is_system=True))

    for perm_id, resource, action, desc in PERMISSIONS_CATALOG:
        if not session.get(Permission, perm_id):
            session.add(Permission(id=perm_id, resource=resource, action=action, description=desc))

    session.flush()

    for role_id, perm_ids in ROLE_PERMISSION_MAP.items():
        for perm_id in perm_ids:
            rp_id = _det_uuid(f"rp:{role_id}:{perm_id}")
            if not session.get(RolePermission, rp_id):
                session.add(
                    RolePermission(
                        id=rp_id,
                        role_id=role_id,
                        permission_id=perm_id,
                        constraint_expression={"category_restricted": role_id == "training_provider"},
                    )
                )

    # 2. Regulatory Controls
    for cid, fw, sec, title, status_txt, summary, enforced in REGULATORY_CONTROLS_CATALOG:
        if not session.get(RegulatoryControl, cid):
            session.add(
                RegulatoryControl(
                    id=cid,
                    framework=fw,
                    section_or_rule=sec,
                    title=title,
                    commencement_status=status_txt,
                    obligation_summary=summary,
                    is_enforced_now=enforced,
                )
            )

    # 3. Synthetic Organizations
    orgs_spec = [
        ("org-owner-01", "Mumbai Metro Rail Infra Authority (Synthetic)", "mumbai-metro-infra-syn", "infrastructure_owner", "27SYNTH0001A1Z5", "Maharashtra", "verified", True),
        ("org-pc-01", "BharatBuild Infra EPC Pvt Ltd (Synthetic)", "bharatbuild-epc-syn", "principal_contractor", "27SYNTH0002B1Z4", "Maharashtra", "verified", True),
        ("org-sub-01", "Konkan Rigging & Scaffolding Co (Synthetic)", "konkan-rigging-syn", "subcontractor", "27SYNTH0003C1Z3", "Maharashtra", "verified", True),
        ("org-tp-01", "National Construction Safety Academy (Synthetic)", "ncsa-training-syn", "training_provider", "07SYNTH0004D1Z2", "Delhi", "verified", True),
    ]
    org_ids: dict[str, uuid.UUID] = {}
    for key, name, slug, cat, gstin, state, trust, verified in orgs_spec:
        oid = _det_uuid(f"org:{key}")
        org_ids[key] = oid
        if not session.get(Organization, oid):
            session.add(
                Organization(
                    id=oid,
                    name=name,
                    slug=slug,
                    category=cat,
                    gstin_or_cin=gstin,
                    state=state,
                    trust_status=trust,
                    is_verified=verified,
                )
            )

    # 4. Synthetic Users & Organization Memberships (ephemeral random password, never hardcoded secret)
    ephemeral_seed_secret = os.getenv("NIYAMSETU_SYNTHETIC_SEED_PASS") or secrets.token_urlsafe(24)
    seed_pw_hash = hash_password(ephemeral_seed_secret)

    staff_users = [
        ("usr-admin", "admin.syn@synthetic.niyamsetu.local", "Synthetic Platform Admin", "org-owner-01", "platform_super_admin"),
        ("usr-pm", "pm.syn@synthetic.niyamsetu.local", "Synthetic Project Manager", "org-pc-01", "project_manager"),
        ("usr-tp", "registrar.syn@synthetic.niyamsetu.local", "Synthetic Training Registrar", "org-tp-01", "training_provider"),
        ("usr-sec", "secops.syn@synthetic.niyamsetu.local", "Synthetic Security Officer", "org-owner-01", "security_officer"),
        ("usr-dpo", "privacy.syn@synthetic.niyamsetu.local", "Synthetic Privacy Officer", "org-owner-01", "privacy_officer"),
        ("usr-aud", "auditor.syn@synthetic.niyamsetu.local", "Synthetic Independent Auditor", "org-owner-01", "auditor"),
    ]
    user_ids: dict[str, uuid.UUID] = {}
    for ukey, email, dname, org_key, role_id in staff_users:
        uid = _det_uuid(f"user:{ukey}")
        user_ids[ukey] = uid
        if not session.get(User, uid):
            session.add(
                User(
                    id=uid,
                    email=email,
                    password_hash=seed_pw_hash,
                    display_name=dname,
                    phone_hmac=compute_blind_index(f"+9100000{ukey}", "phone"),
                    status="active",
                )
            )
        mid = _det_uuid(f"orgmem:{org_key}:{ukey}:{role_id}")
        if not session.get(OrganizationMembership, mid):
            session.add(
                OrganizationMembership(
                    id=mid,
                    tenant_org_id=org_ids[org_key],
                    user_id=uid,
                    role_id=role_id,
                    status="active",
                )
            )

    # 5. Projects & Project Memberships
    proj_a_id = _det_uuid("project:PROJ-MUM-METRO-04")
    proj_b_id = _det_uuid("project:PROJ-DEL-EXP-02")
    if not session.get(Project, proj_a_id):
        session.add(
            Project(
                id=proj_a_id,
                tenant_org_id=org_ids["org-owner-01"],
                code="PROJ-MUM-METRO-04",
                name="Mumbai Coastal Viaduct Package 04 (Synthetic)",
                location="Navi Mumbai Corridor",
                state="Maharashtra",
                status="active",
                starts_at=now - dt.timedelta(days=90),
            )
        )
    if not session.get(Project, proj_b_id):
        session.add(
            Project(
                id=proj_b_id,
                tenant_org_id=org_ids["org-owner-01"],
                code="PROJ-DEL-EXP-02",
                name="Delhi Urban Elevated Corridor 02 (Synthetic)",
                location="Dwarka Link Sector",
                state="Delhi",
                status="active",
                starts_at=now - dt.timedelta(days=45),
            )
        )

    pm_id = _det_uuid("projmem:A:sub01")
    if not session.get(ProjectMembership, pm_id):
        session.add(
            ProjectMembership(
                id=pm_id,
                project_id=proj_a_id,
                tenant_org_id=org_ids["org-owner-01"],
                member_org_id=org_ids["org-sub-01"],
                user_id=user_ids["usr-pm"],
                role_id="subcontractor_admin",
                assignment_scope="trade_subcontractor",
                status="active",
            )
        )

    # 6. Issuer, IssuerKey, CredentialTemplate
    issuer_id = _det_uuid("issuer:ncsa-01")
    if not session.get(Issuer, issuer_id):
        session.add(
            Issuer(
                id=issuer_id,
                tenant_org_id=org_ids["org-tp-01"],
                accreditation_ref="NSQF-BOCW-SYN-2026-01",
                issuer_did="did:web:synthetic.niyamsetu.local:issuers:ncsa-01",
                authorized_categories=["safety_qualification", "working_at_height", "electrical_safety"],
                trust_status="accredited",
                verified_by_user_id=user_ids["usr-admin"],
                verified_at=now - dt.timedelta(days=60),
            )
        )

    key_id = _det_uuid("issuerkey:ncsa-k1")
    if not session.get(IssuerKey, key_id):
        fake_pub = "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEASYNTHETICTESTPUBLICKEYFORED25519SEED01==\n-----END PUBLIC KEY-----"
        session.add(
            IssuerKey(
                id=key_id,
                tenant_org_id=org_ids["org-tp-01"],
                issuer_id=issuer_id,
                key_id="did:web:synthetic.niyamsetu.local:issuers:ncsa-01#key-1",
                algorithm="Ed25519",
                public_key_pem=fake_pub,
                public_key_fingerprint=sha256_canonical(fake_pub),
                status="active",
            )
        )

    tpl_id = _det_uuid("template:safety_height_v1")
    if not session.get(CredentialTemplate, tpl_id):
        session.add(
            CredentialTemplate(
                id=tpl_id,
                tenant_org_id=None,
                code="NSTP-WAH-L2-V1",
                category="working_at_height",
                schema_uri="https://schema.niyamsetu.local/vc/working-at-height/v1",
                claim_definitions={"qualificationValid": "boolean", "riggingLevel": "string", "trainingBatch": "string"},
                allowed_selective_claims=["qualificationValid", "riggingLevel", "trainingBatch"],
                default_validity_days=365,
                status="active",
            )
        )

    # 7. Policies (Authorization & Retention)
    auth_pol_id = _det_uuid("authpol:safety-gate-v1")
    if not session.get(AuthorizationPolicy, auth_pol_id):
        session.add(
            AuthorizationPolicy(
                id=auth_pol_id,
                tenant_org_id=None,
                policy_code="POL-SITE-SAFETY-MIN-V1",
                data_category="safety_qualification",
                allowed_roles=["principal_contractor_admin", "subcontractor_admin", "credential_verifier", "project_manager"],
                allowed_claims=["qualificationValid", "riggingLevel", "safetyInductionStatus"],
                forbidden_claims=["aadhaarNumber", "panNumber", "bankAccountNumber", "homeAddress"],
                lawful_basis="employment_safety_statutory",
                max_ttl_hours=24,
                status="active",
            )
        )

    ret_pol_id = _det_uuid("retpol:site-induction-180d")
    if not session.get(RetentionPolicy, ret_pol_id):
        session.add(
            RetentionPolicy(
                id=ret_pol_id,
                tenant_org_id=None,
                policy_code="RET-DISCLOSURE-180D",
                data_category="disclosure_receipts",
                retention_days=180,
                legal_basis="DPDP Act 2023 Sec 8(7) & CERT-In Directions 2022",
                auto_anonymize=True,
                status="active",
            )
        )

    # 8. Synthetic Workers, Identifiers, Credentials, Claims, Status, Presentations, Requests, Authorizations
    trades = ["Rigger & Scaffolder", "Steel Fixer", "High-Voltage Electrician", "Tower Crane Operator"]
    states = ["Bihar", "Uttar Pradesh", "Odisha", "Maharashtra"]
    first_worker_id: uuid.UUID | None = None
    first_cred_id: uuid.UUID | None = None

    for idx in range(1, include_workers + 1):
        wref = f"WRK-SYN-{idx:04d}"
        w_user_id = _det_uuid(f"user:{wref}")
        w_id = _det_uuid(f"worker:{wref}")
        if first_worker_id is None:
            first_worker_id = w_id

        if not session.get(User, w_user_id):
            session.add(
                User(
                    id=w_user_id,
                    email=f"{wref.lower()}@synthetic.niyamsetu.local",
                    password_hash=seed_pw_hash,
                    display_name=f"Synthetic Worker {idx:04d}",
                    phone_hmac=compute_blind_index(f"+910000{idx:06d}", "phone"),
                    status="active",
                )
            )
        om_id = _det_uuid(f"orgmem:sub01:{wref}")
        if not session.get(OrganizationMembership, om_id):
            session.add(
                OrganizationMembership(
                    id=om_id,
                    tenant_org_id=org_ids["org-sub-01"],
                    user_id=w_user_id,
                    role_id="worker",
                    status="active",
                )
            )

        trade = trades[(idx - 1) % len(trades)]
        hstate = states[(idx - 1) % len(states)]
        if not session.get(Worker, w_id):
            session.add(
                Worker(
                    id=w_id,
                    tenant_org_id=org_ids["org-sub-01"],
                    user_id=w_user_id,
                    synthetic_ref=wref,
                    primary_trade=trade,
                    home_state=hstate,
                    identity_status="active",
                    encrypted_pii_blob=_seal_synthetic_pii(wref, trade, hstate),
                    pii_key_version=1,
                    pii_hmac_digest=compute_blind_index(f"SYN-IDENTITY-{wref}", "worker_pii"),
                )
            )

        wid_id = _det_uuid(f"wid:{wref}:projA")
        if not session.get(WorkerIdentifier, wid_id):
            session.add(
                WorkerIdentifier(
                    id=wid_id,
                    tenant_org_id=org_ids["org-sub-01"],
                    worker_id=w_id,
                    project_id=proj_a_id,
                    pairwise_did=f"did:peer:niyamsetu-projA-{wref.lower()}",
                    identifier_type="did_pairwise_project",
                    status="active",
                )
            )

        cred_id = _det_uuid(f"cred:{wref}:wah")
        if first_cred_id is None:
            first_cred_id = cred_id
        if not session.get(Credential, cred_id):
            session.add(
                Credential(
                    id=cred_id,
                    tenant_org_id=org_ids["org-tp-01"],
                    worker_id=w_id,
                    issuer_id=issuer_id,
                    issuer_key_id=key_id,
                    template_id=tpl_id,
                    credential_urn=f"urn:uuid:{cred_id}",
                    category="working_at_height",
                    proof_envelope={
                        "type": "Ed25519Signature2020",
                        "verificationMethod": "did:web:synthetic.niyamsetu.local:issuers:ncsa-01#key-1",
                        "commitmentRoot": sha256_canonical(f"root:{wref}"),
                    },
                    lifecycle_status="active",
                    issuance_date=now - dt.timedelta(days=15),
                    expiration_date=now + dt.timedelta(days=350),
                )
            )

        for cname, cval in [("qualificationValid", "true"), ("riggingLevel", "Level-2")]:
            cc_id = _det_uuid(f"claim:{wref}:{cname}")
            if not session.get(CredentialClaim, cc_id):
                salt_val = f"syn-salt-{wref}-{cname}".encode("utf-8")
                session.add(
                    CredentialClaim(
                        id=cc_id,
                        tenant_org_id=org_ids["org-tp-01"],
                        credential_id=cred_id,
                        claim_name=cname,
                        claim_value_encrypted=cval.encode("utf-8"),
                        salt_encrypted=salt_val,
                        commitment_hash=sha256_canonical({"salt": salt_val.decode(), "claim": cname, "val": cval}),
                        is_sensitive_pii=False,
                    )
                )

        cs_id = _det_uuid(f"credstatus:{wref}")
        if not session.get(CredentialStatus, cs_id):
            session.add(
                CredentialStatus(
                    id=cs_id,
                    tenant_org_id=org_ids["org-tp-01"],
                    credential_id=cred_id,
                    status_list_id="niyamsetu-bitstring-2026-v1",
                    status_list_index=idx,
                    lifecycle_status="active",
                    list_version=1,
                    compressed_bitstring_ref=sha256_canonical(f"bitstring-v1-{idx}"),
                )
            )

    # 9. Sample Presentation, Purpose-Bound DataRequest, Receipt, Authorization, DeletionTask
    assert first_worker_id is not None and first_cred_id is not None
    pres_id = _det_uuid("pres:01")
    if not session.get(CredentialPresentation, pres_id):
        session.add(
            CredentialPresentation(
                id=pres_id,
                tenant_org_id=org_ids["org-pc-01"],
                credential_id=first_cred_id,
                worker_id=first_worker_id,
                verifier_org_id=org_ids["org-pc-01"],
                project_id=proj_a_id,
                presentation_nonce="nonce-syn-gate-0001",
                disclosed_claim_names=["qualificationValid", "riggingLevel"],
                disclosed_claims_payload={"qualificationValid": True, "riggingLevel": "Level-2"},
                verified=True,
                status_check_passed=True,
            )
        )

    req_id = _det_uuid("datareq:01")
    if not session.get(DataRequest, req_id):
        session.add(
            DataRequest(
                id=req_id,
                tenant_org_id=org_ids["org-sub-01"],
                project_id=proj_a_id,
                worker_id=first_worker_id,
                requested_by_user_id=user_ids["usr-pm"],
                data_category="safety_qualification",
                requested_claims=["qualificationValid", "aadhaarNumber"],
                purpose="Gate entry height-safety verification",
                lawful_basis="employment_safety_statutory",
                decision="APPROVED",
                policy_trace=[{"rule": "data_minimization", "blocked": ["aadhaarNumber"]}],
                expires_at=now + dt.timedelta(hours=24),
            )
        )

    rec_id = _det_uuid("receipt:01")
    if not session.get(DisclosureReceipt, rec_id):
        session.add(
            DisclosureReceipt(
                id=rec_id,
                tenant_org_id=org_ids["org-sub-01"],
                data_request_id=req_id,
                worker_id=first_worker_id,
                project_id=proj_a_id,
                approved_claims=["qualificationValid"],
                blocked_claims=["aadhaarNumber"],
                receipt_hash=sha256_canonical({"req": str(req_id), "approved": ["qualificationValid"]}),
                expires_at=now + dt.timedelta(hours=24),
            )
        )

    auth_id = _det_uuid("auth:01")
    if not session.get(Authorization, auth_id):
        session.add(
            Authorization(
                id=auth_id,
                tenant_org_id=org_ids["org-sub-01"],
                worker_id=first_worker_id,
                project_id=proj_a_id,
                policy_id=auth_pol_id,
                granted_claims=["qualificationValid", "riggingLevel"],
                purpose="Mumbai Package 04 gate verification",
                status="active",
                expires_at=now + dt.timedelta(days=30),
            )
        )

    del_id = _det_uuid("deltask:01")
    if not session.get(DeletionTask, del_id):
        session.add(
            DeletionTask(
                id=del_id,
                tenant_org_id=org_ids["org-sub-01"],
                worker_id=first_worker_id,
                retention_policy_id=ret_pol_id,
                target_table="disclosure_receipts",
                target_record_id=str(rec_id),
                action_type="purge_receipt",
                legal_hold=True,
                legal_hold_reason="Statutory 180-day CERT-In / safety inspection hold",
                status="blocked_legal_hold",
                eligible_at=now + dt.timedelta(days=180),
            )
        )

    # 10. Evidence Records, Versions, Audit Events, Anomaly Events, Grievances, Assessments, Remediation
    ev_id = _det_uuid("evidence:seq1")
    if not session.get(EvidenceRecord, ev_id):
        payload = {"action": "SEED_SYNTHETIC_GATEWAY_CHECK", "approved": ["qualificationValid"]}
        payload_hash = sha256_canonical(payload)
        prev_hash = "0" * 64
        record_hash = sha256_canonical({"seq": 1, "prev": prev_hash, "payload_hash": payload_hash})
        session.add(
            EvidenceRecord(
                id=ev_id,
                tenant_org_id=org_ids["org-owner-01"],
                sequence_num=1,
                event_type="DATA_EXCHANGE_MINIMIZED",
                subject_entity_type="data_requests",
                subject_entity_id=str(req_id),
                actor_user_id=user_ids["usr-pm"],
                payload_hash=payload_hash,
                prev_hash=prev_hash,
                record_hash=record_hash,
                canonical_payload=payload,
            )
        )
        ev_ver_id = _det_uuid("evidence_ver:seq1:v1")
        session.add(
            EvidenceVersion(
                id=ev_ver_id,
                tenant_org_id=org_ids["org-owner-01"],
                evidence_id=ev_id,
                version_num=1,
                checkpoint_hmac=compute_evidence_hmac(record_hash, 1),
                signer_key_id="vault-checkpoint-key-v1",
                verified_status="verified",
            )
        )

    aud_id = _det_uuid("audit:01")
    if not session.get(AuditEvent, aud_id):
        session.add(
            AuditEvent(
                id=aud_id,
                tenant_org_id=org_ids["org-sub-01"],
                actor_user_id=user_ids["usr-pm"],
                actor_role="project_manager",
                action="data_requests:evaluate",
                resource_type="data_requests",
                resource_id=str(req_id),
                outcome="allow",
                ip_hmac=compute_blind_index("198.51.100.10", "ip"),
                request_id="req-syn-0001",
                metadata_json={"blocked_claims": ["aadhaarNumber"]},
            )
        )

    anom_id = _det_uuid("anomaly:01")
    if not session.get(AnomalyEvent, anom_id):
        session.add(
            AnomalyEvent(
                id=anom_id,
                tenant_org_id=org_ids["org-sub-01"],
                actor_user_id=user_ids["usr-pm"],
                project_id=proj_a_id,
                anomaly_score=0.84,
                isolation_forest_score=0.81,
                lof_score=0.87,
                z_score_max=4.1,
                risk_category="off_hours_bulk_pii_probe",
                feature_snapshot={"requests_per_hour": 145, "sensitive_pii_ratio": 0.9},
                review_status="OPEN",
                human_only_flag=True,
            )
        )

    grv_id = _det_uuid("grievance:01")
    if not session.get(Grievance, grv_id):
        session.add(
            Grievance(
                id=grv_id,
                tenant_org_id=org_ids["org-sub-01"],
                worker_id=first_worker_id,
                project_id=proj_a_id,
                grievance_ref="GRV-SYN-2026-0001",
                grievance_type="excessive_data_request",
                summary="Synthetic fixture: Contractor requested Aadhaar number at gate; automatically blocked by gateway.",
                status="acknowledged",
                assigned_officer_id=user_ids["usr-dpo"],
                sla_due_at=now + dt.timedelta(days=7),
            )
        )

    assess_id = _det_uuid("assessment:dpdp-sec-08:2026Q4")
    if not session.get(ComplianceAssessment, assess_id):
        session.add(
            ComplianceAssessment(
                id=assess_id,
                tenant_org_id=org_ids["org-owner-01"],
                control_id="DPDP-SEC-08",
                assessor_user_id=user_ids["usr-aud"],
                assessment_cycle="2026-Q4",
                status="partial",
                coverage_pct=85,
                evidence_refs=[str(ev_id)],
                notes="Synthetic baseline assessment: automated erasure queue active; legal hold review pending.",
            )
        )

    rem_id = _det_uuid("remediation:01")
    if not session.get(RemediationTask, rem_id):
        session.add(
            RemediationTask(
                id=rem_id,
                tenant_org_id=org_ids["org-owner-01"],
                assessment_id=assess_id,
                assigned_role="privacy_officer",
                owner_user_id=user_ids["usr-dpo"],
                priority="medium",
                description="Review subcontractor retention hold exemptions before quarterly DPDP sign-off.",
                status="open",
                due_at=now + dt.timedelta(days=14),
            )
        )

    session.commit()
    return {
        "roles": len(ROLES_CATALOG),
        "permissions": len(PERMISSIONS_CATALOG),
        "organizations": len(orgs_spec),
        "projects": 2,
        "workers": include_workers,
        "regulatory_controls": len(REGULATORY_CONTROLS_CATALOG),
    }


def main() -> None:
    from app.database import create_db_engine, create_session_factory

    engine = create_db_engine()
    session_factory = create_session_factory(engine)
    with session_factory() as session:
        summary = seed_database(session)
        print("Seeded synthetic NIYAMSETU dataset:", summary)


if __name__ == "__main__":
    main()
