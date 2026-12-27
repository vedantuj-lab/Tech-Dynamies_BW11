import type express from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import firebaseConfig from '../../../firebase-applet-config.json';
import {
  AuthError,
  authService,
  type AuthService,
  type SafeUserView,
  type SessionRecord,
} from '../auth/authService.ts';
import {
  hasRbacPermission,
  type RbacPermission,
} from '../auth/rbacPolicies.ts';

let lazyAdminAuth: any = null;
function getAdminAuth() {
  if (!lazyAdminAuth) {
    try {
      const adminApp = getApps().length
        ? getApp()
        : initializeApp({ projectId: firebaseConfig.projectId });
      lazyAdminAuth = getAuth(adminApp);
    } catch (err) {
      console.warn('Firebase Admin optional initialization skipped:', err);
    }
  }
  return lazyAdminAuth;
}

export const adminAuth = {
  verifyIdToken: async (token: string) => {
    const auth = getAdminAuth();
    if (!auth) {
      throw new Error('Firebase Admin SDK is not configured in this environment.');
    }
    return auth.verifyIdToken(token);
  },
};

export interface AuthenticatedRequest extends express.Request {
  auth?: {
    user: SafeUserView;
    session: SessionRecord;
  };
  firebaseUser?: {
    uid: string;
    email?: string;
    name?: string;
  };
}

export function createRequireAuth(service: AuthService = authService) {
  return function requireAuth(
    req: AuthenticatedRequest,
    res: express.Response,
    next: express.NextFunction
  ): void {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        error: 'Unauthorized: Bearer authentication token required.',
        code: 'MISSING_BEARER_TOKEN',
      });
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      res.status(401).json({ error: 'Unauthorized: Empty Bearer token.', code: 'EMPTY_BEARER_TOKEN' });
      return;
    }

    try {
      const verified = service.verifyAccessToken(token);
      req.auth = { user: verified.user, session: verified.session };
      next();
    } catch (err) {
      if (err instanceof AuthError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      res.status(401).json({ error: 'Unauthorized: Token verification failed.', code: 'INVALID_TOKEN' });
    }
  };
}

export const requireAuth = createRequireAuth(authService);

export function requirePermission(...allowedPermissions: RbacPermission[]) {
  return function permissionGuard(
    req: AuthenticatedRequest,
    res: express.Response,
    next: express.NextFunction
  ): void {
    if (!req.auth) {
      res.status(401).json({ error: 'Unauthorized: Authentication required.', code: 'UNAUTHENTICATED' });
      return;
    }

    const { role } = req.auth.user;
    const permitted = allowedPermissions.some((perm) => hasRbacPermission(role, perm));
    if (!permitted) {
      res.status(403).json({
        error: `Forbidden: Role '${role}' lacks required permission [${allowedPermissions.join(' or ')}].`,
        code: 'RBAC_FORBIDDEN',
      });
      return;
    }
    next();
  };
}

export async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: express.Response,
  next: express.NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing Firebase ID token' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Unauthorized: Invalid Firebase ID token' });
  }
}
