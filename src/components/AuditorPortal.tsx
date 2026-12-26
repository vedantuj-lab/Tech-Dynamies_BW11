import React, { useState } from 'react';
import type { ActorHeaders, DemoOverviewResponse } from '../api/demoClient.ts';
import { demoApi } from '../api/demoClient.ts';
import type { TestScenarioResult } from '../shared/types.ts';
import { StatusTag } from './StatusTag.tsx';

type AuditorTab =
  | 'assessment'
  | 'controls'
  | 'evidence'
  | 'access'
  | 'retention'
  | 'security'
  | 'findings'
  | 'scenarios';

interface AuditorPortalProps {
  data: DemoOverviewResponse;
  actor: ActorHeaders;
  onRefresh: () => void;
}

export const AuditorPortal: React.FC<AuditorPortalProps> = ({ data, actor, onRefresh }) => {
  const [tab, setTab] = useState<AuditorTab>('scenarios');
  const [verifyRes, setVerifyRes] = useState<{
    intact: boolean;
    reason: string;
    simulatedTamper: boolean;
  } | null>(null);
  const [scenarios, setScenarios] = useState<TestScenarioResult[] | null>(null);
  const [busy, setBusy] = useState(false);

  const handleVerifyVault = async (simulateTamper: boolean) => {
    setBusy(true);
    try {
      const res = await demoApi.verifyEvidence(simulateTamper);
      setVerifyRes({
        intact: res.integrity.intact,
        reason: res.integrity.reason,
        simulatedTamper: res.simulatedTamper,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCheckpoint = async () => {
    setBusy(true);
    try {
      await demoApi.createCheckpoint(actor);
      onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleRunScenarios = async () => {
    setBusy(true);
    try {
      const res = await demoApi.runScenarios();
      setScenarios(res.scenarios);
    } finally {
      setBusy(false);
    }
  };

  const tabs: Array<{ id: AuditorTab; label: string }> = [
    { id: 'scenarios', label: '13-Scenario Verification' },
    { id: 'controls', label: 'Regulatory Controls' },
    { id: 'evidence', label: 'Evidence Verification' },
    { id: 'assessment', label: 'Organization Assessment' },
    { id: 'access', label: 'Access History' },
    { id: 'retention', label: 'Retention Evidence' },
    { id: 'security', label: 'Security Events' },
    { id: 'findings', label: 'Findings & Reports' },
  ];

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-2xl border border-slate-800 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono font-bold text-amber-400">Read-Only Independent Auditor Portal</p>
          <h2 className="font-display text-xl font-bold text-white mt-1">
            DPDP Readiness, Cryptographic Vault & Control Verification
          </h2>
          <p className="text-xs text-slate-400 mt-1 leading-relaxed">
            Auditors can verify evidence checkpoints and execute governance assessments without modifying operational worker or contractor records.
          </p>
        </div>
        <div className="text-right font-mono text-xs tabular-nums">
          <div className="text-slate-400 font-semibold">Evidence Coverage</div>
          <div className="text-3xl font-extrabold text-emerald-400 mt-0.5">
            {data.regulatory.readinessSummary.overallCoveragePct}%
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-slate-800 pb-3">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-xl transition-all whitespace-nowrap ${
              tab === t.id
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30 shadow-md'
                : 'bg-slate-900/60 border border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'scenarios' && (
        <div className="glass-panel rounded-2xl border border-slate-800 p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-base font-bold text-white">
                Executable Security, Privacy & Lifecycle Verification Suite (13 Scenarios)
              </h3>
              <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                Executes live backend cryptography, Bitstring revocation checks, policy gateway narrowing, evidence tamper detection, ML anomaly scoring, and cross-tenant denial.
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={handleRunScenarios}
              className="px-4 py-2.5 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl shadow-lg transition-colors whitespace-nowrap"
            >
              {busy ? 'Executing Suite...' : 'Run All 13 Test Scenarios'}
            </button>
          </div>

          {scenarios && (
            <div className="overflow-x-auto border border-slate-800 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900 border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="py-3 px-3 font-semibold">Code</th>
                    <th className="py-3 px-3 font-semibold">Scenario</th>
                    <th className="py-3 px-3 font-semibold">Module</th>
                    <th className="py-3 px-3 font-semibold">Expected</th>
                    <th className="py-3 px-3 font-semibold">Actual Output</th>
                    <th className="py-3 px-3 font-semibold">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {scenarios.map((s) => (
                    <tr key={s.code} className="hover:bg-slate-900/50">
                      <td className="py-2.5 px-3 font-mono font-bold text-sky-400">{s.code}</td>
                      <td className="py-2.5 px-3 font-medium text-white">{s.title}</td>
                      <td className="py-2.5 px-3 text-slate-400">{s.module}</td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-400">{s.expectedOutcome}</td>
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

      {tab === 'controls' && (
        <div className="space-y-4">
          <div className="p-4 bg-purple-950/40 border border-purple-500/30 rounded-2xl text-xs text-purple-200">
            {data.regulatory.readinessSummary.disclaimer}
          </div>
          <div className="glass-panel rounded-2xl border border-slate-800 overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900 border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="py-3.5 px-4 font-semibold">Control</th>
                  <th className="py-3.5 px-4 font-semibold">Source & Section</th>
                  <th className="py-3.5 px-4 font-semibold">Commencement Status</th>
                  <th className="py-3.5 px-4 font-semibold">Coverage</th>
                  <th className="py-3.5 px-4 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {data.regulatory.controls.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-900/50">
                    <td className="py-3 px-4 font-bold text-white">{c.title}</td>
                    <td className="py-3 px-4">
                      <div className="text-slate-200">{c.source}</div>
                      <div className="text-slate-400 font-mono text-[11px]">{c.sectionOrRule}</div>
                    </td>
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

      {tab === 'evidence' && (
        <div className="glass-panel rounded-2xl border border-slate-800 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-white">
                Cryptographic Evidence Vault Verification
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Verifies sequential SHA-256 chain integrity against independent HMAC-SHA256 & Ed25519 checkpoints.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleVerifyVault(false)}
                className="px-3.5 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-slate-950 rounded-xl transition-colors"
              >
                Verify Live Chain
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleVerifyVault(true)}
                className="px-3.5 py-2 text-xs font-bold border border-rose-500/40 text-rose-300 rounded-xl hover:bg-rose-950/40 transition-colors"
              >
                Simulate Record Tamper
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleCreateCheckpoint}
                className="px-3.5 py-2 text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl transition-colors"
              >
                Sign New Checkpoint
              </button>
            </div>
          </div>

          {verifyRes && (
            <div
              className={`p-4 rounded-xl border text-xs ${
                verifyRes.intact
                  ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
                  : 'bg-rose-950/60 border-rose-500/40 text-rose-200'
              }`}
            >
              <span className="font-bold font-mono">{verifyRes.intact ? 'INTACT:' : 'TAMPER DETECTED:'}</span> {verifyRes.reason}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.evidenceVault.checkpoints.map((chk) => (
              <div key={chk.checkpointId} className="p-4 bg-slate-900 border border-slate-800 rounded-xl text-xs space-y-1.5">
                <div className="font-mono font-bold text-amber-400">{chk.checkpointId} · Up to Seq #{chk.upToSequence}</div>
                <div className="font-mono text-[11px] text-slate-400 break-all">Head: {chk.headHash}</div>
                <div className="font-mono text-[11px] text-slate-400 break-all">HMAC: {chk.hmacSignature.slice(0, 32)}...</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'assessment' && (
        <div className="glass-panel rounded-2xl border border-slate-800 overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900 border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-3.5 px-4 font-semibold">Organization</th>
                <th className="py-3.5 px-4 font-semibold">Category</th>
                <th className="py-3.5 px-4 font-semibold">State</th>
                <th className="py-3.5 px-4 font-semibold">Projects</th>
                <th className="py-3.5 px-4 font-semibold">Trust Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {data.organizations.map((o) => (
                <tr key={o.id} className="hover:bg-slate-900/50">
                  <td className="py-3 px-4 font-bold text-white">{o.name}</td>
                  <td className="py-3 px-4 font-mono text-slate-300">{o.category}</td>
                  <td className="py-3 px-4 text-slate-300">{o.state}</td>
                  <td className="py-3 px-4 font-mono tabular-nums text-slate-300">{o.projectIds.length}</td>
                  <td className="py-3 px-4"><StatusTag status={o.trustStatus} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'access' && (
        <div className="glass-panel rounded-2xl border border-slate-800 overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900 border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-3.5 px-4 font-semibold">Request ID</th>
                <th className="py-3.5 px-4 font-semibold">Requester</th>
                <th className="py-3.5 px-4 font-semibold">Lawful Basis</th>
                <th className="py-3.5 px-4 font-semibold">Policy Trace</th>
                <th className="py-3.5 px-4 font-semibold">Decision</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {data.dataRequests.map((r) => (
                <tr key={r.id} className="hover:bg-slate-900/50">
                  <td className="py-3 px-4 font-mono font-bold text-sky-400">{r.id}</td>
                  <td className="py-3 px-4 text-white font-medium">{r.requesterOrgName}</td>
                  <td className="py-3 px-4 font-mono text-slate-300">{r.lawfulBasis}</td>
                  <td className="py-3 px-4 text-slate-400 text-[11px]">{r.policyTrace[0]}</td>
                  <td className="py-3 px-4"><StatusTag status={r.decision} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'retention' && (
        <div className="glass-panel rounded-2xl border border-slate-800 overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900 border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-3.5 px-4 font-semibold">Task ID</th>
                <th className="py-3.5 px-4 font-semibold">Worker</th>
                <th className="py-3.5 px-4 font-semibold">Action Distinction</th>
                <th className="py-3.5 px-4 font-semibold">Legal Hold</th>
                <th className="py-3.5 px-4 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {data.deletionTasks.map((t) => (
                <tr key={t.id} className="hover:bg-slate-900/50">
                  <td className="py-3 px-4 font-mono font-bold text-amber-400">{t.id}</td>
                  <td className="py-3 px-4 font-mono text-slate-300">{t.workerId}</td>
                  <td className="py-3 px-4 font-mono text-sky-400">{t.actionType}</td>
                  <td className="py-3 px-4 text-slate-300">{t.legalHold ? `Yes (${t.legalHoldReason})` : 'No'}</td>
                  <td className="py-3 px-4"><StatusTag status={t.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {(tab === 'security' || tab === 'findings') && (
        <div className="glass-panel rounded-2xl border border-slate-800 p-6 space-y-4">
          <h3 className="font-display text-base font-bold text-white">Security & Regulatory Findings</h3>
          <div className="space-y-3">
            {data.anomalySignals.map((a) => (
              <div key={a.id} className="p-4 bg-slate-900 border border-slate-800 rounded-xl text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-indigo-400">{a.investigationRef} · {a.affectedOrgName}</span>
                  <StatusTag status={a.reviewStatus} />
                </div>
                <div className="font-mono text-slate-400">
                  Score: <span className="text-amber-400 font-bold">{a.anomalyScore}</span> (iForest {a.isolationForestScore} · LOF {a.lofScore} · Z-max {a.zScoreMax})
                </div>
                <p className="text-slate-300">{a.explanation}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
