import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Bell,
  Building2,
  ChevronRight,
  Database,
  FileCode2,
  Fingerprint,
  GraduationCap,
  Home,
  LogOut,
  Menu,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const links = [
    { to: '/portal/organization', label: 'Organization', icon: Building2, portal: 'organization' as const },
    { to: '/portal/worker', label: 'Worker Wallet', icon: Fingerprint, portal: 'worker' as const },
    { to: '/portal/training-provider', label: 'Training Provider', icon: GraduationCap, portal: 'training_provider' as const },
    { to: '/portal/auditor', label: 'Compliance Auditor', icon: ShieldCheck, portal: 'auditor' as const },
    { to: '/portal/access-control', label: 'Access Governance', icon: UserCheck, portal: null },
    { to: '/api-docs', label: 'OpenAPI Spec', icon: FileCode2, portal: null },
  ];

  const visibleLinks = links.filter(
    (l) => !l.portal || !policy || policy.allowedPortals.includes(l.portal)
  );

  const notifications = [
    { id: 1, title: 'W3C Bitstring Status List Synchronized', time: '2 mins ago', type: 'info' },
    { id: 2, title: 'ML Anomaly Score Flagged for org-sub-03', time: '14 mins ago', type: 'warning' },
    { id: 3, title: 'Worker Correction Grievance GRV-DEMO-001 Submitted', time: '1 hour ago', type: 'notice' },
  ];

  const currentPathLabel = visibleLinks.find((l) => pathname.startsWith(l.to))?.label || 'Portal';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col selection:bg-emerald-500 selection:text-slate-950">
      {/* Top Header Bar */}
      <header className="sticky top-0 z-40 bg-slate-900/90 backdrop-blur-xl border-b border-slate-800 h-16">
        <div className="max-w-[1536px] mx-auto px-4 sm:px-6 h-full flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-2 rounded-lg bg-slate-800 text-slate-300 hover:text-white"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            <Link to="/" className="font-display text-lg font-bold tracking-tight text-white flex items-center gap-2">
              <span className="w-8 h-8 rounded-lg bg-emerald-500 flex items-center justify-center font-black text-slate-950 text-sm">N</span>
              <span className="hidden sm:inline">NIYAMSETU</span>
            </Link>

            {/* Breadcrumb Trail */}
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400 pl-4 border-l border-slate-800 font-medium">
              <Link to="/" className="hover:text-slate-200 transition-colors flex items-center gap-1">
                <Home className="w-3.5 h-3.5" />
                <span>Home</span>
              </Link>
              <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
              <span className="text-emerald-400 font-bold">{currentPathLabel}</span>
            </div>
          </div>

          {/* Top Search Bar & Actions */}
          <div className="flex items-center gap-3">
            <div className="hidden md:flex items-center gap-2 bg-slate-950/80 border border-slate-800 rounded-xl px-3 py-1.5 w-64 text-xs">
              <Search className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <input
                type="text"
                placeholder="Search VCs, Workers, Orgs..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-transparent border-none text-slate-200 placeholder-slate-500 focus:outline-none w-full"
              />
            </div>

            {/* Notifications Button */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowNotifications(!showNotifications)}
                className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 text-slate-300 hover:text-white transition-colors relative"
              >
                <Bell className="w-4 h-4" />
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-emerald-400" />
              </button>

              {showNotifications && (
                <div className="absolute right-0 mt-2 w-80 glass-panel rounded-2xl border border-slate-700/80 p-4 shadow-2xl space-y-3 z-50 text-xs">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                    <span className="font-bold text-white">System Notifications</span>
                    <span className="text-[10px] text-emerald-400 font-mono">3 New</span>
                  </div>
                  <div className="space-y-2.5">
                    {notifications.map((n) => (
                      <div key={n.id} className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-800">
                        <div className="font-semibold text-slate-200">{n.title}</div>
                        <div className="text-[10px] text-slate-500 mt-1">{n.time}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Quick Action Buttons */}
            <button
              type="button"
              onClick={() => refreshSessionNow()}
              className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 text-slate-300 hover:text-white transition-colors"
              title="Rotate & Refresh Token"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => signOutSession()}
              className="p-2 rounded-xl bg-rose-950/40 hover:bg-rose-900/60 border border-rose-500/30 text-rose-300 transition-colors"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Session Actor Info Bar */}
      <div className="bg-slate-900/60 border-b border-slate-800/80 text-xs py-2 px-6">
        <div className="max-w-[1536px] mx-auto flex flex-wrap items-center justify-between gap-4 font-mono">
          <div className="flex flex-wrap items-center gap-3 text-slate-400">
            <span className="text-emerald-400 font-bold flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              VERIFIED ZERO-TRUST SESSION
            </span>
            <span>·</span>
            <span>Actor: <span className="text-slate-200 font-semibold">{user?.email ?? 'anonymous@niyamsetu.gov.in'}</span></span>
            <span>·</span>
            <span>Role: <span className="text-emerald-300 font-semibold">{user?.role ?? 'worker'}</span></span>
            <span>·</span>
            <span>Tenant: <span className="text-sky-300 font-semibold">{user?.orgId ?? 'org-sub-01'}</span></span>
          </div>

          {user?.role === 'platform_super_admin' && onResetSandbox && (
            <button
              type="button"
              onClick={onResetSandbox}
              className="px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 rounded-lg text-[11px] font-semibold transition-colors"
            >
              Reset Demonstration Sandbox
            </button>
          )}
        </div>
      </div>

      {/* Main Body */}
      <div className="flex-1 flex max-w-[1536px] w-full mx-auto px-4 sm:px-6 py-6 gap-6">
        {/* Navigation Sidebar */}
        <aside className={`fixed inset-y-0 left-0 z-30 w-64 glass-panel border-r border-slate-800 p-4 transition-transform lg:static lg:translate-x-0 ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}`}>
          <div className="space-y-6">
            <div className="px-3 text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500">
              Portal Modules
            </div>

            <nav className="space-y-1">
              {visibleLinks.map((l) => {
                const Icon = l.icon;
                const active = pathname.startsWith(l.to);
                return (
                  <Link
                    key={l.to}
                    to={l.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                      active
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 shadow-md'
                        : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${active ? 'text-emerald-400' : 'text-slate-500'}`} />
                    <span>{l.label}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="pt-6 border-t border-slate-800 space-y-3 px-3">
              <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500">
                System Status
              </div>
              <div className="space-y-2 text-[11px]">
                <div className="flex justify-between text-slate-400">
                  <span>Status List Sync</span>
                  <span className="text-emerald-400 font-mono">FRESH</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Vault Integrity</span>
                  <span className="text-emerald-400 font-mono">INTACT</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>DPDP Compliance</span>
                  <span className="text-emerald-400 font-mono">88%</span>
                </div>
              </div>
            </div>
          </div>
        </aside>

        {/* Content Container */}
        <main className="flex-1 min-w-0">
          {children}
        </main>
      </div>
    </div>
  );
};
