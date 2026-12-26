# NIYAMSETU – SITE TRUST: System Architecture

## 1. Modular-Monolith Runtime Architecture

NIYAMSETU – SITE TRUST is structured as a modular monolith separating presentation, API boundaries, business policy services, cryptography, ML anomaly detection, regulatory intelligence, and database persistence.

### Active Container Runtime (Node.js / Express / React / Firestore)
Because this AI Studio container provides Node.js + Vite on port `3000` (without `pip` or local PostgreSQL binaries, and with Cloud SQL Developer Edition project quota reached), the live executable server runs:

```
src/
├── pages/                # React Router route pages (Public, Organization, Worker, Training Provider, Auditor, API Docs)
├── components/           # Shared UI components (StatusTag, ErrorBoundary, Portals)
├── api/                  # TanStack Query API client (demoClient.ts)
├── lib/                  # Firebase Auth + Firestore workspace client (firebase.ts, firestoreWorkspace.ts)
├── shared/               # Shared TypeScript domain contracts (types.ts)
└── server/
    ├── routes/           # Express modular routers (demoRoutes.ts, prodRoutes.ts, openapiRoutes.ts)
    ├── middleware/       # Firebase ID token verification & actor RBAC context (auth.ts)
    ├── schemas/          # Zod request validation schemas (validation.ts)
    ├── crypto/           # Ed25519 W3C VCs, Salted SD-Proofs, Gzipped Bitstring Status List, SHA-256 Vault + HMAC Checkpoints
    ├── policy/           # 11-Role RBAC/ABAC matrix, tenant isolation & Purpose-Bound Gateway (exchangeGateway.ts)
    ├── ml/               # Isolation Forest, Local Outlier Factor (LOF) & Z-score engine (anomalyEngine.ts)
    ├── governance/       # Provision-specific DPDP Act 2023, DPDP Rules 2025 & CERT-In engine (regulatoryEngine.ts)
    └── demo/             # Clearly-labeled synthetic dataset (100 workers, 12 orgs) & 13-scenario verifier
```

### Python / FastAPI / PostgreSQL Deployment Target (`backend/`)
For external containerized Python + PostgreSQL deployments, `backend/` houses the parallel FastAPI + SQLAlchemy + Alembic + Scikit-learn + Pytest modular monolith:

```
backend/
├── pyproject.toml
├── alembic.ini
├── alembic/
│   ├── env.py
│   └── versions/
│       ├── 0001_initial_schema.py        # 31 normalized PostgreSQL tables, constraints & indexes
│       └── 0002_rls_and_immutability.py  # PostgreSQL RLS tenant policies & Evidence Vault triggers
├── app/
│   ├── database.py                       # Engine factory & parameterized RLS session context
│   ├── security_utils.py                 # scrypt passwords, HMAC blind indexes & AES-256-GCM PII
│   ├── models.py                         # Full 31-table SQLAlchemy 2.0 ORM with tenant isolation
│   ├── init_db.py                        # Alembic upgrade/rollback CLI & metadata initializer
│   ├── seed.py                           # Idempotent zero-PII synthetic ecosystem seed script
│   ├── main.py                           # FastAPI entrypoint + OpenAPI docs
│   ├── schemas.py                        # Pydantic v2 validation schemas
│   └── services/
│       └── ml_service.py                 # Pandas + NumPy + Scikit-learn IsolationForest & LOF
└── tests/
    ├── test_api.py                       # Pytest FastAPI tests
    ├── test_database_relationships.py    # Pytest SQLAlchemy/Alembic/PostgreSQL RLS tests
    └── test_schema_integrity.py          # Zero-dependency Python 3.11 AST + SQLite FK/constraint tests
```

## 2. Trust Boundaries & Security Architecture
1. **No Private Keys in DB Tables**: Ed25519 issuer signing keys and Evidence Vault HMAC checkpoint keys remain strictly inside server-side protected memory / environment secrets.
2. **PII Isolation**: Worker legal identity & masked government IDs are isolated in owner-only Firestore subcollections (`/workers/{workerId}/private/{docId}`) and segregated relational tables, separated from pseudonymous pairwise DIDs (`did:niyamsetu:pairwise:...`).
3. **Purpose-Bound Policy Enforcement**: Every data request must declare requester org, project, requested claims, purpose, lawful basis, operations, expiry, and retention period; excessive PII requests are narrowed or rejected server-side.
4. **Fail-Closed Revocation Freshness**: Stale W3C Bitstring Status Lists trigger `STALE_STATUS_LIST -> HUMAN_REVIEW` rather than silent acceptance.
5. **Human-in-the-Loop Adjudication**: ML anomaly signals (Isolation Forest + LOF) and worker correction grievances always route to Security Officer or Privacy Officer review—never automated punitive employment actions.
