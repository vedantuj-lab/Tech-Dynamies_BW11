# NIYAMSETU – SITE TRUST

> **Verify What Matters. Share Only What Is Authorized. Control Every Data Exchange.**

NIYAMSETU – SITE TRUST is an enterprise-grade privacy-preserving workforce credential exchange, trusted issuer registry, and cross-organizational DPDP data governance platform for India's construction and mega-infrastructure sector.

---

## Four Dedicated Role-Based Dashboard Workspaces

The platform features four completely separate dashboard experiences with dedicated routing, custom color identities, persona-tailored layouts, and permission-gated backend features:

1. **Platform Administrator Workspace (`/admin/dashboard`)**
   - **Design Domain:** Cybersecurity SOC + Enterprise Governance Control Center
   - **Color Scheme:** Midnight Blue (`#0F172A`), Deep Violet (`#7C3AED`), Emerald (`#10B981`), Champagne Gold (`#F59E0B`)
   - **Features:** Platform Overview, Organization Trust Verification, ML Anomaly Intelligence (Isolation Forest + LOF), DPDP Regulatory Governance, SHA-256 Evidence Vault Hash Chain Verifier, 13-Scenario Verification Suite Runner.

2. **Organization Manager Workspace (`/organization/dashboard`)**
   - **Design Domain:** Enterprise Construction Operations & EPC Workforce Management
   - **Color Scheme:** Forest Green (`#062316`), Emerald (`#059669`), Copper (`#EA580C`), Warm Ivory (`#FAF6ED`)
   - **Features:** Construction Project Management, Subcontractor & Worker Assignments, Gate Qualification Verification, Purpose-Bound Data Exchange Gateway Tester, Project Exit Access Isolation.

3. **Training Provider Workspace (`/provider/dashboard`)**
   - **Design Domain:** Education Management & Digital Credential Technology
   - **Color Scheme:** Royal Blue (`#1E3A8A`), Navy (`#0F172A`), Cyan (`#0284C7`), Lavender (`#C4B5FD`)
   - **Features:** W3C Credential Templates, Interactive VC Issuance Form, Ed25519 Signing Keypair Rotation & Key History Manager, Bitstring Status List Revocations & Suspensions.

4. **Workforce Member Workspace (`/worker/dashboard`)**
   - **Design Domain:** Digital Credential Wallet & Personal Privacy Passport
   - **Color Scheme:** Burgundy (`#4A0E17`), Dark Rose (`#881337`), Peach (`#FDBA74`), Warm Ivory (`#FAF6ED`)
   - **Features:** Interactive Digital Credential Cards, Salted Selective Disclosure Presentation Builder, Pairwise Pseudonymous DIDs (`did:niyamsetu:pairwise:...`), Data-Sharing Requests & History, Record Correction Requests & Grievance Tickets.

---

## 1-Click Demo Authentication Endpoint (`POST /api/auth/demo-login`)

The application supports zero-friction, 1-click demo authentication backed by secure JWT generation:

```bash
# Example 1-Click Demo Login Request
curl -X POST http://localhost:3000/api/auth/demo-login \
  -H "Content-Type: application/json" \
  -d '{"persona": "platform_admin"}'
```

Supported Persona Identifiers:
- `platform_admin` -> Resolves `admin@niyamsetu.gov.in` (`platform_super_admin`)
- `organization_manager` -> Resolves `contractor@bharatbuild.in` (`principal_contractor_admin`)
- `training_provider` -> Resolves `provider@ncsa.edu.in` (`training_provider`)
- `worker` -> Resolves `worker@niyamsetu.in` (`worker`)

---

## Core Technical Architecture & Modules

1. **Organization & Trust Management**: Onboarding, GSTIN/CIN verification, trust statuses (`pending_verification`, `verified`, `suspended`, `revoked`), 11-role RBAC/ABAC policy matrix.
2. **Workforce Digital Identity**: Pairwise pseudonymous DIDs, project associations, zero biometrics or continuous tracking.
3. **Trusted Issuer Registry**: Accredited training provider registration, category scope, Ed25519 signing keypair generation, key rotation, and revocation.
4. **Verifiable Credentials (VC)**: W3C VC 1.0 standard with `Ed25519Signature2020` proof suite.
5. **Selective Disclosure Engine**: Salted SHA-256 claim commitments and zero-knowledge claim hiding.
6. **Purpose-Bound Data Exchange Gateway**: 10-point policy decision engine (`APPROVED`, `DENIED`, `HUMAN_REVIEW`, `INCOMPLETE`).
7. **Credential Revocation Synchronization**: Compressed W3C Bitstring Status Lists with fail-closed freshness policies.
8. **Cryptographic Evidence Vault**: Sequence-linked SHA-256 append-only hash chains, signed HMAC checkpoints, and tamper detection.
9. **Behavioural Security Intelligence**: Pandas, NumPy, Scikit-learn Isolation Forest + LOF anomaly scoring.
10. **Regulatory Governance Engine**: Provision-specific DPDP Act 2023 & DPDP Rules 2025 readiness assessment.

---

## Local Development & Verification Execution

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

## Docker Containerized Deployment

```bash
# Build and launch PostgreSQL 16 + FastAPI Backend + Express Monolith
docker-compose up -d --build

# View container status
docker-compose ps
```

---

## Compliance & Security Audits

- [SECURITY_AUDIT.md](./SECURITY_AUDIT.md) — Security & Privacy Audit Report (15 Security Domains, Threat Matrix, Fixes).
- [PERFORMANCE_REPORT.md](./PERFORMANCE_REPORT.md) — Measured Performance Metrics & Benchmarks.
- [ARCHITECTURE.md](./ARCHITECTURE.md) — System Architecture, Trust Boundaries & Schema Specs.
