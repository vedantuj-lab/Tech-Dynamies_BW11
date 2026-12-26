import React, { useMemo, useState } from 'react';
import type { ActorHeaders, DemoOverviewResponse } from '../api/demoClient.ts';
import { demoApi } from '../api/demoClient.ts';
import type { SelectiveDisclosurePresentation, VerificationResult } from '../shared/types.ts';
import { StatusTag } from './StatusTag.tsx';

type WorkerTab =
  | 'profile'
  | 'credentials'
  | 'wallet'
  | 'projects'
  | 'requests'
  | 'history'
  | 'revocation'
  | 'corrections'
  | 'grievances'
  | 'privacy';

interface WorkerPortalProps {
  data: DemoOverviewResponse;
  actor: ActorHeaders;
  onRefresh: () => void;
}

export const WorkerPortal: React.FC<WorkerPortalProps> = ({ data, actor, onRefresh }) => {
  const [tab, setTab] = useState<WorkerTab>('wallet');
  const [selectedWorkerId, setSelectedWorkerId] = useState<string>(data.workers[0]?.id ?? 'WRK-DEMO-0001');
  const [selectedCredId, setSelectedCredId] = useState<string>(data.credentials[0]?.id ?? 'VC-DEMO-0001');
  const [selectedClaims, setSelectedClaims] = useState<string[]>(['qualificationValid', 'category']);
  const [presentation, setPresentation] = useState<SelectiveDisclosurePresentation | null>(null);
  const [verification, setVerification] = useState<VerificationResult | null>(null);
  const [grievanceType, setGrievanceType] = useState<'correction_request' | 'credential_dispute' | 'unauthorized_access_grievance' | 'erasure_request'>('correction_request');
  const [subjectField, setSubjectField] = useState('trainingLevel');
  const [currentValue, setCurrentValue] = useState('Level-2 Certified');
  const [requestedValue, setRequestedValue] = useState('Level-3 Senior');
  const [summary, setSummary] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const worker = useMemo(
    () => data.workers.find((w) => w.id === selectedWorkerId) ?? data.workers[0],
    [data.workers, selectedWorkerId]
  );

  const workerCredentials = useMemo(
    () => data.credentials.filter((c) => c.credentialSubject.workerId === worker?.id),
    [data.credentials, worker]
  );

  const activeCredential =
    workerCredentials.find((c) => c.id === selectedCredId) ?? workerCredentials[0] ?? data.credentials[0];

  const workerRequests = useMemo(
    () => data.dataRequests.filter((r) => r.workerId === worker?.id),
    [data.dataRequests, worker]
  );

  const workerGrievances = useMemo(
    () => data.grievances.filter((g) => g.workerId === worker?.id),
    [data.grievances, worker]
  );

  const toggleClaim = (claim: string) => {
    setSelectedClaims((prev) =>
      prev.includes(claim) ? prev.filter((c) => c !== claim) : [...prev, claim]
    );
  };

  const handleBuildPresentation = async () => {
    if (!activeCredential || selectedClaims.length === 0) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await demoApi.createPresentation(
        {
          credentialId: activeCredential.id,
          disclosedClaimNames: selectedClaims,
          verifierOrgId: 'org-pc-01',
          projectId: worker.projectAssociations[0]?.projectId ?? 'proj-mum-01',
        },
        actor
      );
      setPresentation(res.presentation);
      setVerification(null);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to build presentation.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyPresentation = async (tamper: boolean) => {
    if (!presentation) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await demoApi.verifyPresentation(presentation, tamper, actor);
      setVerification(res.verification);
      onRefresh();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitGrievance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!worker || summary.trim().length < 5) {
      setFeedback('Enter a clear summary of at least 5 characters.');
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await demoApi.submitGrievance(
        {
          workerId: worker.id,
          orgId: worker.projectAssociations[0]?.contractorOrgId ?? 'org-tp-01',
          type: grievanceType,
          subjectField,
          currentValue,
          requestedValue,
          summary,
        },
        actor
      );
      setSummary('');
      setFeedback('Submitted for Privacy Officer human review.');
      onRefresh();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to submit grievance.');
    } finally {
      setBusy(false);
    }
  };

  const tabs: Array<{ id: WorkerTab; label: string }> = [
    { id: 'wallet', label: 'Credential Wallet & SD' },
    { id: 'profile', label: 'My Profile' },
    { id: 'credentials', label: 'Credentials' },
    { id: 'projects', label: 'Project Assignments' },
    { id: 'requests', label: 'Data-Sharing Requests' },
    { id: 'history', label: 'Sharing History' },
    { id: 'revocation', label: 'Revocation Status' },
    { id: 'corrections', label: 'Correction Requests' },
    { id: 'grievances', label: 'Grievances' },
    { id: 'privacy', label: 'Privacy Settings' },
  ];

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-2xl border border-slate-800 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono font-bold text-emerald-400">Worker Self-Governance Portal</p>
          <h2 className="font-display text-xl font-bold text-white mt-1">
            {worker?.displayAlias} · {worker?.primaryTrade}
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Worker ID <span className="font-mono text-emerald-400">{worker?.id}</span> · State {worker?.homeState} · Preferred Language {worker?.preferredLanguage}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <label className="text-xs text-slate-400 font-semibold">Inspect Synthetic Worker:</label>
          <select
            value={selectedWorkerId}
            onChange={(e) => {
              setSelectedWorkerId(e.target.value);
              setPresentation(null);
              setVerification(null);
            }}
            className="px-3.5 py-2 text-xs bg-slate-900 border border-slate-700 rounded-xl font-mono text-white focus:outline-none focus:border-emerald-500"
          >
            {data.workers.slice(0, 36).map((w) => (
              <option key={w.id} value={w.id}>
                {w.id} ({w.primaryTrade})
              </option>
            ))}
          </select>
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
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 shadow-md'
                : 'bg-slate-900/60 border border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {feedback && (
        <div className="p-3.5 bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 text-xs rounded-xl">
          {feedback}
        </div>
      )}

      {tab === 'wallet' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 glass-panel rounded-2xl border border-slate-800 p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-white">
              Selective Disclosure Presentation Builder
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Select only the credential claims required by the site verifier. Unchecked claims are cryptographically withheld (salts redacted) so verifiers cannot read or correlate them.
            </p>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Credential in Wallet</label>
              <select
                value={activeCredential?.id ?? ''}
                onChange={(e) => {
                  setSelectedCredId(e.target.value);
                  setPresentation(null);
                  setVerification(null);
                }}
                className="w-full px-3 py-2 text-xs bg-slate-900 border border-slate-700 rounded-xl font-mono text-white focus:outline-none focus:border-emerald-500"
              >
                {(workerCredentials.length > 0 ? workerCredentials : data.credentials.slice(0, 5)).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.id} — {c.credentialSubject.category} ({c.lifecycleStatus})
                  </option>
                ))}
              </select>
            </div>

            {activeCredential && (
              <div className="space-y-2 pt-2">
                <div className="text-xs font-semibold text-slate-300">Select Claims to Disclose:</div>
                {Object.entries(activeCredential.credentialSubject.claims).map(([k, v]) => (
                  <label
                    key={k}
                    className="flex items-center justify-between p-3 bg-slate-900 border border-slate-800 rounded-xl text-xs cursor-pointer hover:border-slate-700"
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={selectedClaims.includes(k)}
                        onChange={() => toggleClaim(k)}
                        className="rounded bg-slate-800 border-slate-700 text-emerald-500"
                      />
                      <span className="font-mono text-white font-semibold">{k}</span>
                    </span>
                    <span className="font-mono text-emerald-400">{String(v)}</span>
                  </label>
                ))}
              </div>
            )}

            <div className="pt-2 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy || selectedClaims.length === 0}
                onClick={handleBuildPresentation}
                className="px-4 py-2.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-slate-950 rounded-xl transition-colors shadow-lg disabled:opacity-50"
              >
                Generate Salted SD-VC Presentation
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 glass-panel rounded-2xl border border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h3 className="font-display text-base font-bold text-white">
                Cryptographic Presentation & Verifier Check
              </h3>
              {presentation && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleVerifyPresentation(false)}
                    className="px-3 py-1.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-slate-950 rounded-xl transition-colors"
                  >
                    Verify Genuine Proof
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleVerifyPresentation(true)}
                    className="px-3 py-1.5 text-xs font-bold border border-rose-500/40 text-rose-300 rounded-xl hover:bg-rose-950/40 transition-colors"
                  >
                    Test Tampered Signature
                  </button>
                </div>
              )}
            </div>

            {!presentation ? (
              <div className="p-8 bg-slate-900/60 border border-slate-800 rounded-2xl text-xs text-slate-400 text-center">
                Generate a selective-disclosure presentation on the left to inspect the revealed salted claims, redacted commitments, and Ed25519 verification result.
              </div>
            ) : (
              <div className="space-y-4 text-xs">
                {verification && (
                  <div
                    className={`p-4 rounded-xl border ${
                      verification.valid
                        ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
                        : 'bg-rose-950/60 border-rose-500/40 text-rose-200'
                    }`}
                  >
                    <div className="font-bold font-mono">
                      Result: {verification.policyAction} ({verification.valid ? 'VALID PROOF' : 'INVALID PROOF'})
                    </div>
                    <div className="text-[11px] mt-1 space-y-0.5">
                      <div>Revealed Claims: {verification.revealedClaimCount} · Hidden Claims: {verification.hiddenClaimCount}</div>
                      <div>Issuer Authorized: {String(verification.issuerTrusted)} · Signature Valid: {String(verification.signatureValid)}</div>
                      <div>Status Outcome: {verification.statusCheckOutcome}</div>
                    </div>
                  </div>
                )}

                <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl space-y-2">
                  <div className="font-bold text-white">Revealed Claims (Cleartext + Salt):</div>
                  <pre className="text-[11px] font-mono text-emerald-300 bg-slate-950 p-3 rounded-lg overflow-x-auto">
                    {JSON.stringify(presentation.revealedClaims, null, 2)}
                  </pre>
                </div>

                <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl space-y-2">
                  <div className="font-bold text-white">Withheld Claims (Names Hidden / Salts Redacted):</div>
                  <pre className="text-[11px] font-mono text-slate-400 bg-slate-950 p-3 rounded-lg overflow-x-auto">
                    {JSON.stringify(
                      presentation.hiddenClaimNames,
                      null,
                      2
                    )}
                  </pre>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'profile' && worker && (
        <div className="glass-panel rounded-2xl border border-slate-800 p-6 space-y-4 text-xs">
          <h3 className="font-display text-base font-bold text-white">Worker Identity Profile</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 bg-slate-900 rounded-xl border border-slate-800">
              <div className="text-slate-400">Pairwise Pseudonymous DID</div>
              <div className="font-mono text-emerald-400 mt-1 break-all font-semibold">
                {worker.projectAssociations[0]?.pairwiseDid ?? `did:niyamsetu:pairwise:${worker.id.toLowerCase()}`}
              </div>
            </div>
            <div className="p-4 bg-slate-900 rounded-xl border border-slate-800">
              <div className="text-slate-400">Masked Gov ID</div>
              <div className="font-mono text-white mt-1 font-semibold">XXXX-XXXX-{worker.maskedGovIdLast4}</div>
            </div>
            <div className="p-4 bg-slate-900 rounded-xl border border-slate-800">
              <div className="text-slate-400">Primary Trade</div>
              <div className="font-semibold text-white mt-1">{worker.primaryTrade}</div>
            </div>
          </div>
        </div>
      )}

      {tab === 'credentials' && (
        <div className="glass-panel rounded-2xl border border-slate-800 overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900 border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-3 px-4 font-semibold">Credential ID</th>
                <th className="py-3 px-4 font-semibold">Category</th>
                <th className="py-3 px-4 font-semibold">Issuer</th>
                <th className="py-3 px-4 font-semibold">Expiration</th>
                <th className="py-3 px-4 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {workerCredentials.map((c) => (
                <tr key={c.id} className="hover:bg-slate-900/50">
                  <td className="py-3 px-4 font-mono font-bold text-emerald-400">{c.id}</td>
                  <td className="py-3 px-4 font-medium text-white">{c.credentialSubject.category}</td>
                  <td className="py-3 px-4 text-slate-300">{c.issuer.name}</td>
                  <td className="py-3 px-4 font-mono text-slate-400">{c.expirationDate.slice(0, 10)}</td>
                  <td className="py-3 px-4"><StatusTag status={c.lifecycleStatus} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'projects' && worker && (
        <div className="glass-panel rounded-2xl border border-slate-800 overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900 border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-3 px-4 font-semibold">Project ID</th>
                <th className="py-3 px-4 font-semibold">Project Name</th>
                <th className="py-3 px-4 font-semibold">Pairwise DID</th>
                <th className="py-3 px-4 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {worker.projectAssociations.map((a) => (
                <tr key={a.projectId} className="hover:bg-slate-900/50">
                  <td className="py-3 px-4 font-mono font-bold text-sky-400">{a.projectId}</td>
                  <td className="py-3 px-4 text-white font-medium">{a.projectName}</td>
                  <td className="py-3 px-4 font-mono text-[11px] text-slate-400 break-all">{a.pairwiseDid}</td>
                  <td className="py-3 px-4"><StatusTag status={a.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'requests' && (
        <div className="glass-panel rounded-2xl border border-slate-800 overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900 border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-3 px-4 font-semibold">Request ID</th>
                <th className="py-3 px-4 font-semibold">Requester</th>
                <th className="py-3 px-4 font-semibold">Purpose</th>
                <th className="py-3 px-4 font-semibold">Decision</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {workerRequests.map((r) => (
                <tr key={r.id} className="hover:bg-slate-900/50">
                  <td className="py-3 px-4 font-mono font-bold text-sky-400">{r.id}</td>
                  <td className="py-3 px-4 text-white font-medium">{r.requesterOrgName}</td>
                  <td className="py-3 px-4 text-slate-300">{r.purpose}</td>
                  <td className="py-3 px-4"><StatusTag status={r.decision} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {(tab === 'corrections' || tab === 'grievances') && (
        <div className="space-y-6">
          <form onSubmit={handleSubmitGrievance} className="glass-panel rounded-2xl border border-slate-800 p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-white">Submit Record Correction / Grievance</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Issue Type</label>
                <select
                  value={grievanceType}
                  onChange={(e) => setGrievanceType(e.target.value as typeof grievanceType)}
                  className="w-full px-3 py-2 text-xs bg-slate-900 border border-slate-700 rounded-xl text-white focus:outline-none focus:border-emerald-500"
                >
                  <option value="correction_request">Record Correction Request</option>
                  <option value="credential_dispute">Credential Status Dispute</option>
                  <option value="unauthorized_access_grievance">Unauthorized Data Share Grievance</option>
                  <option value="erasure_request">Processing Restriction / Erasure Request</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Subject Field</label>
                <input
                  value={subjectField}
                  onChange={(e) => setSubjectField(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-900 border border-slate-700 rounded-xl text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Summary of Request / Dispute</label>
              <textarea
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Explain the record inaccuracy or dispute details..."
                rows={3}
                className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-slate-950 rounded-xl transition-colors shadow-lg"
            >
              Submit Ticket for Privacy Officer Review
            </button>
          </form>

          <div className="glass-panel rounded-2xl border border-slate-800 overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900 border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="py-3 px-4 font-semibold">Grievance Ticket</th>
                  <th className="py-3 px-4 font-semibold">Type</th>
                  <th className="py-3 px-4 font-semibold">Summary</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {workerGrievances.map((g) => (
                  <tr key={g.id} className="hover:bg-slate-900/50">
                    <td className="py-3 px-4 font-mono font-bold text-amber-400">{g.id}</td>
                    <td className="py-3 px-4 font-mono text-slate-300">{g.type}</td>
                    <td className="py-3 px-4 text-white">{g.summary}</td>
                    <td className="py-3 px-4"><StatusTag status={g.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
