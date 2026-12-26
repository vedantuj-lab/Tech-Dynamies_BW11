import { Router } from 'express';
import {
  AuthError,
  authService,
  type AuthService,
} from '../auth/authService.ts';
import {
  ROLE_PERMISSION_POLICIES,
  evaluateAbacPolicy,
  hasRbacPermission,
  type RbacPermission,
} from '../auth/rbacPolicies.ts';
import {
  adminAuth,
  createRequireAuth,
  type AuthenticatedRequest,
} from '../middleware/auth.ts';
import {
  accountStatusUpdateSchema,
  adminProvisionUserSchema,
  authorizeCheckSchema,
  bootstrapAdminSchema,
  demoLoginSchema,
  firebaseExchangeSchema,
  loginSchema,
  refreshSchema,
  registerUserSchema,
  userRoleUpdateSchema,
} from '../schemas/validation.ts';

function handleAuthError(err: unknown, res: import('express').Response): void {
  if (err instanceof AuthError) {
    res.status(err.statusCode).json({ error: err.message, code: err.code, details: err.details });
    return;
  }
  res.status(500).json({ error: 'Authentication service error.' });
}

export function createAuthRouter(service: AuthService = authService): Router {
  const router = Router();
  const requireAuth = createRequireAuth(service);

  // 1. Bootstrap status (public, contains no secrets)
  router.get('/bootstrap-status', (_req, res) => {
    const status = service.getBootstrapStatus();
    res.json({
      ...status,
      roles: Object.values(ROLE_PERMISSION_POLICIES).map((p) => ({
        role: p.role,
        label: p.label,
        scope: p.scope,
        selfRegisterAllowed: p.selfRegisterAllowed,
        allowedPortals: p.allowedPortals,
      })),
    });
  });

  // 2. First-run Platform Super Admin claim (one-time or env-passcode gated)
  router.post('/bootstrap-admin', (req, res) => {
    const parsed = bootstrapAdminSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid admin bootstrap payload', details: parsed.error.flatten() });
      return;
    }
    try {
      const result = service.bootstrapAdmin(parsed.data);
      res.status(201).json(result);
    } catch (err) {
      handleAuthError(err, res);
    }
  });

  // 3. Public User Registration (password validation + self-register role ceiling)
  router.post('/register', (req, res) => {
    const parsed = registerUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid registration payload', details: parsed.error.flatten() });
      return;
    }
    try {
      const result = service.registerUser(parsed.data);
      res.status(201).json(result);
    } catch (err) {
      handleAuthError(err, res);
    }
  });

  // 4. Login (scrypt verification + suspended/deactivated account check)
  router.post('/login', (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid login payload', details: parsed.error.flatten() });
      return;
    }
    try {
      const result = service.login(parsed.data.email, parsed.data.password);
      res.json(result);
    } catch (err) {
      handleAuthError(err, res);
    }
  });

  // 4b. 1-Click Secure Demo Persona Login
  router.post('/demo-login', (req, res) => {
    const parsed = demoLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid demo login persona request. Must be one of: platform_admin, organization_manager, training_provider, worker.', details: parsed.error.flatten() });
      return;
    }
    try {
      const result = service.loginWithDemoPersona(parsed.data.persona);
      res.json(result);
    } catch (err) {
      handleAuthError(err, res);
    }
  });

  // 5. Token Refresh (rotation + reuse detection + account status check)
  router.post('/refresh', (req, res) => {
    const parsed = refreshSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Refresh token is required' });
      return;
    }
    try {
      const result = service.refreshSession(parsed.data.refreshToken);
      res.json(result);
    } catch (err) {
      handleAuthError(err, res);
    }
  });

  // 6. Exchange verified Firebase Google ID token for NIYAMSETU RBAC/ABAC session
  router.post('/firebase-exchange', async (req, res) => {
    const parsed = firebaseExchangeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid Firebase token exchange payload' });
      return;
    }
    try {
      const decoded = await adminAuth.verifyIdToken(parsed.data.idToken);
      if (!decoded.email) {
        res.status(400).json({ error: 'Firebase identity must include a verified email address.' });
        return;
      }
      const result = service.loginWithFirebaseIdentity({
        uid: decoded.uid,
        email: decoded.email,
        displayName: String(decoded.name || decoded.email.split('@')[0]),
      });
      res.json(result);
    } catch (err) {
      if (err instanceof AuthError) {
        handleAuthError(err, res);
        return;
      }
      res.status(401).json({ error: 'Invalid or expired Firebase ID token.' });
    }
  });

  // 7. Current authenticated identity & role policy
  router.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.auth!.user;
    const session = req.auth!.session;
    const policy = ROLE_PERMISSION_POLICIES[user.role];
    res.json({
      user,
      session,
      policy,
    });
  });

  // 8. Logout (immediate session revocation)
  router.post('/logout', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const revoked = service.logoutSession(req.auth!.session.id, 'user_logout');
      res.json({ ok: true, session: revoked });
    } catch (err) {
      handleAuthError(err, res);
    }
  });

  // 9. Session Lifecycle inspection & revocation
  router.get('/sessions', requireAuth, (req: AuthenticatedRequest, res) => {
    const sessions = service.listSessions(req.auth!.user);
    res.json({ sessions });
  });

  router.post('/sessions/:sessionId/revoke', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const session = service.revokeSessionById(req.auth!.user, req.params.sessionId);
      res.json({ session });
    } catch (err) {
      handleAuthError(err, res);
    }
  });

  // 10. Tenant-scoped User & Account Status Management
  router.get('/users', requireAuth, (req: AuthenticatedRequest, res) => {
    const users = service.listUsers(req.auth!.user);
    res.json({ users });
  });

  router.post('/users', requireAuth, (req: AuthenticatedRequest, res) => {
    const parsed = adminProvisionUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid user provisioning payload', details: parsed.error.flatten() });
      return;
    }
    try {
      const created = service.provisionUserByAdmin(req.auth!.user, parsed.data);
      res.status(201).json({ user: created });
    } catch (err) {
      handleAuthError(err, res);
    }
  });

  router.patch('/users/:userId/status', requireAuth, (req: AuthenticatedRequest, res) => {
    const parsed = accountStatusUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid account status payload' });
      return;
    }
    try {
      const updated = service.updateAccountStatus(req.auth!.user, req.params.userId, parsed.data.status);
      res.json({ user: updated });
    } catch (err) {
      handleAuthError(err, res);
    }
  });

  router.patch('/users/:userId/role', requireAuth, (req: AuthenticatedRequest, res) => {
    const parsed = userRoleUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid role assignment payload' });
      return;
    }
    try {
      const updated = service.updateUserRoleAndProjects(req.auth!.user, req.params.userId, parsed.data);
      res.json({ user: updated });
    } catch (err) {
      handleAuthError(err, res);
    }
  });

  // 11. Permission Policy Matrix & Live RBAC + ABAC Authorization Check
  router.get('/policies', requireAuth, (_req, res) => {
    res.json({ policies: Object.values(ROLE_PERMISSION_POLICIES) });
  });

  router.post('/authorize-check', requireAuth, (req: AuthenticatedRequest, res) => {
    const parsed = authorizeCheckSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid authorization check payload' });
      return;
    }
    const actor = req.auth!.user;
    const rbacOk = hasRbacPermission(actor.role, parsed.data.permission as RbacPermission);
    if (!rbacOk) {
      res.status(403).json({
        allowed: false,
        layer: 'RBAC',
        reason: `Role '${actor.role}' lacks permission '${parsed.data.permission}'.`,
      });
      return;
    }

    const abac = evaluateAbacPolicy({
      actorUserId: actor.id,
      actorRole: actor.role,
      actorOrgId: actor.orgId,
      actorAssignedProjectIds: actor.assignedProjectIds,
      actorWorkerId: actor.workerId,
      accountStatus: actor.status,
      targetOrgId: parsed.data.targetOrgId,
      targetProjectId: parsed.data.targetProjectId,
      targetWorkerId: parsed.data.targetWorkerId,
      sharedProjectOrgIds: parsed.data.sharedProjectOrgIds,
      requestedOperation: parsed.data.requestedOperation,
    });

    if (!abac.allowed) {
      res.status(403).json({
        allowed: false,
        layer: 'ABAC',
        reason: abac.reason,
      });
      return;
    }

    res.json({
      allowed: true,
      layer: 'RBAC+ABAC',
      reason: abac.reason,
      actor: { id: actor.id, role: actor.role, orgId: actor.orgId },
    });
  });

  return router;
}

export const authRouter = createAuthRouter(authService);
