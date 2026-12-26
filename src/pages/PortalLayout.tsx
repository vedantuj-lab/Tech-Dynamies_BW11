import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.tsx';

interface PortalLayoutProps {
  onResetSandbox?: () => void;
  children: React.ReactNode;
}

export const PortalLayout: React.FC<PortalLayoutProps> = ({
  onResetSandbox,
  children,
}) => {
  const { pathname } = useLocation();
  const { user, policy, refreshSessionNow, signOutSession } = useAuth();

  const links = [
    { to: '/portal/organization', label: 'Organization', portal: 'organization' as const },
    { to: '/portal/worker', label: 'Worker', portal: 'worker' as const },
    { to: '/portal/training-provider', label: 'Training Provider', portal: 'training_provider' as const },
    { to: '/portal/auditor', label: 'Auditor', portal: 'auditor' as const },
    { to: '/portal/access-control', label: 'Access Control', portal: null },
    { to: '/api-docs', label: 'API Docs', portal: null },
  ];

  const visibleLinks = links.filter(
    (l) => !l.portal || !policy || policy.allowedPortals.includes(l.portal)
  );

  return (
    <div className="min-h-screen bg-[#F5F3EE] text-[#171A18]">
      <header className="bg-[#171A18] text-[#F5F3EE] border-b border-[#2E342F]">
        <div className="max-w-[1440px] mx-auto px-6 h-14 flex items-center justify-between gap-8">
          <Link to="/" className="font-display text-base font-bold tracking-tight whitespace-nowrap shrink-0">
            NIYAMSETU
          </Link>

          <nav className="flex items-center gap-6 text-xs font-medium">
            {visibleLinks.map((l) => (
              <Link
                key={l.to}
                to={l.to}
                className={`whitespace-nowrap shrink-0 transition-colors ${
                  pathname.startsWith(l.to)
                    ? 'text-[#D5C3A1] underline underline-offset-4'
                    : 'text-[#C6CCC7] hover:text-white'
                }`}
              >
                {l.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              to="/"
              className="px-3 py-1.5 text-xs font-medium bg-[#242925] text-[#F5F3EE] rounded hover:bg-[#313832] whitespace-nowrap shrink-0"
            >
              Public Home
            </Link>
            <button
              type="button"
              onClick={() => signOutSession()}
              className="px-3 py-1.5 text-xs font-medium border border-[#3E453F] text-[#F5F3EE] rounded hover:bg-[#242925] whitespace-nowrap shrink-0"
            >
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <div className="bg-[#FAF6ED] border-b border-[#E5D5B5]">
        <div className="max-w-[1440px] mx-auto px-6 py-2.5 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="text-[#6B4E1B]">
            <span className="font-mono font-semibold">VERIFIED ZERO-TRUST SESSION</span>
            <span className="mx-2">·</span>
            <span>
              Actor: <span className="font-mono font-semibold">{user?.email}</span>
            </span>
            <span className="mx-2">·</span>
            <span>
              Role: <span className="font-mono font-semibold">{user?.role}</span>
            </span>
            <span className="mx-2">·</span>
            <span>
              Tenant: <span className="font-mono font-semibold">{user?.orgId}</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => refreshSessionNow()}
              className="px-2.5 py-1 bg-white border border-[#D5C3A1] rounded hover:bg-[#F5F3EE] text-xs"
            >
              Refresh Token
            </button>
            {user?.role === 'platform_super_admin' && onResetSandbox && (
              <button
                type="button"
                onClick={onResetSandbox}
                className="px-2.5 py-1 bg-white border border-[#D5C3A1] rounded hover:bg-[#F5F3EE] text-xs"
              >
                Reset Sandbox
              </button>
            )}
          </div>
        </div>
      </div>

      <main className="max-w-[1440px] mx-auto px-6 py-8">
        {children}
      </main>
    </div>
  );
};
