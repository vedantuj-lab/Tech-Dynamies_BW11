import React from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from './AuthContext.tsx';
import type { UserRole } from '../shared/types.ts';

interface ProtectedRouteProps {
  requiredPortal?: 'organization' | 'worker' | 'training_provider' | 'auditor';
  allowedRoles?: UserRole[];
  children: React.ReactNode;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  requiredPortal,
  allowedRoles,
  children,
}) => {
  const { isAuthenticated, user, policy } = useAuth();
  const location = useLocation();

  if (!isAuthenticated || !user) {
    return <Navigate to="/auth" state={{ from: location.pathname }} replace />;
  }

  if (user.status !== 'active') {
    return <Navigate to="/auth" state={{ from: location.pathname, reason: 'account_inactive' }} replace />;
  }

  const portalDenied =
    requiredPortal &&
    policy &&
    !policy.allowedPortals.includes(requiredPortal);

  const roleDenied =
    allowedRoles &&
    !allowedRoles.includes(user.role);

  if (portalDenied || roleDenied) {
    const defaultPortal = policy?.allowedPortals[0];
    const fallbackRoute =
      defaultPortal === 'worker'
        ? '/portal/worker'
        : defaultPortal === 'training_provider'
          ? '/portal/training-provider'
          : defaultPortal === 'auditor'
            ? '/portal/auditor'
            : '/portal/organization';

    return (
      <div className="min-h-[60vh] flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white border border-[#FECACA] rounded-lg p-6 space-y-4">
          <div className="flex items-center gap-3 text-[#991B1B]">
            <ShieldAlert className="w-6 h-6 shrink-0" />
            <div>
              <h2 className="font-display text-base font-semibold">403 — Role & Scope Boundary Enforced</h2>
              <p className="text-xs text-[#7F1D1D]">
                Authenticated role <span className="font-mono font-semibold">{user.role}</span> does not have permission to access this route.
              </p>
            </div>
          </div>
          <div className="bg-[#FAF8F4] border border-[#DED9CE] rounded p-3 text-xs space-y-1">
            <div><span className="text-[#5C635D]">Account:</span> <span className="font-mono">{user.email}</span></div>
            <div><span className="text-[#5C635D]">Organization Tenant:</span> <span className="font-mono">{user.orgId}</span></div>
            <div><span className="text-[#5C635D]">Permitted Portals:</span> <span className="font-mono">{policy?.allowedPortals.join(', ') || 'none'}</span></div>
          </div>
          <div className="flex items-center gap-3">
            <Link
              to={fallbackRoute}
              className="px-4 py-2 bg-[#143D2B] text-[#F5F3EE] text-xs font-medium rounded hover:bg-[#1B4E37]"
            >
              Go to Authorized Portal
            </Link>
            <Link
              to="/portal/access-control"
              className="px-4 py-2 border border-[#DED9CE] text-xs font-medium rounded hover:bg-[#F5F3EE]"
            >
              Inspect Access Policy
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};
