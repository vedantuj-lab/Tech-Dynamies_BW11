import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { ActorHeaders, DemoOverviewResponse } from '../api/demoClient.ts';
import { demoApi } from '../api/demoClient.ts';
import type { CredentialCategory } from '../shared/types.ts';
import { StatusTag } from './StatusTag.tsx';

import trainingImg from '../assets/images/training_institute_lab_1798267567770.jpg';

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
      <div className="glass-panel rounded-2xl border border-slate-800 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono font-bold text-amber-400">Trusted Training Provider Portal</p>
          <h2 className="font-display text-xl font-bold text-white mt-1">{issuer?.orgName}</h2>
          <p className="text-xs text-slate-400 mt-1">
            Accreditation <span className="font-mono text-slate-200">{issuer?.accreditationRef}</span> · Active Key <span className="font-mono text-amber-400">{issuer?.activeKeyId}</span>
          </p>
        </div>
        <div className="flex items-center gap-3">
          <label className="text-xs text-slate-400 font-semibold">Issuer Context:</label>
          <select
            value={selectedOrgId}
            onChange={(e) => setSelectedOrgId(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-900 border border-slate-700 rounded-xl text-white focus:outline-none focus:border-amber-500"
          >
            {data.issuers.map((i) => (
              <option key={i.orgId} value={i.orgId}>
                {i.orgName}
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
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30 shadow-md'
                : 'bg-slate-900/60 border border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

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

      {tab === 'issue' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleSubmit(onIssueSubmit)} className="lg:col-span-6 glass-panel rounded-2xl border border-slate-800 p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-white">
              Issue W3C Verifiable Credential (Ed25519 + Salted SD)
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Authorized categories for this issuer: <span className="font-mono text-amber-400 font-semibold">{issuer?.authorizedCategories.join(', ')}</span>. Selecting an unauthorized category tests backend category-authorization rejection.
            </p>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Recipient Worker</label>
              <select
                {...register('workerId')}
                className="w-full px-3 py-2 text-xs bg-slate-900 border border-slate-700 rounded-xl font-mono text-white focus:outline-none focus:border-amber-500"
              >
                {data.workers.slice(0, 30).map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.id} — {w.primaryTrade}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Credential Category</label>
              <select
                {...register('category')}
                className="w-full px-3 py-2 text-xs bg-slate-900 border border-slate-700 rounded-xl text-white focus:outline-none focus:border-amber-500"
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
                <label className="block text-xs font-semibold text-slate-300 mb-1">Training Level</label>
                <input
                  {...register('trainingLevel')}
                  className="w-full px-3 py-2 text-xs bg-slate-900 border border-slate-700 rounded-xl text-white focus:outline-none focus:border-amber-500"
                />
                {errors.trainingLevel && <p className="text-xs text-rose-400 mt-1">{errors.trainingLevel.message}</p>}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Validity Window (Days)</label>
                <input
                  type="number"
                  {...register('expiryDays', { valueAsNumber: true })}
                  className="w-full px-3 py-2 text-xs bg-slate-900 border border-slate-700 rounded-xl font-mono text-white focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl shadow-lg transition-colors"
            >
              {isSubmitting ? 'Signing & Issuing...' : 'Sign & Issue Verifiable Credential'}
            </button>
          </form>

          <div className="lg:col-span-6 glass-panel rounded-2xl border border-slate-800 overflow-hidden flex flex-col justify-between">
            <img
              src={trainingImg}
              alt="Industrial safety and crane equipment certification center"
              className="w-full h-56 object-cover"
            />
            <div className="p-6 text-xs space-y-2">
              <div className="font-display font-bold text-sm text-white">Issuance Cryptographic Guarantees</div>
              <p className="text-slate-400 leading-relaxed">
                Every credential is bound to the worker's pairwise project DID, allocated an index on the W3C Bitstring Status List, and signed with the issuer's active Ed25519 key stored inside the server key boundary.
              </p>
            </div>
          </div>
        </div>
      )}

      {tab === 'authorization' && issuer && (
        <div className="glass-panel rounded-2xl border border-slate-800 p-6 space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-white">Category & Trust Scope</h3>
            <StatusTag status={issuer.trustStatus} />
          </div>
          <p className="text-slate-400 leading-relaxed">
            A valid Ed25519 signature alone never establishes qualification validity. The verifier checks whether <span className="font-mono text-amber-400">{issuer.orgId}</span> is explicitly authorized for the presented category.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {CATEGORIES.map((cat) => {
              const allowed = issuer.authorizedCategories.includes(cat);
              return (
                <div key={cat} className="p-3 bg-slate-900 border border-slate-800 rounded-xl flex items-center justify-between">
                  <span className="font-medium text-white">{cat}</span>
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
            <div key={cat} className="glass-card rounded-2xl p-5 text-xs space-y-2 border border-slate-800">
              <div className="font-mono text-amber-400 font-bold">TPL-W3C-0{idx + 1}</div>
              <div className="font-display font-bold text-sm text-white">{cat}</div>
              <p className="text-slate-400">
                Claims: qualificationValid, category, trainingLevel, expiryYear, assessmentScorePct (hidden by default)
              </p>
            </div>
          ))}
        </div>
      )}

      {(tab === 'history' || tab === 'revoke') && (
        <div className="glass-panel rounded-2xl border border-slate-800 overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900 border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-3.5 px-4 font-semibold">Credential ID</th>
                <th className="py-3.5 px-4 font-semibold">Worker</th>
                <th className="py-3.5 px-4 font-semibold">Category</th>
                <th className="py-3.5 px-4 font-semibold">Status Index</th>
                <th className="py-3.5 px-4 font-semibold">Lifecycle</th>
                <th className="py-3.5 px-4 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {issuerCredentials.map((c) => (
                <tr key={c.id} className="hover:bg-slate-900/50">
                  <td className="py-3 px-4 font-mono font-bold text-amber-400">{c.id}</td>
                  <td className="py-3 px-4 font-mono text-slate-300">{c.credentialSubject.workerId}</td>
                  <td className="py-3 px-4 text-white font-medium">{c.credentialSubject.category}</td>
                  <td className="py-3 px-4 font-mono tabular-nums text-slate-400">#{c.credentialStatus.statusListIndex}</td>
                  <td className="py-3 px-4"><StatusTag status={c.lifecycleStatus} /></td>
                  <td className="py-3 px-4 space-x-2">
                    <button
                      type="button"
                      disabled={actionBusy || c.lifecycleStatus === 'revoked'}
                      onClick={() => handleLifecycleAction(c.id, 'suspend')}
                      className="px-2.5 py-1 border border-slate-700 rounded-lg text-slate-300 hover:bg-slate-800 disabled:opacity-30"
                    >
                      Suspend
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy || c.lifecycleStatus === 'revoked'}
                      onClick={() => handleLifecycleAction(c.id, 'revoke')}
                      className="px-2.5 py-1 border border-rose-500/40 text-rose-300 rounded-lg hover:bg-rose-950/40 disabled:opacity-30"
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
        <div className="glass-panel rounded-2xl border border-slate-800 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-white">Ed25519 Key Rotation History</h3>
              <p className="text-xs text-slate-400 mt-0.5">Private keys never leave the server key vault; only SPKI public keys are registered here.</p>
            </div>
            <button
              type="button"
              disabled={actionBusy}
              onClick={handleRotateKey}
              className="px-4 py-2 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl shadow-lg transition-colors"
            >
              Rotate Ed25519 Keypair
            </button>
          </div>
          <div className="space-y-3">
            {issuer.keys.map((k) => (
              <div key={k.keyId} className="p-4 bg-slate-900 border border-slate-800 rounded-xl text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-amber-400">{k.keyId} ({k.algorithm})</span>
                  <StatusTag status={k.status} />
                </div>
                <pre className="text-[11px] font-mono text-slate-400 bg-slate-950 p-3 rounded-lg overflow-x-auto">{k.publicKeyPem}</pre>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'profile' && issuer && (
        <div className="glass-panel rounded-2xl border border-slate-800 p-6 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="p-4 bg-slate-900 rounded-xl border border-slate-800">
            <div className="text-slate-400">Organization ID</div>
            <div className="font-mono text-white font-semibold mt-1">{issuer.orgId}</div>
          </div>
          <div className="p-4 bg-slate-900 rounded-xl border border-slate-800">
            <div className="text-slate-400">Accreditation Reference</div>
            <div className="font-mono text-emerald-400 font-semibold mt-1">{issuer.accreditationRef}</div>
          </div>
          <div className="p-4 bg-slate-900 rounded-xl border border-slate-800">
            <div className="text-slate-400">Trust Status</div>
            <div className="mt-1"><StatusTag status={issuer.trustStatus} /></div>
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="glass-panel rounded-2xl border border-slate-800 overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900 border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-3.5 px-4 font-semibold">Event ID</th>
                <th className="py-3.5 px-4 font-semibold">Type</th>
                <th className="py-3.5 px-4 font-semibold">Summary</th>
                <th className="py-3.5 px-4 font-semibold">SHA-256 Digest</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {data.evidenceVault.records
                .filter((r) => r.orgId === issuer?.orgId)
                .map((ev) => (
                  <tr key={ev.id} className="hover:bg-slate-900/50">
                    <td className="py-3 px-4 font-mono font-bold text-amber-400">{ev.id}</td>
                    <td className="py-3 px-4 font-mono text-emerald-400">{ev.eventType}</td>
                    <td className="py-3 px-4 text-white">{ev.summary}</td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-400">{ev.recordHash.slice(0, 18)}...</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
