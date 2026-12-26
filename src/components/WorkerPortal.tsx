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
      <div className="bg-white border border-[#DED9CE] rounded-lg p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono text-[#9A7B4F]">Worker Self-Governance Portal</p>
          <h2 className="font-display text-xl font-bold text-[#171A18] mt-0.5">
            {worker?.displayAlias} · {worker?.primaryTrade}
          </h2>
          <p className="text-xs text-[#5C635D] mt-1">
            Worker ID <span className="font-mono">{worker?.id}</span> · State {worker?.homeState} · Preferred Language {worker?.preferredLanguage}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <label className="text-xs text-[#5C635D]">Inspect Synthetic Worker:</label>
          <select
            value={selectedWorkerId}
            onChange={(e) => {
              setSelectedWorkerId(e.target.value);
              setPresentation(null);
              setVerification(null);
            }}
            className="px-3 py-1.5 text-xs bg-[#F5F3EE] border border-[#DED9CE] rounded font-mono"
          >
            {data.workers.slice(0, 36).map((w) => (
              <option key={w.id} value={w.id}>
                {w.id} ({w.primaryTrade})
              </option>
            ))}
          </select>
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

      {feedback && (
        <div className="p-3 bg-[#EEF5F0] border border-[#B6D4BE] text-[#143D2B] text-xs rounded">
          {feedback}
        </div>
      )}

      {tab === 'wallet' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white border border-[#DED9CE] rounded-lg p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-[#171A18]">
              Selective Disclosure Presentation Builder
            </h3>
            <p className="text-xs text-[#5C635D]">
              Select only the credential claims required by the site verifier. Unchecked claims are cryptographically withheld (salts redacted) so verifiers cannot read or correlate them.
            </p>

            <div>
              <label className="block text-xs font-medium text-[#373D38] mb-1">Credential in Wallet</label>
              <select
                value={activeCredential?.id ?? ''}
                onChange={(e) => {
                  setSelectedCredId(e.target.value);
                  setPresentation(null);
                  setVerification(null);
                }}
                className="w-full px-3 py-2 text-xs bg-[#F5F3EE] border border-[#DED9CE] rounded font-mono"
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
                <div className="text-xs font-medium text-[#373D38]">Select Claims to Disclose:</div>
                {Object.entries(activeCredential.credentialSubject.claims).map(([k, v]) => (
                  <label
                    key={k}
                    className="flex items-center justify-between p-2.5 bg-[#F5F3EE] border border-[#DED9CE] rounded text-xs cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={selectedClaims.includes(k)}
                        onChange={() => toggleClaim(k)}
                      />
                      <span className="font-mono text-[#171A18]">{k}</span>
                    </span>
                    <span className="font-mono text-[#5C635D]">{String(v)}</span>
                  </label>
                ))}
              </div>
            )}

            <div className="pt-2 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy || selectedClaims.length === 0}
                onClick={handleBuildPresentation}
                className="px-4 py-2 text-xs font-semibold bg-[#143D2B] text-[#F5F3EE] rounded hover:bg-[#0F3022] disabled:opacity-50"
              >
                Generate Salted SD-VC Presentation
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-[#DED9CE] rounded-lg p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h3 className="font-display text-base font-bold text-[#171A18]">
                Cryptographic Presentation & Verifier Check
              </h3>
              {presentation && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleVerifyPresentation(false)}
                    className="px-3 py-1.5 text-xs font-semibold bg-[#143D2B] text-[#F5F3EE] rounded"
                  >
                    Verify Genuine Proof
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleVerifyPresentation(true)}
                    className="px-3 py-1.5 text-xs font-semibold bg-white border border-[#991B1B] text-[#991B1B] rounded"
                  >
                    Test Tampered Signature
                  </button>
                </div>
              )}
            </div>

            {!presentation ? (
              <div className="p-8 bg-[#F5F3EE] border border-[#DED9CE] rounded text-xs text-[#5C635D]">
                Generate a selective-disclosure presentation on the left to inspect the revealed salted claims, redacted commitments, and Ed25519 verification result.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4 text-xs bg-[#F5F3EE] p-4 rounded border border-[#DED9CE]">
                  <div>
                    <div className="text-[#5C635D]">Pairwise Subject DID</div>
                    <div className="font-mono text-[#171A18] break-all mt-0.5">{presentation.holderPairwiseDid}</div>
                  </div>
                  <div>
                    <div className="text-[#5C635D]">Disclosed vs Blinded</div>
                    <div className="font-mono text-[#171A18] mt-0.5">
                      {presentation.revealedClaims.length} revealed · {presentation.hiddenClaimNames.length} hidden ({presentation.hiddenClaimNames.join(', ') || 'none'})
                    </div>
                  </div>
                </div>

                {verification && (
                  <div
                    className={`p-4 rounded border text-xs space-y-2 ${
                      verification.valid
                        ? 'bg-[#EEF5F0] border-[#B6D4BE] text-[#143D2B]'
                        : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display font-bold text-sm">
                        Verifier Decision: {verification.policyAction}
                      </span>
                      <StatusTag status={verification.statusCheckOutcome} />
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono pt-1">
                      <div>Sig: {String(verification.signatureValid)}</div>
                      <div>Issuer: {String(verification.issuerTrusted)}</div>
                      <div>Category: {String(verification.issuerAuthorizedForCategory)}</div>
                      <div>NotExpired: {String(verification.notExpired)}</div>
                    </div>
                    <ul className="list-disc pl-4 space-y-1 pt-1">
                      {verification.reasons.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <pre className="p-4 bg-[#171A18] text-[#D9E2DC] rounded text-[11px] font-mono overflow-x-auto max-h-72">
                  {JSON.stringify(presentation, null, 2)}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'profile' && worker && (
        <div className="bg-white border border-[#DED9CE] rounded-lg p-6 grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
          <div>
            <div className="text-[#5C635D]">Pseudonymous Identifier</div>
            <div className="font-mono text-sm font-semibold text-[#171A18] mt-1">{worker.id}</div>
          </div>
          <div>
            <div className="text-[#5C635D]">Identity Status</div>
            <div className="mt-1"><StatusTag status={worker.identityStatus} /></div>
          </div>
          <div>
            <div className="text-[#5C635D]">Masked Government Reference</div>
            <div className="font-mono text-sm text-[#171A18] mt-1">{worker.maskedGovIdLast4}</div>
          </div>
          <div>
            <div className="text-[#5C635D]">Primary Trade</div>
            <div className="text-sm text-[#171A18] mt-1">{worker.primaryTrade}</div>
          </div>
          <div>
            <div className="text-[#5C635D]">Home State</div>
            <div className="text-sm text-[#171A18] mt-1">{worker.homeState}</div>
          </div>
          <div>
            <div className="text-[#5C635D]">Privacy Note</div>
            <div className="text-[#4A504B] mt-1">
              Project-specific pairwise DIDs reduce cross-contractor correlation. Complete anonymity is not claimed.
            </div>
          </div>
        </div>
      )}

      {(tab === 'credentials' || tab === 'revocation') && (
        <div className="bg-white border border-[#DED9CE] rounded-lg overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F5F3EE] border-b border-[#DED9CE] text-[#5C635D]">
              <tr>
                <th className="py-3 px-4 font-medium">Credential ID</th>
                <th className="py-3 px-4 font-medium">Category</th>
                <th className="py-3 px-4 font-medium">Issuer</th>
                <th className="py-3 px-4 font-medium">Status List Index</th>
                <th className="py-3 px-4 font-medium">Expires</th>
                <th className="py-3 px-4 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE9E1]">
              {(workerCredentials.length > 0 ? workerCredentials : data.credentials.slice(0, 8)).map((c) => (
                <tr key={c.id} className="hover:bg-[#FAF8F4]">
                  <td className="py-3 px-4 font-mono font-medium">{c.id}</td>
                  <td className="py-3 px-4">{c.credentialSubject.category}</td>
                  <td className="py-3 px-4">{c.issuer.name}</td>
                  <td className="py-3 px-4 font-mono tabular-nums">#{c.credentialStatus.statusListIndex}</td>
                  <td className="py-3 px-4 font-mono tabular-nums">{c.expirationDate.slice(0, 10)}</td>
                  <td className="py-3 px-4"><StatusTag status={c.lifecycleStatus} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'projects' && worker && (
        <div className="bg-white border border-[#DED9CE] rounded-lg overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F5F3EE] border-b border-[#DED9CE] text-[#5C635D]">
              <tr>
                <th className="py-3 px-4 font-medium">Project</th>
                <th className="py-3 px-4 font-medium">Pairwise DID</th>
                <th className="py-3 px-4 font-medium">Assigned</th>
                <th className="py-3 px-4 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE9E1]">
              {worker.projectAssociations.map((a) => (
                <tr key={a.projectId}>
                  <td className="py-3 px-4 font-medium">{a.projectName}</td>
                  <td className="py-3 px-4 font-mono text-[11px]">{a.pairwiseDid}</td>
                  <td className="py-3 px-4 font-mono tabular-nums">{a.assignedAt.slice(0, 10)}</td>
                  <td className="py-3 px-4"><StatusTag status={a.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {(tab === 'requests' || tab === 'history') && (
        <div className="bg-white border border-[#DED9CE] rounded-lg overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F5F3EE] border-b border-[#DED9CE] text-[#5C635D]">
              <tr>
                <th className="py-3 px-4 font-medium">Request ID</th>
                <th className="py-3 px-4 font-medium">Requesting Organization</th>
                <th className="py-3 px-4 font-medium">Purpose</th>
                <th className="py-3 px-4 font-medium">Approved Claims</th>
                <th className="py-3 px-4 font-medium">Blocked Claims</th>
                <th className="py-3 px-4 font-medium">Outcome</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE9E1]">
              {(workerRequests.length > 0 ? workerRequests : data.dataRequests).map((r) => (
                <tr key={r.id}>
                  <td className="py-3 px-4 font-mono">{r.id}</td>
                  <td className="py-3 px-4">{r.requesterOrgName}</td>
                  <td className="py-3 px-4">{r.purpose}</td>
                  <td className="py-3 px-4 font-mono text-[#143D2B]">{r.approvedClaims.join(', ') || 'None'}</td>
                  <td className="py-3 px-4 font-mono text-[#991B1B]">{r.blockedClaims.join(', ') || 'None'}</td>
                  <td className="py-3 px-4"><StatusTag status={r.decision} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {(tab === 'corrections' || tab === 'grievances') && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleSubmitGrievance} className="lg:col-span-5 bg-white border border-[#DED9CE] rounded-lg p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-[#171A18]">
              Submit Correction Request or Grievance
            </h3>
            <div>
              <label className="block text-xs font-medium text-[#373D38] mb-1">Request Type</label>
              <select
                value={grievanceType}
                onChange={(e) => setGrievanceType(e.target.value as typeof grievanceType)}
                className="w-full px-3 py-2 text-xs bg-[#F5F3EE] border border-[#DED9CE] rounded"
              >
                <option value="correction_request">Correction Request</option>
                <option value="credential_dispute">Credential Dispute</option>
                <option value="unauthorized_access_grievance">Unauthorized Access Grievance</option>
                <option value="erasure_request">Erasure / Restriction Request</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#373D38] mb-1">Subject Field</label>
                <input
                  value={subjectField}
                  onChange={(e) => setSubjectField(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#F5F3EE] border border-[#DED9CE] rounded font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#373D38] mb-1">Current Value</label>
                <input
                  value={currentValue}
                  onChange={(e) => setCurrentValue(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#F5F3EE] border border-[#DED9CE] rounded"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#373D38] mb-1">Requested Correction</label>
              <input
                value={requestedValue}
                onChange={(e) => setRequestedValue(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#F5F3EE] border border-[#DED9CE] rounded"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#373D38] mb-1">Detailed Summary</label>
              <textarea
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Describe the discrepancy or unauthorized data request..."
                className="w-full px-3 py-2 text-xs bg-[#F5F3EE] border border-[#DED9CE] rounded"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-xs font-semibold bg-[#143D2B] text-[#F5F3EE] rounded"
            >
              Submit for Human Review
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-[#DED9CE] rounded-lg p-6 space-y-3">
            <h3 className="font-display text-base font-bold text-[#171A18]">
              Dispute & Resolution Queue
            </h3>
            {(workerGrievances.length > 0 ? workerGrievances : data.grievances).map((g) => (
              <div key={g.id} className="p-4 bg-[#F5F3EE] border border-[#DED9CE] rounded text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold">{g.id} · {g.type}</span>
                  <StatusTag status={g.status} />
                </div>
                <p className="text-[#373D38]">{g.summary}</p>
                <div className="text-[#5C635D] font-mono">
                  {g.subjectField}: "{g.currentValue}" → "{g.requestedValue}"
                </div>
                {g.resolutionNote && (
                  <div className="text-[#143D2B] pt-1 border-t border-[#DED9CE]">
                    Resolution: {g.resolutionNote}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'privacy' && (
        <div className="bg-white border border-[#DED9CE] rounded-lg p-6 space-y-4 text-xs">
          <h3 className="font-display text-base font-bold text-[#171A18]">Worker Privacy Controls</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 bg-[#F5F3EE] border border-[#DED9CE] rounded">
              <div className="font-semibold text-[#171A18]">Selective Disclosure Default</div>
              <p className="text-[#5C635D] mt-1">
                Enabled: Gate verifiers only receive qualification validity and authorized category claims unless you explicitly approve extra attributes.
              </p>
            </div>
            <div className="p-4 bg-[#F5F3EE] border border-[#DED9CE] rounded">
              <div className="font-semibold text-[#171A18]">Biometric & Continuous Tracking Prohibition</div>
              <p className="text-[#5C635D] mt-1">
                Enforced platform-wide: Zero facial recognition, zero biometric capture, and zero continuous GPS monitoring.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
