import http from 'node:http';
import express from 'express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuthService } from '../src/server/auth/authService.ts';
import { validatePasswordStrength } from '../src/server/auth/password.ts';
import { ROLE_PERMISSION_POLICIES } from '../src/server/auth/rbacPolicies.ts';
import { createAuthRouter } from '../src/server/routes/authRoutes.ts';
import { createDemoRouter } from '../src/server/routes/demoRoutes.ts';
import type { UserRole } from '../src/shared/types.ts';

async function jsonReq(
  baseUrl: string,
  path: string,
  options: { method?: string; token?: string; body?: unknown } = {}
) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

describe('NIYAMSETU Authentication, Session Lifecycle & 11-Role RBAC/ABAC Suite', () => {
  let server: http.Server;
  let baseUrl = '';
  let authSvc: AuthService;

  beforeAll(async () => {
    authSvc = new AuthService({ accessTtlSeconds: 60, refreshTtlSeconds: 3600 });
    const app = express();
    app.use(express.json());
    app.use('/api/auth', createAuthRouter(authSvc));
    app.use('/api/demo', createDemoRouter(authSvc));

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('enforces strong password validation and rejects weak or email-derived passwords', () => {
    expect(validatePasswordStrength('short1A!').valid).toBe(false);
    expect(validatePasswordStrength('alllowercase123!').valid).toBe(false);
    expect(validatePasswordStrength('NiyamsetuPass123!').valid).toBe(false); // contains weak word
    expect(validatePasswordStrength('ContractorUser99!', 'contractor@org.in').valid).toBe(false); // contains email local-part
    expect(validatePasswordStrength('V@lidBuild#2026Auth!').valid).toBe(true);
  });

  it('prevents unauthenticated access to protected API routes', async () => {
    const overview = await jsonReq(baseUrl, '/api/demo/overview');
    expect(overview.status).toBe(401);

    const me = await jsonReq(baseUrl, '/api/auth/me');
    expect(me.status).toBe(401);

    const dataReq = await jsonReq(baseUrl, '/api/demo/data-requests', {
      method: 'POST',
      body: {},
    });
    expect(dataReq.status).toBe(401);
  });

  it('supports one-time admin bootstrap, blocks duplicate claims, and blocks self-registration privilege escalation', async () => {
    // Unprivileged self-registration cannot claim elevated governance roles
    for (const elevated of ['platform_super_admin', 'auditor', 'security_officer', 'privacy_officer'] as UserRole[]) {
      const esc = await jsonReq(baseUrl, '/api/auth/register', {
        method: 'POST',
        body: {
          email: `esc-${elevated}@synthetic.local`,
          displayName: 'Escalation Attempt',
          password: 'Str0ng!Password#2026',
          role: elevated,
          orgId: 'org-sub-01',
        },
      });
      expect(esc.status).toBe(403);
      expect(esc.data.code).toBe('PRIVILEGE_ESCALATION_DENIED');
    }

    // First-run admin bootstrap succeeds once, then locks
    const claim1 = await jsonReq(baseUrl, '/api/auth/bootstrap-admin', {
      method: 'POST',
      body: {
        email: 'superadmin@synthetic.local',
        displayName: 'Root Governance Admin',
        password: 'GovAdmin!2026#Secure',
      },
    });
    expect(claim1.status).toBe(201);
    expect(claim1.data.user.role).toBe('platform_super_admin');

    const claim2 = await jsonReq(baseUrl, '/api/auth/bootstrap-admin', {
      method: 'POST',
      body: {
        email: 'attacker@synthetic.local',
        displayName: 'Second Claim',
        password: 'GovAdmin!2026#Secure',
      },
    });
    expect(claim2.status).toBe(409);
  });

  it('handles login, token refresh rotation, refresh reuse detection, logout revocation, and suspended accounts', async () => {
    const reg = await jsonReq(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: {
        email: 'subadmin@synthetic.local',
        displayName: 'Subcontractor Lead',
        password: 'SubLead!2026#Secure',
        role: 'subcontractor_admin',
        orgId: 'org-sub-01',
        assignedProjectIds: ['PROJ-MUM-01'],
      },
    });
    expect(reg.status).toBe(201);
    const oldRefresh = reg.data.refreshToken;
    const userId = reg.data.user.id;

    // Login verifies scrypt password
    const badLogin = await jsonReq(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'subadmin@synthetic.local', password: 'WrongPassword!2026' },
    });
    expect(badLogin.status).toBe(401);

    const goodLogin = await jsonReq(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'subadmin@synthetic.local', password: 'SubLead!2026#Secure' },
    });
    expect(goodLogin.status).toBe(200);

    // Refresh token rotation succeeds and invalidates old refresh token
    const refreshed = await jsonReq(baseUrl, '/api/auth/refresh', {
      method: 'POST',
      body: { refreshToken: goodLogin.data.refreshToken },
    });
    expect(refreshed.status).toBe(200);
    expect(refreshed.data.refreshToken).not.toBe(goodLogin.data.refreshToken);

    // Reusing the rotated refresh token revokes the session immediately
    const reuse = await jsonReq(baseUrl, '/api/auth/refresh', {
      method: 'POST',
      body: { refreshToken: goodLogin.data.refreshToken },
    });
    expect(reuse.status).toBe(401);
    expect(reuse.data.code).toBe('REFRESH_REUSE_DETECTED');

    // Previously issued access token for that compromised session is now rejected
    const afterRevoke = await jsonReq(baseUrl, '/api/auth/me', {
      token: refreshed.data.accessToken,
    });
    expect(afterRevoke.status).toBe(401);

    // Explicit logout revokes session
    const login2 = await jsonReq(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'subadmin@synthetic.local', password: 'SubLead!2026#Secure' },
    });
    const out = await jsonReq(baseUrl, '/api/auth/logout', {
      method: 'POST',
      token: login2.data.accessToken,
    });
    expect(out.status).toBe(200);
    const postLogout = await jsonReq(baseUrl, '/api/auth/me', { token: login2.data.accessToken });
    expect(postLogout.status).toBe(401);

    // Suspending account blocks both login and existing sessions
    const adminLogin = await jsonReq(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'superadmin@synthetic.local', password: 'GovAdmin!2026#Secure' },
    });
    const login3 = await jsonReq(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'subadmin@synthetic.local', password: 'SubLead!2026#Secure' },
    });

    const suspend = await jsonReq(baseUrl, `/api/auth/users/${userId}/status`, {
      method: 'PATCH',
      token: adminLogin.data.accessToken,
      body: { status: 'suspended' },
    });
    expect(suspend.status).toBe(200);

    const suspendedApi = await jsonReq(baseUrl, '/api/auth/me', { token: login3.data.accessToken });
    expect(suspendedApi.status).toBe(401);

    const suspendedLogin = await jsonReq(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'subadmin@synthetic.local', password: 'SubLead!2026#Secure' },
    });
    expect(suspendedLogin.status).toBe(403);
    expect(suspendedLogin.data.code).toBe('ACCOUNT_SUSPENDED');

    // Old registration refresh token also rejected
    const suspendedRefresh = await jsonReq(baseUrl, '/api/auth/refresh', {
      method: 'POST',
      body: { refreshToken: oldRefresh },
    });
    expect([401, 403]).toContain(suspendedRefresh.status);
  });

  it('rejects expired access tokens immediately', async () => {
    const shortAuth = new AuthService({ accessTtlSeconds: -5, refreshTtlSeconds: 3600 });
    const reg = shortAuth.registerUser({
      email: 'expired.user@synthetic.local',
      displayName: 'Expired Token User',
      password: 'Exp!Token2026#User',
      role: 'worker',
      orgId: 'org-sub-01',
    });
    expect(() => shortAuth.verifyAccessToken(reg.accessToken)).toThrow(/expired/i);
  });

  it('enforces all 11 role permission policies, cross-tenant isolation, project permissions, and anti-escalation', async () => {
    expect(Object.keys(ROLE_PERMISSION_POLICIES)).toHaveLength(11);

    const adminLogin = await jsonReq(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'superadmin@synthetic.local', password: 'GovAdmin!2026#Secure' },
    });
    const adminToken = adminLogin.data.accessToken;

    // Provision Auditor (read-only), Project Manager (scoped to PROJ-MUM-01), Subcontractor (org-sub-04 outside PROJ-MUM-01), Worker
    const auditorProv = await jsonReq(baseUrl, '/api/auth/users', {
      method: 'POST',
      token: adminToken,
      body: {
        email: 'auditor1@synthetic.local',
        displayName: 'Auditor 1',
        password: 'Aud1t0r!2026#Pass',
        role: 'auditor',
        orgId: 'org-owner-01',
        assignedProjectIds: ['PROJ-MUM-01'],
      },
    });
    expect(auditorProv.status).toBe(201);

    const pmProv = await jsonReq(baseUrl, '/api/auth/users', {
      method: 'POST',
      token: adminToken,
      body: {
        email: 'pm1@synthetic.local',
        displayName: 'PM Mumbai',
        password: 'PmMumb@i!2026#Pass',
        role: 'project_manager',
        orgId: 'org-pc-01',
        assignedProjectIds: ['PROJ-MUM-01'],
      },
    });
    expect(pmProv.status).toBe(201);

    const outsiderProv = await jsonReq(baseUrl, '/api/auth/users', {
      method: 'POST',
      token: adminToken,
      body: {
        email: 'outsider@synthetic.local',
        displayName: 'Outsider Subcontractor',
        password: 'Out$ider!2026#Pass',
        role: 'subcontractor_admin',
        orgId: 'org-sub-04',
        assignedProjectIds: ['PROJ-HYD-03'],
      },
    });
    expect(outsiderProv.status).toBe(201);

    const auditorLogin = await jsonReq(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'auditor1@synthetic.local', password: 'Aud1t0r!2026#Pass' },
    });
    const pmLogin = await jsonReq(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'pm1@synthetic.local', password: 'PmMumb@i!2026#Pass' },
    });
    const outsiderLogin = await jsonReq(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'outsider@synthetic.local', password: 'Out$ider!2026#Pass' },
    });

    // 1. Auditor can verify evidence, CANNOT mutate orgs/grievances/users
    const evVerify = await jsonReq(baseUrl, '/api/demo/evidence/verify', {
      method: 'POST',
      token: auditorLogin.data.accessToken,
      body: { simulateTamper: false },
    });
    expect(evVerify.status).toBe(200);

    const audMutate = await jsonReq(baseUrl, '/api/demo/organizations/org-pc-01/trust', {
      method: 'POST',
      token: auditorLogin.data.accessToken,
      body: { trustStatus: 'suspended' },
    });
    expect(audMutate.status).toBe(403);

    // 2. Project Manager CANNOT bulk-export (ABAC least-privilege) and CANNOT access unassigned PROJ-DEL-02
    const pmBulk = await jsonReq(baseUrl, '/api/demo/data-requests', {
      method: 'POST',
      token: pmLogin.data.accessToken,
      body: {
        requesterOrgId: 'org-pc-01',
        workerId: 'WRK-DEMO-0001',
        projectId: 'PROJ-MUM-01',
        requestedClaims: ['qualificationValid'],
        dataCategory: 'safety_qualification',
        purpose: 'Export site roster',
        lawfulBasis: 'employment_safety_statutory',
        requestedOperations: ['export'],
        retentionDays: 30,
      },
    });
    expect(pmBulk.status).toBe(403);

    const pmWrongProj = await jsonReq(baseUrl, '/api/demo/data-requests', {
      method: 'POST',
      token: pmLogin.data.accessToken,
      body: {
        requesterOrgId: 'org-pc-01',
        workerId: 'WRK-DEMO-0001',
        projectId: 'PROJ-DEL-02',
        requestedClaims: ['qualificationValid'],
        dataCategory: 'safety_qualification',
        purpose: 'Gate verification check',
        lawfulBasis: 'employment_safety_statutory',
        requestedOperations: ['verify'],
        retentionDays: 30,
      },
    });
    expect(pmWrongProj.status).toBe(403);

    // 3. Cross-tenant isolation: org-sub-04 cannot request data on org-pc-01
    const crossTenant = await jsonReq(baseUrl, '/api/demo/data-requests', {
      method: 'POST',
      token: outsiderLogin.data.accessToken,
      body: {
        requesterOrgId: 'org-pc-01',
        workerId: 'WRK-DEMO-0001',
        projectId: 'PROJ-MUM-01',
        requestedClaims: ['qualificationValid'],
        dataCategory: 'safety_qualification',
        purpose: 'Cross tenant probe',
        lawfulBasis: 'employment_safety_statutory',
        requestedOperations: ['verify'],
        retentionDays: 30,
      },
    });
    expect(crossTenant.status).toBe(403);

    // 4. Non-super-admin cannot escalate roles
    const roleEsc = await jsonReq(baseUrl, `/api/auth/users/${outsiderProv.data.user.id}/role`, {
      method: 'PATCH',
      token: outsiderLogin.data.accessToken,
      body: { role: 'platform_super_admin' },
    });
    expect(roleEsc.status).toBe(403);
  });

  it('supports 1-click demo persona authentication for all 4 demo accounts', async () => {
    for (const persona of ['platform_admin', 'organization_manager', 'training_provider', 'worker'] as const) {
      const demoRes = await jsonReq(baseUrl, '/api/auth/demo-login', {
        method: 'POST',
        body: { persona },
      });
      expect(demoRes.status).toBe(200);
      expect(demoRes.data.accessToken).toBeDefined();
      expect(demoRes.data.user.role).toBeDefined();

      const me = await jsonReq(baseUrl, '/api/auth/me', { token: demoRes.data.accessToken });
      expect(me.status).toBe(200);
      expect(me.data.user.email).toBeDefined();
    }

    const invalid = await jsonReq(baseUrl, '/api/auth/demo-login', {
      method: 'POST',
      body: { persona: 'invalid_persona' },
    });
    expect(invalid.status).toBe(400);
  });
});
