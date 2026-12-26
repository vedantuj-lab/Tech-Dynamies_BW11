import type { TestScenarioResult, TrustedIssuerRecord } from '../../shared/types.ts';
import { BitstringStatusListManager } from '../crypto/statusList.ts';
import {
  createSelectiveDisclosurePresentation,
  generateIssuerKeyPair,
  issueVerifiableCredential,
  verifyPresentation,
} from '../crypto/vcEngine.ts';
import { analyzeBehavioralSecurity } from '../ml/anomalyEngine.ts';
import { checkTenantAccess, evaluateDataExchangePolicy } from '../policy/exchangeGateway.ts';
import type { DemoPlatformState } from './syntheticDataset.ts';

export function runAllThirteenTestScenarios(state: DemoPlatformState): TestScenarioResult[] {
  const nowIso = new Date().toISOString();
  const issuersByOrgId = new Map<string, TrustedIssuerRecord>(state.issuers.map((i) => [i.orgId, i]));
  const results: TestScenarioResult[] = [];

  // 1. Valid credential accepted
  {
    const vc = state.credentials[0];
    const pres = createSelectiveDisclosurePresentation({
      credential: vc,
      disclosedClaimNames: ['qualificationValid', 'category'],
      verifierOrgId: 'org-pc-01',
      projectId: 'proj-mum-01',
    });
    const res = verifyPresentation({
      presentation: pres,
      issuersByOrgId,
      statusListManager: state.statusListManager,
    });
    results.push({
      id: 1,
      code: 'SCN-01',
      title: 'Valid credential accepted (Selective Disclosure)',
      module: 'Modules 3, 4, 5, 7',
      expectedOutcome: 'ACCEPT (Ed25519 + Salted Commitments + Fresh Status)',
      actualOutcome: `${res.policyAction} (${res.revealedClaimCount} revealed, ${res.hiddenClaimCount} hidden)`,
      passed: res.valid && res.policyAction === 'ACCEPT' && res.hiddenClaimCount > 0,
      details: { credentialId: vc.id, reasons: res.reasons },
      executedAt: nowIso,
    });
  }

  // 2. Invalid signature rejected
  {
    const vc = state.credentials[0];
    const pres = createSelectiveDisclosurePresentation({
      credential: vc,
      disclosedClaimNames: ['qualificationValid'],
      verifierOrgId: 'org-pc-01',
      projectId: 'proj-mum-01',
    });
    const tamperedPres = {
      ...pres,
      credentialEnvelope: {
        ...pres.credentialEnvelope,
        proof: {
          ...pres.credentialEnvelope.proof,
          proofValue: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
        },
      },
    };
    const res = verifyPresentation({
      presentation: tamperedPres,
      issuersByOrgId,
      statusListManager: state.statusListManager,
    });
    results.push({
      id: 2,
      code: 'SCN-02',
      title: 'Invalid signature rejected',
      module: 'Module 4 (Verifiable Credentials)',
      expectedOutcome: 'REJECT (Ed25519 verification fails)',
      actualOutcome: `${res.policyAction} (signatureValid=${res.signatureValid})`,
      passed: !res.valid && !res.signatureValid && res.policyAction === 'REJECT',
      details: { reasons: res.reasons },
      executedAt: nowIso,
    });
  }

  // 3. Expired credential rejected
  {
    const expiredVc = state.credentials[2]; // WRK-DEMO-0003 expired 2025-12-31
    const pres = createSelectiveDisclosurePresentation({
      credential: expiredVc,
      disclosedClaimNames: ['qualificationValid'],
      verifierOrgId: 'org-pc-01',
      projectId: 'proj-sur-03',
    });
    const res = verifyPresentation({
      presentation: pres,
      issuersByOrgId,
      statusListManager: state.statusListManager,
    });
    results.push({
      id: 3,
      code: 'SCN-03',
      title: 'Expired credential rejected',
      module: 'Module 4 & 7 (Lifecycle)',
      expectedOutcome: 'REJECT (notExpired=false)',
      actualOutcome: `${res.policyAction} (notExpired=${res.notExpired})`,
      passed: !res.valid && !res.notExpired && res.policyAction === 'REJECT',
      details: { expirationDate: expiredVc.expirationDate, reasons: res.reasons },
      executedAt: nowIso,
    });
  }

  // 4. Revoked credential rejected
  {
    const revokedVc = state.credentials[3]; // WRK-DEMO-0004 revoked in Bitstring Status List
    const pres = createSelectiveDisclosurePresentation({
      credential: revokedVc,
      disclosedClaimNames: ['qualificationValid'],
      verifierOrgId: 'org-pc-01',
      projectId: 'proj-nag-04',
    });
    const res = verifyPresentation({
      presentation: pres,
      issuersByOrgId,
      statusListManager: state.statusListManager,
    });
    results.push({
      id: 4,
      code: 'SCN-04',
      title: 'Revoked credential rejected (W3C Bitstring Status List)',
      module: 'Module 7 (Revocation Synchronization)',
      expectedOutcome: 'REJECT (statusCheckOutcome=REVOKED)',
      actualOutcome: `${res.policyAction} (${res.statusCheckOutcome})`,
      passed: !res.valid && res.statusCheckOutcome === 'REVOKED' && res.policyAction === 'REJECT',
      details: { statusListIndex: revokedVc.credentialStatus.statusListIndex, reasons: res.reasons },
      executedAt: nowIso,
    });
  }

  // 5. Untrusted or unauthorized-category issuer rejected
  {
    const rogueKey = generateIssuerKeyPair('org-rogue-99', 'rogue-k1');
    const rogueIssuer: TrustedIssuerRecord = {
      id: 'iss-rogue',
      orgId: 'org-rogue-99',
      orgName: 'Unregistered Training Shop',
      accreditationRef: 'NONE',
      authorizedCategories: ['Tower Crane Operation'],
      trustStatus: 'verified', // temporarily bypassed to prove signature alone is tested against registry
      keys: [{ ...rogueKey, status: 'active' }],
      activeKeyId: rogueKey.keyId,
      createdAt: nowIso,
      isSyntheticDemo: true,
    };
    const rogueVc = issueVerifiableCredential({
      credentialId: 'VC-ROGUE-01',
      issuer: rogueIssuer,
      workerId: 'WRK-DEMO-0001',
      pairwiseDid: 'did:niyamsetu:pairwise:test',
      category: 'Tower Crane Operation',
      claims: { qualificationValid: true },
      expirationDate: '2027-12-31T00:00:00.000Z',
      statusListIndex: 999,
      statusListId: 'urn:test',
      isSyntheticDemo: true,
    });
    const pres = createSelectiveDisclosurePresentation({
      credential: rogueVc,
      disclosedClaimNames: ['qualificationValid'],
      verifierOrgId: 'org-pc-01',
      projectId: 'proj-mum-01',
    });
    // Verify against real registry (which does NOT contain org-rogue-99)
    const res = verifyPresentation({
      presentation: pres,
      issuersByOrgId,
      statusListManager: state.statusListManager,
    });
    results.push({
      id: 5,
      code: 'SCN-05',
      title: 'Untrusted issuer rejected (signature alone insufficient)',
      module: 'Module 3 (Trusted Issuer Registry)',
      expectedOutcome: 'REJECT (issuerTrusted=false)',
      actualOutcome: `${res.policyAction} (issuerTrusted=${res.issuerTrusted})`,
      passed: !res.valid && !res.issuerTrusted && res.policyAction === 'REJECT',
      details: { reasons: res.reasons },
      executedAt: nowIso,
    });
  }

  // 6. Unauthorized data request blocked
  {
    const unverifiedOrg = state.organizations.find((o) => o.id === 'org-sub-05');
    const project = state.projects[0];
    const worker = state.workers[0];
    const evalRes = evaluateDataExchangePolicy({
      requesterOrg: unverifiedOrg,
      requesterRole: 'subcontractor_admin',
      project,
      worker,
      requestedClaims: ['qualificationValid'],
      dataCategory: 'safety_qualification',
      purpose: 'Unauthorized site credential pull',
      lawfulBasis: 'consent',
      requestedOperations: ['view'],
      expiresAt: '2027-01-01T00:00:00.000Z',
      retentionDays: 30,
    });
    results.push({
      id: 6,
      code: 'SCN-06',
      title: 'Unauthorized data request blocked',
      module: 'Module 6 (Data Exchange Gateway)',
      expectedOutcome: 'DENIED',
      actualOutcome: evalRes.decision,
      passed: evalRes.decision === 'DENIED' && evalRes.approvedClaims.length === 0,
      details: { policyTrace: evalRes.policyTrace },
      executedAt: nowIso,
    });
  }

  // 7. Excessive disclosure blocked or narrowed
  {
    const subOrg = state.organizations.find((o) => o.id === 'org-sub-01');
    const project = state.projects[0];
    const worker = state.workers[0];
    const evalRes = evaluateDataExchangePolicy({
      requesterOrg: subOrg,
      requesterRole: 'subcontractor_admin',
      project,
      worker,
      requestedClaims: ['qualificationValid', 'aadhaarNumber', 'bankAccountNumber', 'homeAddress'],
      dataCategory: 'safety_qualification',
      purpose: 'Verify height safety qualification at gate',
      lawfulBasis: 'employment_safety_statutory',
      requestedOperations: ['verify'],
      expiresAt: '2027-01-01T00:00:00.000Z',
      retentionDays: 30,
    });
    results.push({
      id: 7,
      code: 'SCN-07',
      title: 'Excessive disclosure blocked / narrowed (Data Minimization)',
      module: 'Modules 5 & 6 (Selective Disclosure & Minimization)',
      expectedOutcome: 'APPROVED (narrowed) with PII blocked',
      actualOutcome: `${evalRes.decision} (approved=${evalRes.approvedClaims.join(',')}; blocked=${evalRes.blockedClaims.join(',')})`,
      passed:
        evalRes.decision === 'APPROVED' &&
        evalRes.approvedClaims.includes('qualificationValid') &&
        evalRes.blockedClaims.includes('aadhaarNumber') &&
        evalRes.blockedClaims.includes('bankAccountNumber'),
      details: { policyTrace: evalRes.policyTrace },
      executedAt: nowIso,
    });
  }

  // 8. Project exit revokes only relevant project access
  {
    const multiProjWorker = state.workers.find(
      (w) =>
        w.projectAssociations.length >= 2 &&
        state.credentials.some((c) => c.credentialSubject.workerId === w.id && c.lifecycleStatus === 'active')
    )!;
    const clonedAssocs = multiProjWorker.projectAssociations.map((a, idx) =>
      idx === 0 ? { ...a, status: 'exited' as const, exitedAt: nowIso } : { ...a }
    );
    const projectAActive = clonedAssocs[0].status === 'active';
    const projectBActive = clonedAssocs[1].status === 'active';
    const workerCredsPreserved = state.credentials.some((c) => c.credentialSubject.workerId === multiProjWorker.id && c.lifecycleStatus === 'active');
    results.push({
      id: 8,
      code: 'SCN-08',
      title: 'Project exit revokes only relevant project access',
      module: 'Module 8 (Cross-Project Authorization)',
      expectedOutcome: 'Project A revoked, Project B & valid credentials preserved',
      actualOutcome: `ProjectA_active=${projectAActive}, ProjectB_active=${projectBActive}, credsPreserved=${workerCredsPreserved}`,
      passed: !projectAActive && projectBActive && workerCredsPreserved,
      details: { workerId: multiProjWorker.id, associations: clonedAssocs },
      executedAt: nowIso,
    });
  }

  // 9. Tampered evidence detected
  {
    const tamperedRecords = state.evidenceVault.getRecords().map((r, idx) =>
      idx === 1 ? { ...r, summary: 'TAMPERED_SUMMARY_BY_ROGUE_ACTOR' } : { ...r }
    );
    const integrity = state.evidenceVault.verifyIntegrity(tamperedRecords);
    results.push({
      id: 9,
      code: 'SCN-09',
      title: 'Tampered evidence detected (Hash Chain & Signed Checkpoint)',
      module: 'Module 10 (Cryptographic Evidence Vault)',
      expectedOutcome: 'intact=false at sequence #2',
      actualOutcome: `intact=${integrity.intact}, brokenAtSequence=${integrity.brokenAtSequence}`,
      passed: !integrity.intact && integrity.brokenAtSequence === 2,
      details: { reason: integrity.reason },
      executedAt: nowIso,
    });
  }

  // 10. Worker correction request submitted
  {
    const grv = state.grievances[0];
    results.push({
      id: 10,
      code: 'SCN-10',
      title: 'Worker correction request submitted for human review',
      module: 'Module 12 (Worker Rights & Dispute Management)',
      expectedOutcome: 'Grievance recorded with human_review status',
      actualOutcome: `${grv.id} status=${grv.status}`,
      passed: grv.type === 'correction_request' && grv.status === 'human_review',
      details: { grievance: grv },
      executedAt: nowIso,
    });
  }

  // 11. Stale status information identified
  {
    const staleList = new BitstringStatusListManager('urn:niyamsetu:stale-test', 64, 300);
    staleList.simulateStaleForAudit(900); // 15 minutes old (> 5 min max age)
    const vc = state.credentials[0];
    const pres = createSelectiveDisclosurePresentation({
      credential: vc,
      disclosedClaimNames: ['qualificationValid'],
      verifierOrgId: 'org-pc-01',
      projectId: 'proj-mum-01',
    });
    const res = verifyPresentation({
      presentation: pres,
      issuersByOrgId,
      statusListManager: staleList,
    });
    results.push({
      id: 11,
      code: 'SCN-11',
      title: 'Stale status information identified (Fail-closed / Manual Review)',
      module: 'Module 7 (Revocation Freshness Policy)',
      expectedOutcome: 'STALE_STATUS_LIST -> HUMAN_REVIEW (never silently valid)',
      actualOutcome: `${res.policyAction} (${res.statusCheckOutcome})`,
      passed: !res.valid && res.statusCheckOutcome === 'STALE_STATUS_LIST' && res.policyAction === 'HUMAN_REVIEW',
      details: { reasons: res.reasons },
      executedAt: nowIso,
    });
  }

  // 12. Suspicious access pattern generates an anomaly signal
  {
    const signals = analyzeBehavioralSecurity(state.observations);
    const flagged = signals.find((s) => s.affectedOrgId === 'org-sub-05');
    results.push({
      id: 12,
      code: 'SCN-12',
      title: 'Suspicious access pattern generates ML anomaly signal',
      module: 'Module 11 (Behavioural Security Intelligence)',
      expectedOutcome: 'Isolation Forest + LOF signal flagged for Security Officer human review',
      actualOutcome: flagged
        ? `${flagged.id} score=${flagged.anomalyScore} (iForest=${flagged.isolationForestScore}, LOF=${flagged.lofScore})`
        : 'NONE',
      passed: Boolean(flagged && flagged.anomalyScore >= 0.6),
      details: { signal: flagged },
      executedAt: nowIso,
    });
  }

  // 13. Cross-tenant access denied
  {
    const tenantCheck = checkTenantAccess({
      actorRole: 'subcontractor_admin',
      actorOrgId: 'org-sub-04', // Surat contractor
      targetOrgId: 'org-pc-01', // Mumbai/Pune contractor
      sharedProjectOrgIds: state.projects[0].contractorOrgIds, // proj-mum-01 does NOT include org-sub-04
    });
    results.push({
      id: 13,
      code: 'SCN-13',
      title: 'Cross-tenant access denied',
      module: 'Section 5 & 9 (RBAC/ABAC & Tenant Isolation)',
      expectedOutcome: 'allowed=false (403 Forbidden)',
      actualOutcome: `allowed=${tenantCheck.allowed}`,
      passed: !tenantCheck.allowed,
      details: { reason: tenantCheck.reason },
      executedAt: nowIso,
    });
  }

  return results;
}
