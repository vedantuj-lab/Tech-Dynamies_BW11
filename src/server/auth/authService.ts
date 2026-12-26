import crypto from 'node:crypto';
import type { UserRole } from '../../shared/types.ts';
import { hashPassword, validatePasswordStrength, verifyPasswordHash } from './password.ts';
import {
  ELEVATED_GOVERNANCE_ROLES,
  ROLE_PERMISSION_POLICIES,
  SELF_REGISTER_ALLOWED_ROLES,
} from './rbacPolicies.ts';

export type AccountStatus = 'active' | 'invited' | 'suspended' | 'deactivated';

export interface AuthUserRecord {
  id: string;
  email: string;
  displayName: string;
  passwordHash: string;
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

export interface SafeUserView {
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

export interface SessionRecord {
  id: string;
  userId: string;
  role: UserRole;
  orgId: string;
  assignedProjectIds: string[];
  workerId?: string;
  status: 'active' | 'revoked' | 'expired';
  activeRefreshJtiHash: string;
  issuedAt: string;
  accessExpiresAt: string;
  refreshExpiresAt: string;
  lastActivityAt: string;
  revokedAt?: string;
  revokeReason?: string;
}

export interface TokenPayload {
  type: 'access' | 'refresh';
  sub: string;
  sid: string;
  jti: string;
  role: UserRole;
  orgId: string;
  projectIds: string[];
  workerId?: string;
  iat: number;
  exp: number;
}

export class AuthError extends Error {
  statusCode: number;
  code: string;
  details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

function toSafeUser(user: AuthUserRecord): SafeUserView {
  const { passwordHash: _omitted, ...safe } = user;
  return safe;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export interface AuthServiceOptions {
  accessTtlSeconds?: number;
  refreshTtlSeconds?: number;
  signingSecret?: string;
}

export class AuthService {
  private readonly users = new Map<string, AuthUserRecord>();
  private readonly usersByEmail = new Map<string, string>();
  private readonly sessions = new Map<string, SessionRecord>();
  private readonly signingSecretBytes: Buffer;
  private readonly accessTtlSeconds: number;
  private readonly refreshTtlSeconds: number;
  private adminClaimed = false;

  constructor(options: AuthServiceOptions = {}) {
    const envSecret = process.env['NIYAMSETU_AUTH_SECRET']?.trim();
    const rawSecret = options.signingSecret || envSecret;
    this.signingSecretBytes = rawSecret
      ? crypto.createHash('sha256').update(rawSecret).digest()
      : crypto.randomBytes(32);
    this.accessTtlSeconds = options.accessTtlSeconds ?? 900; // 15 minutes
    this.refreshTtlSeconds = options.refreshTtlSeconds ?? 7 * 86400; // 7 days
    this.seedDefaultAccounts();
  }

  private seedDefaultAccounts(): void {
    const defaultUsers: Array<{
      email: string;
      displayName: string;
      password: string;
      role: UserRole;
      orgId: string;
      assignedProjectIds: string[];
      workerId?: string;
    }> = [
      {
        email: 'admin@niyamsetu.gov.in',
        displayName: 'Platform Governance Super Admin',
        password: 'GovAdmin!2026#Secure',
        role: 'platform_super_admin',
        orgId: 'org-owner-01',
        assignedProjectIds: ['PROJ-MUM-01', 'PROJ-DEL-02', 'PROJ-HYD-03', 'PROJ-BLR-04'],
      },
      {
        email: 'owner@infra.gov.in',
        displayName: 'Mumbai Metro Rail Infra Authority Admin',
        password: 'InfraOwner!2026#Secure',
        role: 'infrastructure_owner',
        orgId: 'org-owner-01',
        assignedProjectIds: ['PROJ-MUM-01', 'PROJ-DEL-02'],
      },
      {
        email: 'contractor@bharatbuild.in',
        displayName: 'BharatBuild Infra EPC Admin',
        password: 'Contractor!2026#Secure',
        role: 'principal_contractor_admin',
        orgId: 'org-pc-01',
        assignedProjectIds: ['PROJ-MUM-01', 'PROJ-PUN-02'],
      },
      {
        email: 'subcontractor@konkan.in',
        displayName: 'Konkan Rigging & Scaffolding Admin',
        password: 'Subcontractor!2026#Secure',
        role: 'subcontractor_admin',
        orgId: 'org-sub-01',
        assignedProjectIds: ['PROJ-MUM-01'],
      },
      {
        email: 'provider@ncsa.edu.in',
        displayName: 'National Construction Safety Academy Admin',
        password: 'TrainingProvider!2026#Secure',
        role: 'training_provider',
        orgId: 'org-tp-01',
        assignedProjectIds: ['PROJ-MUM-01', 'PROJ-PUN-02'],
      },
      {
        email: 'verifier@sitecheck.in',
        displayName: 'Site Gate Credential Verifier',
        password: 'Verifier!2026#Secure',
        role: 'credential_verifier',
        orgId: 'org-pc-01',
        assignedProjectIds: ['PROJ-MUM-01'],
      },
      {
        email: 'pm@mumbaimetro.in',
        displayName: 'Mumbai Metro Line 3 Project Manager',
        password: 'ProjectManager!2026#Secure',
        role: 'project_manager',
        orgId: 'org-owner-01',
        assignedProjectIds: ['PROJ-MUM-01'],
      },
      {
        email: 'security@niyamsetu.gov.in',
        displayName: 'Chief Security Officer',
        password: 'SecurityOfficer!2026#Secure',
        role: 'security_officer',
        orgId: 'org-owner-01',
        assignedProjectIds: ['PROJ-MUM-01', 'PROJ-PUN-02', 'PROJ-DEL-02'],
      },
      {
        email: 'privacy@niyamsetu.gov.in',
        displayName: 'Data Protection Officer',
        password: 'PrivacyOfficer!2026#Secure',
        role: 'privacy_officer',
        orgId: 'org-owner-01',
        assignedProjectIds: ['PROJ-MUM-01', 'PROJ-PUN-02', 'PROJ-DEL-02'],
      },
      {
        email: 'auditor@dpdp.gov.in',
        displayName: 'Independent DPDP Compliance Auditor',
        password: 'Auditor!2026#Secure',
        role: 'auditor',
        orgId: 'org-owner-01',
        assignedProjectIds: ['PROJ-MUM-01', 'PROJ-PUN-02', 'PROJ-DEL-02'],
      },
      {
        email: 'worker@niyamsetu.in',
        displayName: 'Ramesh Kumar (Certified Rigger)',
        password: 'Worker!2026#Secure',
        role: 'worker',
        orgId: 'org-sub-01',
        assignedProjectIds: ['PROJ-MUM-01'],
        workerId: 'WRK-DEMO-0001',
      },
    ];

    const now = new Date().toISOString();
    for (const u of defaultUsers) {
      const emailNorm = u.email.toLowerCase();
      const id = `USR-SEED-${u.role.toUpperCase().slice(0, 6)}-01`;
      const record: AuthUserRecord = {
        id,
        email: emailNorm,
        displayName: u.displayName,
        passwordHash: hashPassword(u.password),
        role: u.role,
        orgId: u.orgId,
        assignedProjectIds: u.assignedProjectIds,
        workerId: u.workerId,
        status: 'active',
        authProvider: 'local_scrypt',
        createdAt: now,
        updatedAt: now,
      };
      this.users.set(id, record);
      this.usersByEmail.set(emailNorm, id);
    }
  }

  getBootstrapStatus(): { adminClaimed: boolean; requiresEnvPasscode: boolean } {
    const configuredPasscode = Boolean(process.env['NIYAMSETU_BOOTSTRAP_ADMIN_PASSCODE']?.trim());
    return {
      adminClaimed: this.adminClaimed,
      requiresEnvPasscode: configuredPasscode,
    };
  }

  private signToken(payload: TokenPayload): string {
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'NIYAMSETU-JWT' })).toString('base64url');
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const signingInput = `${header}.${body}`;
    const sig = crypto
      .createHmac('sha256', this.signingSecretBytes)
      .update(signingInput)
      .digest('base64url');
    return `${signingInput}.${sig}`;
  }

  private verifySignedToken(token: string, expectedType: 'access' | 'refresh'): TokenPayload {
    const parts = token.split('.');
    if (parts.length !== 3) {
      throw new AuthError(401, 'INVALID_TOKEN', 'Malformed authentication token.');
    }
    const [headerB64, bodyB64, sigB64] = parts;
    const signingInput = `${headerB64}.${bodyB64}`;
    const expectedSig = crypto
      .createHmac('sha256', this.signingSecretBytes)
      .update(signingInput)
      .digest();
    const actualSig = Buffer.from(sigB64, 'base64url');
    if (actualSig.length !== expectedSig.length || !crypto.timingSafeEqual(actualSig, expectedSig)) {
      throw new AuthError(401, 'INVALID_SIGNATURE', 'Token signature verification failed.');
    }

    let payload: TokenPayload;
    try {
      payload = JSON.parse(Buffer.from(bodyB64, 'base64url').toString('utf8')) as TokenPayload;
    } catch {
      throw new AuthError(401, 'INVALID_TOKEN', 'Unable to decode token payload.');
    }

    if (payload.type !== expectedType) {
      throw new AuthError(401, 'INVALID_TOKEN_TYPE', `Expected '${expectedType}' token.`);
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (!Number.isFinite(payload.exp) || payload.exp <= nowSec) {
      throw new AuthError(401, 'TOKEN_EXPIRED', 'Authentication token has expired.');
    }
    return payload;
  }

  private issueSessionTokens(user: AuthUserRecord, existingSession?: SessionRecord): {
    accessToken: string;
    refreshToken: string;
    accessExpiresAt: string;
    refreshExpiresAt: string;
    session: SessionRecord;
  } {
    const nowMs = Date.now();
    const nowSec = Math.floor(nowMs / 1000);
    const accessExpSec = nowSec + this.accessTtlSeconds;
    const refreshExpSec = nowSec + this.refreshTtlSeconds;
    const accessExpiresAt = new Date(accessExpSec * 1000).toISOString();
    const refreshExpiresAt = new Date(refreshExpSec * 1000).toISOString();

    const sid = existingSession?.id ?? `SES-${crypto.randomUUID()}`;
    const accessJti = crypto.randomUUID();
    const refreshJti = crypto.randomUUID();

    const session: SessionRecord = existingSession
      ? {
          ...existingSession,
          role: user.role,
          orgId: user.orgId,
          assignedProjectIds: [...user.assignedProjectIds],
          workerId: user.workerId,
          activeRefreshJtiHash: sha256Hex(refreshJti),
          accessExpiresAt,
          refreshExpiresAt,
          lastActivityAt: new Date(nowMs).toISOString(),
        }
      : {
          id: sid,
          userId: user.id,
          role: user.role,
          orgId: user.orgId,
          assignedProjectIds: [...user.assignedProjectIds],
          workerId: user.workerId,
          status: 'active',
          activeRefreshJtiHash: sha256Hex(refreshJti),
          issuedAt: new Date(nowMs).toISOString(),
          accessExpiresAt,
          refreshExpiresAt,
          lastActivityAt: new Date(nowMs).toISOString(),
        };

    this.sessions.set(sid, session);

    const accessToken = this.signToken({
      type: 'access',
      sub: user.id,
      sid,
      jti: accessJti,
      role: user.role,
      orgId: user.orgId,
      projectIds: user.assignedProjectIds,
      workerId: user.workerId,
      iat: nowSec,
      exp: accessExpSec,
    });

    const refreshToken = this.signToken({
      type: 'refresh',
      sub: user.id,
      sid,
      jti: refreshJti,
      role: user.role,
      orgId: user.orgId,
      projectIds: user.assignedProjectIds,
      workerId: user.workerId,
      iat: nowSec,
      exp: refreshExpSec,
    });

    return { accessToken, refreshToken, accessExpiresAt, refreshExpiresAt, session };
  }

  bootstrapAdmin(input: {
    email: string;
    displayName: string;
    password: string;
    passcode?: string;
  }): {
    user: SafeUserView;
    accessToken: string;
    refreshToken: string;
    accessExpiresAt: string;
    refreshExpiresAt: string;
    session: SessionRecord;
  } {
    const configuredPasscode = process.env['NIYAMSETU_BOOTSTRAP_ADMIN_PASSCODE']?.trim();
    if (configuredPasscode) {
      const provided = (input.passcode ?? '').trim();
      const a = Buffer.from(provided);
      const b = Buffer.from(configuredPasscode);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        throw new AuthError(
          403,
          'INVALID_BOOTSTRAP_PASSCODE',
          'Configured server admin bootstrap passcode does not match.'
        );
      }
    } else if (this.adminClaimed) {
      throw new AuthError(
        409,
        'ADMIN_ALREADY_CLAIMED',
        'First-run Platform Super Admin has already been claimed. Sign in or request provisioning.'
      );
    }

    const emailNorm = input.email.trim().toLowerCase();
    if (this.usersByEmail.has(emailNorm)) {
      throw new AuthError(409, 'EMAIL_EXISTS', 'An account with this email already exists.');
    }

    const pwCheck = validatePasswordStrength(input.password, emailNorm);
    if (!pwCheck.valid) {
      throw new AuthError(400, 'WEAK_PASSWORD', pwCheck.errors[0], { errors: pwCheck.errors });
    }

    const now = new Date().toISOString();
    const user: AuthUserRecord = {
      id: `USR-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      email: emailNorm,
      displayName: input.displayName.trim(),
      passwordHash: hashPassword(input.password),
      role: 'platform_super_admin',
      orgId: 'org-owner-01',
      assignedProjectIds: ['PROJ-MUM-01', 'PROJ-DEL-02', 'PROJ-HYD-03', 'PROJ-BLR-04'],
      status: 'active',
      authProvider: 'local_scrypt',
      createdAt: now,
      updatedAt: now,
      lastLoginAt: now,
    };

    this.users.set(user.id, user);
    this.usersByEmail.set(emailNorm, user.id);
    this.adminClaimed = true;

    const tokens = this.issueSessionTokens(user);
    return { user: toSafeUser(user), ...tokens };
  }

  registerUser(input: {
    email: string;
    displayName: string;
    password: string;
    role: UserRole;
    orgId: string;
    assignedProjectIds?: string[];
    workerId?: string;
  }): {
    user: SafeUserView;
    accessToken: string;
    refreshToken: string;
    accessExpiresAt: string;
    refreshExpiresAt: string;
    session: SessionRecord;
  } {
    if (!SELF_REGISTER_ALLOWED_ROLES.has(input.role) || ELEVATED_GOVERNANCE_ROLES.has(input.role)) {
      throw new AuthError(
        403,
        'PRIVILEGE_ESCALATION_DENIED',
        `Self-registration cannot assign elevated role '${input.role}'. Request Platform Super Admin provisioning.`
      );
    }

    const emailNorm = input.email.trim().toLowerCase();
    if (this.usersByEmail.has(emailNorm)) {
      throw new AuthError(409, 'EMAIL_EXISTS', 'An account with this email is already registered.');
    }

    const pwCheck = validatePasswordStrength(input.password, emailNorm);
    if (!pwCheck.valid) {
      throw new AuthError(400, 'WEAK_PASSWORD', pwCheck.errors[0], { errors: pwCheck.errors });
    }

    const now = new Date().toISOString();
    const user: AuthUserRecord = {
      id: `USR-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      email: emailNorm,
      displayName: input.displayName.trim(),
      passwordHash: hashPassword(input.password),
      role: input.role,
      orgId: input.orgId.trim(),
      assignedProjectIds: input.assignedProjectIds?.length
        ? [...new Set(input.assignedProjectIds)]
        : ['PROJ-MUM-01'],
      workerId: input.role === 'worker' ? input.workerId || 'WRK-DEMO-0001' : undefined,
      status: 'active',
      authProvider: 'local_scrypt',
      createdAt: now,
      updatedAt: now,
      lastLoginAt: now,
    };

    this.users.set(user.id, user);
    this.usersByEmail.set(emailNorm, user.id);

    const tokens = this.issueSessionTokens(user);
    return { user: toSafeUser(user), ...tokens };
  }

  login(email: string, password: string): {
    user: SafeUserView;
    accessToken: string;
    refreshToken: string;
    accessExpiresAt: string;
    refreshExpiresAt: string;
    session: SessionRecord;
  } {
    const emailNorm = email.trim().toLowerCase();
    const userId = this.usersByEmail.get(emailNorm);
    const user = userId ? this.users.get(userId) : undefined;

    if (!user || !verifyPasswordHash(password, user.passwordHash)) {
      throw new AuthError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    if (user.status === 'suspended') {
      throw new AuthError(403, 'ACCOUNT_SUSPENDED', 'Account is suspended. Contact your administrator.');
    }
    if (user.status === 'deactivated') {
      throw new AuthError(403, 'ACCOUNT_DEACTIVATED', 'Account has been deactivated.');
    }
    if (user.status !== 'active') {
      throw new AuthError(403, 'ACCOUNT_INACTIVE', `Account status '${user.status}' cannot sign in.`);
    }

    user.lastLoginAt = new Date().toISOString();
    user.updatedAt = user.lastLoginAt;

    const tokens = this.issueSessionTokens(user);
    return { user: toSafeUser(user), ...tokens };
  }

  loginWithDemoPersona(persona: 'platform_admin' | 'organization_manager' | 'training_provider' | 'worker'): {
    user: SafeUserView;
    accessToken: string;
    refreshToken: string;
    accessExpiresAt: string;
    refreshExpiresAt: string;
    session: SessionRecord;
  } {
    const PERSONA_MAP: Record<string, string> = {
      platform_admin: 'admin@niyamsetu.gov.in',
      organization_manager: 'contractor@bharatbuild.in',
      training_provider: 'provider@ncsa.edu.in',
      worker: 'worker@niyamsetu.in',
    };

    const targetEmail = PERSONA_MAP[persona];
    if (!targetEmail) {
      throw new AuthError(400, 'INVALID_DEMO_PERSONA', `Unknown demo persona identifier '${persona}'.`);
    }

    const emailNorm = targetEmail.trim().toLowerCase();
    const userId = this.usersByEmail.get(emailNorm);
    const user = userId ? this.users.get(userId) : undefined;

    if (!user) {
      throw new AuthError(500, 'DEMO_USER_NOT_SEEDED', `Pre-seeded demo user '${targetEmail}' was not found in user store.`);
    }

    if (user.status !== 'active') {
      throw new AuthError(403, 'ACCOUNT_SUSPENDED', `Demo user account status '${user.status}' cannot sign in.`);
    }

    user.lastLoginAt = new Date().toISOString();
    user.updatedAt = user.lastLoginAt;

    const tokens = this.issueSessionTokens(user);
    return { user: toSafeUser(user), ...tokens };
  }

  loginWithFirebaseIdentity(params: {
    uid: string;
    email: string;
    displayName: string;
  }): {
    user: SafeUserView;
    accessToken: string;
    refreshToken: string;
    accessExpiresAt: string;
    refreshExpiresAt: string;
    session: SessionRecord;
  } {
    const emailNorm = params.email.trim().toLowerCase();
    let userId = this.usersByEmail.get(emailNorm);
    let user = userId ? this.users.get(userId) : undefined;

    if (!user) {
      const now = new Date().toISOString();
      const role: UserRole = !this.adminClaimed ? 'platform_super_admin' : 'principal_contractor_admin';
      if (role === 'platform_super_admin') {
        this.adminClaimed = true;
      }
      user = {
        id: `USR-FB-${params.uid.slice(0, 8)}`,
        email: emailNorm,
        displayName: params.displayName || emailNorm.split('@')[0],
        passwordHash: hashPassword(crypto.randomBytes(24).toString('base64url') + 'A1!'),
        role,
        orgId: 'org-owner-01',
        assignedProjectIds: ['PROJ-MUM-01', 'PROJ-DEL-02'],
        status: 'active',
        authProvider: 'firebase_google',
        createdAt: now,
        updatedAt: now,
        lastLoginAt: now,
      };
      this.users.set(user.id, user);
      this.usersByEmail.set(emailNorm, user.id);
    } else {
      if (user.status !== 'active') {
        throw new AuthError(403, 'ACCOUNT_SUSPENDED', `Account status '${user.status}' cannot sign in.`);
      }
      user.lastLoginAt = new Date().toISOString();
    }

    const tokens = this.issueSessionTokens(user);
    return { user: toSafeUser(user), ...tokens };
  }

  verifyAccessToken(accessToken: string): {
    user: SafeUserView;
    session: SessionRecord;
    payload: TokenPayload;
  } {
    const payload = this.verifySignedToken(accessToken, 'access');
    const session = this.sessions.get(payload.sid);
    if (!session) {
      throw new AuthError(401, 'SESSION_NOT_FOUND', 'Session does not exist.');
    }
    if (session.status !== 'active') {
      throw new AuthError(401, 'SESSION_REVOKED', `Session has been ${session.status}.`);
    }

    const user = this.users.get(payload.sub);
    if (!user) {
      throw new AuthError(401, 'USER_NOT_FOUND', 'Authenticated user no longer exists.');
    }
    if (user.status !== 'active') {
      throw new AuthError(
        403,
        user.status === 'suspended' ? 'ACCOUNT_SUSPENDED' : 'ACCOUNT_INACTIVE',
        `Access denied: user account status is '${user.status}'.`
      );
    }

    session.lastActivityAt = new Date().toISOString();
    return { user: toSafeUser(user), session, payload };
  }

  refreshSession(refreshToken: string): {
    user: SafeUserView;
    accessToken: string;
    refreshToken: string;
    accessExpiresAt: string;
    refreshExpiresAt: string;
    session: SessionRecord;
  } {
    const payload = this.verifySignedToken(refreshToken, 'refresh');
    const session = this.sessions.get(payload.sid);
    if (!session) {
      throw new AuthError(401, 'SESSION_NOT_FOUND', 'Refresh session not found.');
    }
    if (session.status !== 'active') {
      throw new AuthError(401, 'SESSION_REVOKED', `Cannot refresh a ${session.status} session.`);
    }

    if (Date.now() >= new Date(session.refreshExpiresAt).getTime()) {
      session.status = 'expired';
      throw new AuthError(401, 'REFRESH_EXPIRED', 'Refresh token has expired. Please sign in again.');
    }

    const presentedHash = sha256Hex(payload.jti);
    if (presentedHash !== session.activeRefreshJtiHash) {
      // Refresh token replay detected -> revoke session immediately
      session.status = 'revoked';
      session.revokedAt = new Date().toISOString();
      session.revokeReason = 'refresh_token_reuse_detected';
      throw new AuthError(
        401,
        'REFRESH_REUSE_DETECTED',
        'Refresh token reuse detected. Session has been revoked for security.'
      );
    }

    const user = this.users.get(payload.sub);
    if (!user || user.status !== 'active') {
      session.status = 'revoked';
      session.revokedAt = new Date().toISOString();
      session.revokeReason = 'account_inactive';
      throw new AuthError(
        403,
        'ACCOUNT_SUSPENDED',
        'Token refresh denied because the account is not active.'
      );
    }

    const rotated = this.issueSessionTokens(user, session);
    return { user: toSafeUser(user), ...rotated };
  }

  logoutSession(sessionId: string, reason = 'user_logout'): SessionRecord {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new AuthError(404, 'SESSION_NOT_FOUND', 'Session not found.');
    }
    session.status = 'revoked';
    session.revokedAt = new Date().toISOString();
    session.revokeReason = reason;
    return session;
  }

  revokeUserSessions(userId: string, reason: string): number {
    let count = 0;
    const now = new Date().toISOString();
    for (const session of this.sessions.values()) {
      if (session.userId === userId && session.status === 'active') {
        session.status = 'revoked';
        session.revokedAt = now;
        session.revokeReason = reason;
        count += 1;
      }
    }
    return count;
  }

  provisionUserByAdmin(
    actor: SafeUserView,
    input: {
      email: string;
      displayName: string;
      password: string;
      role: UserRole;
      orgId: string;
      assignedProjectIds: string[];
      workerId?: string;
    }
  ): SafeUserView {
    const isSuperAdmin = actor.role === 'platform_super_admin';
    const isOrgAdmin =
      actor.role === 'infrastructure_owner' ||
      actor.role === 'principal_contractor_admin' ||
      actor.role === 'subcontractor_admin' ||
      actor.role === 'training_provider';

    if (!isSuperAdmin && !isOrgAdmin) {
      throw new AuthError(403, 'FORBIDDEN', `Role '${actor.role}' cannot provision user accounts.`);
    }

    if (!isSuperAdmin) {
      if (input.orgId !== actor.orgId) {
        throw new AuthError(
          403,
          'CROSS_TENANT_DENIED',
          'Organization admins can only provision users within their own organization.'
        );
      }
      if (ELEVATED_GOVERNANCE_ROLES.has(input.role)) {
        throw new AuthError(
          403,
          'PRIVILEGE_ESCALATION_DENIED',
          `Only Platform Super Admin can assign elevated role '${input.role}'.`
        );
      }
    }

    const emailNorm = input.email.trim().toLowerCase();
    if (this.usersByEmail.has(emailNorm)) {
      throw new AuthError(409, 'EMAIL_EXISTS', 'An account with this email already exists.');
    }

    const pwCheck = validatePasswordStrength(input.password, emailNorm);
    if (!pwCheck.valid) {
      throw new AuthError(400, 'WEAK_PASSWORD', pwCheck.errors[0], { errors: pwCheck.errors });
    }

    const now = new Date().toISOString();
    const user: AuthUserRecord = {
      id: `USR-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      email: emailNorm,
      displayName: input.displayName.trim(),
      passwordHash: hashPassword(input.password),
      role: input.role,
      orgId: input.orgId.trim(),
      assignedProjectIds: [...new Set(input.assignedProjectIds)],
      workerId: input.role === 'worker' ? input.workerId || `WRK-${crypto.randomUUID().slice(0, 6).toUpperCase()}` : undefined,
      status: 'active',
      authProvider: 'local_scrypt',
      createdAt: now,
      updatedAt: now,
    };

    this.users.set(user.id, user);
    this.usersByEmail.set(emailNorm, user.id);
    return toSafeUser(user);
  }

  listUsers(actor: SafeUserView): SafeUserView[] {
    const all = Array.from(this.users.values()).map(toSafeUser);
    if (
      actor.role === 'platform_super_admin' ||
      actor.role === 'security_officer' ||
      actor.role === 'privacy_officer' ||
      actor.role === 'auditor'
    ) {
      return all;
    }
    if (actor.role === 'worker') {
      return all.filter((u) => u.id === actor.id);
    }
    return all.filter((u) => u.orgId === actor.orgId);
  }

  updateAccountStatus(actor: SafeUserView, targetUserId: string, newStatus: AccountStatus): SafeUserView {
    const target = this.users.get(targetUserId);
    if (!target) {
      throw new AuthError(404, 'USER_NOT_FOUND', 'Target user not found.');
    }

    if (actor.id === target.id && newStatus !== 'active') {
      throw new AuthError(403, 'SELF_SUSPEND_DENIED', 'Administrators cannot suspend or deactivate their own active account.');
    }

    const isSuperAdmin = actor.role === 'platform_super_admin' || actor.role === 'security_officer';
    const isOrgAdmin =
      actor.role === 'infrastructure_owner' ||
      actor.role === 'principal_contractor_admin' ||
      actor.role === 'subcontractor_admin' ||
      actor.role === 'training_provider';

    if (!isSuperAdmin && !isOrgAdmin) {
      throw new AuthError(403, 'FORBIDDEN', `Role '${actor.role}' cannot change account status.`);
    }

    if (!isSuperAdmin) {
      if (target.orgId !== actor.orgId) {
        throw new AuthError(403, 'CROSS_TENANT_DENIED', 'Cannot manage user accounts outside your organization.');
      }
      if (ELEVATED_GOVERNANCE_ROLES.has(target.role)) {
        throw new AuthError(403, 'PRIVILEGE_ESCALATION_DENIED', 'Cannot change status of an elevated governance account.');
      }
    }

    target.status = newStatus;
    target.updatedAt = new Date().toISOString();
    if (newStatus !== 'active') {
      this.revokeUserSessions(target.id, `account_${newStatus}`);
    }
    return toSafeUser(target);
  }

  updateUserRoleAndProjects(
    actor: SafeUserView,
    targetUserId: string,
    updates: { role?: UserRole; assignedProjectIds?: string[] }
  ): SafeUserView {
    if (actor.role !== 'platform_super_admin') {
      throw new AuthError(
        403,
        'PRIVILEGE_ESCALATION_DENIED',
        'Only Platform Super Admin can modify user roles or cross-project assignments.'
      );
    }

    const target = this.users.get(targetUserId);
    if (!target) {
      throw new AuthError(404, 'USER_NOT_FOUND', 'Target user not found.');
    }

    if (updates.role) {
      if (!ROLE_PERMISSION_POLICIES[updates.role]) {
        throw new AuthError(400, 'INVALID_ROLE', `Unknown role '${updates.role}'.`);
      }
      if (target.id === actor.id && updates.role !== 'platform_super_admin') {
        const otherAdmins = Array.from(this.users.values()).filter(
          (u) => u.id !== target.id && u.role === 'platform_super_admin' && u.status === 'active'
        );
        if (otherAdmins.length === 0) {
          throw new AuthError(409, 'LAST_ADMIN_PROTECTED', 'Cannot demote the sole active Platform Super Admin.');
        }
      }
      target.role = updates.role;
    }

    if (updates.assignedProjectIds) {
      target.assignedProjectIds = [...new Set(updates.assignedProjectIds)];
    }

    target.updatedAt = new Date().toISOString();
    this.revokeUserSessions(target.id, 'role_or_scope_updated');
    return toSafeUser(target);
  }

  listSessions(actor: SafeUserView): SessionRecord[] {
    const all = Array.from(this.sessions.values());
    if (actor.role === 'platform_super_admin' || actor.role === 'security_officer' || actor.role === 'auditor') {
      return all;
    }
    return all.filter((s) => s.userId === actor.id);
  }

  revokeSessionById(actor: SafeUserView, sessionId: string): SessionRecord {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new AuthError(404, 'SESSION_NOT_FOUND', 'Session not found.');
    }
    const canRevokeAny = actor.role === 'platform_super_admin' || actor.role === 'security_officer';
    if (!canRevokeAny && session.userId !== actor.id) {
      throw new AuthError(403, 'FORBIDDEN', 'Cannot revoke a session belonging to another user.');
    }
    return this.logoutSession(sessionId, `revoked_by_${actor.role}`);
  }
}

export const authService = new AuthService();
