import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Eye,
  FileCheck2,
  Fingerprint,
  HardHat,
  Lock,
  MessageSquare,
  ShieldCheck,
  UserCheck,
  Zap,
} from 'lucide-react';
import type { ActorHeaders, DemoOverviewResponse } from '../api/demoClient.ts';
import { demoApi } from '../api/demoClient.ts';
import { StatusTag } from '../components/StatusTag.tsx';
import type { SelectiveDisclosurePresentation, VerificationResult } from '../shared/types.ts';

type WorkerTab =
  | 'overview'
  | 'profile'
  | 'wallet'
  | 'qualifications'
  | 'projects'
  | 'requests'
  | 'history'
  | 'validity'
  | 'privacy'
  | 'corrections'
  | 'grievances';

interface WorkerDashboardPageProps {
  data: DemoOverviewResponse;
  actor: ActorHeaders;
  onRefresh: () => void;
}

export const WorkerDashboardPage: React.FC<WorkerDashboardPageProps> = ({
  data,
  actor,
  onRefresh,
}) => {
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

  const tabs: Array<{ id: WorkerTab; label: string; icon: React.ElementType }> = [
    { id: 'wallet', label: 'Credential Wallet & SD', icon: Fingerprint },
    { id: 'overview', label: 'My Overview', icon: Award },
    { id: 'profile', label: 'My Profile', icon: UserCheck },
    { id: 'qualifications', label: 'My Qualifications', icon: Award },
    { id: 'projects', label: 'Project Assignments', icon: HardHat },
    { id: 'requests', label: 'Data-Sharing Requests', icon: FileCheck2 },
    { id: 'history', label: 'Sharing History', icon: Eye },
    { id: 'validity', label: 'Credential Validity', icon: Clock },
    { id: 'privacy', label: 'Privacy Settings', icon: Lock },
    { id: 'corrections', label: 'Correction Requests', icon: MessageSquare },
    { id: 'grievances', label: 'Grievances', icon: ShieldCheck },
  ];

  return (
    <div className="space-y-6 domain-workforce">
      {/* Header Banner - Digital Wallet Domain Styling */}
      <div className="glass-panel rounded-2xl border border-rose-500/30 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-gradient-to-r from-rose-950/80 via-slate-900 to-slate-950 shadow-2xl">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono font-bold text-rose-400 mb-1">
            <Fingerprint className="w-4 h-4 text-rose-400" />
            WORKER DIGITAL IDENTITY WALLET & PRIVACY PASSPORT
          </div>
          <h1 className="font-display text-2xl font-extrabold text-white tracking-tight">
            {worker?.displayAlias} · {worker?.primaryTrade}
          </h1>
          <p className="text-xs text-slate-300 mt-1">
            Worker ID <span className="font-mono text-emerald-400 font-bold">{worker?.id}</span> · Pairwise Pseudonymous DID <span className="font-mono text-rose-300">{worker?.projectAssociations[0]?.pairwiseDid}</span>
          </p>
        </div>
        <div className="flex items-center gap-3">
          <label className="text-xs text-slate-300 font-semibold">Switch Worker Account:</label>
          <select
            value={selectedWorkerId}
            onChange={(e) => {
              setSelectedWorkerId(e.target.value);
              setPresentation(null);
              setVerification(null);
            }}
            className="px-3.5 py-2 text-xs bg-slate-900 border border-slate-700 rounded-xl font-mono text-white focus:outline-none focus:border-rose-500"
          >
            {data.workers.slice(0, 36).map((w) => (
              <option key={w.id} value={w.id}>
                {w.id} ({w.primaryTrade})
              </option>
            ))}
          </select>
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
                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40 shadow-lg'
                  : 'bg-slate-900/60 border border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5 text-rose-400" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {feedback && (
        <div className="p-3.5 bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 text-xs rounded-xl">
          {feedback}
        </div>
      )}

      {/* TAB 1: WALLET & SELECTIVE DISCLOSURE */}
      {tab === 'wallet' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 glass-panel rounded-2xl border border-slate-800 p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-white">
              Selective Disclosure Presentation Builder
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Select only necessary qualification claims for gate verification. Unchecked claims are cryptographically withheld (salts redacted).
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
                className="w-full px-3 py-2 text-xs bg-slate-900 border border-slate-700 rounded-xl font-mono text-white focus:outline-none focus:border-rose-500"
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
                        className="rounded bg-slate-800 border-slate-700 text-rose-500"
                      />
                      <span className="font-mono text-white font-semibold">{k}</span>
                    </span>
                    <span className="font-mono text-rose-400">{String(v)}</span>
                  </label>
                ))}
              </div>
            )}

            <button
              type="button"
              disabled={busy || selectedClaims.length === 0}
              onClick={handleBuildPresentation}
              className="w-full py-3 text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white rounded-xl shadow-lg transition-colors disabled:opacity-50"
            >
              Generate Salted SD-VC Presentation
            </button>
          </div>

          <div className="lg:col-span-7 glass-panel rounded-2xl border border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h3 className="font-display text-base font-bold text-white">
                Cryptographic Presentation Proof
              </h3>
              {presentation && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleVerifyPresentation(false)}
                    className="px-3.5 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-slate-950 rounded-xl"
                  >
                    Verify Genuine Proof
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleVerifyPresentation(true)}
                    className="px-3.5 py-2 text-xs font-bold border border-rose-500/40 text-rose-300 rounded-xl hover:bg-rose-950/40"
                  >
                    Test Tampered Proof
                  </button>
                </div>
              )}
            </div>

            {!presentation ? (
              <div className="p-8 bg-slate-900/60 border border-slate-800 rounded-2xl text-xs text-slate-400 text-center">
                Select claims on the left to build a zero-knowledge selective disclosure presentation.
              </div>
            ) : (
              <div className="space-y-4 text-xs">
                {verification && (
                  <div className={`p-4 rounded-xl border ${verification.valid ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200' : 'bg-rose-950/60 border-rose-500/40 text-rose-200'}`}>
                    <div className="font-bold font-mono">Result: {verification.policyAction} ({verification.valid ? 'VALID PROOF' : 'INVALID PROOF'})</div>
                    <div className="text-[11px] mt-1">Revealed: {verification.revealedClaimCount} · Hidden: {verification.hiddenClaimCount} · Status: {verification.statusCheckOutcome}</div>
                  </div>
                )}

                <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl space-y-2">
                  <div className="font-bold text-white">Revealed Claims (Cleartext + Salt):</div>
                  <pre className="text-[11px] font-mono text-rose-300 bg-slate-950 p-3 rounded-lg overflow-x-auto">
                    {JSON.stringify(presentation.revealedClaims, null, 2)}
                  </pre>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: PROFILE & QUALIFICATIONS */}
      {(tab === 'overview' || tab === 'profile' || tab === 'qualifications' || tab === 'validity') && worker && (
        <div className="glass-panel rounded-2xl border border-slate-800 p-6 space-y-4 text-xs">
          <h3 className="font-display text-base font-bold text-white">Digital Wallet Qualifications & Profile</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 bg-slate-900 rounded-xl border border-slate-800">
              <div className="text-slate-400">Pairwise Pseudonymous DID</div>
              <div className="font-mono text-rose-400 font-semibold mt-1 break-all">{worker.projectAssociations[0]?.pairwiseDid ?? `did:niyamsetu:pairwise:${worker.id.toLowerCase()}`}</div>
            </div>
            <div className="p-4 bg-slate-900 rounded-xl border border-slate-800">
              <div className="text-slate-400">Masked Gov ID</div>
              <div className="font-mono text-white font-semibold mt-1">XXXX-XXXX-{worker.maskedGovIdLast4}</div>
            </div>
            <div className="p-4 bg-slate-900 rounded-xl border border-slate-800">
              <div className="text-slate-400">Primary Trade</div>
              <div className="font-semibold text-white mt-1">{worker.primaryTrade}</div>
            </div>
          </div>

          <div className="space-y-2 pt-2">
            <div className="font-bold text-white">Credentials in Wallet</div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {workerCredentials.map((c) => (
                <div key={c.id} className="glass-card rounded-2xl p-5 border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-rose-400">{c.id}</span>
                    <StatusTag status={c.lifecycleStatus} />
                  </div>
                  <div className="font-display font-bold text-sm text-white">{c.credentialSubject.category}</div>
                  <div className="text-slate-400 text-[11px]">Issuer: {c.issuer.name}</div>
                  <div className="text-slate-400 text-[11px]">Expires: {c.expirationDate.slice(0, 10)}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: CORRECTIONS & GRIEVANCES */}
      {(tab === 'corrections' || tab === 'grievances' || tab === 'privacy') && (
        <div className="space-y-6">
          <form onSubmit={handleSubmitGrievance} className="glass-panel rounded-2xl border border-slate-800 p-6 space-y-4 text-xs">
            <h3 className="font-display text-base font-bold text-white">Submit Record Correction / Grievance</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Issue Type</label>
                <select
                  value={grievanceType}
                  onChange={(e) => setGrievanceType(e.target.value as typeof grievanceType)}
                  className="w-full px-3 py-2 text-xs bg-slate-900 border border-slate-700 rounded-xl text-white focus:outline-none focus:border-rose-500"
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
                  className="w-full px-3 py-2 text-xs bg-slate-900 border border-slate-700 rounded-xl text-white focus:outline-none focus:border-rose-500"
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
                className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-rose-500"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white rounded-xl shadow-lg transition-colors"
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
                    <td className="py-3 px-4 font-mono font-bold text-rose-400">{g.id}</td>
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
