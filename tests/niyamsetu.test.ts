import { describe, expect, it } from 'vitest';
import { CryptographicEvidenceVault } from '../src/server/crypto/evidenceVault.ts';
import { BitstringStatusListManager } from '../src/server/crypto/statusList.ts';
import { createSyntheticDemoState } from '../src/server/demo/syntheticDataset.ts';
import { runAllThirteenTestScenarios } from '../src/server/demo/testScenarios.ts';
import { evaluateRegulatoryControls } from '../src/server/governance/regulatoryEngine.ts';
import { analyzeBehavioralSecurity } from '../src/server/ml/anomalyEngine.ts';
import { checkTenantAccess, hasRolePermission } from '../src/server/policy/exchangeGateway.ts';

describe('NIYAMSETU – SITE TRUST Core Verification Suite', () => {
  it('executes all 13 security, privacy, lifecycle, and cross-tenant scenarios successfully', () => {
    const state = createSyntheticDemoState();
    const scenarios = runAllThirteenTestScenarios(state);

    expect(scenarios).toHaveLength(13);
    for (const scenario of scenarios) {
      expect(scenario.passed, `Scenario ${scenario.code} (${scenario.title}) failed: ${scenario.actualOutcome}`).toBe(true);
    }
  });

  it('encodes and decodes W3C Bitstring Status List entries and enforces freshness policy', () => {
    const manager = new BitstringStatusListManager('urn:test:list', 64, 120);
    const idx0 = manager.allocateIndex();
    const idx1 = manager.allocateIndex();
    const idx2 = manager.allocateIndex();

    manager.setStatus(idx1, 1); // revoked
    manager.setStatus(idx2, 2); // suspended

    const encoded = manager.encodeList();
    expect(BitstringStatusListManager.decodeBitAt(encoded, idx0)).toBe(0);
    expect(BitstringStatusListManager.decodeBitAt(encoded, idx1)).toBe(1);
    expect(BitstringStatusListManager.decodeBitAt(encoded, idx2)).toBe(2);

    expect(manager.isStale().stale).toBe(false);
    manager.simulateStaleForAudit(600);
    expect(manager.isStale().stale).toBe(true);
  });

  it('detects both single-record tampering and historical DB rewrite via signed checkpoints', () => {
    const vault = new CryptographicEvidenceVault();
    vault.append({
      eventType: 'TEST_EVENT_1',
      actorId: 'u1',
      actorRole: 'platform_super_admin',
      orgId: 'org-1',
      summary: 'Initial event',
      payload: { a: 1 },
    });
    vault.append({
      eventType: 'TEST_EVENT_2',
      actorId: 'u1',
      actorRole: 'platform_super_admin',
      orgId: 'org-1',
      summary: 'Second event',
      payload: { b: 2 },
    });
    vault.createSignedCheckpoint();

    expect(vault.verifyIntegrity().intact).toBe(true);

    const rewritten = vault.getRecords().map((r, i) =>
      i === 1 ? { ...r, summary: 'Rewritten summary' } : r
    );
    const check = vault.verifyIntegrity(rewritten);
    expect(check.intact).toBe(false);
    expect(check.brokenAtSequence).toBe(2);
  });

  it('enforces 11-role RBAC permissions and strict cross-tenant isolation', () => {
    expect(hasRolePermission('auditor', 'evidence:verify')).toBe(true);
    expect(hasRolePermission('auditor', 'issuer:issue_credential')).toBe(false);
    expect(hasRolePermission('worker', 'org:verify')).toBe(false);
    expect(hasRolePermission('project_manager', 'data_request:bulk_export')).toBe(false);

    const crossTenant = checkTenantAccess({
      actorRole: 'subcontractor_admin',
      actorOrgId: 'org-sub-04',
      targetOrgId: 'org-pc-01',
      sharedProjectOrgIds: ['org-pc-01', 'org-sub-01'],
    });
    expect(crossTenant.allowed).toBe(false);
  });

  it('flags multivariate anomalies via Isolation Forest + LOF without auto-punishing workers', () => {
    const state = createSyntheticDemoState();
    const signals = analyzeBehavioralSecurity(state.observations);
    expect(signals.length).toBeGreaterThanOrEqual(1);
    expect(signals[0].anomalyScore).toBeGreaterThan(0.58);
    expect(['OPEN', 'UNDER_HUMAN_REVIEW']).toContain(signals[0].reviewStatus);
  });

  it('produces provision-specific DPDP & CERT-In regulatory assessments with non-certification disclaimer', () => {
    const report = evaluateRegulatoryControls({
      verifiedEvidenceCount: 10,
      evidenceChainIntact: true,
      hasActiveRetentionPolicies: true,
      openGrievancesCount: 1,
      resolvedGrievancesCount: 1,
      staleStatusListDetected: false,
      activeAnomalyReviewsCount: 1,
      minimizationGateActive: true,
    });
    expect(report.controls.length).toBeGreaterThanOrEqual(7);
    expect(report.readinessSummary.disclaimer).toContain('does not certify legal compliance');
  });
});
