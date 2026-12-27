import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { demoApi } from '../api/demoClient.ts';
import { StatusTag } from '../components/StatusTag.tsx';

interface OpenApiSpec {
  openapi: string;
  info: { title: string; version: string; description: string };
  paths: Record<string, Record<string, { summary: string; tags: string[]; security?: unknown[] }>>;
}

const FALLBACK_OPENAPI_SPEC: OpenApiSpec = {
  openapi: '3.1.0',
  info: {
    title: 'NIYAMSETU – SITE TRUST API',
    version: '1.0.0',
    description:
      'Privacy-preserving workforce credential exchange, W3C Bitstring status list, purpose-bound gateway, ML behavioral security, and DPDP regulatory governance API.',
  },
  paths: {
    '/api/health': { get: { tags: ['Platform'], summary: 'Health check endpoint' } },
    '/api/demo/overview': { get: { tags: ['Sandbox'], summary: 'Retrieve full synthetic demonstration state and regulatory assessment' } },
    '/api/demo/organizations': { post: { tags: ['Module 1: Organizations'], summary: 'Register organization (starts pending_verification)' } },
    '/api/demo/organizations/{orgId}/trust': { post: { tags: ['Module 1: Organizations'], summary: 'Verify or suspend organization trust status (RBAC enforced)', security: [{ RoleHeader: [] }] } },
    '/api/demo/issuers/{orgId}/rotate-key': { post: { tags: ['Module 3: Trusted Issuer Registry'], summary: 'Rotate issuer Ed25519 signing keypair', security: [{ RoleHeader: [] }] } },
    '/api/demo/credentials/issue': { post: { tags: ['Module 4: Verifiable Credentials'], summary: 'Issue W3C VC with Ed25519 signature and salted commitments', security: [{ RoleHeader: [] }] } },
    '/api/demo/credentials/{credentialId}/status': { post: { tags: ['Module 7: Revocation Lifecycle'], summary: 'Suspend or revoke credential on W3C Bitstring Status List', security: [{ RoleHeader: [] }] } },
    '/api/demo/presentations/create': { post: { tags: ['Module 5: Selective Disclosure'], summary: 'Create salted selective-disclosure presentation' } },
    '/api/demo/presentations/verify': { post: { tags: ['Module 5: Selective Disclosure'], summary: 'Verify Ed25519 signature, category authorization, expiry, and status freshness' } },
    '/api/demo/status-list/sync': { post: { tags: ['Module 7: Revocation Lifecycle'], summary: 'Synchronize Bitstring Status List freshness timestamp' } },
    '/api/demo/data-requests': { post: { tags: ['Module 6: Purpose-Bound Gateway'], summary: 'Evaluate data request against trust, project boundary, and minimization policy', security: [{ RoleHeader: [] }] } },
    '/api/demo/workers/{workerId}/exit-project': { post: { tags: ['Module 8: Cross-Project Authorization'], summary: 'Revoke single project access while preserving wallet and other projects', security: [{ RoleHeader: [] }] } },
    '/api/demo/deletion-tasks/{taskId}/transition': { post: { tags: ['Module 9: Retention & Deletion'], summary: 'Apply legal hold or complete erasure task', security: [{ RoleHeader: [] }] } },
    '/api/demo/evidence/verify': { post: { tags: ['Module 10: Evidence Vault'], summary: 'Verify SHA-256 hash chain and HMAC/Ed25519 checkpoints' } },
    '/api/demo/anomalies/{id}/review': { post: { tags: ['Module 11: Security Intelligence'], summary: 'Adjudicate Isolation Forest + LOF anomaly signal for human review', security: [{ RoleHeader: [] }] } },
    '/api/demo/grievances': { post: { tags: ['Module 12: Worker Rights'], summary: 'Submit worker correction request or dispute' } },
    '/api/demo/scenarios/run': { post: { tags: ['Verification Suite'], summary: 'Execute all 13 security, privacy, lifecycle, and cross-tenant scenarios' } },
    '/api/auth/bootstrap-status': { get: { tags: ['Auth & Access Control'], summary: 'Check first-run admin claim status and role catalog' } },
    '/api/auth/bootstrap-admin': { post: { tags: ['Auth & Access Control'], summary: 'One-time first-run Platform Super Admin claim with scrypt password hashing' } },
    '/api/auth/login': { post: { tags: ['Auth & Access Control'], summary: 'Sign in with scrypt verification and account status enforcement' } },
    '/api/auth/demo-login': { post: { tags: ['Auth & Access Control'], summary: '1-Click demo account session generator' } },
  },
};

export const ApiDocsPage: React.FC = () => {
  const { data } = useQuery({
    queryKey: ['openapi-spec'],
    queryFn: async () => {
      try {
        const res = await fetch('/api/openapi.json');
        if (res.ok) {
          return (await res.json()) as OpenApiSpec;
        }
      } catch {
        // Fallback to embedded spec
      }
      return FALLBACK_OPENAPI_SPEC;
    },
  });

  const spec = data || FALLBACK_OPENAPI_SPEC;

  const endpoints = Object.entries(spec.paths).flatMap(([path, methods]) =>
    Object.entries(methods).map(([method, meta]) => ({
      path,
      method: method.toUpperCase(),
      ...meta,
    }))
  );

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#DED9CE] rounded-lg p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono text-[#9A7B4F]">OpenAPI {spec.openapi} Specification</p>
          <h1 className="font-display text-2xl font-bold text-[#171A18] mt-1">{spec.info.title}</h1>
          <p className="text-xs text-[#5C635D] mt-1 max-w-2xl">{spec.info.description}</p>
        </div>
        <a
          href="/api/openapi.json"
          target="_blank"
          rel="noreferrer"
          onClick={(e) => {
            e.preventDefault();
            demoApi.getOverview().then(() => {
              const blob = new Blob([JSON.stringify(spec, null, 2)], { type: 'application/json' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = 'niyamsetu-openapi-3.1.json';
              a.click();
              URL.revokeObjectURL(url);
            });
          }}
          className="px-4 py-2 text-xs font-semibold bg-[#143D2B] text-[#F5F3EE] rounded whitespace-nowrap"
        >
          Download OpenAPI JSON
        </a>
      </div>

      <div className="bg-white border border-[#DED9CE] rounded-lg overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F5F3EE] border-b border-[#DED9CE] text-[#5C635D]">
            <tr>
              <th className="py-3 px-4 font-medium">Method</th>
              <th className="py-3 px-4 font-medium">Endpoint Path</th>
              <th className="py-3 px-4 font-medium">Domain Module</th>
              <th className="py-3 px-4 font-medium">Summary</th>
              <th className="py-3 px-4 font-medium">Auth Boundary</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#ECE9E1]">
            {endpoints.map((ep) => (
              <tr key={`${ep.method}-${ep.path}`}>
                <td className="py-3 px-4 font-mono font-bold text-[#143D2B]">{ep.method}</td>
                <td className="py-3 px-4 font-mono">{ep.path}</td>
                <td className="py-3 px-4 text-[#5C635D]">{ep.tags?.[0] ?? 'Platform'}</td>
                <td className="py-3 px-4">{ep.summary}</td>
                <td className="py-3 px-4">
                  <StatusTag status={ep.security ? 'verified' : 'active'} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
