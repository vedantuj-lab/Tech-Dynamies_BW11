import React, { useEffect, useState } from 'react';
import {
  authClient,
  type AuthSession,
  type AuthUser,
  type RolePolicyView,
} from '../api/authClient.ts';
import { useAuth } from '../auth/AuthContext.tsx';
import type { UserRole } from '../shared/types.ts';

export const AccessControlPage: React.FC = () => {
  const { user, session, policy, accessToken, refreshSessionNow, signOutSession } = useAuth();
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [sessions, setSessions] = useState<AuthSession[]>([]);
  const [policies, setPolicies] = useState<RolePolicyView[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  // Admin user provisioning state
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('auditor');
  const [newOrgId, setNewOrgId] = useState('org-owner-01');
  const [newProjects, setNewProjects] = useState('PROJ-MUM-01,PROJ-DEL-02');

  // ABAC evaluator state
  const [checkPerm, setCheckPerm] = useState('data_request:evaluate');
  const [checkTargetOrg, setCheckTargetOrg] = useState('org-pc-01');
  const [checkTargetProj, setCheckTargetProj] = useState('PROJ-MUM-01');
  const [checkOp, setCheckOp] = useState<'read' | 'write' | 'export'>('write');
  const [checkResult, setCheckResult] = useState<{ allowed: boolean; layer?: string; reason: string } | null>(null);

  const loadGovernanceData = async () => {
    if (!accessToken) return;
    try {
      const [uRes, sRes, pRes] = await Promise.all([
        authClient.listUsers(accessToken),
        authClient.listSessions(accessToken),
        authClient.listPolicies(accessToken),
      ]);
      setUsers(uRes.users);
      setSessions(sRes.sessions);
      setPolicies(pRes.policies);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Failed to load access control data.');
    }
  };

  useEffect(() => {
    loadGovernanceData();
  }, [accessToken]);

  const handleProvision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;
    setErrMsg(null);
    setStatusMsg(null);
    try {
      const res = await authClient.provisionUser(accessToken, {
        email: newEmail,
        displayName: newName,
        password: newPassword,
        role: newRole,
        orgId: newOrgId,
        assignedProjectIds: newProjects.split(',').map((s) => s.trim()).filter(Boolean),
      });
      setStatusMsg(`Provisioned ${res.user.email} (${res.user.role} in ${res.user.orgId}).`);
      setNewEmail('');
      setNewName('');
      setNewPassword('');
      await loadGovernanceData();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Provisioning denied.');
    }
  };

  const handleToggleStatus = async (target: AuthUser, nextStatus: 'active' | 'suspended' | 'deactivated') => {
    if (!accessToken) return;
    setErrMsg(null);
    try {
      await authClient.updateUserStatus(accessToken, target.id, nextStatus);
      setStatusMsg(`Updated ${target.email} status to ${nextStatus}.`);
      await loadGovernanceData();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    if (!accessToken) return;
    setErrMsg(null);
    try {
      await authClient.revokeSession(accessToken, sessionId);
      setStatusMsg(`Revoked session ${sessionId}.`);
      await loadGovernanceData();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Failed to revoke session.');
    }
  };

  const handleAuthorizeCheck = async () => {
    if (!accessToken) return;
    setCheckResult(null);
    try {
      const res = await authClient.authorizeCheck(accessToken, {
        permission: checkPerm,
        targetOrgId: checkTargetOrg,
        targetProjectId: checkTargetProj,
        requestedOperation: checkOp,
      });
      setCheckResult(res);
    } catch (err) {
      setCheckResult({
        allowed: false,
        layer: 'RBAC/ABAC',
        reason: err instanceof Error ? err.message : 'Denied',
      });
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-wider text-emerald-400 font-bold">
            Authentication, Session Lifecycle & Zero-Trust Policy
          </p>
          <h1 className="font-display text-2xl font-bold text-white mt-1">
            Identity, 11-Role RBAC & ABAC Access Governance
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => refreshSessionNow().then(() => loadGovernanceData())}
            className="px-3.5 py-2 border border-slate-700 bg-slate-900 rounded-xl text-xs font-semibold text-slate-200 hover:bg-slate-800 transition-colors"
          >
            Rotate Refresh Token
          </button>
          <button
            type="button"
            onClick={() => signOutSession()}
            className="px-3.5 py-2 bg-rose-950/60 border border-rose-500/40 text-rose-200 rounded-xl text-xs font-semibold hover:bg-rose-900 transition-colors"
          >
            Revoke Session & Logout
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="p-3.5 bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 rounded-xl text-xs">
          {statusMsg}
        </div>
      )}
      {errMsg && (
        <div className="p-3.5 bg-rose-950/60 border border-rose-500/40 text-rose-200 rounded-xl text-xs">
          {errMsg}
        </div>
      )}

      {/* Active Session Card */}
      <section className="grid md:grid-cols-3 gap-4">
        <div className="glass-card rounded-2xl p-5 border border-slate-800 space-y-2 text-xs">
          <div className="font-mono text-[10px] uppercase font-bold text-emerald-400">AUTHENTICATED ACTOR</div>
          <div className="font-bold text-sm text-white">{user?.displayName}</div>
          <div className="font-mono text-emerald-300">{user?.email}</div>
          <div className="text-slate-300">Role: <span className="font-mono font-bold text-white">{user?.role}</span></div>
          <div className="text-slate-300">Tenant Org: <span className="font-mono text-sky-400">{user?.orgId}</span></div>
        </div>
        <div className="glass-card rounded-2xl p-5 border border-slate-800 space-y-2 text-xs">
          <div className="font-mono text-[10px] uppercase font-bold text-sky-400">SESSION LIFECYCLE</div>
          <div className="text-slate-300">Session ID: <span className="font-mono text-white">{session?.id}</span></div>
          <div className="text-slate-300">Status: <span className="font-mono text-emerald-400 font-bold">{session?.status}</span></div>
          <div className="text-slate-300">Access Expires: <span className="font-mono text-slate-400">{session?.accessExpiresAt}</span></div>
          <div className="text-slate-300">Projects: <span className="font-mono text-purple-400">{user?.assignedProjectIds.join(', ')}</span></div>
        </div>
        <div className="glass-card rounded-2xl p-5 border border-slate-800 space-y-2 text-xs">
          <div className="font-mono text-[10px] uppercase font-bold text-amber-400">ACTIVE POLICY SCOPE</div>
          <div className="text-slate-300">Scope Level: <span className="font-mono text-white">{policy?.scope}</span></div>
          <div className="text-slate-300">Portals: <span className="font-mono text-amber-300">{policy?.allowedPortals.join(', ')}</span></div>
          <div className="text-slate-300">Permissions: <span className="font-mono text-emerald-400 font-bold">{policy?.permissions.length ?? 0} granted</span></div>
        </div>
      </section>

      {/* Interactive ABAC & Tenant/Project Check */}
      <section className="glass-panel rounded-2xl border border-slate-800 p-6 space-y-4">
        <h2 className="font-display text-base font-bold text-white">Live RBAC + ABAC + Tenant/Project Policy Tester</h2>
        <div className="grid sm:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-slate-300 mb-1">Permission</label>
            <input
              value={checkPerm}
              onChange={(e) => setCheckPerm(e.target.value)}
              className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl font-mono text-white focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-300 mb-1">Target Org ID</label>
            <input
              value={checkTargetOrg}
              onChange={(e) => setCheckTargetOrg(e.target.value)}
              className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl font-mono text-white focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-300 mb-1">Target Project ID</label>
            <input
              value={checkTargetProj}
              onChange={(e) => setCheckTargetProj(e.target.value)}
              className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl font-mono text-white focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-300 mb-1">Operation</label>
            <select
              value={checkOp}
              onChange={(e) => setCheckOp(e.target.value as 'read' | 'write' | 'export')}
              className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-white focus:outline-none focus:border-emerald-500"
            >
              <option value="read">read</option>
              <option value="write">write</option>
              <option value="export">export (bulk)</option>
            </select>
          </div>
        </div>
        <button
          type="button"
          onClick={handleAuthorizeCheck}
          className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-bold rounded-xl text-xs transition-colors shadow-lg"
        >
          Evaluate Access Policy
        </button>
        {checkResult && (
          <div className={`p-4 rounded-xl text-xs border ${checkResult.allowed ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200' : 'bg-rose-950/60 border-rose-500/40 text-rose-200'}`}>
            <span className="font-mono font-bold">{checkResult.allowed ? 'ALLOW' : 'DENY'}</span> ({checkResult.layer}): {checkResult.reason}
          </div>
        )}
      </section>

      {/* Account Provisioning & Status Management */}
      <section className="grid lg:grid-cols-3 gap-6">
        <form onSubmit={handleProvision} className="glass-panel rounded-2xl border border-slate-800 p-6 space-y-3 text-xs">
          <h2 className="font-display text-base font-bold text-white">Provision User Account</h2>
          <p className="text-slate-400 leading-relaxed">
            Enforces organization isolation and prevents non-super-admin privilege escalation.
          </p>
          <input
            required
            placeholder="Full Name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-white focus:outline-none focus:border-emerald-500"
          />
          <input
            required
            type="email"
            placeholder="Email"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-white focus:outline-none focus:border-emerald-500"
          />
          <input
            required
            type="password"
            placeholder="Strong Password (12+ chars)"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl font-mono text-white focus:outline-none focus:border-emerald-500"
          />
          <select
            value={newRole}
            onChange={(e) => setNewRole(e.target.value as UserRole)}
            className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-white focus:outline-none focus:border-emerald-500"
          >
            {policies.map((p) => (
              <option key={p.role} value={p.role}>{p.label}</option>
            ))}
          </select>
          <input
            required
            placeholder="Org ID (e.g. org-sub-01)"
            value={newOrgId}
            onChange={(e) => setNewOrgId(e.target.value)}
            className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl font-mono text-white focus:outline-none focus:border-emerald-500"
          />
          <input
            required
            placeholder="Project IDs (comma-separated)"
            value={newProjects}
            onChange={(e) => setNewProjects(e.target.value)}
            className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl font-mono text-white focus:outline-none focus:border-emerald-500"
          />
          <button
            type="submit"
            className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-bold rounded-xl shadow-lg transition-colors"
          >
            Provision User
          </button>
        </form>

        <div className="lg:col-span-2 glass-panel rounded-2xl border border-slate-800 p-6 space-y-4 overflow-x-auto">
          <h2 className="font-display text-base font-bold text-white">Tenant-Scoped Accounts & Status Control</h2>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2.5 pr-3 font-semibold">User</th>
                <th className="py-2.5 pr-3 font-semibold">Role & Org</th>
                <th className="py-2.5 pr-3 font-semibold">Status</th>
                <th className="py-2.5 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-slate-900/50">
                  <td className="py-2.5 pr-3">
                    <div className="font-bold text-white">{u.displayName}</div>
                    <div className="font-mono text-[11px] text-emerald-400">{u.email}</div>
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-[11px]">
                    <div className="text-slate-200">{u.role}</div>
                    <div className="text-slate-400">{u.orgId}</div>
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-amber-400 font-bold">{u.status}</td>
                  <td className="py-2.5 flex flex-wrap gap-1.5">
                    {u.status !== 'suspended' ? (
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(u, 'suspended')}
                        className="px-2.5 py-1 border border-rose-500/40 text-rose-300 rounded-lg text-[11px] font-semibold hover:bg-rose-950/40"
                      >
                        Suspend
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(u, 'active')}
                        className="px-2.5 py-1 border border-emerald-500/40 text-emerald-400 rounded-lg text-[11px] font-semibold hover:bg-emerald-950/40"
                      >
                        Reactivate
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <h3 className="font-display text-sm font-bold text-white pt-4 border-t border-slate-800">Tracked Sessions</h3>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2.5 pr-3 font-semibold">Session ID</th>
                <th className="py-2.5 pr-3 font-semibold">Role / Org</th>
                <th className="py-2.5 pr-3 font-semibold">Status</th>
                <th className="py-2.5 font-semibold">Revoke</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {sessions.map((s) => (
                <tr key={s.id} className="hover:bg-slate-900/50">
                  <td className="py-2.5 pr-3 font-mono text-[11px] text-sky-400">{s.id}</td>
                  <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-300">{s.role} · {s.orgId}</td>
                  <td className="py-2.5 pr-3 font-mono text-[11px] text-emerald-400 font-bold">{s.status}</td>
                  <td className="py-2.5">
                    {s.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => handleRevokeSession(s.id)}
                        className="px-2.5 py-1 border border-slate-700 rounded-lg text-[11px] text-slate-300 hover:bg-slate-800"
                      >
                        Revoke
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Complete 11-Role RBAC + ABAC Matrix */}
      <section className="glass-panel rounded-2xl border border-slate-800 p-6 space-y-3 overflow-x-auto">
        <h2 className="font-display text-base font-bold text-white">11-Role RBAC & ABAC Permission Policy Matrix</h2>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-800 text-slate-400">
              <th className="py-3 pr-3 font-semibold">Role</th>
              <th className="py-3 pr-3 font-semibold">Scope</th>
              <th className="py-3 pr-3 font-semibold">Permitted Portals</th>
              <th className="py-3 pr-3 font-semibold">Granted Permissions</th>
              <th className="py-3 font-semibold">ABAC Guardrails</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {policies.map((p) => (
              <tr key={p.role} className="hover:bg-slate-900/50 align-top">
                <td className="py-3 pr-3 font-bold text-white whitespace-nowrap">
                  <div>{p.label}</div>
                  <div className="font-mono text-[11px] text-emerald-400">{p.role}</div>
                </td>
                <td className="py-3 pr-3 font-mono text-[11px] text-sky-300">{p.scope}</td>
                <td className="py-3 pr-3 font-mono text-[11px] text-amber-300">{p.allowedPortals.join(', ')}</td>
                <td className="py-3 pr-3 font-mono text-[11px] text-slate-300">{p.permissions.join(', ')}</td>
                <td className="py-3 text-[11px] text-slate-400 leading-relaxed">{p.abacRules.join(' · ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
};
