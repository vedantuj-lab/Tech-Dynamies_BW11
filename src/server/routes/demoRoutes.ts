import { Router } from 'express';
import type { CredentialCategory, DataRequestRecord } from '../../shared/types.ts';
import { authService, type AuthService } from '../auth/authService.ts';
import { evaluateAbacPolicy, hasRbacPermission } from '../auth/rbacPolicies.ts';
import {
  createSelectiveDisclosurePresentation,
  generateIssuerKeyPair,
  issueVerifiableCredential,
  verifyPresentation,
} from '../crypto/vcEngine.ts';
import { createSyntheticDemoState, type DemoPlatformState } from '../demo/syntheticDataset.ts';
import { runAllThirteenTestScenarios } from '../demo/testScenarios.ts';
import { evaluateRegulatoryControls } from '../governance/regulatoryEngine.ts';
import {
  createRequireAuth,
  requirePermission,
  type AuthenticatedRequest,
} from '../middleware/auth.ts';
import { analyzeBehavioralSecurity } from '../ml/anomalyEngine.ts';
import { evaluateDataExchangePolicy } from '../policy/exchangeGateway.ts';
import {
  anomalyReviewSchema,
  credStatusSchema,
  dataRequestSchema,
  grievanceCreateSchema,
  issueCredentialSchema,
  orgCreateSchema,
  orgTrustSchema,
  presentationCreateSchema,
  verifyPresentationSchema,
} from '../schemas/validation.ts';

export function createDemoRouter(service: AuthService = authService): Router {
  const router = Router();
  const requireAuth = createRequireAuth(service);
  let demoState: DemoPlatformState = createSyntheticDemoState();

  // Enforce verified authentication (signature, expiry, active session, active account status) on all endpoints
  router.use(requireAuth);

  router.get('/overview', (req: AuthenticatedRequest, res) => {
    const actor = req.auth!.user;
    const statusListSnapshot = demoState.statusListManager.getSnapshot();
    const staleCheck = demoState.statusListManager.isStale();
    const integrityReport = demoState.evidenceVault.verifyIntegrity();
    const openGrievances = demoState.grievances.filter(
      (g) => g.status === 'submitted' || g.status === 'human_review'
    ).length;
    const resolvedGrievances = demoState.grievances.filter((g) => g.status === 'resolved').length;
    const activeAnomalies = demoState.anomalySignals.filter(
      (a) => a.reviewStatus === 'OPEN' || a.reviewStatus === 'UNDER_HUMAN_REVIEW'
    ).length;

    const regulatory = evaluateRegulatoryControls({
      verifiedEvidenceCount: demoState.evidenceVault.getRecords().length,
      evidenceChainIntact: integrityReport.intact,
      hasActiveRetentionPolicies: demoState.retentionPolicies.length > 0,
      openGrievancesCount: openGrievances,
      resolvedGrievancesCount: resolvedGrievances,
      staleStatusListDetected: staleCheck.stale,
      activeAnomalyReviewsCount: activeAnomalies,
      minimizationGateActive: true,
    });

    const isOversight =
      actor.role === 'platform_super_admin' ||
      actor.role === 'auditor' ||
      actor.role === 'security_officer' ||
      actor.role === 'privacy_officer' ||
      actor.role === 'infrastructure_owner';

    const visibleProjects = isOversight
      ? demoState.projects
      : demoState.projects.filter(
          (p) =>
            p.ownerOrgId === actor.orgId ||
            p.contractorOrgIds.includes(actor.orgId) ||
            actor.assignedProjectIds.includes(p.id)
        );

    const visibleProjectIds = new Set(visibleProjects.map((p) => p.id));

    const visibleOrgs = isOversight
      ? demoState.organizations
      : demoState.organizations.filter(
          (o) =>
            o.id === actor.orgId ||
            visibleProjects.some(
              (p) => p.ownerOrgId === o.id || p.contractorOrgIds.includes(o.id)
            )
        );

    const visibleWorkers = isOversight
      ? demoState.workers
      : actor.role === 'worker'
        ? demoState.workers.filter((w) => w.id === (actor.workerId || 'WRK-DEMO-0001'))
        : demoState.workers.filter((w) =>
            w.projectAssociations.some((a) => visibleProjectIds.has(a.projectId))
          );

    const visibleWorkerIds = new Set(visibleWorkers.map((w) => w.id));

    const visibleCredentials = isOversight
      ? demoState.credentials
      : actor.role === 'training_provider'
        ? demoState.credentials.filter(
            (c) => c.issuer.id === `did:niyamsetu:org:${actor.orgId}`
          )
        : demoState.credentials.filter((c) => visibleWorkerIds.has(c.credentialSubject.workerId));

    const visibleRequests = isOversight
      ? demoState.dataRequests
      : demoState.dataRequests.filter(
          (r) =>
            r.requesterOrgId === actor.orgId ||
            (actor.role === 'worker' && r.workerId === (actor.workerId || 'WRK-DEMO-0001'))
        );

    const visibleGrievances = isOversight
      ? demoState.grievances
      : actor.role === 'worker'
        ? demoState.grievances.filter((g) => g.workerId === (actor.workerId || 'WRK-DEMO-0001'))
        : demoState.grievances.filter((g) => g.orgId === actor.orgId);

    const visibleAnomalies =
      isOversight || actor.role === 'security_officer'
        ? demoState.anomalySignals
        : demoState.anomalySignals.filter((a) => a.affectedOrgId === actor.orgId);

    res.json({
      mode: 'SYNTHETIC_DEMONSTRATION_SANDBOX',
      notice:
        'All records in this sandbox are synthetic demonstration data. Access is filtered by your authenticated RBAC/ABAC tenant and project permissions.',
      organizations: visibleOrgs,
      projects: visibleProjects,
      issuers: demoState.issuers,
      workers: visibleWorkers,
      credentials: visibleCredentials,
      dataRequests: visibleRequests,
      retentionPolicies: demoState.retentionPolicies,
      deletionTasks: isOversight
        ? demoState.deletionTasks
        : demoState.deletionTasks.filter((t) => visibleWorkerIds.has(t.workerId)),
      grievances: visibleGrievances,
      anomalySignals: visibleAnomalies,
      statusList: { ...statusListSnapshot, stale: staleCheck.stale, ageSeconds: staleCheck.ageSeconds },
      evidenceVault: {
        records: hasRbacPermission(actor.role, 'evidence:read')
          ? demoState.evidenceVault.getRecords()
          : [],
        checkpoints: hasRbacPermission(actor.role, 'evidence:read')
          ? demoState.evidenceVault.getCheckpoints()
          : [],
        integrity: integrityReport,
      },
      regulatory,
    });
  });

  router.post('/reset', requirePermission('sandbox:reset'), (_req, res) => {
    demoState = createSyntheticDemoState();
    res.json({ ok: true, message: 'Synthetic demonstration environment reset to baseline.' });
  });

  router.post('/organizations', requirePermission('org:register'), (req: AuthenticatedRequest, res) => {
    const parsed = orgCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid organization payload', details: parsed.error.flatten() });
      return;
    }
    const actor = req.auth!.user;
    const newOrgId = `org-reg-${String(demoState.organizations.length + 1).padStart(2, '0')}`;
    const org = {
      id: newOrgId,
      name: `${parsed.data.name} (Demo)`,
      category: parsed.data.category,
      gstinOrCin: parsed.data.gstinOrCin,
      state: parsed.data.state,
      trustStatus: 'pending_verification' as const,
      projectIds: [],
      memberCount: 1,
      createdAt: new Date().toISOString(),
      isSyntheticDemo: true,
    };
    demoState.organizations.unshift(org);
    demoState.evidenceVault.append({
      eventType: 'ORGANIZATION_REGISTERED',
      actorId: actor.id,
      actorRole: actor.role,
      orgId: newOrgId,
      summary: `Registered ${org.name} with initial trustStatus=pending_verification`,
      payload: org,
    });
    res.status(201).json({ organization: org });
  });

  router.post(
    '/organizations/:orgId/trust',
    requirePermission('org:verify'),
    (req: AuthenticatedRequest, res) => {
      const actor = req.auth!.user;
      const parsed = orgTrustSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid trust status payload' });
        return;
      }
      const org = demoState.organizations.find((o) => o.id === req.params.orgId);
      if (!org) {
        res.status(404).json({ error: 'Organization not found' });
        return;
      }
      org.trustStatus = parsed.data.trustStatus;
      demoState.evidenceVault.append({
        eventType: 'ORGANIZATION_TRUST_UPDATED',
        actorId: actor.id,
        actorRole: actor.role,
        orgId: org.id,
        summary: `Updated trust status for ${org.name} to ${org.trustStatus}`,
        payload: { orgId: org.id, trustStatus: org.trustStatus },
      });
      res.json({ organization: org });
    }
  );

  router.post(
    '/issuers/:orgId/rotate-key',
    requirePermission('issuer:rotate_key'),
    (req: AuthenticatedRequest, res) => {
      const actor = req.auth!.user;
      const issuer = demoState.issuers.find((i) => i.orgId === req.params.orgId);
      if (!issuer) {
        res.status(404).json({ error: 'Trusted issuer not found' });
        return;
      }
      const abac = evaluateAbacPolicy({
        actorUserId: actor.id,
        actorRole: actor.role,
        actorOrgId: actor.orgId,
        actorAssignedProjectIds: actor.assignedProjectIds,
        accountStatus: actor.status,
        targetOrgId: issuer.orgId,
        requestedOperation: 'write',
      });
      if (!abac.allowed) {
        res.status(403).json({ error: abac.reason });
        return;
      }

      const now = new Date().toISOString();
      for (const k of issuer.keys) {
        if (k.status === 'active') {
          k.status = 'rotated';
          k.rotatedAt = now;
        }
      }
      const newKey = generateIssuerKeyPair(
        issuer.orgId,
        `key-2026-${String(issuer.keys.length + 1).padStart(2, '0')}`
      );
      issuer.keys.unshift({ ...newKey, status: 'active' });
      issuer.activeKeyId = newKey.keyId;

      demoState.evidenceVault.append({
        eventType: 'ISSUER_KEY_ROTATED',
        actorId: actor.id,
        actorRole: actor.role,
        orgId: issuer.orgId,
        summary: `Rotated Ed25519 key for ${issuer.orgName} -> ${newKey.keyId}`,
        payload: { newKeyId: newKey.keyId },
      });
      res.json({ issuer });
    }
  );

  router.post(
    '/credentials/issue',
    requirePermission('issuer:issue_credential'),
    (req: AuthenticatedRequest, res) => {
      const actor = req.auth!.user;
      const parsed = issueCredentialSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid credential issuance payload', details: parsed.error.flatten() });
        return;
      }
      const issuer = demoState.issuers.find((i) => i.orgId === parsed.data.issuerOrgId);
      if (!issuer) {
        res.status(404).json({ error: 'Issuer not found in Trusted Issuer Registry' });
        return;
      }
      const abac = evaluateAbacPolicy({
        actorUserId: actor.id,
        actorRole: actor.role,
        actorOrgId: actor.orgId,
        actorAssignedProjectIds: actor.assignedProjectIds,
        accountStatus: actor.status,
        targetOrgId: issuer.orgId,
        requestedOperation: 'write',
      });
      if (!abac.allowed) {
        res.status(403).json({ error: abac.reason });
        return;
      }

      const worker = demoState.workers.find((w) => w.id === parsed.data.workerId);
      if (!worker) {
        res.status(404).json({ error: 'Worker not found' });
        return;
      }
      if (!issuer.authorizedCategories.includes(parsed.data.category)) {
        res.status(403).json({
          error: `Category authorization denied: '${issuer.orgName}' is only authorized for [${issuer.authorizedCategories.join(', ')}], not '${parsed.data.category}'.`,
        });
        return;
      }

      const idx = demoState.statusListManager.allocateIndex();
      const expDate = new Date(Date.now() + parsed.data.expiryDays * 86400 * 1000).toISOString();
      const vc = issueVerifiableCredential({
        credentialId: `VC-DEMO-${String(demoState.credentials.length + 1).padStart(4, '0')}`,
        issuer,
        workerId: worker.id,
        pairwiseDid:
          worker.projectAssociations[0]?.pairwiseDid ??
          `did:niyamsetu:pairwise:${worker.id.toLowerCase()}`,
        category: parsed.data.category as CredentialCategory,
        claims: {
          qualificationValid: true,
          category: parsed.data.category,
          trainingLevel: parsed.data.trainingLevel,
          expiryYear: new Date(expDate).getUTCFullYear(),
          assessmentScorePct: 91,
          homeDistrict: worker.homeState,
        },
        expirationDate: expDate,
        statusListIndex: idx,
        statusListId: demoState.statusListManager.getSnapshot().id,
        isSyntheticDemo: true,
      });
      demoState.credentials.unshift(vc);
      demoState.evidenceVault.append({
        eventType: 'CREDENTIAL_ISSUED',
        actorId: actor.id,
        actorRole: actor.role,
        orgId: issuer.orgId,
        summary: `Issued W3C VC ${vc.id} (${vc.credentialSubject.category}) to ${worker.id}`,
        payload: { credentialId: vc.id, signedRoot: vc.proof.signedCommitmentRoot, statusListIndex: idx },
      });
      res.status(201).json({ credential: vc, statusList: demoState.statusListManager.getSnapshot() });
    }
  );

  router.post(
    '/credentials/:credentialId/status',
    requirePermission('credential:status_update'),
    (req: AuthenticatedRequest, res) => {
      const actor = req.auth!.user;
      const parsed = credStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid credential status payload' });
        return;
      }
      const vc = demoState.credentials.find((c) => c.id === req.params.credentialId);
      if (!vc) {
        res.status(404).json({ error: 'Credential not found' });
        return;
      }
      const issuerOrgId = vc.issuer.id.replace('did:niyamsetu:org:', '');
      const abac = evaluateAbacPolicy({
        actorUserId: actor.id,
        actorRole: actor.role,
        actorOrgId: actor.orgId,
        actorAssignedProjectIds: actor.assignedProjectIds,
        accountStatus: actor.status,
        targetOrgId: issuerOrgId,
        requestedOperation: 'write',
      });
      if (!abac.allowed) {
        res.status(403).json({ error: abac.reason });
        return;
      }
      if (vc.lifecycleStatus === 'revoked') {
        res.status(409).json({
          error: 'Revoked credentials are terminal and cannot be reinstated; issue a replacement instead.',
        });
        return;
      }

      if (parsed.data.action === 'revoke') {
        vc.lifecycleStatus = 'revoked';
        demoState.statusListManager.setStatus(vc.credentialStatus.statusListIndex, 1);
      } else if (parsed.data.action === 'suspend') {
        vc.lifecycleStatus = 'suspended';
        demoState.statusListManager.setStatus(vc.credentialStatus.statusListIndex, 2);
      } else {
        vc.lifecycleStatus = 'active';
        demoState.statusListManager.setStatus(vc.credentialStatus.statusListIndex, 0);
      }

      demoState.evidenceVault.append({
        eventType: `CREDENTIAL_${parsed.data.action.toUpperCase()}`,
        actorId: actor.id,
        actorRole: actor.role,
        orgId: issuerOrgId,
        summary: `${parsed.data.action.toUpperCase()} ${vc.id} (index #${vc.credentialStatus.statusListIndex}): ${parsed.data.reason}`,
        payload: { credentialId: vc.id, lifecycleStatus: vc.lifecycleStatus, reason: parsed.data.reason },
      });

      res.json({ credential: vc, statusList: demoState.statusListManager.getSnapshot() });
    }
  );

  router.post(
    '/presentations/create',
    requirePermission('presentation:create'),
    (req: AuthenticatedRequest, res) => {
      const actor = req.auth!.user;
      const parsed = presentationCreateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid presentation request' });
        return;
      }
      const vc = demoState.credentials.find((c) => c.id === parsed.data.credentialId);
      if (!vc) {
        res.status(404).json({ error: 'Credential not found' });
        return;
      }
      const abac = evaluateAbacPolicy({
        actorUserId: actor.id,
        actorRole: actor.role,
        actorOrgId: actor.orgId,
        actorAssignedProjectIds: actor.assignedProjectIds,
        actorWorkerId: actor.workerId,
        accountStatus: actor.status,
        targetWorkerId: vc.credentialSubject.workerId,
        requestedOperation: 'write',
      });
      if (!abac.allowed) {
        res.status(403).json({ error: abac.reason });
        return;
      }
      const presentation = createSelectiveDisclosurePresentation({
        credential: vc,
        disclosedClaimNames: parsed.data.disclosedClaimNames,
        verifierOrgId: parsed.data.verifierOrgId,
        projectId: parsed.data.projectId,
      });
      res.json({ presentation });
    }
  );

  router.post(
    '/presentations/verify',
    requirePermission('presentation:verify'),
    (req: AuthenticatedRequest, res) => {
      const actor = req.auth!.user;
      const parsed = verifyPresentationSchema.safeParse(req.body);
      if (!parsed.success || !parsed.data.presentation?.credentialEnvelope) {
        res.status(400).json({ error: 'Malformed Verifiable Presentation payload' });
        return;
      }
      const pres = parsed.data.tamperTestSignature
        ? {
            ...parsed.data.presentation,
            credentialEnvelope: {
              ...parsed.data.presentation.credentialEnvelope,
              proof: {
                ...parsed.data.presentation.credentialEnvelope.proof,
                proofValue: 'TAMPERED_INVALID_SIG_000000000000',
              },
            },
          }
        : parsed.data.presentation;

      const issuersByOrgId = new Map(demoState.issuers.map((i) => [i.orgId, i]));
      const verification = verifyPresentation({
        presentation: pres,
        issuersByOrgId,
        statusListManager: demoState.statusListManager,
      });

      demoState.evidenceVault.append({
        eventType: 'CREDENTIAL_PRESENTATION_VERIFIED',
        actorId: actor.id,
        actorRole: actor.role,
        orgId: actor.orgId,
        summary: `Verified presentation for ${pres.credentialEnvelope.id}: ${verification.policyAction} (${verification.revealedClaimCount} disclosed, ${verification.hiddenClaimCount} hidden)`,
        payload: {
          valid: verification.valid,
          policyAction: verification.policyAction,
          statusCheckOutcome: verification.statusCheckOutcome,
        },
      });

      res.json({ verification });
    }
  );

  router.post(
    '/status-list/sync',
    requirePermission('credential:read', 'evidence:verify'),
    (_req, res) => {
      demoState.statusListManager.syncNow();
      const snap = demoState.statusListManager.getSnapshot();
      const staleCheck = demoState.statusListManager.isStale();
      res.json({ statusList: { ...snap, stale: staleCheck.stale, ageSeconds: staleCheck.ageSeconds } });
    }
  );

  router.post(
    '/status-list/simulate-stale',
    requirePermission('evidence:verify'),
    (_req, res) => {
      demoState.statusListManager.simulateStaleForAudit(900);
      const snap = demoState.statusListManager.getSnapshot();
      const staleCheck = demoState.statusListManager.isStale();
      res.json({ statusList: { ...snap, stale: staleCheck.stale, ageSeconds: staleCheck.ageSeconds } });
    }
  );

  router.post(
    '/data-requests',
    requirePermission('data_request:evaluate'),
    (req: AuthenticatedRequest, res) => {
      const actor = req.auth!.user;
      const parsed = dataRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid data request payload', details: parsed.error.flatten() });
        return;
      }

      const requesterOrg = demoState.organizations.find((o) => o.id === parsed.data.requesterOrgId);
      const project = demoState.projects.find((p) => p.id === parsed.data.projectId);
      const worker = demoState.workers.find((w) => w.id === parsed.data.workerId);

      // Enforce authenticated ABAC: tenant isolation + project-level assignment + bulk-export block
      const abac = evaluateAbacPolicy({
        actorUserId: actor.id,
        actorRole: actor.role,
        actorOrgId: actor.orgId,
        actorAssignedProjectIds: actor.assignedProjectIds,
        actorWorkerId: actor.workerId,
        accountStatus: actor.status,
        targetOrgId: parsed.data.requesterOrgId,
        targetProjectId: parsed.data.projectId,
        sharedProjectOrgIds: project ? [project.ownerOrgId, ...project.contractorOrgIds] : [],
        requestedOperation: parsed.data.requestedOperations.includes('export') ? 'export' : 'write',
      });

      if (!abac.allowed) {
        demoState.evidenceVault.append({
          eventType: 'AUTHORIZATION_POLICY_DENIED',
          actorId: actor.id,
          actorRole: actor.role,
          orgId: actor.orgId,
          summary: abac.reason,
          payload: {
            requesterOrgId: parsed.data.requesterOrgId,
            projectId: parsed.data.projectId,
            actorOrgId: actor.orgId,
          },
        });
        res.status(403).json({ error: abac.reason, code: 'ABAC_DENIED' });
        return;
      }

      const expiresAt = new Date(Date.now() + 7 * 86400 * 1000).toISOString();
      const evalRes = evaluateDataExchangePolicy({
        requesterOrg,
        requesterRole: actor.role,
        project,
        worker,
        requestedClaims: parsed.data.requestedClaims,
        dataCategory: parsed.data.dataCategory,
        purpose: parsed.data.purpose,
        lawfulBasis: parsed.data.lawfulBasis,
        requestedOperations: parsed.data.requestedOperations,
        expiresAt,
        retentionDays: parsed.data.retentionDays,
      });

      const record: DataRequestRecord = {
        id: `REQ-DEMO-${String(demoState.dataRequests.length + 1).padStart(3, '0')}`,
        requesterOrgId: parsed.data.requesterOrgId,
        requesterOrgName: requesterOrg?.name ?? 'Unknown Organization',
        requesterRole: actor.role,
        recipientOrgId: project?.ownerOrgId ?? 'org-owner-01',
        workerId: parsed.data.workerId,
        projectId: parsed.data.projectId,
        requestedClaims: parsed.data.requestedClaims,
        approvedClaims: evalRes.approvedClaims,
        blockedClaims: evalRes.blockedClaims,
        dataCategory: parsed.data.dataCategory,
        purpose: parsed.data.purpose,
        lawfulBasis: parsed.data.lawfulBasis,
        requestedOperations: parsed.data.requestedOperations,
        expiresAt,
        retentionDays: parsed.data.retentionDays,
        decision: evalRes.decision,
        policyTrace: evalRes.policyTrace,
        createdAt: new Date().toISOString(),
        isSyntheticDemo: true,
      };

      demoState.dataRequests.unshift(record);
      demoState.evidenceVault.append({
        eventType: `DATA_EXCHANGE_${record.decision}`,
        actorId: actor.id,
        actorRole: actor.role,
        orgId: record.requesterOrgId,
        summary: `${record.id}: ${record.decision} for ${record.workerId} on ${record.projectId}`,
        payload: { approvedClaims: record.approvedClaims, blockedClaims: record.blockedClaims },
      });

      res.status(record.decision === 'DENIED' ? 403 : 200).json({ dataRequest: record });
    }
  );

  router.post(
    '/workers/:workerId/exit-project',
    requirePermission('project:manage', 'retention:manage'),
    (req: AuthenticatedRequest, res) => {
      const actor = req.auth!.user;
      const projectId = String(req.body?.projectId || '');
      const abac = evaluateAbacPolicy({
        actorUserId: actor.id,
        actorRole: actor.role,
        actorOrgId: actor.orgId,
        actorAssignedProjectIds: actor.assignedProjectIds,
        accountStatus: actor.status,
        targetProjectId: projectId || undefined,
        requestedOperation: 'write',
      });
      if (!abac.allowed) {
        res.status(403).json({ error: abac.reason });
        return;
      }

      const worker = demoState.workers.find((w) => w.id === req.params.workerId);
      if (!worker) {
        res.status(404).json({ error: 'Worker not found' });
        return;
      }
      const assoc = worker.projectAssociations.find((a) => a.projectId === projectId);
      if (!assoc) {
        res.status(404).json({ error: 'Worker project association not found' });
        return;
      }
      assoc.status = 'exited';
      assoc.exitedAt = new Date().toISOString();

      const taskId = `DEL-${String(demoState.deletionTasks.length + 1).padStart(3, '0')}`;
      const task = {
        id: taskId,
        workerId: worker.id,
        projectId,
        dataCategory: 'Site Induction & Gate Access Logs',
        actionType: 'revoked_authorization' as const,
        eligibleAt: new Date(Date.now() + 90 * 86400 * 1000).toISOString(),
        legalHold: false,
        assignedToRole: 'privacy_officer' as const,
        status: 'pending_review' as const,
        evidenceNote: `Exited ${projectId}. Project authorization revoked; valid credentials and other project associations preserved.`,
        createdAt: new Date().toISOString(),
      };
      demoState.deletionTasks.unshift(task);
      demoState.evidenceVault.append({
        eventType: 'PROJECT_ACCESS_REVOKED',
        actorId: actor.id,
        actorRole: actor.role,
        orgId: actor.orgId,
        summary: `Revoked ${projectId} access for ${worker.id}; preserved wallet credentials and other active projects`,
        payload: { workerId: worker.id, projectId, deletionTaskId: taskId },
      });
      res.json({ worker, deletionTask: task });
    }
  );

  router.post(
    '/deletion-tasks/:taskId/transition',
    requirePermission('retention:manage'),
    (req: AuthenticatedRequest, res) => {
      const actor = req.auth!.user;
      const task = demoState.deletionTasks.find((t) => t.id === req.params.taskId);
      if (!task) {
        res.status(404).json({ error: 'Deletion task not found' });
        return;
      }
      const action = String(req.body?.action || '');
      if (action === 'apply_hold') {
        task.legalHold = true;
        task.legalHoldReason = String(req.body?.reason || 'Statutory regulatory inspection hold');
        task.status = 'held';
        task.actionType = 'retained_statutory';
      } else if (action === 'complete_erasure') {
        if (task.legalHold) {
          res.status(409).json({ error: 'Cannot complete erasure while a legal hold is active.' });
          return;
        }
        task.status = 'completed';
        task.actionType = 'erased';
        task.evidenceNote =
          'Active operational copy erased; offline immutable backup media follow separate purge windows.';
      }
      demoState.evidenceVault.append({
        eventType: 'RETENTION_TASK_UPDATED',
        actorId: actor.id,
        actorRole: actor.role,
        orgId: actor.orgId,
        summary: `Retention task ${task.id} transitioned to ${task.status} (${task.actionType})`,
        payload: task,
      });
      res.json({ deletionTask: task });
    }
  );

  router.post(
    '/evidence/verify',
    requirePermission('evidence:read', 'evidence:verify'),
    (req, res) => {
      const simulateTamper = Boolean(req.body?.simulateTamper);
      if (simulateTamper) {
        const tampered = demoState.evidenceVault.getRecords().map((r, idx) =>
          idx === 1 ? { ...r, summary: 'TAMPERED_RECORD_TEST_ONLY' } : { ...r }
        );
        res.json({ integrity: demoState.evidenceVault.verifyIntegrity(tampered), simulatedTamper: true });
        return;
      }
      res.json({ integrity: demoState.evidenceVault.verifyIntegrity(), simulatedTamper: false });
    }
  );

  router.post(
    '/evidence/checkpoint',
    requirePermission('evidence:verify'),
    (_req, res) => {
      const checkpoint = demoState.evidenceVault.createSignedCheckpoint();
      res.json({ checkpoint, checkpoints: demoState.evidenceVault.getCheckpoints() });
    }
  );

  router.post(
    '/anomalies/:id/review',
    requirePermission('security:investigate'),
    (req: AuthenticatedRequest, res) => {
      const actor = req.auth!.user;
      const parsed = anomalyReviewSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid review payload' });
        return;
      }
      const signal = demoState.anomalySignals.find((a) => a.id === req.params.id);
      if (!signal) {
        res.status(404).json({ error: 'Anomaly signal not found' });
        return;
      }
      signal.reviewStatus = parsed.data.reviewStatus;
      signal.humanReviewerNote = parsed.data.note;
      demoState.evidenceVault.append({
        eventType: 'SECURITY_ANOMALY_REVIEWED',
        actorId: actor.id,
        actorRole: actor.role,
        orgId: signal.affectedOrgId,
        summary: `Security Officer set ${signal.id} -> ${signal.reviewStatus}: ${parsed.data.note}`,
        payload: { anomalyId: signal.id, reviewStatus: signal.reviewStatus },
      });
      res.json({ signal });
    }
  );

  router.post(
    '/anomalies/simulate-probe',
    requirePermission('security:investigate'),
    (req: AuthenticatedRequest, res) => {
      const actor = req.auth!.user;
      demoState.observations.push({
        id: `obs-${demoState.observations.length + 1}`,
        orgId: 'org-sub-03',
        orgName: 'Vidarbha Structural Fabrication (Demo)',
        actorRole: 'subcontractor_admin',
        requestsPerHour: 118,
        recordsAccessedPerReq: 22,
        sensitivePiiRatio: 0.64,
        offHoursRatio: 0.78,
        denialRate: 0.55,
        crossProjectProbeCount: 5,
        timestamp: new Date().toISOString(),
      });
      demoState.anomalySignals = analyzeBehavioralSecurity(demoState.observations);
      demoState.evidenceVault.append({
        eventType: 'BEHAVIOURAL_ANOMALY_RECOMPUTED',
        actorId: actor.id,
        actorRole: actor.role,
        orgId: 'org-sub-03',
        summary: `Recomputed Isolation Forest + LOF scores across ${demoState.observations.length} behavioral windows`,
        payload: { signalCount: demoState.anomalySignals.length },
      });
      res.json({ anomalySignals: demoState.anomalySignals });
    }
  );

  router.post(
    '/grievances',
    requirePermission('worker:submit_grievance'),
    (req: AuthenticatedRequest, res) => {
      const actor = req.auth!.user;
      const parsed = grievanceCreateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid grievance payload', details: parsed.error.flatten() });
        return;
      }
      const abac = evaluateAbacPolicy({
        actorUserId: actor.id,
        actorRole: actor.role,
        actorOrgId: actor.orgId,
        actorAssignedProjectIds: actor.assignedProjectIds,
        actorWorkerId: actor.workerId,
        accountStatus: actor.status,
        targetWorkerId: parsed.data.workerId,
        requestedOperation: 'write',
      });
      if (!abac.allowed) {
        res.status(403).json({ error: abac.reason });
        return;
      }

      const now = new Date().toISOString();
      const ticket = {
        id: `GRV-DEMO-${String(demoState.grievances.length + 1).padStart(3, '0')}`,
        ...parsed.data,
        status: 'human_review' as const,
        createdAt: now,
        updatedAt: now,
      };
      demoState.grievances.unshift(ticket);
      demoState.evidenceVault.append({
        eventType: 'WORKER_GRIEVANCE_SUBMITTED',
        actorId: actor.id,
        actorRole: actor.role,
        orgId: ticket.orgId,
        summary: `${ticket.id} (${ticket.type}) submitted by ${ticket.workerId} for human review`,
        payload: ticket,
      });
      res.status(201).json({ grievance: ticket });
    }
  );

  router.post(
    '/grievances/:id/resolve',
    requirePermission('grievance:resolve'),
    (req: AuthenticatedRequest, res) => {
      const actor = req.auth!.user;
      const ticket = demoState.grievances.find((g) => g.id === req.params.id);
      if (!ticket) {
        res.status(404).json({ error: 'Grievance not found' });
        return;
      }
      const resolutionNote = String(req.body?.resolutionNote || 'Reviewed and resolved by Privacy Officer.');
      ticket.status = req.body?.status === 'rejected' ? 'rejected' : 'resolved';
      ticket.resolutionNote = resolutionNote;
      ticket.updatedAt = new Date().toISOString();

      demoState.evidenceVault.append({
        eventType: 'WORKER_GRIEVANCE_RESOLVED',
        actorId: actor.id,
        actorRole: actor.role,
        orgId: ticket.orgId,
        summary: `${ticket.id} marked ${ticket.status} by ${actor.role}`,
        payload: { id: ticket.id, status: ticket.status, resolutionNote },
      });
      res.json({ grievance: ticket });
    }
  );

  router.post('/scenarios/run', requirePermission('scenarios:run'), (_req, res) => {
    const scenarios = runAllThirteenTestScenarios(demoState);
    const passedCount = scenarios.filter((s) => s.passed).length;
    res.json({
      total: scenarios.length,
      passedCount,
      failedCount: scenarios.length - passedCount,
      scenarios,
    });
  });

  return router;
}

export const demoRouter = createDemoRouter(authService);
