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
      <div className="bg-white border border-[#DED9CE] rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono text-[#9A7B4F]">Read-Only Independent Auditor Portal</p>
          <h2 className="font-display text-xl font-bold text-[#171A18] mt-0.5">
            DPDP Readiness, Cryptographic Vault & Control Verification
          </h2>
          <p className="text-xs text-[#5C635D] mt-1">
            Auditors can verify evidence checkpoints and execute governance assessments without modifying operational worker or contractor records.
          </p>
        </div>
        <div className="text-right font-mono text-xs tabular-nums">
          <div className="text-[#5C635D]">Evidence Coverage</div>
          <div className="text-2xl font-bold text-[#143D2B]">
            {data.regulatory.readinessSummary.overallCoveragePct}%
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-[#DED9CE] pb-3">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              tab === t.id
                ? 'bg-[#143D2B] text-[#F5F3EE]'
                : 'bg-white border border-[#DED9CE] text-[#373D38] hover:bg-[#ECE9E1]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'scenarios' && (
        <div className="bg-white border border-[#DED9CE] rounded-lg p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-base font-bold text-[#171A18]">
                Executable Security, Privacy & Lifecycle Verification Suite (13 Scenarios)
              </h3>
              <p className="text-xs text-[#5C635D] mt-1">
                Executes live backend cryptography, Bitstring revocation checks, policy gateway narrowing, evidence tamper detection, ML anomaly scoring, and cross-tenant denial.
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={handleRunScenarios}
              className="px-4 py-2 text-xs font-semibold bg-[#143D2B] text-[#F5F3EE] rounded hover:bg-[#0F3022] whitespace-nowrap"
            >
              {busy ? 'Executing Suite...' : 'Run All 13 Test Scenarios'}
            </button>
          </div>

          {scenarios && (
            <div className="overflow-x-auto border border-[#DED9CE] rounded">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F5F3EE] border-b border-[#DED9CE] text-[#5C635D]">
                  <tr>
                    <th className="py-2.5 px-3 font-medium">Code</th>
                    <th className="py-2.5 px-3 font-medium">Scenario</th>
                    <th className="py-2.5 px-3 font-medium">Module</th>
                    <th className="py-2.5 px-3 font-medium">Expected</th>
                    <th className="py-2.5 px-3 font-medium">Actual Output</th>
                    <th className="py-2.5 px-3 font-medium">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECE9E1]">
                  {scenarios.map((s) => (
                    <tr key={s.code}>
                      <td className="py-2.5 px-3 font-mono font-semibold">{s.code}</td>
                      <td className="py-2.5 px-3 font-medium text-[#171A18]">{s.title}</td>
                      <td className="py-2.5 px-3 text-[#5C635D]">{s.module}</td>
                      <td className="py-2.5 px-3 font-mono text-[11px]">{s.expectedOutcome}</td>
                      <td className="py-2.5 px-3 font-mono text-[11px]">{s.actualOutcome}</td>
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
          <div className="p-4 bg-[#FAF6ED] border border-[#E5D5B5] rounded text-xs text-[#6B4E1B]">
            {data.regulatory.readinessSummary.disclaimer}
          </div>
          <div className="bg-white border border-[#DED9CE] rounded-lg overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F5F3EE] border-b border-[#DED9CE] text-[#5C635D]">
                <tr>
                  <th className="py-3 px-4 font-medium">Control</th>
                  <th className="py-3 px-4 font-medium">Source & Section</th>
                  <th className="py-3 px-4 font-medium">Commencement Status</th>
                  <th className="py-3 px-4 font-medium">Coverage</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE9E1]">
                {data.regulatory.controls.map((c) => (
                  <tr key={c.id}>
                    <td className="py-3 px-4 font-medium text-[#171A18]">{c.title}</td>
                    <td className="py-3 px-4">
                      <div>{c.source}</div>
                      <div className="text-[#5C635D] font-mono text-[11px]">{c.sectionOrRule}</div>
                    </td>
                    <td className="py-3 px-4 text-[#4A504B]">{c.commencementStatus}</td>
                    <td className="py-3 px-4 font-mono tabular-nums">{c.evidenceCoveragePct}%</td>
                    <td className="py-3 px-4"><StatusTag status={c.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'evidence' && (
        <div className="bg-white border border-[#DED9CE] rounded-lg p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-[#171A18]">
                Cryptographic Evidence Vault Verification
              </h3>
              <p className="text-xs text-[#5C635D]">
                Verifies sequential SHA-256 chain integrity against independent HMAC-SHA256 & Ed25519 checkpoints.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleVerifyVault(false)}
                className="px-3 py-1.5 text-xs font-semibold bg-[#143D2B] text-[#F5F3EE] rounded"
              >
                Verify Live Chain
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleVerifyVault(true)}
                className="px-3 py-1.5 text-xs font-semibold bg-white border border-[#991B1B] text-[#991B1B] rounded"
              >
                Simulate Record Tamper
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleCreateCheckpoint}
                className="px-3 py-1.5 text-xs font-semibold bg-white border border-[#DED9CE] text-[#171A18] rounded"
              >
                Sign New Checkpoint
              </button>
            </div>
          </div>

          {verifyRes && (
            <div
              className={`p-4 rounded border text-xs ${
                verifyRes.intact
                  ? 'bg-[#EEF5F0] border-[#B6D4BE] text-[#143D2B]'
                  : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
              }`}
            >
              <span className="font-semibold">{verifyRes.intact ? 'INTACT:' : 'TAMPER DETECTED:'}</span> {verifyRes.reason}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.evidenceVault.checkpoints.map((chk) => (
              <div key={chk.checkpointId} className="p-4 bg-[#F5F3EE] border border-[#DED9CE] rounded text-xs space-y-1">
                <div className="font-mono font-semibold">{chk.checkpointId} · Up to Seq #{chk.upToSequence}</div>
                <div className="font-mono text-[11px] text-[#5C635D] break-all">Head: {chk.headHash}</div>
                <div className="font-mono text-[11px] text-[#5C635D] break-all">HMAC: {chk.hmacSignature.slice(0, 32)}...</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'assessment' && (
        <div className="bg-white border border-[#DED9CE] rounded-lg overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F5F3EE] border-b border-[#DED9CE] text-[#5C635D]">
              <tr>
                <th className="py-3 px-4 font-medium">Organization</th>
                <th className="py-3 px-4 font-medium">Category</th>
                <th className="py-3 px-4 font-medium">State</th>
                <th className="py-3 px-4 font-medium">Projects</th>
                <th className="py-3 px-4 font-medium">Trust Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE9E1]">
              {data.organizations.map((o) => (
                <tr key={o.id}>
                  <td className="py-3 px-4 font-medium">{o.name}</td>
                  <td className="py-3 px-4 font-mono">{o.category}</td>
                  <td className="py-3 px-4">{o.state}</td>
                  <td className="py-3 px-4 font-mono tabular-nums">{o.projectIds.length}</td>
                  <td className="py-3 px-4"><StatusTag status={o.trustStatus} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'access' && (
        <div className="bg-white border border-[#DED9CE] rounded-lg overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F5F3EE] border-b border-[#DED9CE] text-[#5C635D]">
              <tr>
                <th className="py-3 px-4 font-medium">Request ID</th>
                <th className="py-3 px-4 font-medium">Requester</th>
                <th className="py-3 px-4 font-medium">Lawful Basis</th>
                <th className="py-3 px-4 font-medium">Policy Trace</th>
                <th className="py-3 px-4 font-medium">Decision</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE9E1]">
              {data.dataRequests.map((r) => (
                <tr key={r.id}>
                  <td className="py-3 px-4 font-mono">{r.id}</td>
                  <td className="py-3 px-4">{r.requesterOrgName}</td>
                  <td className="py-3 px-4 font-mono">{r.lawfulBasis}</td>
                  <td className="py-3 px-4 text-[#4A504B]">{r.policyTrace[0]}</td>
                  <td className="py-3 px-4"><StatusTag status={r.decision} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'retention' && (
        <div className="bg-white border border-[#DED9CE] rounded-lg overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F5F3EE] border-b border-[#DED9CE] text-[#5C635D]">
              <tr>
                <th className="py-3 px-4 font-medium">Task ID</th>
                <th className="py-3 px-4 font-medium">Worker</th>
                <th className="py-3 px-4 font-medium">Action Distinction</th>
                <th className="py-3 px-4 font-medium">Legal Hold</th>
                <th className="py-3 px-4 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE9E1]">
              {data.deletionTasks.map((t) => (
                <tr key={t.id}>
                  <td className="py-3 px-4 font-mono">{t.id}</td>
                  <td className="py-3 px-4 font-mono">{t.workerId}</td>
                  <td className="py-3 px-4 font-mono">{t.actionType}</td>
                  <td className="py-3 px-4">{t.legalHold ? `Yes (${t.legalHoldReason})` : 'No'}</td>
                  <td className="py-3 px-4"><StatusTag status={t.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {(tab === 'security' || tab === 'findings') && (
        <div className="bg-white border border-[#DED9CE] rounded-lg p-6 space-y-4">
          <h3 className="font-display text-base font-bold text-[#171A18]">Security & Regulatory Findings</h3>
          <div className="space-y-3">
            {data.anomalySignals.map((a) => (
              <div key={a.id} className="p-4 bg-[#F5F3EE] border border-[#DED9CE] rounded text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold">{a.investigationRef} · {a.affectedOrgName}</span>
                  <StatusTag status={a.reviewStatus} />
                </div>
                <div className="font-mono text-[#4A504B]">
                  Score: {a.anomalyScore} (iForest {a.isolationForestScore} · LOF {a.lofScore} · Z-max {a.zScoreMax})
                </div>
                <p className="text-[#5C635D]">{a.explanation}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
