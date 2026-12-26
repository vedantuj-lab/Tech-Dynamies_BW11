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
import {
  Award,
  Building2,
  CheckCircle2,
  Clock,
  Eye,
  FileCheck2,
  Fingerprint,
  HardHat,
  Lock,
  LogOut,
  RefreshCcw,
  ShieldCheck,
  UserCheck,
  Users,
  Zap,
} from 'lucide-react';
import type { ActorHeaders, DemoOverviewResponse } from '../api/demoClient.ts';
import { demoApi } from '../api/demoClient.ts';
import { StatusTag } from '../components/StatusTag.tsx';

type OrgTab =
  | 'overview'
  | 'projects'
  | 'workforce'
  | 'assignments'
  | 'verification'
  | 'access_requests'
  | 'data_requests'
  | 'authorizations'
  | 'expiry'
  | 'history';

interface OrganizationDashboardPageProps {
  data: DemoOverviewResponse;
  actor: ActorHeaders;
  onRefresh: () => void;
}

export const OrganizationDashboardPage: React.FC<OrganizationDashboardPageProps> = ({
  data,
  actor,
  onRefresh,
}) => {
  const [tab, setTab] = useState<OrgTab>('overview');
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

  const tradeCategoryStats = useMemo(() => {
    const map = new Map<string, number>();
    for (const w of data.workers) {
      map.set(w.primaryTrade, (map.get(w.primaryTrade) ?? 0) + 1);
    }
    return Array.from(map.entries()).map(([trade, count]) => ({
      trade: trade.split(' ')[0],
      count,
    }));
  }, [data.workers]);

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
        text: `Data Request ${res.dataRequest.id} evaluated -> Decision: ${res.dataRequest.decision} (Approved: ${res.dataRequest.approvedClaims.join(', ') || 'None'}, Blocked PII: ${res.dataRequest.blockedClaims.join(', ') || 'None'})`,
      });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Evaluation failed.' });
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
        text: `Worker ${workerId} exited ${projectId}. Revoked gate authorization; preserved wallet credentials & active projects. Retention Task ${res.deletionTask.id} created.`,
      });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Exit project failed.' });
    } finally {
      setBusy(false);
    }
  };

  const tabs: Array<{ id: OrgTab; label: string; icon: React.ElementType }> = [
    { id: 'overview', label: 'Organization Overview', icon: Building2 },
    { id: 'projects', label: 'Projects', icon: HardHat },
    { id: 'workforce', label: 'Workforce', icon: Users },
    { id: 'assignments', label: 'Worker Assignments', icon: UserCheck },
    { id: 'verification', label: 'Credential Verification', icon: ShieldCheck },
    { id: 'access_requests', label: 'Site Access Requests', icon: Lock },
    { id: 'data_requests', label: 'Data Requests', icon: FileCheck2 },
    { id: 'authorizations', label: 'Authorizations', icon: Zap },
    { id: 'expiry', label: 'Credential Expiry', icon: Clock },
    { id: 'history', label: 'Activity History', icon: Eye },
  ];

  return (
    <div className="space-y-6 domain-workforce">
      {/* Header Banner - Construction Operations Center Styling */}
      <div className="glass-panel rounded-2xl border border-emerald-500/30 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-r from-emerald-950/80 via-slate-900 to-slate-950 shadow-2xl">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono font-bold text-emerald-400 mb-1">
            <HardHat className="w-4 h-4 text-emerald-400" />
            ENTERPRISE CONSTRUCTION OPERATIONS & EPC WORKFORCE PLATFORM
          </div>
          <h1 className="font-display text-2xl font-extrabold text-white tracking-tight">
            Organization Operations Dashboard
          </h1>
          <p className="text-xs text-slate-300 mt-1">
            Contractor EPC Site Governance · Workforce Assignments · Gate Credential Verifications
          </p>
        </div>
      </div>

      {/* Horizontal Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-800 pb-3">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-xl transition-all flex items-center gap-2 whitespace-nowrap ${
                tab === t.id
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-lg'
                  : 'bg-slate-900/60 border border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5 text-emerald-400" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {feedback && (
        <div className={`p-3.5 rounded-xl border text-xs ${feedback.type === 'ok' ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200' : 'bg-rose-950/60 border-rose-500/40 text-rose-200'}`}>
          {feedback.text}
        </div>
      )}

      {/* TAB 1: OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="glass-card rounded-2xl p-5 border border-slate-800">
              <div className="text-xs text-slate-400 font-semibold">Active Construction Projects</div>
              <div className="font-display text-3xl font-extrabold text-emerald-400 mt-1 tabular-nums">{data.projects.length}</div>
              <div className="text-[11px] text-slate-400 font-mono mt-1">Multi-Site EPC Projects</div>
            </div>
            <div className="glass-card rounded-2xl p-5 border border-slate-800">
              <div className="text-xs text-slate-400 font-semibold">Total Assigned Workforce</div>
              <div className="font-display text-3xl font-extrabold text-sky-400 mt-1 tabular-nums">{data.workers.length}</div>
              <div className="text-[11px] text-emerald-400 font-mono mt-1">Active Pairwise DIDs</div>
            </div>
            <div className="glass-card rounded-2xl p-5 border border-slate-800">
              <div className="text-xs text-slate-400 font-semibold">Verified Credentials</div>
              <div className="font-display text-3xl font-extrabold text-white mt-1 tabular-nums">{data.credentials.filter(c => c.lifecycleStatus === 'active').length}</div>
              <div className="text-[11px] text-amber-400 font-mono mt-1">Active W3C Credentials</div>
            </div>
            <div className="glass-card rounded-2xl p-5 border border-slate-800">
              <div className="text-xs text-slate-400 font-semibold">Purpose Data Requests</div>
              <div className="font-display text-3xl font-extrabold text-purple-400 mt-1 tabular-nums">{data.dataRequests.length}</div>
              <div className="text-[11px] text-emerald-400 font-mono mt-1">{data.dataRequests.filter(r => r.decision === 'APPROVED').length} Approved</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="glass-card rounded-2xl p-5 border border-slate-800">
              <h3 className="font-display text-sm font-bold text-white mb-4">Workforce Distribution by Primary Trade</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={tradeCategoryStats}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="trade" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} />
                    <Tooltip contentStyle={{ backgroundColor: '#0F172A', borderColor: '#334155', borderRadius: '8px', color: '#FFF' }} />
                    <Bar dataKey="count" fill="#059669" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-5 border border-slate-800 space-y-3">
              <h3 className="font-display text-sm font-bold text-white">Active Construction Projects Overview</h3>
              <div className="space-y-2.5">
                {data.projects.map((p) => (
                  <div key={p.id} className="p-3.5 bg-slate-900 border border-slate-800 rounded-xl text-xs space-y-1">
                    <div className="flex items-center justify-between font-mono">
                      <span className="font-bold text-emerald-400">{p.code} · {p.name}</span>
                      <StatusTag status={p.status} />
                    </div>
                    <div className="text-slate-400 text-[11px]">{p.location} · {p.workerCount} Workers · {p.contractorOrgIds.length} Contractors</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PROJECTS */}
      {tab === 'projects' && (
        <div className="glass-panel rounded-2xl border border-slate-800 overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900 border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-3.5 px-4 font-semibold">Code</th>
                <th className="py-3.5 px-4 font-semibold">Project Name</th>
                <th className="py-3.5 px-4 font-semibold">Location</th>
                <th className="py-3.5 px-4 font-semibold">Contractor Orgs</th>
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
                  <td className="py-3 px-4 font-mono text-slate-300">{p.contractorOrgIds.length} Orgs</td>
                  <td className="py-3 px-4 font-mono text-slate-300">{p.workerCount} Workers</td>
                  <td className="py-3 px-4"><StatusTag status={p.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: WORKFORCE & ASSIGNMENTS */}
      {(tab === 'workforce' || tab === 'assignments' || tab === 'authorizations') && (
        <div className="glass-panel rounded-2xl border border-slate-800 p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-white">
                Workforce Pairwise Identities & Cross-Project Authorizations
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Exiting a project revokes gate authorization while preserving wallet qualifications & other active project accesses.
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

      {/* TAB 4: DATA REQUESTS & GATE VERIFICATION */}
      {(tab === 'verification' || tab === 'access_requests' || tab === 'data_requests') && (
        <div className="space-y-6">
          <form onSubmit={handleSubmitDataRequest} className="glass-panel rounded-2xl border border-slate-800 p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-white">
              Purpose-Bound Data Exchange Gateway Tester
            </h3>
            <p className="text-xs text-slate-400">
              Evaluates requester authentication, org trust status, project authorization, purpose necessity, and strips excessive PII (Aadhaar/Bank numbers).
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
              Evaluate Gateway Policy Request
            </button>
          </form>

          <div className="glass-panel rounded-2xl border border-slate-800 overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900 border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="py-3.5 px-4 font-semibold">ID</th>
                  <th className="py-3.5 px-4 font-semibold">Requester</th>
                  <th className="py-3.5 px-4 font-semibold">Approved Claims</th>
                  <th className="py-3.5 px-4 font-semibold">Blocked Claims</th>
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

      {/* TAB 5: CREDENTIAL EXPIRY & ACTIVITY HISTORY */}
      {(tab === 'expiry' || tab === 'history') && (
        <div className="glass-panel rounded-2xl border border-slate-800 overflow-hidden p-6 space-y-4">
          <h3 className="font-display text-base font-bold text-white">Credential Validity & Activity Feed</h3>
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900 border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-3 px-4 font-semibold">Credential ID</th>
                <th className="py-3 px-4 font-semibold">Worker ID</th>
                <th className="py-3 px-4 font-semibold">Category</th>
                <th className="py-3 px-4 font-semibold">Expiration Date</th>
                <th className="py-3 px-4 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {data.credentials.map((c) => (
                <tr key={c.id} className="hover:bg-slate-900/50">
                  <td className="py-3 px-4 font-mono font-bold text-emerald-400">{c.id}</td>
                  <td className="py-3 px-4 font-mono text-slate-300">{c.credentialSubject.workerId}</td>
                  <td className="py-3 px-4 text-white font-medium">{c.credentialSubject.category}</td>
                  <td className="py-3 px-4 font-mono text-slate-400">{c.expirationDate.slice(0, 10)}</td>
                  <td className="py-3 px-4"><StatusTag status={c.lifecycleStatus} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
