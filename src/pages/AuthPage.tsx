import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
  Zap,
} from 'lucide-react';
import { authClient, type BootstrapStatusResponse } from '../api/authClient.ts';
import { useAuth } from '../auth/AuthContext.tsx';
import { signInWithGoogle } from '../lib/firebase.ts';
import type { UserRole } from '../shared/types.ts';

function evaluatePasswordChecklist(pw: string) {
  return [
    { label: 'At least 12 characters', ok: pw.length >= 12 },
    { label: 'Uppercase letter (A-Z)', ok: /[A-Z]/.test(pw) },
    { label: 'Lowercase letter (a-z)', ok: /[a-z]/.test(pw) },
    { label: 'Numeric digit (0-9)', ok: /[0-9]/.test(pw) },
    { label: 'Special character (!@#$...)', ok: /[^A-Za-z0-9\s]/.test(pw) },
  ];
}

const PRESEEDED_ACTORS: Array<{
  role: UserRole;
  label: string;
  email: string;
  pass: string;
  badge: string;
  color: string;
}> = [
  { role: 'platform_super_admin', label: 'Super Admin', email: 'admin@niyamsetu.gov.in', pass: 'GovAdmin!2026#Secure', badge: 'Platform Governance', color: 'border-amber-500 text-amber-400 bg-amber-950/30' },
  { role: 'infrastructure_owner', label: 'Infra Owner', email: 'owner@infra.gov.in', pass: 'InfraOwner!2026#Secure', badge: 'Mumbai Metro Authority', color: 'border-emerald-500 text-emerald-400 bg-emerald-950/30' },
  { role: 'principal_contractor_admin', label: 'Principal Contractor', email: 'contractor@bharatbuild.in', pass: 'Contractor!2026#Secure', badge: 'BharatBuild EPC', color: 'border-blue-500 text-blue-400 bg-blue-950/30' },
  { role: 'subcontractor_admin', label: 'Subcontractor', email: 'subcontractor@konkan.in', pass: 'Subcontractor!2026#Secure', badge: 'Konkan Rigging', color: 'border-sky-500 text-sky-400 bg-sky-950/30' },
  { role: 'training_provider', label: 'Training Provider', email: 'provider@ncsa.edu.in', pass: 'TrainingProvider!2026#Secure', badge: 'National Safety Academy', color: 'border-purple-500 text-purple-400 bg-purple-950/30' },
  { role: 'credential_verifier', label: 'Site Verifier', email: 'verifier@sitecheck.in', pass: 'Verifier!2026#Secure', badge: 'Gate Compliance', color: 'border-teal-500 text-teal-400 bg-teal-950/30' },
  { role: 'project_manager', label: 'Project Manager', email: 'pm@mumbaimetro.in', pass: 'ProjectManager!2026#Secure', badge: 'Line 3 Operations', color: 'border-indigo-500 text-indigo-400 bg-indigo-950/30' },
  { role: 'security_officer', label: 'Security Officer', email: 'security@niyamsetu.gov.in', pass: 'SecurityOfficer!2026#Secure', badge: 'Behavioral Intel', color: 'border-cyan-500 text-cyan-400 bg-cyan-950/30' },
  { role: 'privacy_officer', label: 'Privacy Officer', email: 'privacy@niyamsetu.gov.in', pass: 'PrivacyOfficer!2026#Secure', badge: 'DPDP Officer', color: 'border-rose-500 text-rose-400 bg-rose-950/30' },
  { role: 'auditor', label: 'Compliance Auditor', email: 'auditor@dpdp.gov.in', pass: 'Auditor!2026#Secure', badge: 'Independent Review', color: 'border-yellow-500 text-yellow-400 bg-yellow-950/30' },
  { role: 'worker', label: 'Workforce Member', email: 'worker@niyamsetu.in', pass: 'Worker!2026#Secure', badge: 'Certified Rigger', color: 'border-emerald-400 text-emerald-300 bg-emerald-950/20' },
];

const ORG_OPTIONS = [
  { id: 'org-owner-01', label: 'org-owner-01 (Mumbai Metro Rail Infra Authority)' },
  { id: 'org-pc-01', label: 'org-pc-01 (BharatBuild Infra EPC)' },
  { id: 'org-sub-01', label: 'org-sub-01 (Konkan Rigging & Scaffolding)' },
  { id: 'org-tp-01', label: 'org-tp-01 (National Construction Safety Academy)' },
];

export const AuthPage: React.FC = () => {
  const { applySessionResponse, isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const intendedFrom = (location.state as { from?: string } | null)?.from;

  const [bootstrap, setBootstrap] = useState<BootstrapStatusResponse | null>(null);
  const [tab, setTab] = useState<'login' | 'register' | 'quick_actors' | 'bootstrap'>('quick_actors');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Login fields
  const [loginEmail, setLoginEmail] = useState('admin@niyamsetu.gov.in');
  const [loginPassword, setLoginPassword] = useState('GovAdmin!2026#Secure');

  // Register fields
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regRole, setRegRole] = useState<UserRole>('subcontractor_admin');
  const [regOrgId, setRegOrgId] = useState('org-sub-01');

  // Bootstrap Admin fields
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminPasscode, setAdminPasscode] = useState('');

  useEffect(() => {
    authClient
      .getBootstrapStatus()
      .then((res) => {
        setBootstrap(res);
        if (!res.adminClaimed) {
          setTab('bootstrap');
        }
      })
      .catch(() => undefined);
  }, []);

  const routeAfterAuth = (role: UserRole) => {
    if (intendedFrom && intendedFrom.startsWith('/portal')) {
      navigate(intendedFrom, { replace: true });
      return;
    }
    if (role === 'worker') navigate('/portal/worker', { replace: true });
    else if (role === 'training_provider') navigate('/portal/training-provider', { replace: true });
    else if (role === 'auditor') navigate('/portal/auditor', { replace: true });
    else navigate('/portal/organization', { replace: true });
  };

  const handleLogin = async (e?: React.FormEvent, customEmail?: string, customPass?: string) => {
    if (e) e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    const emailToUse = customEmail || loginEmail;
    const passToUse = customPass || loginPassword;
    try {
      const res = await authClient.login({ email: emailToUse, password: passToUse });
      await applySessionResponse(res);
      routeAfterAuth(res.user.role);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await authClient.register({
        email: regEmail,
        displayName: regName,
        password: regPassword,
        role: regRole,
        orgId: regOrgId,
        assignedProjectIds: ['PROJ-MUM-01'],
      });
      await applySessionResponse(res);
      routeAfterAuth(res.user.role);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleBootstrapAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await authClient.bootstrapAdmin({
        email: adminEmail,
        displayName: adminName,
        password: adminPassword,
        passcode: adminPasscode || undefined,
      });
      await applySessionResponse(res);
      routeAfterAuth(res.user.role);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'First-run admin claim failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setBusy(true);
    try {
      const cred = await signInWithGoogle();
      if (cred?.user) {
        const idToken = await cred.user.getIdToken();
        const res = await authClient.firebaseExchange(idToken);
        await applySessionResponse(res);
        routeAfterAuth(res.user.role);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setBusy(false);
    }
  };

  const selfRegRoles = (bootstrap?.roles ?? []).filter((r) => r.selfRegisterAllowed);
  const checklist = evaluatePasswordChecklist(tab === 'bootstrap' ? adminPassword : regPassword);

  return (
    <div className="min-h-screen bg-grad-midnight-violet text-slate-100 flex flex-col relative overflow-hidden">
      {/* Background Animated Glowing Orbs */}
      <div className="absolute -top-40 -left-40 w-96 h-96 bg-emerald-600/20 rounded-full blur-3xl pointer-events-none animate-pulse" />
      <div className="absolute top-1/3 -right-40 w-96 h-96 bg-purple-600/20 rounded-full blur-3xl pointer-events-none animate-pulse" />

      {/* Top Header Bar */}
      <header className="sticky top-0 z-30 bg-slate-900/80 backdrop-blur-md border-b border-slate-800">
        <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between">
          <Link to="/" className="font-display text-xl font-bold tracking-tight text-white flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center font-black text-sm">N</span>
            NIYAMSETU
          </Link>
          <Link to="/" className="text-xs text-slate-300 hover:text-white transition-colors flex items-center gap-1.5 font-medium">
            <span>Back to Public Overview</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 flex items-center justify-center px-4 py-12 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="max-w-3xl w-full glass-panel rounded-2xl p-6 sm:p-10 border border-slate-700/60 shadow-2xl space-y-6"
        >
          {/* Top Banner */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-6">
            <div>
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-mono mb-2">
                <ShieldCheck className="w-3.5 h-3.5" />
                Zero-Trust Authentication Gateway
              </div>
              <h1 className="font-display text-2xl font-bold text-white tracking-tight">
                NIYAMSETU Enterprise Access Gateway
              </h1>
              <p className="text-xs text-slate-400 mt-1">
                Role-Based Access Control (11 Roles) · scrypt Password Hashing · In-Memory Token Lifecycle
              </p>
            </div>
          </div>

          {/* Active Session Alert */}
          {isAuthenticated && user && (
            <div className="bg-emerald-950/40 border border-emerald-500/30 rounded-xl p-4 text-xs text-emerald-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                Active Session: <span className="font-semibold text-white">{user.email}</span> (<span className="font-mono text-emerald-400">{user.role}</span>)
              </div>
              <button
                type="button"
                onClick={() => routeAfterAuth(user.role)}
                className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-lg text-xs transition-colors flex items-center gap-1.5"
              >
                <span>Continue to Workspace</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Tab Navigation */}
          <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-2">
            <button
              type="button"
              onClick={() => { setTab('quick_actors'); setErrorMsg(null); }}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-all flex items-center gap-2 ${
                tab === 'quick_actors'
                  ? 'bg-amber-500/20 border border-amber-500/40 text-amber-300'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
              }`}
            >
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              1-Click Demo Roles
            </button>
            <button
              type="button"
              onClick={() => { setTab('login'); setErrorMsg(null); }}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-all flex items-center gap-2 ${
                tab === 'login'
                  ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-300'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
              }`}
            >
              <Lock className="w-3.5 h-3.5 text-emerald-400" />
              Direct Sign In
            </button>
            <button
              type="button"
              onClick={() => { setTab('register'); setErrorMsg(null); }}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-all flex items-center gap-2 ${
                tab === 'register'
                  ? 'bg-blue-500/20 border border-blue-500/40 text-blue-300'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5 text-blue-400" />
              Self Register
            </button>
            {!bootstrap?.adminClaimed && (
              <button
                type="button"
                onClick={() => { setTab('bootstrap'); setErrorMsg(null); }}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-all flex items-center gap-2 ${
                  tab === 'bootstrap'
                    ? 'bg-purple-500/20 border border-purple-500/40 text-purple-300'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5 text-purple-400" />
                First-Run Admin Setup
              </button>
            )}
          </div>

          {/* Error Alert */}
          {errorMsg && (
            <div className="bg-rose-950/60 border border-rose-500/40 text-rose-200 rounded-xl p-3.5 text-xs">
              {errorMsg}
            </div>
          )}

          {/* TAB 1: QUICK 1-CLICK DEMO ACTORS */}
          {tab === 'quick_actors' && (
            <div className="space-y-4">
              <p className="text-xs text-slate-300">
                Select any of the 11 pre-seeded ecosystem role actors below to sign in instantly with pre-verified RBAC/ABAC permissions:
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {PRESEEDED_ACTORS.map((actor) => (
                  <button
                    key={actor.role}
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setLoginEmail(actor.email);
                      setLoginPassword(actor.pass);
                      handleLogin(undefined, actor.email, actor.pass);
                    }}
                    className={`p-3.5 rounded-xl border text-left transition-all hover:scale-[1.02] flex flex-col justify-between gap-2.5 ${actor.color} hover:border-white/40`}
                  >
                    <div>
                      <div className="text-xs font-bold text-white">{actor.label}</div>
                      <div className="text-[11px] opacity-80 mt-0.5 truncate">{actor.email}</div>
                    </div>
                    <div className="flex items-center justify-between text-[10px] pt-2 border-t border-white/10">
                      <span className="font-mono">{actor.badge}</span>
                      <span className="font-semibold underline">Sign In →</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* TAB 2: DIRECT LOGIN */}
          {tab === 'login' && (
            <div className="space-y-5">
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Email Address</label>
                  <input
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="user@niyamsetu.gov.in"
                    className="w-full px-3.5 py-2.5 bg-slate-900/80 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Password</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="w-full px-3.5 py-2.5 bg-slate-900/80 border border-slate-700 rounded-xl text-xs text-white font-mono placeholder-slate-500 focus:outline-none focus:border-emerald-500 pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-xl text-xs transition-colors flex items-center justify-center gap-2 shadow-lg disabled:opacity-50"
                >
                  <Lock className="w-4 h-4" />
                  {busy ? 'Authenticating & Rotating Tokens...' : 'Sign In'}
                </button>
              </form>

              <div className="border-t border-slate-800 pt-4">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleGoogleSignIn}
                  className="w-full py-2.5 bg-slate-800/80 hover:bg-slate-800 border border-slate-700 rounded-xl text-xs font-semibold text-slate-200 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <span>Continue with Verified Google Identity (Firebase Auth)</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: SELF REGISTER */}
          {tab === 'register' && (
            <form onSubmit={handleRegister} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="Ramesh Verma"
                  className="w-full px-3.5 py-2 bg-slate-900/80 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Work / Identity Email</label>
                <input
                  type="email"
                  required
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="r.verma@konkan.in"
                  className="w-full px-3.5 py-2 bg-slate-900/80 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Requested Role</label>
                  <select
                    value={regRole}
                    onChange={(e) => setRegRole(e.target.value as UserRole)}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                  >
                    {selfRegRoles.map((r) => (
                      <option key={r.role} value={r.role}>{r.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Organization Tenant</label>
                  <select
                    value={regOrgId}
                    onChange={(e) => setRegOrgId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                  >
                    {ORG_OPTIONS.map((o) => (
                      <option key={o.id} value={o.id}>{o.label}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    className="w-full px-3.5 py-2 bg-slate-900/80 border border-slate-700 rounded-xl text-xs text-white font-mono focus:outline-none focus:border-emerald-500 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5 text-[11px] text-slate-400 bg-slate-900/40 p-3 rounded-xl border border-slate-800">
                {checklist.map((c) => (
                  <div key={c.label} className="flex items-center gap-1.5">
                    <CheckCircle2 className={`w-3.5 h-3.5 ${c.ok ? 'text-emerald-400' : 'text-slate-600'}`} />
                    <span className={c.ok ? 'text-slate-200' : ''}>{c.label}</span>
                  </div>
                ))}
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-xl text-xs transition-colors flex items-center justify-center gap-2 shadow-lg disabled:opacity-50"
              >
                <UserPlus className="w-4 h-4" />
                {busy ? 'Registering Account...' : 'Create Account & Sign In'}
              </button>
            </form>
          )}

          {/* TAB 4: BOOTSTRAP ADMIN */}
          {tab === 'bootstrap' && !bootstrap?.adminClaimed && (
            <form onSubmit={handleBootstrapAdmin} className="space-y-4">
              <div className="bg-amber-950/40 border border-amber-500/30 rounded-xl p-3.5 text-xs text-amber-200">
                No Platform Super Admin has been claimed yet on this server instance. Create the initial administrator account below; this one-time route locks immediately after setup.
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Administrator Name</label>
                <input
                  type="text"
                  required
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                  placeholder="Governance Lead"
                  className="w-full px-3.5 py-2 bg-slate-900/80 border border-slate-700 rounded-xl text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Administrator Email</label>
                <input
                  type="email"
                  required
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="admin@niyamsetu.gov.in"
                  className="w-full px-3.5 py-2 bg-slate-900/80 border border-slate-700 rounded-xl text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Strong Password</label>
                <input
                  type="password"
                  required
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  className="w-full px-3.5 py-2 bg-slate-900/80 border border-slate-700 rounded-xl text-xs text-white font-mono"
                />
              </div>
              {bootstrap?.requiresEnvPasscode && (
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Server Bootstrap Passcode</label>
                  <input
                    type="password"
                    required
                    value={adminPasscode}
                    onChange={(e) => setAdminPasscode(e.target.value)}
                    className="w-full px-3.5 py-2 bg-slate-900/80 border border-slate-700 rounded-xl text-xs text-white font-mono"
                  />
                </div>
              )}
              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 bg-purple-600 hover:bg-purple-500 text-white font-semibold rounded-xl text-xs transition-colors flex items-center justify-center gap-2 shadow-lg disabled:opacity-50"
              >
                <KeyRound className="w-4 h-4" />
                {busy ? 'Creating Administrator...' : 'Claim Platform Super Admin & Enter'}
              </button>
            </form>
          )}
        </motion.div>
      </main>
    </div>
  );
};
