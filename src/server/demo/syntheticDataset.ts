import type {
  AnomalySignalRecord,
  CredentialCategory,
  DataRequestRecord,
  DeletionTaskRecord,
  GrievanceRecord,
  OrganizationRecord,
  ProjectRecord,
  RetentionPolicyRecord,
  TrustedIssuerRecord,
  VerifiableCredentialW3C,
  WorkerRecord,
} from '../../shared/types.ts';
import { CryptographicEvidenceVault } from '../crypto/evidenceVault.ts';
import { BitstringStatusListManager } from '../crypto/statusList.ts';
import { generateIssuerKeyPair, issueVerifiableCredential } from '../crypto/vcEngine.ts';
import { analyzeBehavioralSecurity, type BehavioralObservation } from '../ml/anomalyEngine.ts';
import { evaluateDataExchangePolicy } from '../policy/exchangeGateway.ts';

export interface DemoPlatformState {
  organizations: OrganizationRecord[];
  projects: ProjectRecord[];
  issuers: TrustedIssuerRecord[];
  workers: WorkerRecord[];
  credentials: VerifiableCredentialW3C[];
  dataRequests: DataRequestRecord[];
  retentionPolicies: RetentionPolicyRecord[];
  deletionTasks: DeletionTaskRecord[];
  grievances: GrievanceRecord[];
  anomalySignals: AnomalySignalRecord[];
  observations: BehavioralObservation[];
  statusListManager: BitstringStatusListManager;
  evidenceVault: CryptographicEvidenceVault;
}

const CATEGORIES: CredentialCategory[] = [
  'Working at Height Safety',
  'Site Induction',
  'Tower Crane Operation',
  'High-Voltage Electrical Trade',
  'Confined Space Rescue',
  'Structural Welding Qualification',
];

const TRADES = [
  'High-Rise Scaffolder',
  'Tower Crane Operator',
  'HT Electrical Technician',
  'Structural Steel Welder',
  'Tunneling & Confined Space Specialist',
  'Safety Marshal',
];

const STATES = ['Maharashtra', 'Gujarat', 'Uttar Pradesh', 'Bihar', 'Odisha', 'Tamil Nadu', 'Karnataka'];

export function createSyntheticDemoState(): DemoPlatformState {
  const statusListManager = new BitstringStatusListManager('urn:niyamsetu:demo:statuslist:2026', 2048, 300);
  const evidenceVault = new CryptographicEvidenceVault();

  // 1 Infrastructure Owner, 3 Principal Contractors, 5 Subcontractors, 3 Training Providers
  const organizations: OrganizationRecord[] = [
    {
      id: 'org-owner-01',
      name: 'Bharat Urban Transit & Corridor Authority (Demo)',
      category: 'infrastructure_owner',
      gstinOrCin: 'DEMO-CIN-U45200MH2026',
      state: 'Maharashtra',
      trustStatus: 'verified',
      projectIds: ['proj-mum-01', 'proj-pun-02', 'proj-sur-03', 'proj-nag-04'],
      memberCount: 28,
      createdAt: '2026-01-12T08:00:00.000Z',
      isSyntheticDemo: true,
    },
    {
      id: 'org-pc-01',
      name: 'Vindhya Heavy Civil & Viaducts Ltd (Demo)',
      category: 'principal_contractor',
      gstinOrCin: 'DEMO-GST-27AABCV1001',
      state: 'Maharashtra',
      trustStatus: 'verified',
      projectIds: ['proj-mum-01', 'proj-pun-02'],
      memberCount: 44,
      createdAt: '2026-01-18T09:30:00.000Z',
      isSyntheticDemo: true,
    },
    {
      id: 'org-pc-02',
      name: 'Deccan Rail & Tunneling Consortium (Demo)',
      category: 'principal_contractor',
      gstinOrCin: 'DEMO-GST-27AABCD2002',
      state: 'Maharashtra',
      trustStatus: 'verified',
      projectIds: ['proj-pun-02', 'proj-nag-04'],
      memberCount: 39,
      createdAt: '2026-01-24T10:15:00.000Z',
      isSyntheticDemo: true,
    },
    {
      id: 'org-pc-03',
      name: 'Tapi Multimodal Engineering Corp (Demo)',
      category: 'principal_contractor',
      gstinOrCin: 'DEMO-GST-24AABCT3003',
      state: 'Gujarat',
      trustStatus: 'verified',
      projectIds: ['proj-sur-03'],
      memberCount: 31,
      createdAt: '2026-02-02T11:00:00.000Z',
      isSyntheticDemo: true,
    },
    {
      id: 'org-sub-01',
      name: 'Sahyadri Scaffolding & Rigging Works (Demo)',
      category: 'subcontractor',
      gstinOrCin: 'DEMO-GST-27AABCS4001',
      state: 'Maharashtra',
      trustStatus: 'verified',
      projectIds: ['proj-mum-01'],
      memberCount: 18,
      createdAt: '2026-02-10T07:45:00.000Z',
      isSyntheticDemo: true,
    },
    {
      id: 'org-sub-02',
      name: 'Konkan High-Voltage Systems (Demo)',
      category: 'subcontractor',
      gstinOrCin: 'DEMO-GST-27AABCK4002',
      state: 'Maharashtra',
      trustStatus: 'verified',
      projectIds: ['proj-mum-01', 'proj-pun-02'],
      memberCount: 14,
      createdAt: '2026-02-12T08:15:00.000Z',
      isSyntheticDemo: true,
    },
    {
      id: 'org-sub-03',
      name: 'Vidarbha Structural Fabrication (Demo)',
      category: 'subcontractor',
      gstinOrCin: 'DEMO-GST-27AABCV4003',
      state: 'Maharashtra',
      trustStatus: 'verified',
      projectIds: ['proj-nag-04'],
      memberCount: 22,
      createdAt: '2026-02-15T10:00:00.000Z',
      isSyntheticDemo: true,
    },
    {
      id: 'org-sub-04',
      name: 'Navsari Crane & Hoist Services (Demo)',
      category: 'subcontractor',
      gstinOrCin: 'DEMO-GST-24AABCN4004',
      state: 'Gujarat',
      trustStatus: 'verified',
      projectIds: ['proj-sur-03'],
      memberCount: 11,
      createdAt: '2026-02-18T12:00:00.000Z',
      isSyntheticDemo: true,
    },
    {
      id: 'org-sub-05',
      name: 'Unverified Labour Syndicate Partner (Demo)',
      category: 'subcontractor',
      gstinOrCin: 'DEMO-PENDING-5005',
      state: 'Maharashtra',
      trustStatus: 'pending_verification',
      projectIds: [],
      memberCount: 5,
      createdAt: '2026-03-01T09:00:00.000Z',
      isSyntheticDemo: true,
    },
    {
      id: 'org-tp-01',
      name: 'National Construction Safety Academy - West (Demo)',
      category: 'training_provider',
      gstinOrCin: 'DEMO-TP-NCSA-01',
      state: 'Maharashtra',
      trustStatus: 'verified',
      projectIds: ['proj-mum-01', 'proj-pun-02', 'proj-sur-03', 'proj-nag-04'],
      memberCount: 12,
      createdAt: '2026-01-05T08:00:00.000Z',
      isSyntheticDemo: true,
    },
    {
      id: 'org-tp-02',
      name: 'Western Heavy Equipment & Crane Guild (Demo)',
      category: 'training_provider',
      gstinOrCin: 'DEMO-TP-WHEG-02',
      state: 'Gujarat',
      trustStatus: 'verified',
      projectIds: ['proj-mum-01', 'proj-sur-03'],
      memberCount: 9,
      createdAt: '2026-01-08T08:00:00.000Z',
      isSyntheticDemo: true,
    },
    {
      id: 'org-tp-03',
      name: 'Central Electrotechnical & Welding Board (Demo)',
      category: 'training_provider',
      gstinOrCin: 'DEMO-TP-CEWB-03',
      state: 'Maharashtra',
      trustStatus: 'verified',
      projectIds: ['proj-pun-02', 'proj-nag-04'],
      memberCount: 10,
      createdAt: '2026-01-10T08:00:00.000Z',
      isSyntheticDemo: true,
    },
  ];

  // 4 Construction Projects
  const projects: ProjectRecord[] = [
    {
      id: 'proj-mum-01',
      name: 'Mumbai Elevated Metro Corridor Package-4 (Demo)',
      code: 'MUM-M4-2026',
      location: 'Mumbai, Maharashtra',
      ownerOrgId: 'org-owner-01',
      contractorOrgIds: ['org-pc-01', 'org-sub-01', 'org-sub-02', 'org-tp-01', 'org-tp-02'],
      status: 'active',
      workerCount: 42,
      createdAt: '2026-01-20T08:00:00.000Z',
      isSyntheticDemo: true,
    },
    {
      id: 'proj-pun-02',
      name: 'Pune Outer Ring Tunnel & Viaduct Segment (Demo)',
      code: 'PUN-OR2-2026',
      location: 'Pune, Maharashtra',
      ownerOrgId: 'org-owner-01',
      contractorOrgIds: ['org-pc-01', 'org-pc-02', 'org-sub-02', 'org-tp-01', 'org-tp-03'],
      status: 'active',
      workerCount: 34,
      createdAt: '2026-02-01T08:00:00.000Z',
      isSyntheticDemo: true,
    },
    {
      id: 'proj-sur-03',
      name: 'Surat High-Speed Multimodal Transit Hub (Demo)',
      code: 'SUR-MMH-2026',
      location: 'Surat, Gujarat',
      ownerOrgId: 'org-owner-01',
      contractorOrgIds: ['org-pc-03', 'org-sub-04', 'org-tp-01', 'org-tp-02'],
      status: 'active',
      workerCount: 28,
      createdAt: '2026-02-14T08:00:00.000Z',
      isSyntheticDemo: true,
    },
    {
      id: 'proj-nag-04',
      name: 'Nagpur Logistics & Rail Overbridge Terminal (Demo)',
      code: 'NAG-LRT-2026',
      location: 'Nagpur, Maharashtra',
      ownerOrgId: 'org-owner-01',
      contractorOrgIds: ['org-pc-02', 'org-sub-03', 'org-tp-01', 'org-tp-03'],
      status: 'active',
      workerCount: 24,
      createdAt: '2026-02-22T08:00:00.000Z',
      isSyntheticDemo: true,
    },
  ];

  // 3 Trusted Issuers with real Ed25519 keys & authorized categories
  const tp1Key = generateIssuerKeyPair('org-tp-01', 'key-2026-01');
  const tp2Key = generateIssuerKeyPair('org-tp-02', 'key-2026-01');
  const tp3Key = generateIssuerKeyPair('org-tp-03', 'key-2026-01');

  const issuers: TrustedIssuerRecord[] = [
    {
      id: 'iss-01',
      orgId: 'org-tp-01',
      orgName: 'National Construction Safety Academy - West (Demo)',
      accreditationRef: 'NSDC-DEMO-SAFE-2026-01',
      authorizedCategories: ['Working at Height Safety', 'Site Induction', 'Confined Space Rescue'],
      trustStatus: 'verified',
      keys: [{ ...tp1Key, status: 'active' }],
      activeKeyId: tp1Key.keyId,
      createdAt: '2026-01-05T08:00:00.000Z',
      isSyntheticDemo: true,
    },
    {
      id: 'iss-02',
      orgId: 'org-tp-02',
      orgName: 'Western Heavy Equipment & Crane Guild (Demo)',
      accreditationRef: 'DGFASLI-DEMO-EQ-2026-02',
      authorizedCategories: ['Tower Crane Operation'],
      trustStatus: 'verified',
      keys: [{ ...tp2Key, status: 'active' }],
      activeKeyId: tp2Key.keyId,
      createdAt: '2026-01-08T08:00:00.000Z',
      isSyntheticDemo: true,
    },
    {
      id: 'iss-03',
      orgId: 'org-tp-03',
      orgName: 'Central Electrotechnical & Welding Board (Demo)',
      accreditationRef: 'CEA-DEMO-TRADE-2026-03',
      authorizedCategories: ['High-Voltage Electrical Trade', 'Structural Welding Qualification'],
      trustStatus: 'verified',
      keys: [{ ...tp3Key, status: 'active' }],
      activeKeyId: tp3Key.keyId,
      createdAt: '2026-01-10T08:00:00.000Z',
      isSyntheticDemo: true,
    },
  ];

  const issuersByOrgId = new Map(issuers.map((i) => [i.orgId, i]));

  // 100 Synthetic Workers with pairwise project DIDs
  const workers: WorkerRecord[] = [];
  const credentials: VerifiableCredentialW3C[] = [];

  for (let i = 1; i <= 100; i += 1) {
    const workerId = `WRK-DEMO-${String(i).padStart(4, '0')}`;
    const primaryProj = projects[(i - 1) % projects.length];
    const secondaryProj = projects[i % projects.length];
    const trade = TRADES[(i - 1) % TRADES.length];
    const state = STATES[(i - 1) % STATES.length];

    const projectAssociations: WorkerRecord['projectAssociations'] = [
      {
        projectId: primaryProj.id,
        projectName: primaryProj.name,
        pairwiseDid: `did:niyamsetu:pairwise:${primaryProj.code.toLowerCase()}:${workerId.toLowerCase()}`,
        contractorOrgId: primaryProj.contractorOrgIds[0],
        status: 'active',
        assignedAt: '2026-02-01T08:00:00.000Z',
      },
    ];

    if (i % 3 === 0) {
      projectAssociations.push({
        projectId: secondaryProj.id,
        projectName: secondaryProj.name,
        pairwiseDid: `did:niyamsetu:pairwise:${secondaryProj.code.toLowerCase()}:${workerId.toLowerCase()}`,
        contractorOrgId: secondaryProj.contractorOrgIds[0],
        status: 'active',
        assignedAt: '2026-03-01T08:00:00.000Z',
      });
    }

    workers.push({
      id: workerId,
      displayAlias: `Synthetic Worker #${String(i).padStart(3, '0')}`,
      primaryTrade: trade,
      homeState: state,
      identityStatus: 'active',
      projectAssociations,
      maskedGovIdLast4: `XXXX-${String(1000 + i).slice(-4)}`,
      preferredLanguage: i % 2 === 0 ? 'Hindi' : 'Marathi',
      isSyntheticDemo: true,
    });

    // Issue real Ed25519 Verifiable Credentials for first 36 workers (spanning all 6 categories)
    if (i <= 36) {
      const cat = CATEGORIES[(i - 1) % CATEGORIES.length];
      const issuer =
        cat === 'Tower Crane Operation'
          ? issuers[1]
          : cat === 'High-Voltage Electrical Trade' || cat === 'Structural Welding Qualification'
            ? issuers[2]
            : issuers[0];

      const statusIdx = statusListManager.allocateIndex();
      // Make credential #3 expired and credential #4 revoked for realistic lifecycle diversity
      const isExpiredSample = i === 3;
      const isRevokedSample = i === 4;
      const isSuspendedSample = i === 5;

      const vc = issueVerifiableCredential({
        credentialId: `VC-DEMO-${String(i).padStart(4, '0')}`,
        issuer,
        workerId,
        pairwiseDid: projectAssociations[0].pairwiseDid,
        category: cat,
        claims: {
          qualificationValid: true,
          category: cat,
          trainingLevel: i % 2 === 0 ? 'Level-3 Senior' : 'Level-2 Certified',
          expiryYear: isExpiredSample ? 2025 : 2027,
          // Sensitive fields hidden unless disclosed selectively
          assessmentScorePct: 82 + (i % 15),
          homeDistrict: state,
          trainerCode: `TR-${issuer.id.toUpperCase()}`,
        },
        issuanceDate: '2026-01-15T10:00:00.000Z',
        expirationDate: isExpiredSample ? '2025-12-31T23:59:59.000Z' : '2027-12-31T23:59:59.000Z',
        statusListIndex: statusIdx,
        statusListId: statusListManager.getSnapshot().id,
        isSyntheticDemo: true,
      });

      if (isExpiredSample) {
        vc.lifecycleStatus = 'expired';
      } else if (isRevokedSample) {
        vc.lifecycleStatus = 'revoked';
        statusListManager.setStatus(statusIdx, 1);
      } else if (isSuspendedSample) {
        vc.lifecycleStatus = 'suspended';
        statusListManager.setStatus(statusIdx, 2);
      }

      credentials.push(vc);
    }
  }

  // Seed Data Exchange Requests through the real Policy Engine
  const orgMap = new Map(organizations.map((o) => [o.id, o]));
  const projMap = new Map(projects.map((p) => [p.id, p]));
  const workerMap = new Map(workers.map((w) => [w.id, w]));

  const seedRequestsInput: Array<{
    id: string;
    requesterOrgId: string;
    requesterRole: DataRequestRecord['requesterRole'];
    workerId: string;
    projectId: string;
    requestedClaims: string[];
    dataCategory: DataRequestRecord['dataCategory'];
    purpose: string;
    lawfulBasis: DataRequestRecord['lawfulBasis'];
    requestedOperations: DataRequestRecord['requestedOperations'];
  }> = [
    {
      id: 'REQ-DEMO-001',
      requesterOrgId: 'org-pc-01',
      requesterRole: 'project_manager',
      workerId: 'WRK-DEMO-0001',
      projectId: 'proj-mum-01',
      requestedClaims: ['qualificationValid', 'category', 'trainingLevel'],
      dataCategory: 'safety_qualification',
      purpose: 'Verify height safety compliance prior to deck shift entry',
      lawfulBasis: 'employment_safety_statutory',
      requestedOperations: ['verify'],
    },
    {
      id: 'REQ-DEMO-002',
      requesterOrgId: 'org-sub-01',
      requesterRole: 'subcontractor_admin',
      workerId: 'WRK-DEMO-0001',
      projectId: 'proj-mum-01',
      requestedClaims: ['qualificationValid', 'aadhaarNumber', 'homeAddress', 'bankAccountNumber'],
      dataCategory: 'safety_qualification',
      purpose: 'Gate entry safety badge check',
      lawfulBasis: 'consent',
      requestedOperations: ['verify', 'view'],
    },
    {
      id: 'REQ-DEMO-003',
      requesterOrgId: 'org-sub-05',
      requesterRole: 'subcontractor_admin',
      workerId: 'WRK-DEMO-0002',
      projectId: 'proj-pun-02',
      requestedClaims: ['inductionCompleted', 'siteCode'],
      dataCategory: 'site_induction',
      purpose: 'Unverified contractor attempting site induction pull',
      lawfulBasis: 'consent',
      requestedOperations: ['view'],
    },
    {
      id: 'REQ-DEMO-004',
      requesterOrgId: 'org-pc-02',
      requesterRole: 'project_manager',
      workerId: 'WRK-DEMO-0002',
      projectId: 'proj-pun-02',
      requestedClaims: ['qualificationValid', 'category'],
      dataCategory: 'safety_qualification',
      purpose: 'Bulk export worker personnel records',
      lawfulBasis: 'employment_safety_statutory',
      requestedOperations: ['export'],
    },
  ];

  const dataRequests: DataRequestRecord[] = seedRequestsInput.map((item) => {
    const org = orgMap.get(item.requesterOrgId);
    const proj = projMap.get(item.projectId);
    const worker = workerMap.get(item.workerId);
    const expiresAt = '2027-06-30T23:59:59.000Z';
    const evalRes = evaluateDataExchangePolicy({
      requesterOrg: org,
      requesterRole: item.requesterRole,
      project: proj,
      worker,
      requestedClaims: item.requestedClaims,
      dataCategory: item.dataCategory,
      purpose: item.purpose,
      lawfulBasis: item.lawfulBasis,
      requestedOperations: item.requestedOperations,
      expiresAt,
      retentionDays: 90,
    });
    return {
      id: item.id,
      requesterOrgId: item.requesterOrgId,
      requesterOrgName: org?.name ?? 'Unknown Organization',
      requesterRole: item.requesterRole,
      recipientOrgId: 'org-owner-01',
      workerId: item.workerId,
      projectId: item.projectId,
      requestedClaims: item.requestedClaims,
      approvedClaims: evalRes.approvedClaims,
      blockedClaims: evalRes.blockedClaims,
      dataCategory: item.dataCategory,
      purpose: item.purpose,
      lawfulBasis: item.lawfulBasis,
      requestedOperations: item.requestedOperations,
      expiresAt,
      retentionDays: 90,
      decision: evalRes.decision,
      policyTrace: evalRes.policyTrace,
      createdAt: new Date().toISOString(),
      isSyntheticDemo: true,
    };
  });

  // Retention Policies & Deletion Tasks (Module 9)
  const retentionPolicies: RetentionPolicyRecord[] = [
    {
      id: 'RET-01',
      dataCategory: 'Site Induction & Gate Access Logs',
      purpose: 'Daily safety gate verification',
      retentionDays: 90,
      legalBasis: 'DPDP Section 8(7) + Site Safety Audit',
      postProjectRule: 'Revoke authorization immediately on exit; restrict processing; erase after 90 days unless hold active.',
      deletionQueueCount: 14,
      legalHoldCount: 2,
    },
    {
      id: 'RET-02',
      dataCategory: 'Safety & Crane Qualification Proofs',
      purpose: 'Statutory safety compliance (BOCW Act)',
      retentionDays: 1095,
      legalBasis: 'Statutory Safety Obligation (3 Years)',
      postProjectRule: 'Preserve worker wallet credential globally; retain verification receipt under statutory schedule.',
      deletionQueueCount: 3,
      legalHoldCount: 1,
    },
    {
      id: 'RET-03',
      dataCategory: 'Security & Audit Evidence Logs',
      purpose: 'CERT-In 180-Day Log Retention & Accountability',
      retentionDays: 180,
      legalBasis: 'CERT-In Directions (28 April 2022)',
      postProjectRule: 'Append-only vault retention for 180 days minimum; legal hold overrides automatic purge.',
      deletionQueueCount: 0,
      legalHoldCount: 4,
    },
  ];

  const deletionTasks: DeletionTaskRecord[] = [
    {
      id: 'DEL-001',
      workerId: 'WRK-DEMO-0011',
      projectId: 'proj-mum-01',
      dataCategory: 'Site Induction & Gate Access Logs',
      actionType: 'revoked_authorization',
      eligibleAt: '2026-07-01T00:00:00.000Z',
      legalHold: false,
      assignedToRole: 'privacy_officer',
      status: 'pending_review',
      evidenceNote: 'Project exit revoked Project A authorization while preserving credential wallet and Project B access.',
      createdAt: '2026-03-18T10:00:00.000Z',
    },
    {
      id: 'DEL-002',
      workerId: 'WRK-DEMO-0019',
      projectId: 'proj-pun-02',
      dataCategory: 'Safety & Crane Qualification Proofs',
      actionType: 'retained_statutory',
      eligibleAt: '2029-02-01T00:00:00.000Z',
      legalHold: true,
      legalHoldReason: 'Statutory BOCW safety inspection incident inquiry hold',
      assignedToRole: 'privacy_officer',
      status: 'held',
      evidenceNote: 'Processing restricted; deletion blocked by active statutory legal hold.',
      createdAt: '2026-03-10T14:20:00.000Z',
    },
    {
      id: 'DEL-003',
      workerId: 'WRK-DEMO-0025',
      projectId: 'proj-sur-03',
      dataCategory: 'Site Induction & Gate Access Logs',
      actionType: 'scheduled_erasure',
      eligibleAt: '2026-04-01T00:00:00.000Z',
      legalHold: false,
      assignedToRole: 'privacy_officer',
      status: 'approved_for_erasure',
      evidenceNote: 'Retention period elapsed; scheduled for logical anonymization and erasure log recording.',
      createdAt: '2026-03-01T09:00:00.000Z',
    },
  ];

  // Grievances & Correction Requests (Module 12)
  const grievances: GrievanceRecord[] = [
    {
      id: 'GRV-DEMO-001',
      workerId: 'WRK-DEMO-0001',
      orgId: 'org-tp-01',
      type: 'correction_request',
      subjectField: 'trainingLevel',
      currentValue: 'Level-2 Certified',
      requestedValue: 'Level-3 Senior',
      summary: 'Completed advanced scaffolding assessment on 12 Mar 2026; requesting credential replacement.',
      status: 'human_review',
      createdAt: '2026-03-20T11:30:00.000Z',
      updatedAt: '2026-03-21T09:15:00.000Z',
    },
    {
      id: 'GRV-DEMO-002',
      workerId: 'WRK-DEMO-0008',
      orgId: 'org-sub-01',
      type: 'unauthorized_access_grievance',
      subjectField: 'homeAddress',
      currentValue: 'Requested by site clerk',
      requestedValue: 'Restrict non-essential PII',
      summary: 'Subcontractor clerk requested residential address during safety induction.',
      status: 'resolved',
      resolutionNote: 'Gateway policy blocked excessive PII request; Privacy Officer confirmed zero disclosure.',
      createdAt: '2026-03-14T15:00:00.000Z',
      updatedAt: '2026-03-15T16:40:00.000Z',
    },
  ];

  // Behavioural Observations for ML Isolation Forest & LOF (Module 11)
  const observations: BehavioralObservation[] = [
    { id: 'obs-1', orgId: 'org-pc-01', orgName: 'Vindhya Heavy Civil & Viaducts Ltd (Demo)', actorRole: 'credential_verifier', requestsPerHour: 24, recordsAccessedPerReq: 2, sensitivePiiRatio: 0.05, offHoursRatio: 0.08, denialRate: 0.02, crossProjectProbeCount: 0, timestamp: '2026-03-28T10:00:00.000Z' },
    { id: 'obs-2', orgId: 'org-pc-02', orgName: 'Deccan Rail & Tunneling Consortium (Demo)', actorRole: 'project_manager', requestsPerHour: 18, recordsAccessedPerReq: 3, sensitivePiiRatio: 0.08, offHoursRatio: 0.05, denialRate: 0.04, crossProjectProbeCount: 0, timestamp: '2026-03-28T11:00:00.000Z' },
    { id: 'obs-3', orgId: 'org-pc-03', orgName: 'Tapi Multimodal Engineering Corp (Demo)', actorRole: 'credential_verifier', requestsPerHour: 21, recordsAccessedPerReq: 2, sensitivePiiRatio: 0.04, offHoursRatio: 0.1, denialRate: 0.03, crossProjectProbeCount: 0, timestamp: '2026-03-28T12:00:00.000Z' },
    { id: 'obs-4', orgId: 'org-sub-01', orgName: 'Sahyadri Scaffolding & Rigging Works (Demo)', actorRole: 'subcontractor_admin', requestsPerHour: 14, recordsAccessedPerReq: 1, sensitivePiiRatio: 0.1, offHoursRatio: 0.06, denialRate: 0.05, crossProjectProbeCount: 0, timestamp: '2026-03-28T13:00:00.000Z' },
    { id: 'obs-5', orgId: 'org-sub-02', orgName: 'Konkan High-Voltage Systems (Demo)', actorRole: 'subcontractor_admin', requestsPerHour: 16, recordsAccessedPerReq: 2, sensitivePiiRatio: 0.06, offHoursRatio: 0.07, denialRate: 0.03, crossProjectProbeCount: 0, timestamp: '2026-03-28T14:00:00.000Z' },
    { id: 'obs-6', orgId: 'org-sub-03', orgName: 'Vidarbha Structural Fabrication (Demo)', actorRole: 'subcontractor_admin', requestsPerHour: 12, recordsAccessedPerReq: 2, sensitivePiiRatio: 0.07, offHoursRatio: 0.04, denialRate: 0.02, crossProjectProbeCount: 0, timestamp: '2026-03-28T15:00:00.000Z' },
    { id: 'obs-7', orgId: 'org-sub-04', orgName: 'Navsari Crane & Hoist Services (Demo)', actorRole: 'subcontractor_admin', requestsPerHour: 19, recordsAccessedPerReq: 2, sensitivePiiRatio: 0.05, offHoursRatio: 0.09, denialRate: 0.04, crossProjectProbeCount: 0, timestamp: '2026-03-28T16:00:00.000Z' },
    { id: 'obs-8', orgId: 'org-tp-01', orgName: 'National Construction Safety Academy - West (Demo)', actorRole: 'training_provider', requestsPerHour: 11, recordsAccessedPerReq: 1, sensitivePiiRatio: 0.02, offHoursRatio: 0.03, denialRate: 0.01, crossProjectProbeCount: 0, timestamp: '2026-03-28T17:00:00.000Z' },
    // Anomalous patterns for real ML detection
    { id: 'obs-9', orgId: 'org-sub-05', orgName: 'Unverified Labour Syndicate Partner (Demo)', actorRole: 'subcontractor_admin', requestsPerHour: 142, recordsAccessedPerReq: 28, sensitivePiiRatio: 0.72, offHoursRatio: 0.85, denialRate: 0.68, crossProjectProbeCount: 7, timestamp: '2026-03-29T02:14:00.000Z' },
    { id: 'obs-10', orgId: 'org-sub-02', orgName: 'Konkan High-Voltage Systems (Demo)', actorRole: 'project_manager', requestsPerHour: 96, recordsAccessedPerReq: 18, sensitivePiiRatio: 0.51, offHoursRatio: 0.42, denialRate: 0.44, crossProjectProbeCount: 4, timestamp: '2026-03-29T03:05:00.000Z' },
  ];

  const anomalySignals = analyzeBehavioralSecurity(observations);

  // Populate Evidence Vault with real cryptographic audit trail + signed checkpoint
  evidenceVault.append({
    eventType: 'ISSUER_KEY_REGISTERED',
    actorId: 'admin-demo-01',
    actorRole: 'platform_super_admin',
    orgId: 'org-tp-01',
    summary: `Registered Ed25519 key ${tp1Key.keyId} for ${issuers[0].orgName}`,
    payload: { keyId: tp1Key.keyId, authorizedCategories: issuers[0].authorizedCategories },
  });
  evidenceVault.append({
    eventType: 'CREDENTIAL_BATCH_ISSUED',
    actorId: 'tp-operator-01',
    actorRole: 'training_provider',
    orgId: 'org-tp-01',
    summary: `Issued ${credentials.length} W3C Verifiable Credentials across 6 categories`,
    payload: { count: credentials.length, statusListVersion: statusListManager.getSnapshot().version },
  });
  evidenceVault.append({
    eventType: 'CREDENTIAL_REVOKED',
    actorId: 'tp-operator-01',
    actorRole: 'training_provider',
    orgId: 'org-tp-01',
    summary: 'Revoked credential VC-DEMO-0004 via Bitstring Status List index #3',
    payload: { credentialId: 'VC-DEMO-0004', statusListIndex: 3 },
  });
  for (const dr of dataRequests) {
    evidenceVault.append({
      eventType: `DATA_EXCHANGE_${dr.decision}`,
      actorId: 'gateway-policy-engine',
      actorRole: dr.requesterRole,
      orgId: dr.requesterOrgId,
      summary: `${dr.id}: ${dr.decision} (${dr.approvedClaims.length} approved, ${dr.blockedClaims.length} blocked)`,
      payload: { requestId: dr.id, decision: dr.decision, blockedClaims: dr.blockedClaims },
    });
  }
  evidenceVault.append({
    eventType: 'ML_ANOMALY_SIGNAL_LOGGED',
    actorId: 'ml-security-engine',
    actorRole: 'security_officer',
    orgId: 'org-sub-05',
    summary: `Logged ${anomalySignals.length} ML behavioural anomaly signals for human review`,
    payload: anomalySignals.map((s) => ({ id: s.id, score: s.anomalyScore })),
  });
  evidenceVault.createSignedCheckpoint();

  // Keep reference to issuersByOrgId unused-clean
  void issuersByOrgId;

  return {
    organizations,
    projects,
    issuers,
    workers,
    credentials,
    dataRequests,
    retentionPolicies,
    deletionTasks,
    grievances,
    anomalySignals,
    observations,
    statusListManager,
    evidenceVault,
  };
}
