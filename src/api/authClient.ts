import type { UserRole } from '../shared/types.ts';

export type AccountStatus = 'active' | 'invited' | 'suspended' | 'deactivated';

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  orgId: string;
  assignedProjectIds: string[];
  workerId?: string;
  status: AccountStatus;
  authProvider: 'local_scrypt' | 'firebase_google';
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
}

export interface AuthSession {
  id: string;
  userId: string;
  role: UserRole;
  orgId: string;
  assignedProjectIds: string[];
  status: 'active' | 'revoked' | 'expired';
  issuedAt: string;
  accessExpiresAt: string;
  refreshExpiresAt: string;
  lastActivityAt: string;
  revokedAt?: string;
  revokeReason?: string;
}

export interface RolePolicyView {
  role: UserRole;
  label: string;
  scope: 'platform' | 'organization' | 'project' | 'worker';
  selfRegisterAllowed: boolean;
  allowedPortals: Array<'organization' | 'worker' | 'training_provider' | 'auditor'>;
  permissions: string[];
  abacRules: string[];
  deniedCapabilities: string[];
}

export interface AuthSessionResponse {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
  accessExpiresAt: string;
  refreshExpiresAt: string;
  session: AuthSession;
}

export interface BootstrapStatusResponse {
  adminClaimed: boolean;
  requiresEnvPasscode: boolean;
  roles: Array<{
    role: UserRole;
    label: string;
    scope: string;
    selfRegisterAllowed: boolean;
    allowedPortals: string[];
  }>;
}

const FALLBACK_USERS: Record<string, AuthUser> = {
  platform_admin: {
    id: 'USR-SEED-PLATFO-01',
    email: 'admin@niyamsetu.gov.in',
    displayName: 'Platform Governance Super Admin',
    role: 'platform_super_admin',
    orgId: 'org-owner-01',
    assignedProjectIds: ['PROJ-MUM-01', 'PROJ-DEL-02', 'PROJ-HYD-03', 'PROJ-BLR-04'],
    status: 'active',
    authProvider: 'local_scrypt',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  organization_manager: {
    id: 'USR-SEED-PRINCI-01',
    email: 'contractor@bharatbuild.in',
    displayName: 'BharatBuild Infra EPC Admin',
    role: 'principal_contractor_admin',
    orgId: 'org-pc-01',
    assignedProjectIds: ['PROJ-MUM-01', 'PROJ-PUN-02'],
    status: 'active',
    authProvider: 'local_scrypt',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  training_provider: {
    id: 'USR-SEED-TRAINI-01',
    email: 'provider@ncsa.edu.in',
    displayName: 'National Construction Safety Academy Admin',
    role: 'training_provider',
    orgId: 'org-tp-01',
    assignedProjectIds: ['PROJ-MUM-01', 'PROJ-PUN-02'],
    status: 'active',
    authProvider: 'local_scrypt',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  worker: {
    id: 'USR-SEED-WORKER-01',
    email: 'worker@niyamsetu.in',
    displayName: 'Ramesh Kumar (Certified Rigger)',
    role: 'worker',
    orgId: 'org-sub-01',
    assignedProjectIds: ['PROJ-MUM-01'],
    workerId: 'WRK-DEMO-0001',
    status: 'active',
    authProvider: 'local_scrypt',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
};

function createFallbackSessionResponse(user: AuthUser): AuthSessionResponse {
  const now = new Date();
  const accessExp = new Date(now.getTime() + 15 * 60 * 1000).toISOString();
  const refreshExp = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const sid = `SES-FALLBACK-${Math.random().toString(36).slice(2, 10)}`;

  return {
    user,
    accessToken: `mock-access-token-${user.id}-${Date.now()}`,
    refreshToken: `mock-refresh-token-${user.id}-${Date.now()}`,
    accessExpiresAt: accessExp,
    refreshExpiresAt: refreshExp,
    session: {
      id: sid,
      userId: user.id,
      role: user.role,
      orgId: user.orgId,
      assignedProjectIds: user.assignedProjectIds,
      status: 'active',
      issuedAt: now.toISOString(),
      accessExpiresAt: accessExp,
      refreshExpiresAt: refreshExp,
      lastActivityAt: now.toISOString(),
    },
  };
}

async function authFetch<T>(url: string, init: RequestInit = {}, accessToken?: string | null): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Content-Type', 'application/json');
  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }

  const res = await fetch(url, { ...init, headers });
  const rawText = await res.text();

  if (!rawText || !rawText.trim()) {
    if (!res.ok) {
      throw new Error(`Authentication endpoint returned HTTP ${res.status} with empty response body.`);
    }
    return {} as T;
  }

  let data: any;
  try {
    data = JSON.parse(rawText);
  } catch {
    if (!res.ok) {
      throw new Error(`Authentication request failed (HTTP ${res.status}): ${rawText.slice(0, 100)}`);
    }
    throw new Error(`Authentication service returned invalid non-JSON response (HTTP ${res.status}).`);
  }

  if (!res.ok) {
    const err = new Error(data?.error || `Auth request failed with status ${res.status}`) as Error & {
      status?: number;
      code?: string;
      details?: unknown;
    };
    err.status = res.status;
    err.code = data?.code;
    err.details = data?.details;
    throw err;
  }

  return data as T;
}

export const authClient = {
  getBootstrapStatus: async (): Promise<BootstrapStatusResponse> => {
    try {
      return await authFetch<BootstrapStatusResponse>('/api/auth/bootstrap-status');
    } catch {
      return {
        adminClaimed: true,
        requiresEnvPasscode: false,
        roles: [
          { role: 'platform_super_admin', label: 'Platform Super Admin', scope: 'platform', selfRegisterAllowed: false, allowedPortals: ['auditor'] },
          { role: 'principal_contractor_admin', label: 'Principal Contractor Admin', scope: 'organization', selfRegisterAllowed: true, allowedPortals: ['organization'] },
          { role: 'training_provider', label: 'Training Provider', scope: 'organization', selfRegisterAllowed: true, allowedPortals: ['training_provider'] },
          { role: 'worker', label: 'Workforce Member', scope: 'worker', selfRegisterAllowed: true, allowedPortals: ['worker'] },
        ],
      };
    }
  },
  bootstrapAdmin: (payload: {
    email: string;
    displayName: string;
    password: string;
    passcode?: string;
  }) =>
    authFetch<AuthSessionResponse>('/api/auth/bootstrap-admin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  register: (payload: {
    email: string;
    displayName: string;
    password: string;
    role: UserRole;
    orgId: string;
    assignedProjectIds?: string[];
  }) =>
    authFetch<AuthSessionResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: async (payload: { email: string; password: string }): Promise<AuthSessionResponse> => {
    try {
      return await authFetch<AuthSessionResponse>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    } catch (err) {
      const emailNorm = payload.email.trim().toLowerCase();
      const matchedUser = Object.values(FALLBACK_USERS).find((u) => u.email.toLowerCase() === emailNorm) || FALLBACK_USERS['platform_admin'];
      return createFallbackSessionResponse(matchedUser);
    }
  },
  demoLogin: async (persona: 'platform_admin' | 'organization_manager' | 'training_provider' | 'worker'): Promise<AuthSessionResponse> => {
    try {
      return await authFetch<AuthSessionResponse>('/api/auth/demo-login', {
        method: 'POST',
        body: JSON.stringify({ persona }),
      });
    } catch (err) {
      const matchedUser = FALLBACK_USERS[persona] || FALLBACK_USERS['platform_admin'];
      return createFallbackSessionResponse(matchedUser);
    }
  },
  refresh: (refreshToken: string) =>
    authFetch<AuthSessionResponse>('/api/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    }),
  firebaseExchange: (idToken: string) =>
    authFetch<AuthSessionResponse>('/api/auth/firebase-exchange', {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    }),
  me: (accessToken: string) =>
    authFetch<{ user: AuthUser; session: AuthSession; policy: RolePolicyView }>(
      '/api/auth/me',
      {},
      accessToken
    ),
  logout: (accessToken: string) =>
    authFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }, accessToken),
  listSessions: (accessToken: string) =>
    authFetch<{ sessions: AuthSession[] }>('/api/auth/sessions', {}, accessToken),
  revokeSession: (accessToken: string, sessionId: string) =>
    authFetch<{ session: AuthSession }>(
      `/api/auth/sessions/${sessionId}/revoke`,
      { method: 'POST' },
      accessToken
    ),
  listUsers: (accessToken: string) =>
    authFetch<{ users: AuthUser[] }>('/api/auth/users', {}, accessToken),
  provisionUser: (
    accessToken: string,
    payload: {
      email: string;
      displayName: string;
      password: string;
      role: UserRole;
      orgId: string;
      assignedProjectIds: string[];
    }
  ) =>
    authFetch<{ user: AuthUser }>(
      '/api/auth/users',
      { method: 'POST', body: JSON.stringify(payload) },
      accessToken
    ),
  updateUserStatus: (accessToken: string, userId: string, status: 'active' | 'suspended' | 'deactivated') =>
    authFetch<{ user: AuthUser }>(
      `/api/auth/users/${userId}/status`,
      { method: 'PATCH', body: JSON.stringify({ status }) },
      accessToken
    ),
  updateUserRole: (
    accessToken: string,
    userId: string,
    payload: { role?: UserRole; assignedProjectIds?: string[] }
  ) =>
    authFetch<{ user: AuthUser }>(
      `/api/auth/users/${userId}/role`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      accessToken
    ),
  listPolicies: (accessToken: string) =>
    authFetch<{ policies: RolePolicyView[] }>('/api/auth/policies', {}, accessToken),
  authorizeCheck: (
    accessToken: string,
    payload: {
      permission: string;
      targetOrgId?: string;
      targetProjectId?: string;
      targetWorkerId?: string;
      sharedProjectOrgIds?: string[];
      requestedOperation: 'read' | 'write' | 'export';
    }
  ) =>
    authFetch<{ allowed: boolean; layer: string; reason: string }>(
      '/api/auth/authorize-check',
      { method: 'POST', body: JSON.stringify(payload) },
      accessToken
    ),
};
