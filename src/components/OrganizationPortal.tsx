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
        text: `Policy Gateway Decision: ${res.dataRequest.decision} — ${res.dataRequest.policyTrace[0]}`,
      });
      onRefresh();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Data request blocked by backend policy engine.',
      });
      onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleExitProject = async (workerId: string, projectId: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      await demoApi.exitWorkerProject(workerId, projectId, actor);
      setFeedback({
        type: 'ok',
        text: `Worker ${workerId} exited ${projectId}. Project authorization revoked; valid credentials and other project associations preserved.`,
      });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to revoke project access.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDeletionTransition = async (taskId: string, action: 'apply_hold' | 'complete_erasure') => {
    setBusy(true);
    setFeedback(null);
    try {
      await demoApi.transitionDeletionTask(taskId, action, 'Privacy Officer lifecycle disposition', actor);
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
      <aside className="lg:col-span-3 bg-[#171A18] text-[#F5F3EE] rounded-lg p-3 space-y-1">
        <div className="px-3 py-2 text-[11px] font-mono text-[#B69868]">
          Organization Governance
        </div>
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setSection(item.id)}
            className={`w-full text-left px-3 py-2 text-xs rounded transition-colors ${
              section === item.id
                ? 'bg-[#143D2B] text-[#F5F3EE] font-semibold'
                : 'text-[#C6CCC7] hover:bg-[#242925] hover:text-white'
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
            className={`p-3 rounded border text-xs ${
              feedback.type === 'ok'
                ? 'bg-[#EEF5F0] border-[#B6D4BE] text-[#143D2B]'
                : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {section === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="bg-white border border-[#DED9CE] rounded-lg p-4">
                <div className="text-xs text-[#5C635D]">Organizations</div>
                <div className="font-mono text-2xl font-bold text-[#171A18] mt-1 tabular-nums">
                  {data.organizations.length}
                </div>
                <div className="text-[11px] text-[#5C635D] mt-1">
                  {data.organizations.filter((o) => o.trustStatus === 'verified').length} verified
                </div>
              </div>
              <div className="bg-white border border-[#DED9CE] rounded-lg p-4">
                <div className="text-xs text-[#5C635D]">Synthetic Workers</div>
                <div className="font-mono text-2xl font-bold text-[#171A18] mt-1 tabular-nums">
                  {data.workers.length}
                </div>
                <div className="text-[11px] text-[#5C635D] mt-1">
                  {data.projects.length} active projects
                </div>
              </div>
              <div className="bg-white border border-[#DED9CE] rounded-lg p-4">
                <div className="text-xs text-[#5C635D]">W3C Credentials</div>
                <div className="font-mono text-2xl font-bold text-[#171A18] mt-1 tabular-nums">
                  {data.credentials.length}
                </div>
                <div className="text-[11px] text-[#5C635D] mt-1">
                  {data.statusList.statusCounts.revoked} revoked · {data.statusList.statusCounts.suspended} suspended
                </div>
              </div>
              <div className="bg-white border border-[#DED9CE] rounded-lg p-4">
                <div className="text-xs text-[#5C635D]">DPDP Control Coverage</div>
                <div className="font-mono text-2xl font-bold text-[#143D2B] mt-1 tabular-nums">
                  {data.regulatory.readinessSummary.overallCoveragePct}%
                </div>
                <div className="text-[11px] text-[#5C635D] mt-1">
                  {data.evidenceVault.records.length} vault events
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-[#DED9CE] rounded-lg p-5">
                <h3 className="font-display text-sm font-bold text-[#171A18] mb-4">
                  Issued Credentials by Category
                </h3>
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={credentialCategoryStats}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E7E3DA" />
                      <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#4A504B' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#4A504B' }} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#143D2B" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white border border-[#DED9CE] rounded-lg p-5">
                <h3 className="font-display text-sm font-bold text-[#171A18] mb-4">
                  ML Anomaly Scores (Isolation Forest vs Combined)
                </h3>
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={anomalyChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E7E3DA" />
                      <XAxis dataKey="org" tick={{ fontSize: 11, fill: '#4A504B' }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#4A504B' }} />
                      <Tooltip />
                      <Bar dataKey="iForest" name="Isolation Forest %" fill="#9A7B4F" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="combined" name="Combined Risk %" fill="#171A18" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        )}

        {section === 'projects' && (
          <div className="bg-white border border-[#DED9CE] rounded-lg overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F5F3EE] border-b border-[#DED9CE] text-[#5C635D]">
                <tr>
                  <th className="py-3 px-4 font-medium">Code</th>
                  <th className="py-3 px-4 font-medium">Project Name</th>
                  <th className="py-3 px-4 font-medium">Location</th>
                  <th className="py-3 px-4 font-medium">Contractors</th>
                  <th className="py-3 px-4 font-medium">Workers</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE9E1]">
                {data.projects.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 px-4 font-mono font-semibold">{p.code}</td>
                    <td className="py-3 px-4 font-medium">{p.name}</td>
                    <td className="py-3 px-4">{p.location}</td>
                    <td className="py-3 px-4 font-mono tabular-nums">{p.contractorOrgIds.length}</td>
                    <td className="py-3 px-4 font-mono tabular-nums">{p.workerCount}</td>
                    <td className="py-3 px-4"><StatusTag status={p.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {section === 'organizations' && (
          <div className="bg-white border border-[#DED9CE] rounded-lg overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F5F3EE] border-b border-[#DED9CE] text-[#5C635D]">
                <tr>
                  <th className="py-3 px-4 font-medium">Organization</th>
                  <th className="py-3 px-4 font-medium">Category</th>
                  <th className="py-3 px-4 font-medium">GSTIN / CIN</th>
                  <th className="py-3 px-4 font-medium">Trust Status</th>
                  <th className="py-3 px-4 font-medium">Governance Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE9E1]">
                {data.organizations.map((o) => (
                  <tr key={o.id}>
                    <td className="py-3 px-4 font-medium">{o.name}</td>
                    <td className="py-3 px-4 font-mono">{o.category}</td>
                    <td className="py-3 px-4 font-mono">{o.gstinOrCin}</td>
                    <td className="py-3 px-4"><StatusTag status={o.trustStatus} /></td>
                    <td className="py-3 px-4 space-x-2">
                      <button
                        type="button"
                        disabled={busy || o.trustStatus === 'verified'}
                        onClick={() => handleOrgTrustChange(o.id, 'verified')}
                        className="px-2 py-1 border border-[#143D2B] text-[#143D2B] rounded disabled:opacity-40"
                      >
                        Verify
                      </button>
                      <button
                        type="button"
                        disabled={busy || o.trustStatus === 'suspended'}
                        onClick={() => handleOrgTrustChange(o.id, 'suspended')}
                        className="px-2 py-1 border border-[#991B1B] text-[#991B1B] rounded disabled:opacity-40"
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
          <div className="bg-white border border-[#DED9CE] rounded-lg p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-[#171A18]">
                  Workforce Pairwise Identities & Cross-Project Authorizations
                </h3>
                <p className="text-xs text-[#5C635D]">
                  Showing {filteredWorkers.length} of {data.workers.length} synthetic workers. Exiting a project revokes only that project's authorization.
                </p>
              </div>
              <input
                value={workerSearch}
                onChange={(e) => setWorkerSearch(e.target.value)}
                placeholder="Filter by ID, trade, state..."
                className="px-3 py-1.5 text-xs bg-[#F5F3EE] border border-[#DED9CE] rounded w-64"
              />
            </div>

            <div className="overflow-x-auto border border-[#DED9CE] rounded">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F5F3EE] border-b border-[#DED9CE] text-[#5C635D]">
                  <tr>
                    <th className="py-2.5 px-3 font-medium">Worker ID</th>
                    <th className="py-2.5 px-3 font-medium">Trade</th>
                    <th className="py-2.5 px-3 font-medium">Project Authorizations</th>
                    <th className="py-2.5 px-3 font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECE9E1]">
                  {filteredWorkers.map((w) => (
                    <tr key={w.id}>
                      <td className="py-2.5 px-3 font-mono font-medium">{w.id}</td>
                      <td className="py-2.5 px-3">{w.primaryTrade}</td>
                      <td className="py-2.5 px-3 space-y-1">
                        {w.projectAssociations.map((a) => (
                          <div key={a.projectId} className="flex items-center gap-2 font-mono text-[11px]">
                            <span>{a.projectId}</span>
                            <span>·</span>
                            <StatusTag status={a.status} />
                          </div>
                        ))}
                      </td>
                      <td className="py-2.5 px-3">
                        {w.projectAssociations[0]?.status === 'active' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleExitProject(w.id, w.projectAssociations[0].projectId)}
                            className="px-2.5 py-1 border border-[#DED9CE] rounded hover:bg-[#F5F3EE]"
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
          <div className="bg-white border border-[#DED9CE] rounded-lg overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F5F3EE] border-b border-[#DED9CE] text-[#5C635D]">
                <tr>
                  <th className="py-3 px-4 font-medium">ID</th>
                  <th className="py-3 px-4 font-medium">Worker</th>
                  <th className="py-3 px-4 font-medium">Category</th>
                  <th className="py-3 px-4 font-medium">Issuer Key</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE9E1]">
                {data.credentials.slice(0, 25).map((c) => (
                  <tr key={c.id}>
                    <td className="py-3 px-4 font-mono">{c.id}</td>
                    <td className="py-3 px-4 font-mono">{c.credentialSubject.workerId}</td>
                    <td className="py-3 px-4">{c.credentialSubject.category}</td>
                    <td className="py-3 px-4 font-mono text-[11px]">{c.issuer.keyId}</td>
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
              <div key={iss.id} className="bg-white border border-[#DED9CE] rounded-lg p-5 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <div className="font-display font-bold text-sm text-[#171A18]">{iss.orgName}</div>
                  <StatusTag status={iss.trustStatus} />
                </div>
                <div className="text-[#5C635D]">
                  Authorized Categories: <span className="font-mono text-[#171A18]">{iss.authorizedCategories.join(' · ')}</span>
                </div>
                <div className="font-mono text-[11px] text-[#5C635D]">
                  Active Key: {iss.activeKeyId} · Total Keys in History: {iss.keys.length}
                </div>
              </div>
            ))}
          </div>
        )}

        {section === 'data_requests' && (
          <div className="space-y-6">
            <form onSubmit={handleSubmitDataRequest} className="bg-white border border-[#DED9CE] rounded-lg p-6 space-y-4">
              <h3 className="font-display text-base font-bold text-[#171A18]">
                Purpose-Bound Data Exchange Gateway Tester
              </h3>
              <p className="text-xs text-[#5C635D]">
                Test backend policy evaluation across organization trust, project boundary, data minimization, and least-privilege constraints.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#373D38] mb-1">Requesting Organization</label>
                  <select
                    value={reqOrgId}
                    onChange={(e) => setReqOrgId(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-[#F5F3EE] border border-[#DED9CE] rounded"
                  >
                    {data.organizations.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name} ({o.trustStatus})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#373D38] mb-1">Target Project</label>
                  <select
                    value={reqProjectId}
                    onChange={(e) => setReqProjectId(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-[#F5F3EE] border border-[#DED9CE] rounded"
                  >
                    {data.projects.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#373D38] mb-1">Worker</label>
                  <select
                    value={reqWorkerId}
                    onChange={(e) => setReqWorkerId(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-[#F5F3EE] border border-[#DED9CE] rounded font-mono"
                  >
                    {data.workers.slice(0, 20).map((w) => (
                      <option key={w.id} value={w.id}>{w.id}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#373D38] mb-1">Data Category</label>
                  <select
                    value={reqCategory}
                    onChange={(e) => setReqCategory(e.target.value as typeof reqCategory)}
                    className="w-full px-3 py-2 text-xs bg-[#F5F3EE] border border-[#DED9CE] rounded"
                  >
                    <option value="safety_qualification">Safety Qualification</option>
                    <option value="site_induction">Site Induction</option>
                    <option value="identity_pii">Identity PII</option>
                    <option value="medical_fitness">Medical Fitness</option>
                    <option value="financial_bank">Financial / Bank</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#373D38] mb-1">Operation</label>
                  <select
                    value={reqOp}
                    onChange={(e) => setReqOp(e.target.value as typeof reqOp)}
                    className="w-full px-3 py-2 text-xs bg-[#F5F3EE] border border-[#DED9CE] rounded"
                  >
                    <option value="verify">verify</option>
                    <option value="view">view</option>
                    <option value="export">export (blocked for PM)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#373D38] mb-1">Purpose</label>
                  <input
                    value={reqPurpose}
                    onChange={(e) => setReqPurpose(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-[#F5F3EE] border border-[#DED9CE] rounded"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#373D38] mb-1">Requested Claims (comma-separated)</label>
                <input
                  value={reqClaims}
                  onChange={(e) => setReqClaims(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#F5F3EE] border border-[#DED9CE] rounded font-mono"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 text-xs font-semibold bg-[#143D2B] text-[#F5F3EE] rounded"
              >
                Evaluate Policy Request
              </button>
            </form>

            <div className="bg-white border border-[#DED9CE] rounded-lg overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F5F3EE] border-b border-[#DED9CE] text-[#5C635D]">
                  <tr>
                    <th className="py-3 px-4 font-medium">ID</th>
                    <th className="py-3 px-4 font-medium">Requester</th>
                    <th className="py-3 px-4 font-medium">Approved</th>
                    <th className="py-3 px-4 font-medium">Blocked</th>
                    <th className="py-3 px-4 font-medium">Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECE9E1]">
                  {data.dataRequests.map((r) => (
                    <tr key={r.id}>
                      <td className="py-3 px-4 font-mono">{r.id}</td>
                      <td className="py-3 px-4">{r.requesterOrgName}</td>
                      <td className="py-3 px-4 font-mono text-[#143D2B]">{r.approvedClaims.join(', ') || 'None'}</td>
                      <td className="py-3 px-4 font-mono text-[#991B1B]">{r.blockedClaims.join(', ') || 'None'}</td>
                      <td className="py-3 px-4"><StatusTag status={r.decision} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {section === 'revocations' && (
          <div className="bg-white border border-[#DED9CE] rounded-lg p-6 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-base font-bold text-[#171A18]">
                  W3C Bitstring Status List Synchronization
                </h3>
                <p className="text-[#5C635D] mt-1">
                  Version <span className="font-mono">{data.statusList.version}</span> · Last Synced <span className="font-mono">{data.statusList.lastSyncedAt}</span> · Age <span className="font-mono tabular-nums">{data.statusList.ageSeconds}s</span>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => demoApi.syncStatusList().then(onRefresh)}
                  className="px-3 py-1.5 font-semibold bg-[#143D2B] text-[#F5F3EE] rounded"
                >
                  Sync Fresh Status List
                </button>
                <button
                  type="button"
                  onClick={() => demoApi.simulateStaleStatusList().then(onRefresh)}
                  className="px-3 py-1.5 font-semibold border border-[#9A5B13] text-[#9A5B13] rounded"
                >
                  Simulate Stale List (15m old)
                </button>
              </div>
            </div>

            <div className="p-4 bg-[#F5F3EE] border border-[#DED9CE] rounded flex items-center justify-between">
              <span>Freshness Policy Status:</span>
              <StatusTag status={data.statusList.stale ? 'STALE_STATUS_LIST' : 'ACTIVE'} />
            </div>

            <div>
              <div className="text-[#5C635D] mb-1">Gzip-Compressed Base64url Encoded Bitstring:</div>
              <div className="p-3 bg-[#171A18] text-[#D9E2DC] font-mono text-[11px] rounded break-all">
                {data.statusList.encodedList}
              </div>
            </div>
          </div>
        )}

        {section === 'evidence_vault' && (
          <div className="bg-white border border-[#DED9CE] rounded-lg p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-[#171A18]">Cryptographic Evidence Vault</h3>
                <p className="text-xs text-[#5C635D]">
                  Append-only SHA-256 chain with independent HMAC-SHA256 & Ed25519 checkpoints.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => demoApi.verifyEvidence(false).then((r) => setVaultCheck(r.integrity))}
                  className="px-3 py-1.5 text-xs font-semibold bg-[#143D2B] text-[#F5F3EE] rounded"
                >
                  Verify Chain & Checkpoints
                </button>
                <button
                  type="button"
                  onClick={() => demoApi.verifyEvidence(true).then((r) => setVaultCheck(r.integrity))}
                  className="px-3 py-1.5 text-xs font-semibold border border-[#991B1B] text-[#991B1B] rounded"
                >
                  Test Tamper Detection
                </button>
              </div>
            </div>

            {vaultCheck && (
              <div
                className={`p-3 rounded border text-xs ${
                  vaultCheck.intact
                    ? 'bg-[#EEF5F0] border-[#B6D4BE] text-[#143D2B]'
                    : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                }`}
              >
                {vaultCheck.reason}
              </div>
            )}

            <div className="overflow-x-auto border border-[#DED9CE] rounded">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F5F3EE] border-b border-[#DED9CE] text-[#5C635D]">
                  <tr>
                    <th className="py-2.5 px-3 font-medium">Seq</th>
                    <th className="py-2.5 px-3 font-medium">Event</th>
                    <th className="py-2.5 px-3 font-medium">Actor Role</th>
                    <th className="py-2.5 px-3 font-medium">Summary</th>
                    <th className="py-2.5 px-3 font-medium">Record Hash</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECE9E1]">
                  {data.evidenceVault.records.slice(0, 15).map((ev) => (
                    <tr key={ev.id}>
                      <td className="py-2.5 px-3 font-mono tabular-nums">#{ev.sequence}</td>
                      <td className="py-2.5 px-3 font-mono">{ev.eventType}</td>
                      <td className="py-2.5 px-3 font-mono">{ev.actorRole}</td>
                      <td className="py-2.5 px-3">{ev.summary}</td>
                      <td className="py-2.5 px-3 font-mono text-[11px]">{ev.recordHash.slice(0, 16)}...</td>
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
                <div key={rp.id} className="bg-white border border-[#DED9CE] rounded-lg p-5 text-xs space-y-2">
                  <div className="font-mono text-[#9A7B4F]">{rp.id} · {rp.retentionDays} Days</div>
                  <div className="font-display font-bold text-sm text-[#171A18]">{rp.dataCategory}</div>
                  <p className="text-[#5C635D]">{rp.postProjectRule}</p>
                </div>
              ))}
            </div>

            <div className="bg-white border border-[#DED9CE] rounded-lg overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F5F3EE] border-b border-[#DED9CE] text-[#5C635D]">
                  <tr>
                    <th className="py-3 px-4 font-medium">Task</th>
                    <th className="py-3 px-4 font-medium">Worker / Project</th>
                    <th className="py-3 px-4 font-medium">Distinction</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium">Privacy Officer Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECE9E1]">
                  {data.deletionTasks.map((t) => (
                    <tr key={t.id}>
                      <td className="py-3 px-4 font-mono">{t.id}</td>
                      <td className="py-3 px-4 font-mono">{t.workerId} · {t.projectId}</td>
                      <td className="py-3 px-4 font-mono">{t.actionType}</td>
                      <td className="py-3 px-4"><StatusTag status={t.status} /></td>
                      <td className="py-3 px-4 space-x-2">
                        <button
                          type="button"
                          disabled={busy || t.legalHold}
                          onClick={() => handleDeletionTransition(t.id, 'apply_hold')}
                          className="px-2 py-1 border border-[#9A5B13] text-[#9A5B13] rounded disabled:opacity-40"
                        >
                          Legal Hold
                        </button>
                        <button
                          type="button"
                          disabled={busy || t.legalHold || t.status === 'completed'}
                          onClick={() => handleDeletionTransition(t.id, 'complete_erasure')}
                          className="px-2 py-1 border border-[#143D2B] text-[#143D2B] rounded disabled:opacity-40"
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
            <div className="bg-white border border-[#DED9CE] rounded-lg p-5 flex items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-base font-bold text-[#171A18]">
                  ML Behavioural Security Intelligence (Isolation Forest & LOF)
                </h3>
                <p className="text-xs text-[#5C635D] mt-1">
                  Anomalies require Security Officer review. No automated employment decisions are ever taken from ML outputs.
                </p>
              </div>
              <button
                type="button"
                onClick={() => demoApi.simulateAnomalyProbe(actor).then(onRefresh)}
                className="px-3 py-1.5 text-xs font-semibold bg-[#143D2B] text-[#F5F3EE] rounded whitespace-nowrap"
              >
                Simulate Anomalous Access Batch
              </button>
            </div>

            {data.anomalySignals.map((a) => (
              <div key={a.id} className="bg-white border border-[#DED9CE] rounded-lg p-5 text-xs space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-mono font-bold text-sm text-[#171A18]">{a.id}</span>
                    <span className="mx-2 text-[#5C635D]">·</span>
                    <span className="font-semibold">{a.affectedOrgName}</span>
                  </div>
                  <StatusTag status={a.reviewStatus} />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono bg-[#F5F3EE] p-3 rounded">
                  <div>Combined: {a.anomalyScore}</div>
                  <div>iForest: {a.isolationForestScore}</div>
                  <div>LOF: {a.lofScore}</div>
                  <div>Z-Max: {a.zScoreMax}</div>
                </div>
                <ul className="list-disc pl-5 text-[#373D38] space-y-1">
                  {a.triggeringEvents.map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleReviewAnomaly(a.id, 'UNDER_HUMAN_REVIEW')}
                    className="px-3 py-1 border border-[#DED9CE] rounded hover:bg-[#F5F3EE]"
                  >
                    Mark Under Human Review
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleReviewAnomaly(a.id, 'ESCALATED')}
                    className="px-3 py-1 border border-[#991B1B] text-[#991B1B] rounded"
                  >
                    Escalate Investigation
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleReviewAnomaly(a.id, 'DISMISSED')}
                    className="px-3 py-1 border border-[#143D2B] text-[#143D2B] rounded"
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
            <div className="p-4 bg-[#FAF6ED] border border-[#E5D5B5] rounded text-xs text-[#6B4E1B]">
              {data.regulatory.readinessSummary.disclaimer}
            </div>
            <div className="bg-white border border-[#DED9CE] rounded-lg overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F5F3EE] border-b border-[#DED9CE] text-[#5C635D]">
                  <tr>
                    <th className="py-3 px-4 font-medium">Source & Provision</th>
                    <th className="py-3 px-4 font-medium">Requirement</th>
                    <th className="py-3 px-4 font-medium">Commencement</th>
                    <th className="py-3 px-4 font-medium">Coverage</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECE9E1]">
                  {data.regulatory.controls.map((c) => (
                    <tr key={c.id}>
                      <td className="py-3 px-4">
                        <div className="font-semibold">{c.source}</div>
                        <div className="font-mono text-[11px] text-[#5C635D]">{c.sectionOrRule}</div>
                      </td>
                      <td className="py-3 px-4 text-[#373D38]">{c.title}</td>
                      <td className="py-3 px-4 text-[#5C635D]">{c.commencementStatus}</td>
                      <td className="py-3 px-4 font-mono tabular-nums">{c.evidenceCoveragePct}%</td>
                      <td className="py-3 px-4"><StatusTag status={c.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {section === 'reports' && (
          <div className="bg-white border border-[#DED9CE] rounded-lg p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-[#171A18]">
                  Governance Readiness Report & 13-Scenario Verification
                </h3>
                <p className="text-xs text-[#5C635D]">
                  Execute all 13 security/privacy test cases and export the signed governance snapshot.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => demoApi.runScenarios().then((r) => setScenarios(r.scenarios))}
                  className="px-3 py-1.5 text-xs font-semibold bg-[#143D2B] text-[#F5F3EE] rounded"
                >
                  Run 13 Test Scenarios
                </button>
                <button
                  type="button"
                  onClick={handleExportReport}
                  className="px-3 py-1.5 text-xs font-semibold border border-[#171A18] text-[#171A18] rounded"
                >
                  Export JSON Report
                </button>
              </div>
            </div>

            {scenarios && (
              <div className="overflow-x-auto border border-[#DED9CE] rounded">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F5F3EE] border-b border-[#DED9CE] text-[#5C635D]">
                    <tr>
                      <th className="py-2 px-3 font-medium">Code</th>
                      <th className="py-2 px-3 font-medium">Scenario</th>
                      <th className="py-2 px-3 font-medium">Actual Output</th>
                      <th className="py-2 px-3 font-medium">Pass</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECE9E1]">
                    {scenarios.map((s) => (
                      <tr key={s.code}>
                        <td className="py-2 px-3 font-mono">{s.code}</td>
                        <td className="py-2 px-3 font-medium">{s.title}</td>
                        <td className="py-2 px-3 font-mono text-[11px]">{s.actualOutcome}</td>
                        <td className="py-2 px-3"><StatusTag status={s.passed ? 'passed' : 'failed'} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {section === 'audit_logs' && (
          <div className="bg-white border border-[#DED9CE] rounded-lg overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F5F3EE] border-b border-[#DED9CE] text-[#5C635D]">
                <tr>
                  <th className="py-3 px-4 font-medium">Timestamp</th>
                  <th className="py-3 px-4 font-medium">Event Type</th>
                  <th className="py-3 px-4 font-medium">Role</th>
                  <th className="py-3 px-4 font-medium">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE9E1]">
                {data.evidenceVault.records.map((ev) => (
                  <tr key={ev.id}>
                    <td className="py-3 px-4 font-mono tabular-nums">{ev.timestamp.slice(0, 19)}</td>
                    <td className="py-3 px-4 font-mono">{ev.eventType}</td>
                    <td className="py-3 px-4 font-mono">{ev.actorRole}</td>
                    <td className="py-3 px-4">{ev.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {section === 'settings' && (
          <div className="bg-white border border-[#DED9CE] rounded-lg p-6 space-y-5 text-xs">
            <div className="flex items-center justify-between border-b border-[#DED9CE] pb-4">
              <div>
                <h3 className="font-display text-base font-bold text-[#171A18]">
                  Live Production Firestore Workspace
                </h3>
                <p className="text-[#5C635D] mt-1">
                  Separate from the Synthetic Sandbox above. Authenticated Google accounts store persistent records in Firestore protected by hardened security rules.
                </p>
              </div>
              {prodState.isAuthenticated ? (
                <button
                  type="button"
                  onClick={prodState.onSignOut}
                  className="px-3 py-1.5 border border-[#DED9CE] rounded hover:bg-[#F5F3EE]"
                >
                  Sign Out ({prodState.userProfile?.email})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={prodState.onGoogleSignIn}
                  className="px-4 py-2 font-semibold bg-[#143D2B] text-[#F5F3EE] rounded"
                >
                  Sign In with Google
                </button>
              )}
            </div>

            {prodState.isAuthenticated && prodState.userProfile && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 bg-[#F5F3EE] rounded border border-[#DED9CE]">
                  <div>
                    <div className="text-[#5C635D]">UID</div>
                    <div className="font-mono break-all mt-0.5">{prodState.userProfile.uid}</div>
                  </div>
                  <div>
                    <div className="text-[#5C635D]">Assigned Role</div>
                    <div className="font-mono font-semibold mt-0.5">{prodState.userProfile.role}</div>
                  </div>
                  <div>
                    <div className="text-[#5C635D]">Firestore Organizations Owned</div>
                    <div className="font-mono font-semibold mt-0.5 tabular-nums">{prodState.prodOrgs.length}</div>
                  </div>
                </div>

                {prodState.prodOrgs.length > 0 && (
                  <div className="space-y-2">
                    <div className="font-semibold text-[#171A18]">Your Registered Firestore Organizations</div>
                    {prodState.prodOrgs.map((o) => (
                      <div key={o.orgId} className="p-3 bg-[#F5F3EE] border border-[#DED9CE] rounded flex items-center justify-between">
                        <span>{o.name} ({o.category})</span>
                        <StatusTag status={o.trustStatus} />
                      </div>
                    ))}
                  </div>
                )}

                <div className="pt-2 border-t border-[#DED9CE] space-y-2">
                  <div className="font-semibold text-[#171A18]">Submit Persistent Firestore Grievance</div>
                  <div className="flex gap-2">
                    <input
                      value={prodGrievanceText}
                      onChange={(e) => setProdGrievanceText(e.target.value)}
                      placeholder="Describe correction or grievance..."
                      className="flex-1 px-3 py-2 bg-[#F5F3EE] border border-[#DED9CE] rounded"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (prodGrievanceText.trim().length < 5) return;
                        await prodState.onSubmitProdGrievance(prodGrievanceText);
                        setProdGrievanceText('');
                      }}
                      className="px-4 py-2 font-semibold bg-[#143D2B] text-[#F5F3EE] rounded"
                    >
                      Save to Firestore
                    </button>
                  </div>
                  {prodState.prodGrievances.map((g) => (
                    <div key={g.grievanceId} className="p-2.5 bg-[#F5F3EE] rounded border border-[#DED9CE] flex justify-between">
                      <span>{g.summary}</span>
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
