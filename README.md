# NIYAMSETU – SITE TRUST

> **Verify What Matters. Share Only What Is Authorized. Control Every Data Exchange.**

NIYAMSETU – SITE TRUST is an enterprise-grade privacy-preserving workforce credential exchange, trusted issuer registry, and cross-organizational DPDP data governance platform for India's construction and infrastructure industry.

---

## Key Modules & Core Architecture

1. **Organization & Trust Management**: Onboarding, GSTIN/CIN verification workflows, trust status updates (`pending_verification`, `verified`, `suspended`, `revoked`), 11-role RBAC/ABAC governance, and tenant isolation.
2. **Workforce Digital Identity**: Pairwise pseudonymous DIDs (`did:niyamsetu:pairwise:...`), project associations, worker privacy protection (zero biometrics or continuous tracking).
3. **Trusted Issuer Registry**: Accredited training provider registration, authorized credential categories, Ed25519 signing keypair generation, key rotation, and revocation.
4. **Verifiable Credentials (VC)**: W3C VC 1.0 standard with `Ed25519Signature2020` proof suite covering Safety Training, Site Induction, Equipment Operation, Trade Qualifications.
5. **Selective Disclosure Engine**: Salted SHA-256 claim commitments, claim selection, verification, and privacy preservation.
6. **Purpose-Bound Data Exchange Gateway**: 10-point backend policy decision engine returning `APPROVED`, `DENIED`, `HUMAN_REVIEW`, or `INCOMPLETE`.
7. **Credential Revocation Synchronization**: Compressed W3C Bitstring Status Lists with fail-closed freshness policies and manual-review fallbacks.
8. **Project-Specific Workforce Authorization**: Independent project access boundaries (project departure revokes gate access without invalidating wallet credentials).
9. **Cryptographic Evidence Vault**: Sequence-linked SHA-256 append-only hash chains, signed HMAC checkpoints, and tamper detection.
10. **Data Retention & Deletion Management**: Legal hold controls, processing restrictions, and immutable backup separation.
11. **Behavioural Security Intelligence**: Pandas, NumPy, Scikit-learn Isolation Forest + LOF anomaly scoring with mandatory human-in-the-loop adjudication.
12. **Worker Rights & Dispute Management**: Dedicated worker portal for credential wallet inspection, correction grievances, and privacy controls.
13. **Regulatory Governance Engine**: Provision-specific DPDP Act 2023 & DPDP Rules 2025 readiness assessment.

---

## Local Development & Test Execution

```bash
# 1. Install Node.js dependencies
npm install --legacy-peer-deps

# 2. Start live Express + Vite full-stack server (Port 3000)
npm run dev

# 3. Run TypeScript typecheck (lint)
npm run lint

# 4. Run Vitest Unit & 13-Scenario Integration Test Suite
npm run test

# 5. Build production frontend bundle
npm run build

# 6. Run Python Schema & Relational Integrity Tests
python -m unittest backend/tests/test_schema_integrity.py -v

# 7. Run Python Auth & 11-Role RBAC/ABAC Tests
python -m unittest backend/tests/test_auth_and_rbac.py -v

# 8. Run ML Model Evaluation Suite (Precision, Recall, F1, FPR, Latency)
python -m unittest backend/tests/test_ml_service.py -v
```

---

## Docker & Containerized Production Deployment

```bash
# Build and launch all containers (PostgreSQL 16 + FastAPI Backend + Express Monolith)
docker-compose up -d --build

# View container status
docker-compose ps

# Tail backend logs
docker-compose logs -f fastapi-backend
```

---

## Verification & Compliance Documents

- [SECURITY_AUDIT.md](./SECURITY_AUDIT.md) — Security & Privacy Audit Report (15 Security Controls, Threat Matrix, Fixes).
- [PERFORMANCE_REPORT.md](./PERFORMANCE_REPORT.md) — Measured Performance Metrics & Database Benchmarks.
- [ARCHITECTURE.md](./ARCHITECTURE.md) — System Trust Boundaries, Data Models & OpenAPI Schemas.
