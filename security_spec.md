# NIYAMSETU – SITE TRUST: Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **No Self-Assigned Privileges**: A user creating `/users/{userId}` cannot assign themselves `platform_super_admin`, `auditor`, or `security_officer`; creation is constrained to `worker` unless performed by a verified Platform Super Admin (`isAdmin()`).
2. **PII Isolation**: `/workers/{workerId}/private/pii` is readable and writable ONLY by the verified `ownerUid` or a verified `isAdmin()`; other authenticated users or contractors cannot list or read worker PII.
3. **Tenant & Project Boundary**: An organization member can only read/write `projects` or `dataRequests` scoped to their verified `orgId` in `/organizations/{orgId}/members/{uid}`.
4. **Append-Only Cryptographic Evidence**: `/evidenceRecords/{eventId}` documents are strictly immutable after creation (`allow update, delete: if false;`), and `createdAt` must equal `request.time`.
5. **Verified Email Gate**: All mutations require `request.auth.token.email_verified == true`.
6. **Path & Payload Bounds**: Every document ID matches `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and every string field enforces explicit `.size()` limits.

## 2. Adversarial "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. **Self-Privilege Escalation**: Creating `/users/attacker` with `role: "platform_super_admin"`.
2. **Shadow Field Injection**: Updating `/users/u1` with `{ displayName: "X", isVerified: true }`.
3. **Unverified Email Spoofing**: Writing `/organizations/org1` when `email_verified == false`.
4. **ID Poisoning**: Creating `/projects/<1500_char_junk_id>` or `/projects/bad$id`.
5. **Cross-Tenant PII Read**: Authenticated contractor attempting `get(/workers/w1/private/pii)`.
6. **Blanket List Scraping**: Attempting `list(/workers)` or `list(/grievances)` without matching `ownerUid` or `orgId`.
7. **Timestamp Forgery**: Creating `/evidenceRecords/ev1` with backdated `createdAt` (`!= request.time`).
8. **Evidence Tampering**: Attempting `update` or `delete` on `/evidenceRecords/ev1`.
9. **Terminal State Bypass**: Re-opening a `resolved` grievance ticket without `isAdmin()`.
10. **Immutable Owner Swap**: Updating `/organizations/org1` to change `ownerUid` to another user.
11. **Credential Forgery**: Non-issuer creating `/credentials/c1` for an `issuerOrgId` they do not belong to.
12. **Type/Size Poisoning**: Updating a grievance `summary` with a 5,000-character payload or boolean.
