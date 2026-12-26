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
  Activity,
  AlertTriangle,
  Award,
  Building2,
  CheckCircle2,
  Database,
  Download,
  Eye,
  FileCheck2,
  Fingerprint,
  KeyRound,
  Lock,
  RefreshCcw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Zap,
} from 'lucide-react';
import type { ActorHeaders, DemoOverviewResponse } from '../api/demoClient.ts';
import { demoApi } from '../api/demoClient.ts';
import { StatusTag } from '../components/StatusTag.tsx';
import type { TestScenarioResult } from '../shared/types.ts';

type AdminTab =
  | 'overview'
  | 'organizations'
  | 'security'
  | 'privacy'
  | 'regulatory'
  | 'vault'
  | 'audit_logs'
  | 'risk'
  | 'reports'
  | 'settings';

interface AdminDashboardPageProps {
  data: DemoOverviewResponse;
  actor: ActorHeaders;
  onRefresh: () => void;
}

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({
  data,
  actor,
  onRefresh,
}) => {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [vaultCheck, setVaultCheck] = useState<{ intact: boolean; reason: string } | null>(null);
  const [scenarios, setScenarios] = useState<TestScenarioResult[] | null>(null);

  const anomalyChartData = useMemo(
    () =>
      data.anomalySignals.map((a) => ({
        org: a.affectedOrgId,
        iForest: Math.round(a.isolationForestScore * 100),
        combined: Math.round(a.anomalyScore * 100),
      })),
    [data.anomalySignals]
  );

  const handleOrgTrustChange = async (orgId: string, trustStatus: 'verified' | 'suspended') => {
    setBusy(true);
    setFeedback(null);
    try {
      await demoApi.updateOrgTrust(orgId, trustStatus, actor);
      setFeedback({ type: 'ok', text: `Organization ${orgId} status set to ${trustStatus}.` });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Action failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleReviewAnomaly = async (id: string, status: 'UNDER_HUMAN_REVIEW' | 'ESCALATED' | 'DISMISSED') => {
    setBusy(true);
    setFeedback(null);
    try {
      await demoApi.reviewAnomaly(id, status, `Platform Admin set ${status}`, actor);
      setFeedback({ type: 'ok', text: `Anomaly signal ${id} marked ${status}.` });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Action failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyVault = async (simulateTamper: boolean) => {
    setBusy(true);
    try {
      const res = await demoApi.verifyEvidence(simulateTamper);
      setVaultCheck(res.integrity);
    } finally {
      setBusy(false);
    }
  };

  const tabs: Array<{ id: AdminTab; label: string; icon: React.ElementType }> = [
    { id: 'overview', label: 'Platform Overview', icon: ShieldCheck },
    { id: 'organizations', label: 'Organization Management', icon: Building2 },
    { id: 'security', label: 'Security Intelligence', icon: Activity },
    { id: 'privacy', label: 'Privacy Governance', icon: Scale },
    { id: 'regulatory', label: 'Regulatory Assessments', icon: FileCheck2 },
    { id: 'vault', label: 'Evidence Vault', icon: Database },
    { id: 'audit_logs', label: 'Audit Logs', icon: Eye },
    { id: 'risk', label: 'Risk Monitoring', icon: ShieldAlert },
    { id: 'reports', label: 'Reports & Scenarios', icon: Zap },
    { id: 'settings', label: 'System Settings', icon: KeyRound },
  ];

  return (
    <div className="space-y-6 domain-security">
      {/* Header Banner - SOC Control Center Styling */}
      <div className="glass-panel rounded-2xl border border-purple-500/30 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-r from-purple-950/60 via-slate-900 to-slate-950 shadow-2xl">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono font-bold text-purple-400 mb-1">
            <ShieldCheck className="w-4 h-4 text-purple-400" />
            CYBERSECURITY SOC & ENTERPRISE GOVERNANCE CONTROL CENTER
          </div>
          <h1 className="font-display text-2xl font-extrabold text-white tracking-tight">
            Platform Administrator Governance Console
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Multi-Tenant Organization Oversight · Cryptographic Vault Verification · DPDP Act 2023 Readiness
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleVerifyVault(false)}
            className="px-3.5 py-2 text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white rounded-xl shadow-lg transition-colors flex items-center gap-1.5"
          >
            <Database className="w-3.5 h-3.5" />
            <span>Verify Evidence Vault</span>
          </button>
        </div>
      </div>

      {/* Horizontal Sub-Navigation Tabs */}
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
                  ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40 shadow-lg'
                  : 'bg-slate-900/60 border border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5 text-purple-400" />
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
              <div className="text-xs text-slate-400 font-semibold">Total Organizations</div>
              <div className="font-display text-3xl font-extrabold text-white mt-1 tabular-nums">{data.organizations.length}</div>
              <div className="text-[11px] text-emerald-400 font-mono mt-1">{data.organizations.filter(o => o.trustStatus === 'verified').length} Verified</div>
            </div>
            <div className="glass-card rounded-2xl p-5 border border-slate-800">
              <div className="text-xs text-slate-400 font-semibold">Active Projects</div>
              <div className="font-display text-3xl font-extrabold text-sky-400 mt-1 tabular-nums">{data.projects.length}</div>
              <div className="text-[11px] text-slate-400 font-mono mt-1">{data.workers.length} Workforce Records</div>
            </div>
            <div className="glass-card rounded-2xl p-5 border border-slate-800">
              <div className="text-xs text-slate-400 font-semibold">Security Signals</div>
              <div className="font-display text-3xl font-extrabold text-purple-400 mt-1 tabular-nums">{data.anomalySignals.length}</div>
              <div className="text-[11px] text-amber-400 font-mono mt-1">{data.anomalySignals.filter(a => a.reviewStatus === 'OPEN').length} Open Reviews</div>
            </div>
            <div className="glass-card rounded-2xl p-5 border border-slate-800">
              <div className="text-xs text-slate-400 font-semibold">DPDP Readiness</div>
              <div className="font-display text-3xl font-extrabold text-emerald-400 mt-1 tabular-nums">{data.regulatory.readinessSummary.overallCoveragePct}%</div>
              <div className="text-[11px] text-slate-400 font-mono mt-1">{data.evidenceVault.records.length} Vault Events</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="glass-card rounded-2xl p-5 border border-slate-800">
              <h3 className="font-display text-sm font-bold text-white mb-4">ML Isolation Forest vs LOF Anomaly Risk Scores</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={anomalyChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="org" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#94A3B8' }} />
                    <Tooltip contentStyle={{ backgroundColor: '#0F172A', borderColor: '#334155', borderRadius: '8px', color: '#FFF' }} />
                    <Bar dataKey="iForest" name="iForest %" fill="#C4B5FD" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="combined" name="Combined %" fill="#7C3AED" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-5 border border-slate-800 space-y-3">
              <h3 className="font-display text-sm font-bold text-white">Active Critical Security Telemetry</h3>
              <div className="space-y-2.5">
                {data.anomalySignals.slice(0, 4).map((sig) => (
                  <div key={sig.id} className="p-3 bg-slate-900 border border-slate-800 rounded-xl text-xs space-y-1">
                    <div className="flex items-center justify-between font-mono">
                      <span className="font-bold text-purple-400">{sig.id} · {sig.affectedOrgName}</span>
                      <StatusTag status={sig.reviewStatus} />
                    </div>
                    <div className="text-slate-300 text-[11px]">{sig.explanation}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ORGANIZATIONS */}
      {tab === 'organizations' && (
        <div className="glass-panel rounded-2xl border border-slate-800 overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900 border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-3.5 px-4 font-semibold">Organization</th>
                <th className="py-3.5 px-4 font-semibold">Category</th>
                <th className="py-3.5 px-4 font-semibold">GSTIN / CIN</th>
                <th className="py-3.5 px-4 font-semibold">Trust Status</th>
                <th className="py-3.5 px-4 font-semibold">Platform Action</th>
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

      {/* TAB 3: SECURITY INTELLIGENCE */}
      {(tab === 'security' || tab === 'risk') && (
        <div className="space-y-4">
          <div className="glass-panel rounded-2xl border border-slate-800 p-5 flex items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-base font-bold text-white">
                Behavioral Anomaly Detection Engine (Isolation Forest & LOF)
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Scans request frequency, data volume, off-hours ratios, and cross-project probes. Human review required; automated discipline forbidden.
              </p>
            </div>
            <button
              type="button"
              onClick={() => demoApi.simulateAnomalyProbe(actor).then(onRefresh)}
              className="px-3.5 py-2 text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white rounded-xl shadow-lg transition-colors whitespace-nowrap"
            >
              Simulate Anomalous Probe
            </button>
          </div>

          {data.anomalySignals.map((a) => (
            <div key={a.id} className="glass-card rounded-2xl p-5 text-xs space-y-3 border border-slate-800">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-mono font-bold text-sm text-purple-400">{a.id}</span>
                  <span className="mx-2 text-slate-500">·</span>
                  <span className="font-semibold text-white">{a.affectedOrgName}</span>
                </div>
                <StatusTag status={a.reviewStatus} />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono bg-slate-900 p-3 rounded-xl border border-slate-800 text-slate-300">
                <div>Combined: <span className="text-amber-400 font-bold">{a.anomalyScore}</span></div>
                <div>iForest: <span className="text-purple-400">{a.isolationForestScore}</span></div>
                <div>LOF: <span className="text-sky-400">{a.lofScore}</span></div>
                <div>Z-Max: <span className="text-emerald-400">{a.zScoreMax}</span></div>
              </div>
              <p className="text-slate-300">{a.explanation}</p>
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
                  Escalate
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleReviewAnomaly(a.id, 'DISMISSED')}
                  className="px-3 py-1.5 border border-emerald-500/40 text-emerald-400 rounded-lg hover:bg-emerald-950/40"
                >
                  Dismiss
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 4: REGULATORY & PRIVACY */}
      {(tab === 'privacy' || tab === 'regulatory') && (
        <div className="space-y-4">
          <div className="p-4 bg-purple-950/40 border border-purple-500/30 rounded-2xl text-xs text-purple-200">
            {data.regulatory.readinessSummary.disclaimer}
          </div>
          <div className="glass-panel rounded-2xl border border-slate-800 overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900 border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="py-3.5 px-4 font-semibold">Source & Provision</th>
                  <th className="py-3.5 px-4 font-semibold">Requirement Title</th>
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

      {/* TAB 5: EVIDENCE VAULT */}
      {tab === 'vault' && (
        <div className="glass-panel rounded-2xl border border-slate-800 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-white">Cryptographic Evidence Vault</h3>
              <p className="text-xs text-slate-400">
                Sequence-linked SHA-256 append-only chain with HMAC-SHA256 & Ed25519 signed checkpoints.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handleVerifyVault(false)}
                className="px-3.5 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-slate-950 rounded-xl"
              >
                Verify Live Chain
              </button>
              <button
                type="button"
                onClick={() => handleVerifyVault(true)}
                className="px-3.5 py-2 text-xs font-bold border border-rose-500/40 text-rose-300 rounded-xl hover:bg-rose-950/40"
              >
                Test Tamper Detection
              </button>
            </div>
          </div>

          {vaultCheck && (
            <div className={`p-4 rounded-xl border text-xs ${vaultCheck.intact ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200' : 'bg-rose-950/60 border-rose-500/40 text-rose-200'}`}>
              <span className="font-bold font-mono">{vaultCheck.intact ? 'INTACT:' : 'TAMPER DETECTED:'}</span> {vaultCheck.reason}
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
                {data.evidenceVault.records.map((ev) => (
                  <tr key={ev.id} className="hover:bg-slate-900/50">
                    <td className="py-2.5 px-3 font-mono font-bold text-purple-400 tabular-nums">#{ev.sequence}</td>
                    <td className="py-2.5 px-3 font-mono text-emerald-400">{ev.eventType}</td>
                    <td className="py-2.5 px-3 font-mono text-sky-400">{ev.actorRole}</td>
                    <td className="py-2.5 px-3 text-slate-200">{ev.summary}</td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-400">{ev.recordHash.slice(0, 18)}...</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 6: REPORTS & SCENARIOS */}
      {tab === 'reports' && (
        <div className="glass-panel rounded-2xl border border-slate-800 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-white">13-Scenario Verification Suite</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Executes cryptography, Bitstring revocations, policy gateway narrowing, evidence tamper checks, and ML anomaly scoring.
              </p>
            </div>
            <button
              type="button"
              onClick={() => demoApi.runScenarios().then((r) => setScenarios(r.scenarios))}
              className="px-4 py-2.5 text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white rounded-xl shadow-lg"
            >
              Run All 13 Scenarios
            </button>
          </div>

          {scenarios && (
            <div className="overflow-x-auto border border-slate-800 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900 border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">Code</th>
                    <th className="py-2.5 px-3 font-semibold">Scenario</th>
                    <th className="py-2.5 px-3 font-semibold">Actual Output</th>
                    <th className="py-2.5 px-3 font-semibold">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {scenarios.map((s) => (
                    <tr key={s.code} className="hover:bg-slate-900/50">
                      <td className="py-2.5 px-3 font-mono font-bold text-purple-400">{s.code}</td>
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

      {/* TAB 7: AUDIT LOGS & SETTINGS */}
      {(tab === 'audit_logs' || tab === 'settings') && (
        <div className="glass-panel rounded-2xl border border-slate-800 overflow-hidden p-6 space-y-4">
          <h3 className="font-display text-base font-bold text-white">System Settings & Audit Event Feed</h3>
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900 border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-3 px-4 font-semibold">Timestamp</th>
                <th className="py-3 px-4 font-semibold">Event Type</th>
                <th className="py-3 px-4 font-semibold">Actor Role</th>
                <th className="py-3 px-4 font-semibold">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {data.evidenceVault.records.map((ev) => (
                <tr key={ev.id} className="hover:bg-slate-900/50">
                  <td className="py-3 px-4 font-mono tabular-nums text-slate-400">{ev.timestamp.slice(0, 19)}</td>
                  <td className="py-3 px-4 font-mono font-bold text-emerald-400">{ev.eventType}</td>
                  <td className="py-3 px-4 font-mono text-purple-400">{ev.actorRole}</td>
                  <td className="py-3 px-4 text-slate-200">{ev.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
