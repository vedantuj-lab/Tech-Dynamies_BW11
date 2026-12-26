import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { ActorHeaders, DemoOverviewResponse } from '../api/demoClient.ts';
import { demoApi } from '../api/demoClient.ts';
import type { CredentialCategory } from '../shared/types.ts';
import { StatusTag } from './StatusTag.tsx';

type ProviderTab =
  | 'profile'
  | 'authorization'
  | 'templates'
  | 'issue'
  | 'history'
  | 'revoke'
  | 'keys'
  | 'audit';

const CATEGORIES: CredentialCategory[] = [
  'Working at Height Safety',
  'Site Induction',
  'Tower Crane Operation',
  'High-Voltage Electrical Trade',
  'Confined Space Rescue',
  'Structural Welding Qualification',
];

const issueSchema = z.object({
  workerId: z.string().min(2),
  category: z.enum([
    'Working at Height Safety',
    'Site Induction',
    'Tower Crane Operation',
    'High-Voltage Electrical Trade',
    'Confined Space Rescue',
    'Structural Welding Qualification',
  ]),
  trainingLevel: z.string().min(2).max(60),
  expiryDays: z.number().int().min(-30).max(1825),
});

type IssueForm = z.infer<typeof issueSchema>;

interface TrainingProviderPortalProps {
  data: DemoOverviewResponse;
  actor: ActorHeaders;
  onRefresh: () => void;
}

export const TrainingProviderPortal: React.FC<TrainingProviderPortalProps> = ({ data, actor, onRefresh }) => {
  const [tab, setTab] = useState<ProviderTab>('issue');
  const [selectedOrgId, setSelectedOrgId] = useState<string>(data.issuers[0]?.orgId ?? 'org-tp-01');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const issuer = data.issuers.find((i) => i.orgId === selectedOrgId) ?? data.issuers[0];

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<IssueForm>({
    resolver: zodResolver(issueSchema),
    defaultValues: {
      workerId: data.workers[0]?.id ?? 'WRK-DEMO-0001',
      category: issuer?.authorizedCategories[0] ?? 'Working at Height Safety',
      trainingLevel: 'Level-2 Certified',
      expiryDays: 365,
    },
  });

  const onIssueSubmit = async (values: IssueForm) => {
    setFeedback(null);
    try {
      const res = await demoApi.issueCredential(
        {
          issuerOrgId: issuer.orgId,
          workerId: values.workerId,
          category: values.category,
          trainingLevel: values.trainingLevel,
          expiryDays: values.expiryDays,
        },
        actor
      );
      setFeedback({
        type: 'ok',
        text: `Issued W3C Verifiable Credential ${res.credential.id} signed with ${issuer.activeKeyId} (Bitstring index #${res.credential.credentialStatus.statusListIndex}).`,
      });
      onRefresh();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Credential issuance blocked.',
      });
    }
  };

  const handleLifecycleAction = async (credentialId: string, action: 'suspend' | 'revoke' | 'reinstate') => {
    setActionBusy(true);
    setFeedback(null);
    try {
      await demoApi.updateCredentialStatus(credentialId, action, `Training Provider lifecycle action: ${action}`, actor);
      setFeedback({ type: 'ok', text: `Credential ${credentialId} updated (${action}) and Bitstring Status List synchronized.` });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Status update failed.' });
    } finally {
      setActionBusy(false);
    }
  };

  const handleRotateKey = async () => {
    setActionBusy(true);
    setFeedback(null);
    try {
      const res = await demoApi.rotateIssuerKey(issuer.orgId, actor);
      setFeedback({ type: 'ok', text: `Rotated Ed25519 signing key -> ${res.issuer.activeKeyId}` });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Key rotation failed.' });
    } finally {
      setActionBusy(false);
    }
  };

  const issuerCredentials = data.credentials.filter(
    (c) => c.issuer.id === `did:niyamsetu:org:${issuer?.orgId}`
  );

  const tabs: Array<{ id: ProviderTab; label: string }> = [
    { id: 'issue', label: 'Issue Credential' },
    { id: 'authorization', label: 'Issuer Authorization' },
    { id: 'templates', label: 'Credential Templates' },
    { id: 'history', label: 'Credential History' },
    { id: 'revoke', label: 'Suspend or Revoke' },
    { id: 'keys', label: 'Key Management' },
    { id: 'profile', label: 'Provider Profile' },
    { id: 'audit', label: 'Audit History' },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#DED9CE] rounded-lg p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono text-[#9A7B4F]">Trusted Training Provider Portal</p>
          <h2 className="font-display text-xl font-bold text-[#171A18] mt-0.5">{issuer?.orgName}</h2>
          <p className="text-xs text-[#5C635D] mt-1">
            Accreditation <span className="font-mono">{issuer?.accreditationRef}</span> · Active Key <span className="font-mono">{issuer?.activeKeyId}</span>
          </p>
        </div>
        <div className="flex items-center gap-3">
          <label className="text-xs text-[#5C635D]">Issuer Context:</label>
          <select
            value={selectedOrgId}
            onChange={(e) => setSelectedOrgId(e.target.value)}
            className="px-3 py-1.5 text-xs bg-[#F5F3EE] border border-[#DED9CE] rounded"
          >
            {data.issuers.map((i) => (
              <option key={i.orgId} value={i.orgId}>
                {i.orgName}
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

      {tab === 'issue' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleSubmit(onIssueSubmit)} className="lg:col-span-6 bg-white border border-[#DED9CE] rounded-lg p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-[#171A18]">
              Issue W3C Verifiable Credential (Ed25519 + Salted SD)
            </h3>
            <p className="text-xs text-[#5C635D]">
              Authorized categories for this issuer: <span className="font-mono text-[#171A18]">{issuer?.authorizedCategories.join(', ')}</span>. Selecting an unauthorized category tests backend category-authorization rejection.
            </p>

            <div>
              <label className="block text-xs font-medium text-[#373D38] mb-1">Recipient Worker</label>
              <select
                {...register('workerId')}
                className="w-full px-3 py-2 text-xs bg-[#F5F3EE] border border-[#DED9CE] rounded font-mono"
              >
                {data.workers.slice(0, 30).map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.id} — {w.primaryTrade}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#373D38] mb-1">Credential Category</label>
              <select
                {...register('category')}
                className="w-full px-3 py-2 text-xs bg-[#F5F3EE] border border-[#DED9CE] rounded"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat} {issuer?.authorizedCategories.includes(cat) ? '(Authorized)' : '(Unauthorized for this issuer)'}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#373D38] mb-1">Training Level</label>
                <input
                  {...register('trainingLevel')}
                  className="w-full px-3 py-2 text-xs bg-[#F5F3EE] border border-[#DED9CE] rounded"
                />
                {errors.trainingLevel && <p className="text-xs text-[#991B1B] mt-1">{errors.trainingLevel.message}</p>}
              </div>
              <div>
                <label className="block text-xs font-medium text-[#373D38] mb-1">Validity Window (Days)</label>
                <input
                  type="number"
                  {...register('expiryDays', { valueAsNumber: true })}
                  className="w-full px-3 py-2 text-xs bg-[#F5F3EE] border border-[#DED9CE] rounded font-mono"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-semibold bg-[#143D2B] text-[#F5F3EE] rounded hover:bg-[#0F3022]"
            >
              {isSubmitting ? 'Signing & Issuing...' : 'Sign & Issue Verifiable Credential'}
            </button>
          </form>

          <div className="lg:col-span-6 bg-white border border-[#DED9CE] rounded-lg overflow-hidden">
            <img
              src="/src/assets/images/training_institute_lab_1798267567770.jpg"
              alt="Industrial safety and crane equipment certification center"
              referrerPolicy="no-referrer"
              className="w-full h-56 object-cover"
            />
            <div className="p-6 text-xs space-y-2">
              <div className="font-display font-bold text-sm text-[#171A18]">Issuance Cryptographic Guarantees</div>
              <p className="text-[#5C635D]">
                Every credential is bound to the worker's pairwise project DID, allocated an index on the W3C Bitstring Status List, and signed with the issuer's active Ed25519 key stored inside the server key boundary.
              </p>
            </div>
          </div>
        </div>
      )}

      {tab === 'authorization' && issuer && (
        <div className="bg-white border border-[#DED9CE] rounded-lg p-6 space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-[#171A18]">Category & Trust Scope</h3>
            <StatusTag status={issuer.trustStatus} />
          </div>
          <p className="text-[#5C635D]">
            A valid Ed25519 signature alone never establishes qualification validity. The verifier checks whether <span className="font-mono">{issuer.orgId}</span> is explicitly authorized for the presented category.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {CATEGORIES.map((cat) => {
              const allowed = issuer.authorizedCategories.includes(cat);
              return (
                <div key={cat} className="p-3 bg-[#F5F3EE] border border-[#DED9CE] rounded flex items-center justify-between">
                  <span className="font-medium text-[#171A18]">{cat}</span>
                  <StatusTag status={allowed ? 'verified' : 'denied'} />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'templates' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {CATEGORIES.map((cat, idx) => (
            <div key={cat} className="bg-white border border-[#DED9CE] rounded-lg p-5 text-xs space-y-2">
              <div className="font-mono text-[#9A7B4F]">TPL-W3C-0{idx + 1}</div>
              <div className="font-display font-bold text-sm text-[#171A18]">{cat}</div>
              <p className="text-[#5C635D]">
                Claims: qualificationValid, category, trainingLevel, expiryYear, assessmentScorePct (hidden by default)
              </p>
            </div>
          ))}
        </div>
      )}

      {(tab === 'history' || tab === 'revoke') && (
        <div className="bg-white border border-[#DED9CE] rounded-lg overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F5F3EE] border-b border-[#DED9CE] text-[#5C635D]">
              <tr>
                <th className="py-3 px-4 font-medium">Credential ID</th>
                <th className="py-3 px-4 font-medium">Worker</th>
                <th className="py-3 px-4 font-medium">Category</th>
                <th className="py-3 px-4 font-medium">Status Index</th>
                <th className="py-3 px-4 font-medium">Lifecycle</th>
                <th className="py-3 px-4 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE9E1]">
              {issuerCredentials.map((c) => (
                <tr key={c.id}>
                  <td className="py-3 px-4 font-mono">{c.id}</td>
                  <td className="py-3 px-4 font-mono">{c.credentialSubject.workerId}</td>
                  <td className="py-3 px-4">{c.credentialSubject.category}</td>
                  <td className="py-3 px-4 font-mono tabular-nums">#{c.credentialStatus.statusListIndex}</td>
                  <td className="py-3 px-4"><StatusTag status={c.lifecycleStatus} /></td>
                  <td className="py-3 px-4 space-x-2">
                    <button
                      type="button"
                      disabled={actionBusy || c.lifecycleStatus === 'revoked'}
                      onClick={() => handleLifecycleAction(c.id, 'suspend')}
                      className="px-2 py-1 border border-[#DED9CE] rounded hover:bg-[#F5F3EE] disabled:opacity-40"
                    >
                      Suspend
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy || c.lifecycleStatus === 'revoked'}
                      onClick={() => handleLifecycleAction(c.id, 'revoke')}
                      className="px-2 py-1 border border-[#991B1B] text-[#991B1B] rounded hover:bg-[#FEF2F2] disabled:opacity-40"
                    >
                      Revoke
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'keys' && issuer && (
        <div className="bg-white border border-[#DED9CE] rounded-lg p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-[#171A18]">Ed25519 Key Rotation History</h3>
              <p className="text-xs text-[#5C635D]">Private keys never leave the server key vault; only SPKI public keys are registered here.</p>
            </div>
            <button
              type="button"
              disabled={actionBusy}
              onClick={handleRotateKey}
              className="px-4 py-2 text-xs font-semibold bg-[#143D2B] text-[#F5F3EE] rounded"
            >
              Rotate Ed25519 Keypair
            </button>
          </div>
          <div className="space-y-3">
            {issuer.keys.map((k) => (
              <div key={k.keyId} className="p-4 bg-[#F5F3EE] border border-[#DED9CE] rounded text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold">{k.keyId} ({k.algorithm})</span>
                  <StatusTag status={k.status} />
                </div>
                <pre className="text-[11px] font-mono text-[#4A504B] overflow-x-auto">{k.publicKeyPem}</pre>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'profile' && issuer && (
        <div className="bg-white border border-[#DED9CE] rounded-lg p-6 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div>
            <div className="text-[#5C635D]">Organization ID</div>
            <div className="font-mono font-semibold mt-1">{issuer.orgId}</div>
          </div>
          <div>
            <div className="text-[#5C635D]">Accreditation Reference</div>
            <div className="font-mono font-semibold mt-1">{issuer.accreditationRef}</div>
          </div>
          <div>
            <div className="text-[#5C635D]">Trust Status</div>
            <div className="mt-1"><StatusTag status={issuer.trustStatus} /></div>
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="bg-white border border-[#DED9CE] rounded-lg overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F5F3EE] border-b border-[#DED9CE] text-[#5C635D]">
              <tr>
                <th className="py-3 px-4 font-medium">Event ID</th>
                <th className="py-3 px-4 font-medium">Type</th>
                <th className="py-3 px-4 font-medium">Summary</th>
                <th className="py-3 px-4 font-medium">SHA-256 Digest</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE9E1]">
              {data.evidenceVault.records
                .filter((r) => r.orgId === issuer?.orgId)
                .map((ev) => (
                  <tr key={ev.id}>
                    <td className="py-3 px-4 font-mono">{ev.id}</td>
                    <td className="py-3 px-4 font-mono">{ev.eventType}</td>
                    <td className="py-3 px-4">{ev.summary}</td>
                    <td className="py-3 px-4 font-mono text-[11px]">{ev.recordHash.slice(0, 18)}...</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
