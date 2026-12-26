import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle2, KeyRound, Lock, ShieldCheck, UserPlus } from 'lucide-react';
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
  const [tab, setTab] = useState<'login' | 'register' | 'bootstrap'>('login');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Login fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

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

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await authClient.login({ email: loginEmail, password: loginPassword });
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
    <div className="min-h-screen bg-[#F5F3EE] text-[#171A18] flex flex-col">
      <header className="bg-[#171A18] text-[#F5F3EE] border-b border-[#2E342F]">
        <div className="max-w-[1200px] mx-auto px-6 h-14 flex items-center justify-between">
          <Link to="/" className="font-display text-base font-bold tracking-tight">
            NIYAMSETU
          </Link>
          <Link to="/" className="text-xs text-[#C6CCC7] hover:text-white">
            Back to Public Overview
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-10">
        <div className="max-w-xl w-full bg-white border border-[#DED9CE] rounded-lg p-6 sm:p-8 space-y-6">
          <div className="flex items-start justify-between gap-4 border-b border-[#ECE8DF] pb-4">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#143D2B]">
                Zero-Trust Access Gateway
              </p>
              <h1 className="font-display text-xl font-semibold mt-1">
                NIYAMSETU Identity & Session Sign-In
              </h1>
              <p className="text-xs text-[#5C635D] mt-1">
                Tokens remain strictly in memory. Passwords are validated and hashed server-side using scrypt.
              </p>
            </div>
            <ShieldCheck className="w-7 h-7 text-[#143D2B] shrink-0" />
          </div>

          {isAuthenticated && user && (
            <div className="bg-[#ECFDF5] border border-[#A7F3D0] rounded p-3 text-xs text-[#065F46] flex items-center justify-between gap-3">
              <div>
                Signed in as <span className="font-semibold">{user.email}</span> ({user.role})
              </div>
              <button
                type="button"
                onClick={() => routeAfterAuth(user.role)}
                className="px-3 py-1 bg-[#143D2B] text-white rounded text-xs font-medium"
              >
                Continue to Portal
              </button>
            </div>
          )}

          <div className="flex border-b border-[#DED9CE] text-xs font-medium">
            {!bootstrap?.adminClaimed && (
              <button
                type="button"
                onClick={() => { setTab('bootstrap'); setErrorMsg(null); }}
                className={`px-3 py-2 border-b-2 transition-colors ${
                  tab === 'bootstrap'
                    ? 'border-[#143D2B] text-[#143D2B]'
                    : 'border-transparent text-[#5C635D]'
                }`}
              >
                First-Run Admin Setup
              </button>
            )}
            <button
              type="button"
              onClick={() => { setTab('login'); setErrorMsg(null); }}
              className={`px-3 py-2 border-b-2 transition-colors ${
                tab === 'login'
                  ? 'border-[#143D2B] text-[#143D2B]'
                  : 'border-transparent text-[#5C635D]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => { setTab('register'); setErrorMsg(null); }}
              className={`px-3 py-2 border-b-2 transition-colors ${
                tab === 'register'
                  ? 'border-[#143D2B] text-[#143D2B]'
                  : 'border-transparent text-[#5C635D]'
              }`}
            >
              Register User
            </button>
          </div>

          {errorMsg && (
            <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded p-3 text-xs">
              {errorMsg}
            </div>
          )}

          {tab === 'bootstrap' && !bootstrap?.adminClaimed && (
            <form onSubmit={handleBootstrapAdmin} className="space-y-4">
              <div className="bg-[#FAF6ED] border border-[#E5D5B5] rounded p-3 text-xs text-[#6B4E1B]">
                No Platform Super Admin has been claimed yet on this server instance. Create the initial administrator account below; this one-time route locks immediately after setup.
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Administrator Name</label>
                <input
                  type="text"
                  required
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                  placeholder="Governance Lead"
                  className="w-full px-3 py-2 border border-[#DED9CE] rounded text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Administrator Email</label>
                <input
                  type="email"
                  required
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="admin@org.example"
                  className="w-full px-3 py-2 border border-[#DED9CE] rounded text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Strong Password</label>
                <input
                  type="password"
                  required
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  className="w-full px-3 py-2 border border-[#DED9CE] rounded text-xs font-mono"
                />
              </div>
              {bootstrap?.requiresEnvPasscode && (
                <div>
                  <label className="block text-xs font-medium mb-1">Server Bootstrap Passcode</label>
                  <input
                    type="password"
                    required
                    value={adminPasscode}
                    onChange={(e) => setAdminPasscode(e.target.value)}
                    className="w-full px-3 py-2 border border-[#DED9CE] rounded text-xs font-mono"
                  />
                </div>
              )}
              <div className="grid grid-cols-2 gap-1.5 text-[11px] text-[#5C635D]">
                {checklist.map((c) => (
                  <div key={c.label} className="flex items-center gap-1.5">
                    <CheckCircle2 className={`w-3.5 h-3.5 ${c.ok ? 'text-[#143D2B]' : 'text-[#C6CCC7]'}`} />
                    <span className={c.ok ? 'text-[#171A18]' : ''}>{c.label}</span>
                  </div>
                ))}
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 bg-[#143D2B] text-[#F5F3EE] rounded text-xs font-medium flex items-center justify-center gap-2 hover:bg-[#1B4E37] disabled:opacity-50"
              >
                <KeyRound className="w-4 h-4" />
                {busy ? 'Creating Administrator...' : 'Claim Platform Super Admin & Enter'}
              </button>
            </form>
          )}

          {tab === 'login' && (
            <div className="space-y-4">
              <form onSubmit={handleLogin} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Email Address</label>
                  <input
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    className="w-full px-3 py-2 border border-[#DED9CE] rounded text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Password</label>
                  <input
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    className="w-full px-3 py-2 border border-[#DED9CE] rounded text-xs font-mono"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 bg-[#143D2B] text-[#F5F3EE] rounded text-xs font-medium flex items-center justify-center gap-2 hover:bg-[#1B4E37] disabled:opacity-50"
                >
                  <Lock className="w-4 h-4" />
                  {busy ? 'Verifying Credentials...' : 'Sign In'}
                </button>
              </form>

              <div className="border-t border-[#ECE8DF] pt-4">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleGoogleSignIn}
                  className="w-full py-2 border border-[#DED9CE] rounded text-xs font-medium hover:bg-[#FAF8F4] disabled:opacity-50"
                >
                  Continue with Verified Google Identity (Firebase Auth)
                </button>
              </div>
            </div>
          )}

          {tab === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  className="w-full px-3 py-2 border border-[#DED9CE] rounded text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Work / Identity Email</label>
                <input
                  type="email"
                  required
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  className="w-full px-3 py-2 border border-[#DED9CE] rounded text-xs"
                />
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Requested Role</label>
                  <select
                    value={regRole}
                    onChange={(e) => setRegRole(e.target.value as UserRole)}
                    className="w-full px-2.5 py-2 border border-[#DED9CE] rounded text-xs bg-white"
                  >
                    {selfRegRoles.map((r) => (
                      <option key={r.role} value={r.role}>{r.label}</option>
                    ))}
                  </select>
                  <p className="text-[11px] text-[#5C635D] mt-1">
                    Elevated governance roles require Platform Super Admin provisioning.
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Organization Tenant</label>
                  <select
                    value={regOrgId}
                    onChange={(e) => setRegOrgId(e.target.value)}
                    className="w-full px-2.5 py-2 border border-[#DED9CE] rounded text-xs bg-white"
                  >
                    {ORG_OPTIONS.map((o) => (
                      <option key={o.id} value={o.id}>{o.label}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Password</label>
                <input
                  type="password"
                  required
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  className="w-full px-3 py-2 border border-[#DED9CE] rounded text-xs font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[11px] text-[#5C635D]">
                {checklist.map((c) => (
                  <div key={c.label} className="flex items-center gap-1.5">
                    <CheckCircle2 className={`w-3.5 h-3.5 ${c.ok ? 'text-[#143D2B]' : 'text-[#C6CCC7]'}`} />
                    <span className={c.ok ? 'text-[#171A18]' : ''}>{c.label}</span>
                  </div>
                ))}
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 bg-[#143D2B] text-[#F5F3EE] rounded text-xs font-medium flex items-center justify-center gap-2 hover:bg-[#1B4E37] disabled:opacity-50"
              >
                <UserPlus className="w-4 h-4" />
                {busy ? 'Registering Account...' : 'Create Account & Sign In'}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
};
