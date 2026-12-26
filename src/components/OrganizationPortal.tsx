import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ActorHeaders, DemoOverviewResponse } from '../api/demoClient.ts';
import { demoApi } from '../api/demoClient.ts';
import type { ProdGrievance, ProdOrganization, ProdUserProfile } from '../lib/firestoreWorkspace.ts';
import type { TestScenarioResult } from '../shared/types.ts';
import { StatusTag } from './StatusTag.tsx';

export type OrgSection =
  | 'overview'
  | 'projects'
  | 'organizations'
  | 'workforce'
  | 'credentials'
  | 'issuers'
  | 'data_requests'
  | 'authorizations'
  | 'revocations'
  | 'evidence_vault'
  | 'retention'
  | 'security_intelligence'
  | 'regulatory'
  | 'reports'
  | 'audit_logs'
  | 'settings';

interface OrganizationPortalProps {
  data: DemoOverviewResponse;
  actor: ActorHeaders;
  onRefresh: () => void;
  prodState: {
    isAuthenticated: boolean;
    userProfile: ProdUserProfile | null;
    prodOrgs: ProdOrganization[];
    prodGrievances: ProdGrievance[];
    onSubmitProdGrievance: (summary: string) => Promise<void>;
    onGoogleSignIn: () => Promise<void>;
    onSignOut: () => Promise<void>;
  };
}

export const OrganizationPortal: React.FC<OrganizationPortalProps> = ({
  data,
  actor,
  onRefresh,
  prodState,
}) => {
  const [section, setSection] = useState<OrgSection>('overview');
  const [workerSearch, setWorkerSearch] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Data Request Gateway test state
  const [reqOrgId, setReqOrgId] = useState('org-sub-01');
  const [reqWorkerId, setReqWorkerId] = useState(data.workers[0]?.id ?? 'WRK-DEMO-0001');
  const [reqProjectId, setReqProjectId] = useState('proj-mum-01');
  const [reqClaims, setReqClaims] = useState('qualificationValid,category,aadhaarNumber,bankAccountNumber');
  const [reqPurpose, setReqPurpose] = useState('Safety gate qualification verification');
  const [reqCategory, setReqCategory] = useState<'safety_qualification' | 'site_induction' | 'identity_pii' | 'medical_fitness' | 'financial_bank'>('safety_qualification');
  const [reqOp, setReqOp] = useState<'verify' | 'view' | 'export'>('verify');

  const [vaultCheck, setVaultCheck] = useState<{ intact: boolean; reason: string } | null>(null);
  const [scenarios, setScenarios] = useState<TestScenarioResult[] | null>(null);
  const [prodGrievanceText, setProdGrievanceText] = useState('');

  const filteredWorkers = useMemo(() => {
    const q = workerSearch.trim().toLowerCase();
    if (!q) return data.workers.slice(0, 30);
    return data.workers
      .filter(
        (w) =>
          w.id.toLowerCase().includes(q) ||
          w.primaryTrade.toLowerCase().includes(q) ||
          w.homeState.toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [data.workers, workerSearch]);

  const credentialCategoryStats = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of data.credentials) {
      map.set(c.credentialSubject.category, (map.get(c.credentialSubject.category) ?? 0) + 1);
    }
    return Array.from(map.entries()).map(([category, count]) => ({
      category: category.split(' ').slice(0, 2).join(' '),
      count,
    }));
  }, [data.credentials]);

  const anomalyChartData = useMemo(
    () =>
      data.anomalySignals.map((a) => ({
        org: a.affectedOrgId,
        iForest: Math.round(a.isolationForestScore * 100),
        combined: Math.round(a.anomalyScore * 100),
      })),
    [data.anomalySignals]
  );

  const navItems: Array<{ id: OrgSection; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'projects', label: 'Projects' },
    { id: 'organizations', label: 'Organizations' },
    { id: 'workforce', label: 'Workforce' },
    { id: 'credentials', label: 'Credentials' },
    { id: 'issuers', label: 'Issuer Registry' },
    { id: 'data_requests', label: 'Data Requests' },
    { id: 'authorizations', label: 'Authorizations' },
    { id: 'revocations', label: 'Revocations' },
    { id: 'evidence_vault', label: 'Evidence Vault' },
    { id: 'retention', label: 'Retention' },
    { id: 'security_intelligence', label: 'Security Intelligence' },
    { id: 'regulatory', label: 'Regulatory Governance' },
    { id: 'reports', label: 'Reports & Scenarios' },
    { id: 'audit_logs', label: 'Audit Logs' },
    { id: 'settings', label: 'Workspace & Settings' },
  ];

  const handleOrgTrustChange = async (orgId: string, trustStatus: 'verified' | 'suspended') => {
    setBusy(true);
    setFeedback(null);
    try {
      await demoApi.updateOrgTrust(orgId, trustStatus, actor);
      setFeedback({ type: 'ok', text: `Organization ${orgId} trust status updated to ${trustStatus}.` });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Trust update denied.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitDataRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await demoApi.submitDataRequest(
        {
          requesterOrgId: reqOrgId,
          workerId: reqWorkerId,
          projectId: reqProjectId,
          requestedClaims: reqClaims.split(',').map((s) => s.trim()).filter(Boolean),
          dataCategory: reqCategory,
          purpose: reqPurpose,
          lawfulBasis: 'employment_safety_statutory',
          requestedOperations: [reqOp],
          retentionDays: 90,
        },
        actor
      );
      setFeedback({
        type: 'ok',
        text: `Data Request ${res.dataRequest.id} processed -> Decision: ${res.dataRequest.decision} (Approved: ${res.dataRequest.approvedClaims.join(', ') || 'None'}, Blocked: ${res.dataRequest.blockedClaims.join(', ') || 'None'})`,
      });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Data request evaluation failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleExitProject = async (workerId: string, projectId: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await demoApi.exitWorkerProject(workerId, projectId, actor);
      setFeedback({
        type: 'ok',
        text: `Worker ${workerId} exited ${projectId}. Revoked gate authorization; wallet credentials and other project assignments preserved. Retention Task ${res.deletionTask.id} created.`,
      });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Project exit failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDeletionTransition = async (taskId: string, action: 'apply_hold' | 'complete_erasure') => {
    setBusy(true);
    setFeedback(null);
    try {
      await demoApi.transitionDeletionTask(taskId, action, 'Privacy Officer retention review', actor);
      setFeedback({ type: 'ok', text: `Retention task ${taskId} updated (${action}).` });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Retention transition failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleReviewAnomaly = async (id: string, status: 'UNDER_HUMAN_REVIEW' | 'ESCALATED' | 'DISMISSED') => {
    setBusy(true);
    setFeedback(null);
    try {
      await demoApi.reviewAnomaly(id, status, `Security Officer adjudicated signal -> ${status}`, actor);
      setFeedback({ type: 'ok', text: `Anomaly ${id} marked ${status}.` });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Anomaly review denied.' });
    } finally {
      setBusy(false);
    }
  };

  const handleExportReport = () => {
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        mode: data.mode,
        regulatory: data.regulatory,
        evidenceIntegrity: data.evidenceVault.integrity,
        scenarios,
      },
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `niyamsetu-governance-report-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Sidebar Navigation */}
      <aside className="lg:col-span-3 glass-panel rounded-2xl p-3 space-y-1 border border-slate-800">
        <div className="px-3 py-2 text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-400">
          Organization Governance
        </div>
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setSection(item.id)}
            className={`w-full text-left px-3 py-2 text-xs font-semibold rounded-xl transition-all ${
              section === item.id
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
            }`}
          >
            {item.label}
          </button>
        ))}
      </aside>

      {/* Main Content Area */}
      <div className="lg:col-span-9 space-y-6">
        {feedback && (
          <div
            className={`p-3.5 rounded-xl border text-xs ${
              feedback.type === 'ok'
                ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
                : 'bg-rose-950/60 border-rose-500/40 text-rose-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {section === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="glass-card rounded-2xl p-4 border border-slate-800">
                <div className="text-xs text-slate-400 font-medium">Organizations</div>
                <div className="font-display text-2xl font-black text-white mt-1 tabular-nums">
                  {data.organizations.length}
                </div>
                <div className="text-[11px] text-emerald-400 mt-1 font-mono">
                  {data.organizations.filter((o) => o.trustStatus === 'verified').length} verified
                </div>
              </div>
              <div className="glass-card rounded-2xl p-4 border border-slate-800">
                <div className="text-xs text-slate-400 font-medium">Synthetic Workers</div>
                <div className="font-display text-2xl font-black text-white mt-1 tabular-nums">
                  {data.workers.length}
                </div>
                <div className="text-[11px] text-sky-400 mt-1 font-mono">
                  {data.projects.length} active projects
                </div>
              </div>
              <div className="glass-card rounded-2xl p-4 border border-slate-800">
                <div className="text-xs text-slate-400 font-medium">W3C Credentials</div>
                <div className="font-display text-2xl font-black text-white mt-1 tabular-nums">
                  {data.credentials.length}
                </div>
                <div className="text-[11px] text-amber-400 mt-1 font-mono">
                  {data.statusList.statusCounts.revoked} revoked · {data.statusList.statusCounts.suspended} suspended
                </div>
              </div>
              <div className="glass-card rounded-2xl p-4 border border-slate-800">
                <div className="text-xs text-slate-400 font-medium">DPDP Coverage</div>
                <div className="font-display text-2xl font-black text-emerald-400 mt-1 tabular-nums">
                  {data.regulatory.readinessSummary.overallCoveragePct}%
                </div>
                <div className="text-[11px] text-purple-400 mt-1 font-mono">
                  {data.evidenceVault.records.length} vault events
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="glass-card rounded-2xl p-5 border border-slate-800">
                <h3 className="font-display text-sm font-bold text-white mb-4">
                  Issued Credentials by Category
                </h3>
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={credentialCategoryStats}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                      <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} />
                      <Tooltip contentStyle={{ backgroundColor: '#0F172A', borderColor: '#334155', borderRadius: '8px', color: '#FFF' }} />
                      <Bar dataKey="count" fill="#10B981" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="glass-card rounded-2xl p-5 border border-slate-800">
                <h3 className="font-display text-sm font-bold text-white mb-4">
                  ML Anomaly Scores (Isolation Forest vs Combined)
                </h3>
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={anomalyChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                      <XAxis dataKey="org" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#94A3B8' }} />
                      <Tooltip contentStyle={{ backgroundColor: '#0F172A', borderColor: '#334155', borderRadius: '8px', color: '#FFF' }} />
                      <Bar dataKey="iForest" name="Isolation Forest %" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="combined" name="Combined Risk %" fill="#818CF8" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        )}

        {section === 'projects' && (
          <div className="glass-panel rounded-2xl border border-slate-800 overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900 border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="py-3.5 px-4 font-semibold">Code</th>
                  <th className="py-3.5 px-4 font-semibold">Project Name</th>
                  <th className="py-3.5 px-4 font-semibold">Location</th>
                  <th className="py-3.5 px-4 font-semibold">Contractors</th>
                  <th className="py-3.5 px-4 font-semibold">Workers</th>
                  <th className="py-3.5 px-4 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {data.projects.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-900/50">
                    <td className="py-3 px-4 font-mono font-bold text-emerald-400">{p.code}</td>
                    <td className="py-3 px-4 font-medium text-white">{p.name}</td>
                    <td className="py-3 px-4 text-slate-300">{p.location}</td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-300">{p.contractorOrgIds.length}</td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-300">{p.workerCount}</td>
                    <td className="py-3 px-4"><StatusTag status={p.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {section === 'organizations' && (
          <div className="glass-panel rounded-2xl border border-slate-800 overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900 border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="py-3.5 px-4 font-semibold">Organization</th>
                  <th className="py-3.5 px-4 font-semibold">Category</th>
                  <th className="py-3.5 px-4 font-semibold">GSTIN / CIN</th>
                  <th className="py-3.5 px-4 font-semibold">Trust Status</th>
                  <th className="py-3.5 px-4 font-semibold">Governance Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {data.organizations.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-900/50">
                    <td className="py-3 px-4 font-bold text-white">{o.name}</td>
                    <td className="py-3 px-4 font-mono text-slate-300">{o.category}</td>
                    <td className="py-3 px-4 font-mono text-slate-300">{o.gstinOrCin}</td>
                    <td className="py-3 px-4"><StatusTag status={o.trustStatus} /></td>
                    <td className="py-3 px-4 space-x-2">
                      <button
                        type="button"
                        disabled={busy || o.trustStatus === 'verified'}
                        onClick={() => handleOrgTrustChange(o.id, 'verified')}
                        className="px-2.5 py-1 border border-emerald-500/40 text-emerald-400 rounded-lg font-semibold hover:bg-emerald-950/40 disabled:opacity-30"
                      >
                        Verify
                      </button>
                      <button
                        type="button"
                        disabled={busy || o.trustStatus === 'suspended'}
                        onClick={() => handleOrgTrustChange(o.id, 'suspended')}
                        className="px-2.5 py-1 border border-rose-500/40 text-rose-400 rounded-lg font-semibold hover:bg-rose-950/40 disabled:opacity-30"
                      >
                        Suspend
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {(section === 'workforce' || section === 'authorizations') && (
          <div className="glass-panel rounded-2xl border border-slate-800 p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-white">
                  Workforce Pairwise Identities & Cross-Project Authorizations
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Showing {filteredWorkers.length} of {data.workers.length} synthetic workers. Exiting a project revokes only that project's authorization.
                </p>
              </div>
              <input
                value={workerSearch}
                onChange={(e) => setWorkerSearch(e.target.value)}
                placeholder="Filter by ID, trade, state..."
                className="px-3.5 py-2 text-xs bg-slate-900 border border-slate-700 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 w-64"
              />
            </div>

            <div className="overflow-x-auto border border-slate-800 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900 border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="py-3 px-3 font-semibold">Worker ID</th>
                    <th className="py-3 px-3 font-semibold">Trade</th>
                    <th className="py-3 px-3 font-semibold">Project Authorizations</th>
                    <th className="py-3 px-3 font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {filteredWorkers.map((w) => (
                    <tr key={w.id} className="hover:bg-slate-900/50">
                      <td className="py-3 px-3 font-mono font-bold text-emerald-400">{w.id}</td>
                      <td className="py-3 px-3 text-slate-200">{w.primaryTrade}</td>
                      <td className="py-3 px-3 space-y-1">
                        {w.projectAssociations.map((a) => (
                          <div key={a.projectId} className="flex items-center gap-2 font-mono text-[11px]">
                            <span className="text-slate-300">{a.projectId}</span>
                            <span>·</span>
                            <StatusTag status={a.status} />
                          </div>
                        ))}
                      </td>
                      <td className="py-3 px-3">
                        {w.projectAssociations[0]?.status === 'active' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleExitProject(w.id, w.projectAssociations[0].projectId)}
                            className="px-2.5 py-1 border border-rose-500/40 text-rose-300 rounded-lg font-semibold hover:bg-rose-950/40"
                          >
                            Exit {w.projectAssociations[0].projectId}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {section === 'credentials' && (
          <div className="glass-panel rounded-2xl border border-slate-800 overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900 border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="py-3.5 px-4 font-semibold">ID</th>
                  <th className="py-3.5 px-4 font-semibold">Worker</th>
                  <th className="py-3.5 px-4 font-semibold">Category</th>
                  <th className="py-3.5 px-4 font-semibold">Issuer Key</th>
                  <th className="py-3.5 px-4 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {data.credentials.slice(0, 25).map((c) => (
                  <tr key={c.id} className="hover:bg-slate-900/50">
                    <td className="py-3 px-4 font-mono font-bold text-emerald-400">{c.id}</td>
                    <td className="py-3 px-4 font-mono text-slate-300">{c.credentialSubject.workerId}</td>
                    <td className="py-3 px-4 text-white font-medium">{c.credentialSubject.category}</td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-400">{c.issuer.keyId}</td>
                    <td className="py-3 px-4"><StatusTag status={c.lifecycleStatus} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {section === 'issuers' && (
          <div className="space-y-4">
            {data.issuers.map((iss) => (
              <div key={iss.id} className="glass-card rounded-2xl p-5 text-xs space-y-3 border border-slate-800">
                <div className="flex items-center justify-between">
                  <div className="font-display font-bold text-base text-white">{iss.orgName}</div>
                  <StatusTag status={iss.trustStatus} />
                </div>
                <div className="text-slate-300">
                  Authorized Categories: <span className="font-mono text-emerald-400 font-semibold">{iss.authorizedCategories.join(' · ')}</span>
                </div>
                <div className="font-mono text-[11px] text-slate-400">
                  Active Key: {iss.activeKeyId} · Total Keys in History: {iss.keys.length}
                </div>
              </div>
            ))}
          </div>
        )}

        {section === 'data_requests' && (
          <div className="space-y-6">
            <form onSubmit={handleSubmitDataRequest} className="glass-panel rounded-2xl border border-slate-800 p-6 space-y-4">
              <h3 className="font-display text-base font-bold text-white">
                Purpose-Bound Data Exchange Gateway Tester
              </h3>
              <p className="text-xs text-slate-400">
                Test backend policy evaluation across organization trust, project boundary, data minimization, and least-privilege constraints.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Requesting Organization</label>
                  <select
                    value={reqOrgId}
                    onChange={(e) => setReqOrgId(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-900 border border-slate-700 rounded-xl text-white focus:outline-none focus:border-emerald-500"
                  >
                    {data.organizations.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name} ({o.trustStatus})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Target Project</label>
                  <select
                    value={reqProjectId}
                    onChange={(e) => setReqProjectId(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-900 border border-slate-700 rounded-xl text-white focus:outline-none focus:border-emerald-500"
                  >
                    {data.projects.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Worker</label>
                  <select
                    value={reqWorkerId}
                    onChange={(e) => setReqWorkerId(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-900 border border-slate-700 rounded-xl text-white font-mono focus:outline-none focus:border-emerald-500"
                  >
                    {data.workers.slice(0, 20).map((w) => (
                      <option key={w.id} value={w.id}>{w.id}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Data Category</label>
                  <select
                    value={reqCategory}
                    onChange={(e) => setReqCategory(e.target.value as typeof reqCategory)}
                    className="w-full px-3 py-2 text-xs bg-slate-900 border border-slate-700 rounded-xl text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="safety_qualification">Safety Qualification</option>
                    <option value="site_induction">Site Induction</option>
                    <option value="identity_pii">Identity PII</option>
                    <option value="medical_fitness">Medical Fitness</option>
                    <option value="financial_bank">Financial / Bank</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Operation</label>
                  <select
                    value={reqOp}
                    onChange={(e) => setReqOp(e.target.value as typeof reqOp)}
                    className="w-full px-3 py-2 text-xs bg-slate-900 border border-slate-700 rounded-xl text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="verify">verify</option>
                    <option value="view">view</option>
                    <option value="export">export (blocked for PM)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Purpose</label>
                  <input
                    value={reqPurpose}
                    onChange={(e) => setReqPurpose(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-900 border border-slate-700 rounded-xl text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Requested Claims (comma-separated)</label>
                <input
                  value={reqClaims}
                  onChange={(e) => setReqClaims(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-900 border border-slate-700 rounded-xl text-white font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-slate-950 rounded-xl shadow-lg transition-colors"
              >
                Evaluate Policy Request
              </button>
            </form>

            <div className="glass-panel rounded-2xl border border-slate-800 overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900 border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="py-3.5 px-4 font-semibold">ID</th>
                    <th className="py-3.5 px-4 font-semibold">Requester</th>
                    <th className="py-3.5 px-4 font-semibold">Approved</th>
                    <th className="py-3.5 px-4 font-semibold">Blocked</th>
                    <th className="py-3.5 px-4 font-semibold">Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {data.dataRequests.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-900/50">
                      <td className="py-3 px-4 font-mono font-bold text-sky-400">{r.id}</td>
                      <td className="py-3 px-4 text-white font-medium">{r.requesterOrgName}</td>
                      <td className="py-3 px-4 font-mono text-emerald-400">{r.approvedClaims.join(', ') || 'None'}</td>
                      <td className="py-3 px-4 font-mono text-rose-400">{r.blockedClaims.join(', ') || 'None'}</td>
                      <td className="py-3 px-4"><StatusTag status={r.decision} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {section === 'revocations' && (
          <div className="glass-panel rounded-2xl border border-slate-800 p-6 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-base font-bold text-white">
                  W3C Bitstring Status List Synchronization
                </h3>
                <p className="text-slate-400 mt-1">
                  Version <span className="font-mono text-emerald-400">{data.statusList.version}</span> · Last Synced <span className="font-mono text-slate-300">{data.statusList.lastSyncedAt}</span> · Age <span className="font-mono tabular-nums text-amber-400">{data.statusList.ageSeconds}s</span>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => demoApi.syncStatusList().then(onRefresh)}
                  className="px-3.5 py-2 font-semibold bg-emerald-600 hover:bg-emerald-500 text-slate-950 rounded-xl transition-colors"
                >
                  Sync Fresh Status List
                </button>
                <button
                  type="button"
                  onClick={() => demoApi.simulateStaleStatusList().then(onRefresh)}
                  className="px-3.5 py-2 font-semibold border border-amber-500/40 text-amber-300 rounded-xl hover:bg-amber-950/40 transition-colors"
                >
                  Simulate Stale List (15m old)
                </button>
              </div>
            </div>

            <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl flex items-center justify-between">
              <span className="text-slate-300 font-medium">Freshness Policy Status:</span>
              <StatusTag status={data.statusList.stale ? 'STALE_STATUS_LIST' : 'ACTIVE'} />
            </div>

            <div>
              <div className="text-slate-400 mb-1 font-semibold">Gzip-Compressed Base64url Encoded Bitstring:</div>
              <div className="p-3 bg-slate-950 text-emerald-300 font-mono text-[11px] rounded-xl break-all border border-slate-800">
                {data.statusList.encodedList}
              </div>
            </div>
          </div>
        )}

        {section === 'evidence_vault' && (
          <div className="glass-panel rounded-2xl border border-slate-800 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-white">Cryptographic Evidence Vault</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Append-only SHA-256 chain with independent HMAC-SHA256 & Ed25519 checkpoints.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => demoApi.verifyEvidence(false).then((r) => setVaultCheck(r.integrity))}
                  className="px-3.5 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-slate-950 rounded-xl transition-colors"
                >
                  Verify Chain & Checkpoints
                </button>
                <button
                  type="button"
                  onClick={() => demoApi.verifyEvidence(true).then((r) => setVaultCheck(r.integrity))}
                  className="px-3.5 py-2 text-xs font-bold border border-rose-500/40 text-rose-300 rounded-xl hover:bg-rose-950/40 transition-colors"
                >
                  Test Tamper Detection
                </button>
              </div>
            </div>

            {vaultCheck && (
              <div
                className={`p-3.5 rounded-xl border text-xs ${
                  vaultCheck.intact
                    ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
                    : 'bg-rose-950/60 border-rose-500/40 text-rose-200'
                }`}
              >
                {vaultCheck.reason}
              </div>
            )}

            <div className="overflow-x-auto border border-slate-800 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900 border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">Seq</th>
                    <th className="py-2.5 px-3 font-semibold">Event</th>
                    <th className="py-2.5 px-3 font-semibold">Actor Role</th>
                    <th className="py-2.5 px-3 font-semibold">Summary</th>
                    <th className="py-2.5 px-3 font-semibold">Record Hash</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {data.evidenceVault.records.slice(0, 15).map((ev) => (
                    <tr key={ev.id} className="hover:bg-slate-900/50">
                      <td className="py-2.5 px-3 font-mono font-bold text-amber-400 tabular-nums">#{ev.sequence}</td>
                      <td className="py-2.5 px-3 font-mono text-emerald-400">{ev.eventType}</td>
                      <td className="py-2.5 px-3 font-mono text-sky-400">{ev.actorRole}</td>
                      <td className="py-2.5 px-3 text-slate-200">{ev.summary}</td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-400">{ev.recordHash.slice(0, 16)}...</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {section === 'retention' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {data.retentionPolicies.map((rp) => (
                <div key={rp.id} className="glass-card rounded-2xl p-5 text-xs space-y-2 border border-slate-800">
                  <div className="font-mono text-amber-400 font-bold">{rp.id} · {rp.retentionDays} Days</div>
                  <div className="font-display font-bold text-sm text-white">{rp.dataCategory}</div>
                  <p className="text-slate-400">{rp.postProjectRule}</p>
                </div>
              ))}
            </div>

            <div className="glass-panel rounded-2xl border border-slate-800 overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900 border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Task</th>
                    <th className="py-3 px-4 font-semibold">Worker / Project</th>
                    <th className="py-3 px-4 font-semibold">Distinction</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold">Privacy Officer Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {data.deletionTasks.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-900/50">
                      <td className="py-3 px-4 font-mono font-bold text-amber-400">{t.id}</td>
                      <td className="py-3 px-4 font-mono text-slate-300">{t.workerId} · {t.projectId}</td>
                      <td className="py-3 px-4 font-mono text-sky-400">{t.actionType}</td>
                      <td className="py-3 px-4"><StatusTag status={t.status} /></td>
                      <td className="py-3 px-4 space-x-2">
                        <button
                          type="button"
                          disabled={busy || t.legalHold}
                          onClick={() => handleDeletionTransition(t.id, 'apply_hold')}
                          className="px-2.5 py-1 border border-amber-500/40 text-amber-300 rounded-lg font-semibold hover:bg-amber-950/40 disabled:opacity-30"
                        >
                          Legal Hold
                        </button>
                        <button
                          type="button"
                          disabled={busy || t.legalHold || t.status === 'completed'}
                          onClick={() => handleDeletionTransition(t.id, 'complete_erasure')}
                          className="px-2.5 py-1 border border-emerald-500/40 text-emerald-400 rounded-lg font-semibold hover:bg-emerald-950/40 disabled:opacity-30"
                        >
                          Complete Erasure
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {section === 'security_intelligence' && (
          <div className="space-y-4">
            <div className="glass-panel rounded-2xl border border-slate-800 p-5 flex items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-base font-bold text-white">
                  ML Behavioural Security Intelligence (Isolation Forest & LOF)
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Anomalies require Security Officer review. No automated employment decisions are ever taken from ML outputs.
                </p>
              </div>
              <button
                type="button"
                onClick={() => demoApi.simulateAnomalyProbe(actor).then(onRefresh)}
                className="px-3.5 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl shadow-lg transition-colors whitespace-nowrap"
              >
                Simulate Anomalous Access Batch
              </button>
            </div>

            {data.anomalySignals.map((a) => (
              <div key={a.id} className="glass-card rounded-2xl p-5 text-xs space-y-3 border border-slate-800">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-mono font-bold text-sm text-indigo-400">{a.id}</span>
                    <span className="mx-2 text-slate-500">·</span>
                    <span className="font-semibold text-white">{a.affectedOrgName}</span>
                  </div>
                  <StatusTag status={a.reviewStatus} />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono bg-slate-900 p-3 rounded-xl border border-slate-800 text-slate-300">
                  <div>Combined: <span className="text-amber-400 font-bold">{a.anomalyScore}</span></div>
                  <div>iForest: <span className="text-emerald-400">{a.isolationForestScore}</span></div>
                  <div>LOF: <span className="text-sky-400">{a.lofScore}</span></div>
                  <div>Z-Max: <span className="text-purple-400">{a.zScoreMax}</span></div>
                </div>
                <ul className="list-disc pl-5 text-slate-300 space-y-1">
                  {a.triggeringEvents.map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-800">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleReviewAnomaly(a.id, 'UNDER_HUMAN_REVIEW')}
                    className="px-3 py-1.5 border border-slate-700 rounded-lg text-slate-300 hover:bg-slate-800"
                  >
                    Mark Under Human Review
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleReviewAnomaly(a.id, 'ESCALATED')}
                    className="px-3 py-1.5 border border-rose-500/40 text-rose-300 rounded-lg hover:bg-rose-950/40"
                  >
                    Escalate Investigation
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleReviewAnomaly(a.id, 'DISMISSED')}
                    className="px-3 py-1.5 border border-emerald-500/40 text-emerald-400 rounded-lg hover:bg-emerald-950/40"
                  >
                    Dismiss Signal
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {section === 'regulatory' && (
          <div className="space-y-4">
            <div className="p-4 bg-purple-950/40 border border-purple-500/30 rounded-2xl text-xs text-purple-200">
              {data.regulatory.readinessSummary.disclaimer}
            </div>
            <div className="glass-panel rounded-2xl border border-slate-800 overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900 border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="py-3.5 px-4 font-semibold">Source & Provision</th>
                    <th className="py-3.5 px-4 font-semibold">Requirement</th>
                    <th className="py-3.5 px-4 font-semibold">Commencement</th>
                    <th className="py-3.5 px-4 font-semibold">Coverage</th>
                    <th className="py-3.5 px-4 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {data.regulatory.controls.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-900/50">
                      <td className="py-3 px-4">
                        <div className="font-bold text-white">{c.source}</div>
                        <div className="font-mono text-[11px] text-slate-400">{c.sectionOrRule}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-300">{c.title}</td>
                      <td className="py-3 px-4 text-slate-400">{c.commencementStatus}</td>
                      <td className="py-3 px-4 font-mono tabular-nums text-emerald-400 font-bold">{c.evidenceCoveragePct}%</td>
                      <td className="py-3 px-4"><StatusTag status={c.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {section === 'reports' && (
          <div className="glass-panel rounded-2xl border border-slate-800 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-white">
                  Governance Readiness Report & 13-Scenario Verification
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Execute all 13 security/privacy test cases and export the signed governance snapshot.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => demoApi.runScenarios().then((r) => setScenarios(r.scenarios))}
                  className="px-3.5 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-slate-950 rounded-xl transition-colors"
                >
                  Run 13 Test Scenarios
                </button>
                <button
                  type="button"
                  onClick={handleExportReport}
                  className="px-3.5 py-2 text-xs font-bold border border-slate-700 text-slate-200 hover:bg-slate-800 rounded-xl transition-colors"
                >
                  Export JSON Report
                </button>
              </div>
            </div>

            {scenarios && (
              <div className="overflow-x-auto border border-slate-800 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900 border-b border-slate-800 text-slate-400">
                    <tr>
                      <th className="py-2.5 px-3 font-semibold">Code</th>
                      <th className="py-2.5 px-3 font-semibold">Scenario</th>
                      <th className="py-2.5 px-3 font-semibold">Actual Output</th>
                      <th className="py-2.5 px-3 font-semibold">Pass</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {scenarios.map((s) => (
                      <tr key={s.code} className="hover:bg-slate-900/50">
                        <td className="py-2.5 px-3 font-mono font-bold text-sky-400">{s.code}</td>
                        <td className="py-2.5 px-3 font-medium text-white">{s.title}</td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-300">{s.actualOutcome}</td>
                        <td className="py-2.5 px-3"><StatusTag status={s.passed ? 'passed' : 'failed'} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {section === 'audit_logs' && (
          <div className="glass-panel rounded-2xl border border-slate-800 overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900 border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="py-3.5 px-4 font-semibold">Timestamp</th>
                  <th className="py-3.5 px-4 font-semibold">Event Type</th>
                  <th className="py-3.5 px-4 font-semibold">Role</th>
                  <th className="py-3.5 px-4 font-semibold">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {data.evidenceVault.records.map((ev) => (
                  <tr key={ev.id} className="hover:bg-slate-900/50">
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-400">{ev.timestamp.slice(0, 19)}</td>
                    <td className="py-3 px-4 font-mono font-bold text-emerald-400">{ev.eventType}</td>
                    <td className="py-3 px-4 font-mono text-sky-400">{ev.actorRole}</td>
                    <td className="py-3 px-4 text-slate-200">{ev.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {section === 'settings' && (
          <div className="glass-panel rounded-2xl border border-slate-800 p-6 space-y-5 text-xs">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div>
                <h3 className="font-display text-base font-bold text-white">
                  Live Production Firestore Workspace
                </h3>
                <p className="text-slate-400 mt-1">
                  Separate from the Synthetic Sandbox above. Authenticated Google accounts store persistent records in Firestore protected by hardened security rules.
                </p>
              </div>
              {prodState.isAuthenticated ? (
                <button
                  type="button"
                  onClick={prodState.onSignOut}
                  className="px-3.5 py-2 border border-slate-700 rounded-xl hover:bg-slate-800 text-slate-200"
                >
                  Sign Out ({prodState.userProfile?.email})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={prodState.onGoogleSignIn}
                  className="px-4 py-2 font-bold bg-emerald-600 hover:bg-emerald-500 text-slate-950 rounded-xl transition-colors"
                >
                  Sign In with Google
                </button>
              )}
            </div>

            {prodState.isAuthenticated && prodState.userProfile && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 bg-slate-900 rounded-xl border border-slate-800">
                  <div>
                    <div className="text-slate-400">UID</div>
                    <div className="font-mono text-white break-all mt-0.5">{prodState.userProfile.uid}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Assigned Role</div>
                    <div className="font-mono text-emerald-400 font-bold mt-0.5">{prodState.userProfile.role}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Firestore Organizations Owned</div>
                    <div className="font-mono text-sky-400 font-bold mt-0.5 tabular-nums">{prodState.prodOrgs.length}</div>
                  </div>
                </div>

                {prodState.prodOrgs.length > 0 && (
                  <div className="space-y-2">
                    <div className="font-bold text-white">Your Registered Firestore Organizations</div>
                    {prodState.prodOrgs.map((o) => (
                      <div key={o.orgId} className="p-3 bg-slate-900 border border-slate-800 rounded-xl flex items-center justify-between">
                        <span className="text-slate-200">{o.name} ({o.category})</span>
                        <StatusTag status={o.trustStatus} />
                      </div>
                    ))}
                  </div>
                )}

                <div className="pt-2 border-t border-slate-800 space-y-2">
                  <div className="font-bold text-white">Submit Persistent Firestore Grievance</div>
                  <div className="flex gap-2">
                    <input
                      value={prodGrievanceText}
                      onChange={(e) => setProdGrievanceText(e.target.value)}
                      placeholder="Describe correction or grievance..."
                      className="flex-1 px-3.5 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-white focus:outline-none focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (prodGrievanceText.trim().length < 5) return;
                        await prodState.onSubmitProdGrievance(prodGrievanceText);
                        setProdGrievanceText('');
                      }}
                      className="px-4 py-2.5 font-bold bg-emerald-600 hover:bg-emerald-500 text-slate-950 rounded-xl transition-colors"
                    >
                      Save to Firestore
                    </button>
                  </div>
                  {prodState.prodGrievances.map((g) => (
                    <div key={g.grievanceId} className="p-3 bg-slate-900 rounded-xl border border-slate-800 flex justify-between">
                      <span className="text-slate-300">{g.summary}</span>
                      <StatusTag status={g.status} />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
