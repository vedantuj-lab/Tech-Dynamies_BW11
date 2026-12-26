import { Router } from 'express';

export const openapiRouter = Router();

const openApiSpec = {
  openapi: '3.1.0',
  info: {
    title: 'NIYAMSETU – SITE TRUST API',
    version: '1.0.0',
    description:
      'Privacy-preserving workforce credential exchange, W3C Bitstring status list, purpose-bound gateway, ML behavioral security, and DPDP regulatory governance API.',
  },
  paths: {
    '/api/health': {
      get: { tags: ['Platform'], summary: 'Health check endpoint' },
    },
    '/api/demo/overview': {
      get: { tags: ['Sandbox'], summary: 'Retrieve full synthetic demonstration state and regulatory assessment' },
    },
    '/api/demo/organizations': {
      post: { tags: ['Module 1: Organizations'], summary: 'Register organization (starts pending_verification)' },
    },
    '/api/demo/organizations/{orgId}/trust': {
      post: { tags: ['Module 1: Organizations'], summary: 'Verify or suspend organization trust status (RBAC enforced)', security: [{ RoleHeader: [] }] },
    },
    '/api/demo/issuers/{orgId}/rotate-key': {
      post: { tags: ['Module 3: Trusted Issuer Registry'], summary: 'Rotate issuer Ed25519 signing keypair', security: [{ RoleHeader: [] }] },
    },
    '/api/demo/credentials/issue': {
      post: { tags: ['Module 4: Verifiable Credentials'], summary: 'Issue W3C VC with Ed25519 signature and salted commitments', security: [{ RoleHeader: [] }] },
    },
    '/api/demo/credentials/{credentialId}/status': {
      post: { tags: ['Module 7: Revocation Lifecycle'], summary: 'Suspend or revoke credential on W3C Bitstring Status List', security: [{ RoleHeader: [] }] },
    },
    '/api/demo/presentations/create': {
      post: { tags: ['Module 5: Selective Disclosure'], summary: 'Create salted selective-disclosure presentation' },
    },
    '/api/demo/presentations/verify': {
      post: { tags: ['Module 5: Selective Disclosure'], summary: 'Verify Ed25519 signature, category authorization, expiry, and status freshness' },
    },
    '/api/demo/status-list/sync': {
      post: { tags: ['Module 7: Revocation Lifecycle'], summary: 'Synchronize Bitstring Status List freshness timestamp' },
    },
    '/api/demo/data-requests': {
      post: { tags: ['Module 6: Purpose-Bound Gateway'], summary: 'Evaluate data request against trust, project boundary, and minimization policy', security: [{ RoleHeader: [] }] },
    },
    '/api/demo/workers/{workerId}/exit-project': {
      post: { tags: ['Module 8: Cross-Project Authorization'], summary: 'Revoke single project access while preserving wallet and other projects', security: [{ RoleHeader: [] }] },
    },
    '/api/demo/deletion-tasks/{taskId}/transition': {
      post: { tags: ['Module 9: Retention & Deletion'], summary: 'Apply legal hold or complete erasure task', security: [{ RoleHeader: [] }] },
    },
    '/api/demo/evidence/verify': {
      post: { tags: ['Module 10: Evidence Vault'], summary: 'Verify SHA-256 hash chain and HMAC/Ed25519 checkpoints' },
    },
    '/api/demo/anomalies/{id}/review': {
      post: { tags: ['Module 11: Security Intelligence'], summary: 'Adjudicate Isolation Forest + LOF anomaly signal for human review', security: [{ RoleHeader: [] }] },
    },
    '/api/demo/grievances': {
      post: { tags: ['Module 12: Worker Rights'], summary: 'Submit worker correction request or dispute' },
    },
    '/api/demo/scenarios/run': {
      post: { tags: ['Verification Suite'], summary: 'Execute all 13 security, privacy, lifecycle, and cross-tenant scenarios' },
    },
    '/api/auth/bootstrap-status': {
      get: { tags: ['Auth & Access Control'], summary: 'Check first-run admin claim status and role catalog' },
    },
    '/api/auth/bootstrap-admin': {
      post: { tags: ['Auth & Access Control'], summary: 'One-time first-run Platform Super Admin claim with scrypt password hashing' },
    },
    '/api/auth/register': {
      post: { tags: ['Auth & Access Control'], summary: 'Register non-elevated organization or worker user with password complexity validation' },
    },
    '/api/auth/login': {
      post: { tags: ['Auth & Access Control'], summary: 'Sign in with scrypt verification and account status enforcement' },
    },
    '/api/auth/refresh': {
      post: { tags: ['Auth & Access Control'], summary: 'Rotate refresh token with replay detection and active-account verification' },
    },
    '/api/auth/logout': {
      post: { tags: ['Auth & Access Control'], summary: 'Revoke active session immediately', security: [{ BearerAuth: [] }] },
    },
    '/api/auth/me': {
      get: { tags: ['Auth & Access Control'], summary: 'Get authenticated actor identity, session lifecycle, and role policy', security: [{ BearerAuth: [] }] },
    },
    '/api/auth/sessions': {
      get: { tags: ['Auth & Access Control'], summary: 'List active and revoked sessions scoped by role', security: [{ BearerAuth: [] }] },
    },
    '/api/auth/sessions/{sessionId}/revoke': {
      post: { tags: ['Auth & Access Control'], summary: 'Revoke session by ID', security: [{ BearerAuth: [] }] },
    },
    '/api/auth/users': {
      get: { tags: ['Auth & Access Control'], summary: 'List users scoped by tenant isolation', security: [{ BearerAuth: [] }] },
      post: { tags: ['Auth & Access Control'], summary: 'Provision user account with cross-tenant and privilege-escalation checks', security: [{ BearerAuth: [] }] },
    },
    '/api/auth/users/{userId}/status': {
      patch: { tags: ['Auth & Access Control'], summary: 'Suspend, deactivate, or reactivate user accounts', security: [{ BearerAuth: [] }] },
    },
    '/api/auth/users/{userId}/role': {
      patch: { tags: ['Auth & Access Control'], summary: 'Platform Super Admin role and project assignment updates', security: [{ BearerAuth: [] }] },
    },
    '/api/auth/policies': {
      get: { tags: ['Auth & Access Control'], summary: 'Inspect 11-role RBAC + ABAC permission policy matrix', security: [{ BearerAuth: [] }] },
    },
    '/api/auth/authorize-check': {
      post: { tags: ['Auth & Access Control'], summary: 'Evaluate RBAC + ABAC + org/project isolation decision', security: [{ BearerAuth: [] }] },
    },
    '/api/prod/crypto/hash-evidence': {
      post: { tags: ['Production Workspace'], summary: 'Compute authenticated SHA-256 evidence digest (Firebase ID token required)', security: [{ BearerAuth: [] }] },
    },
  },
};

openapiRouter.get('/openapi.json', (_req, res) => {
  res.json(openApiSpec);
});
