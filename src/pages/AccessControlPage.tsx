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
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DED9CE] pb-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-wider text-[#143D2B]">
            Authentication, Session Lifecycle & Zero-Trust Policy
          </p>
          <h1 className="font-display text-2xl font-semibold">
            Identity, 11-Role RBAC & ABAC Access Governance
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => refreshSessionNow().then(() => loadGovernanceData())}
            className="px-3 py-1.5 border border-[#DED9CE] bg-white rounded text-xs font-medium hover:bg-[#FAF8F4]"
          >
            Rotate Refresh Token
          </button>
          <button
            type="button"
            onClick={() => signOutSession()}
            className="px-3 py-1.5 bg-[#991B1B] text-white rounded text-xs font-medium hover:bg-[#7F1D1D]"
          >
            Revoke Session & Logout
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] rounded p-3 text-xs">
          {statusMsg}
        </div>
      )}
      {errMsg && (
        <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded p-3 text-xs">
          {errMsg}
        </div>
      )}

      {/* Active Session Card */}
      <section className="grid md:grid-cols-3 gap-4">
        <div className="bg-white border border-[#DED9CE] rounded-lg p-4 space-y-1.5 text-xs">
          <div className="font-mono text-[11px] text-[#5C635D]">AUTHENTICATED ACTOR</div>
          <div className="font-semibold text-sm">{user?.displayName}</div>
          <div className="font-mono text-[#143D2B]">{user?.email}</div>
          <div>Role: <span className="font-mono font-semibold">{user?.role}</span></div>
          <div>Tenant Org: <span className="font-mono">{user?.orgId}</span></div>
        </div>
        <div className="bg-white border border-[#DED9CE] rounded-lg p-4 space-y-1.5 text-xs">
          <div className="font-mono text-[11px] text-[#5C635D]">SESSION LIFECYCLE</div>
          <div>Session ID: <span className="font-mono">{session?.id}</span></div>
          <div>Status: <span className="font-mono text-[#143D2B] font-semibold">{session?.status}</span></div>
          <div>Access Expires: <span className="font-mono">{session?.accessExpiresAt}</span></div>
          <div>Projects: <span className="font-mono">{user?.assignedProjectIds.join(', ')}</span></div>
        </div>
        <div className="bg-white border border-[#DED9CE] rounded-lg p-4 space-y-1.5 text-xs">
          <div className="font-mono text-[11px] text-[#5C635D]">ACTIVE POLICY SCOPE</div>
          <div>Scope Level: <span className="font-mono">{policy?.scope}</span></div>
          <div>Portals: <span className="font-mono">{policy?.allowedPortals.join(', ')}</span></div>
          <div>Permissions: <span className="font-mono">{policy?.permissions.length ?? 0} granted</span></div>
        </div>
      </section>

      {/* Interactive ABAC & Tenant/Project Check */}
      <section className="bg-white border border-[#DED9CE] rounded-lg p-5 space-y-4">
        <h2 className="font-display text-base font-semibold">Live RBAC + ABAC + Tenant/Project Policy Tester</h2>
        <div className="grid sm:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block font-medium mb-1">Permission</label>
            <input
              value={checkPerm}
              onChange={(e) => setCheckPerm(e.target.value)}
              className="w-full px-2.5 py-1.5 border border-[#DED9CE] rounded font-mono"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Target Org ID</label>
            <input
              value={checkTargetOrg}
              onChange={(e) => setCheckTargetOrg(e.target.value)}
              className="w-full px-2.5 py-1.5 border border-[#DED9CE] rounded font-mono"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Target Project ID</label>
            <input
              value={checkTargetProj}
              onChange={(e) => setCheckTargetProj(e.target.value)}
              className="w-full px-2.5 py-1.5 border border-[#DED9CE] rounded font-mono"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Operation</label>
            <select
              value={checkOp}
              onChange={(e) => setCheckOp(e.target.value as 'read' | 'write' | 'export')}
              className="w-full px-2.5 py-1.5 border border-[#DED9CE] rounded bg-white"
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
          className="px-4 py-2 bg-[#143D2B] text-white rounded text-xs font-medium"
        >
          Evaluate Access Policy
        </button>
        {checkResult && (
          <div className={`p-3 rounded text-xs border ${checkResult.allowed ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]' : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'}`}>
            <span className="font-mono font-semibold">{checkResult.allowed ? 'ALLOW' : 'DENY'}</span> ({checkResult.layer}): {checkResult.reason}
          </div>
        )}
      </section>

      {/* Account Provisioning & Status Management */}
      <section className="grid lg:grid-cols-3 gap-6">
        <form onSubmit={handleProvision} className="bg-white border border-[#DED9CE] rounded-lg p-5 space-y-3 text-xs">
          <h2 className="font-display text-base font-semibold">Provision User Account</h2>
          <p className="text-[#5C635D]">
            Enforces organization isolation and prevents non-super-admin privilege escalation.
          </p>
          <input
            required
            placeholder="Full Name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="w-full px-2.5 py-1.5 border border-[#DED9CE] rounded"
          />
          <input
            required
            type="email"
            placeholder="Email"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            className="w-full px-2.5 py-1.5 border border-[#DED9CE] rounded"
          />
          <input
            required
            type="password"
            placeholder="Strong Password (12+ chars)"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full px-2.5 py-1.5 border border-[#DED9CE] rounded font-mono"
          />
          <select
            value={newRole}
            onChange={(e) => setNewRole(e.target.value as UserRole)}
            className="w-full px-2.5 py-1.5 border border-[#DED9CE] rounded bg-white"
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
            className="w-full px-2.5 py-1.5 border border-[#DED9CE] rounded font-mono"
          />
          <input
            required
            placeholder="Project IDs (comma-separated)"
            value={newProjects}
            onChange={(e) => setNewProjects(e.target.value)}
            className="w-full px-2.5 py-1.5 border border-[#DED9CE] rounded font-mono"
          />
          <button
            type="submit"
            className="w-full py-2 bg-[#143D2B] text-white rounded font-medium"
          >
            Provision User
          </button>
        </form>

        <div className="lg:col-span-2 bg-white border border-[#DED9CE] rounded-lg p-5 space-y-3 overflow-x-auto">
          <h2 className="font-display text-base font-semibold">Tenant-Scoped Accounts & Status Control</h2>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#DED9CE] text-[#5C635D]">
                <th className="py-2 pr-3">User</th>
                <th className="py-2 pr-3">Role & Org</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-b border-[#ECE8DF]">
                  <td className="py-2 pr-3">
                    <div className="font-medium">{u.displayName}</div>
                    <div className="font-mono text-[11px] text-[#5C635D]">{u.email}</div>
                  </td>
                  <td className="py-2 pr-3 font-mono text-[11px]">
                    <div>{u.role}</div>
                    <div className="text-[#5C635D]">{u.orgId}</div>
                  </td>
                  <td className="py-2 pr-3 font-mono">{u.status}</td>
                  <td className="py-2 flex flex-wrap gap-1.5">
                    {u.status !== 'suspended' ? (
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(u, 'suspended')}
                        className="px-2 py-1 border border-[#FECACA] text-[#991B1B] rounded text-[11px]"
                      >
                        Suspend
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(u, 'active')}
                        className="px-2 py-1 border border-[#A7F3D0] text-[#065F46] rounded text-[11px]"
                      >
                        Reactivate
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <h3 className="font-display text-sm font-semibold pt-4">Tracked Sessions</h3>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#DED9CE] text-[#5C635D]">
                <th className="py-2 pr-3">Session ID</th>
                <th className="py-2 pr-3">Role / Org</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2">Revoke</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.id} className="border-b border-[#ECE8DF]">
                  <td className="py-2 pr-3 font-mono text-[11px]">{s.id}</td>
                  <td className="py-2 pr-3 font-mono text-[11px]">{s.role} · {s.orgId}</td>
                  <td className="py-2 pr-3 font-mono text-[11px]">{s.status}</td>
                  <td className="py-2">
                    {s.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => handleRevokeSession(s.id)}
                        className="px-2 py-1 border border-[#DED9CE] rounded text-[11px] hover:bg-[#FAF8F4]"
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
      <section className="bg-white border border-[#DED9CE] rounded-lg p-5 space-y-3 overflow-x-auto">
        <h2 className="font-display text-base font-semibold">11-Role RBAC & ABAC Permission Policy Matrix</h2>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-[#DED9CE] text-[#5C635D]">
              <th className="py-2 pr-3">Role</th>
              <th className="py-2 pr-3">Scope</th>
              <th className="py-2 pr-3">Permitted Portals</th>
              <th className="py-2 pr-3">Granted Permissions</th>
              <th className="py-2">ABAC Guardrails</th>
            </tr>
          </thead>
          <tbody>
            {policies.map((p) => (
              <tr key={p.role} className="border-b border-[#ECE8DF] align-top">
                <td className="py-2.5 pr-3 font-medium whitespace-nowrap">
                  <div>{p.label}</div>
                  <div className="font-mono text-[11px] text-[#5C635D]">{p.role}</div>
                </td>
                <td className="py-2.5 pr-3 font-mono text-[11px]">{p.scope}</td>
                <td className="py-2.5 pr-3 font-mono text-[11px]">{p.allowedPortals.join(', ')}</td>
                <td className="py-2.5 pr-3 font-mono text-[11px]">{p.permissions.join(', ')}</td>
                <td className="py-2.5 text-[11px] text-[#5C635D]">{p.abacRules.join(' · ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
};
