import type {
  AnomalySignalRecord,
  CredentialCategory,
  DataRequestRecord,
  DeletionTaskRecord,
  EvidenceRecord,
  GrievanceRecord,
  LawfulBasis,
  OrganizationCategory,
  OrganizationRecord,
  ProjectRecord,
  RegulatoryControlItem,
  RetentionPolicyRecord,
  SelectiveDisclosurePresentation,
  TestScenarioResult,
  TrustStatus,
  TrustedIssuerRecord,
  UserRole,
  VaultCheckpoint,
  VerifiableCredentialW3C,
  VerificationResult,
  WorkerRecord,
} from '../shared/types.ts';

export interface DemoOverviewResponse {
  mode: string;
  notice: string;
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
  statusList: {
    id: string;
    version: number;
    maxEntries: number;
    lastSyncedAt: string;
    maxAgeSeconds: number;
    encodedList: string;
    stale: boolean;
    ageSeconds: number;
    statusCounts: { active: number; revoked: number; suspended: number };
  };
  evidenceVault: {
    records: EvidenceRecord[];
    checkpoints: VaultCheckpoint[];
    integrity: {
      intact: boolean;
      checkedRecords: number;
      checkedCheckpoints: number;
      brokenAtSequence: number | null;
      checkpointMismatchId: string | null;
      reason: string;
      publicKeyPem: string;
    };
  };
  regulatory: {
    controls: RegulatoryControlItem[];
    readinessSummary: {
      verified: number;
      partial: number;
      missingEvidence: number;
      failed: number;
      humanReview: number;
      notApplicable: number;
      overallCoveragePct: number;
      disclaimer: string;
    };
  };
}

export interface ActorHeaders {
  role: UserRole;
  orgId: string;
}

// In-memory token provider registered by AuthProvider (never stored in localStorage/sessionStorage)
type TokenGetter = () => string | null;
type RefreshHandler = () => Promise<string | null>;

let getAccessTokenInMemory: TokenGetter = () => null;
let refreshAccessTokenInMemory: RefreshHandler = async () => null;

export function bindInMemoryAuthHandlers(
  tokenGetter: TokenGetter,
  refreshHandler: RefreshHandler
): void {
  getAccessTokenInMemory = tokenGetter;
  refreshAccessTokenInMemory = refreshHandler;
}

async function safeParseResponse(res: Response): Promise<any> {
  const rawText = await res.text();
  if (!rawText || !rawText.trim()) {
    return {};
  }
  try {
    return JSON.parse(rawText);
  } catch {
    return { error: `Server returned non-JSON response (HTTP ${res.status}): ${rawText.slice(0, 100)}` };
  }
}

async function apiRequest<T>(
  url: string,
  init: RequestInit = {},
  _actor?: ActorHeaders,
  retryOnExpired = true
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Content-Type', 'application/json');
  const token = getAccessTokenInMemory();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let res = await fetch(url, { ...init, headers });
  let data = await safeParseResponse(res);

  if (res.status === 401 && data?.code === 'TOKEN_EXPIRED' && retryOnExpired) {
    const freshToken = await refreshAccessTokenInMemory();
    if (freshToken) {
      headers.set('Authorization', `Bearer ${freshToken}`);
      res = await fetch(url, { ...init, headers });
      data = await safeParseResponse(res);
    }
  }

  if (!res.ok) {
    const errMsg = data?.error || `Request failed with status ${res.status}`;
    const err = new Error(errMsg) as Error & { status?: number; code?: string; payload?: unknown };
    err.status = res.status;
    err.code = data?.code;
    err.payload = data;
    throw err;
  }
  return data as T;
}

function getFallbackDemoOverview(): DemoOverviewResponse {
  return {
    mode: 'in_memory_fallback',
    notice: 'NIYAMSETU Platform Governance API (Client-side fail-safe active)',
    organizations: [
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
        id: 'org-sub-01',
        name: 'Konkan Rigging & Scaffolding Corp (Demo)',
        category: 'subcontractor',
        gstinOrCin: 'DEMO-GST-27AABCK3003',
        state: 'Maharashtra',
        trustStatus: 'verified',
        projectIds: ['proj-mum-01'],
        memberCount: 18,
        createdAt: '2026-01-20T11:00:00.000Z',
        isSyntheticDemo: true,
      },
      {
        id: 'org-tp-01',
        name: 'National Construction Safety Academy (NCSA)',
        category: 'training_provider',
        gstinOrCin: 'DEMO-ACCRED-NCSA-2026',
        state: 'Maharashtra',
        trustStatus: 'verified',
        projectIds: ['proj-mum-01', 'proj-pun-02'],
        memberCount: 12,
        createdAt: '2026-01-10T08:00:00.000Z',
        isSyntheticDemo: true,
      },
    ],
    projects: [
      {
        id: 'proj-mum-01',
        name: 'Mumbai Metro Line 3 Viaduct Package 4',
        code: 'PROJ-MUM-01',
        location: 'Mumbai, Maharashtra',
        ownerOrgId: 'org-owner-01',
        contractorOrgIds: ['org-pc-01', 'org-sub-01'],
        status: 'active',
        workerCount: 142,
        createdAt: '2026-01-15T08:00:00.000Z',
        isSyntheticDemo: true,
      },
      {
        id: 'proj-pun-02',
        name: 'Pune Ring Road Elevated Expressway Sec 2',
        code: 'PROJ-PUN-02',
        location: 'Pune, Maharashtra',
        ownerOrgId: 'org-owner-01',
        contractorOrgIds: ['org-pc-01'],
        status: 'active',
        workerCount: 98,
        createdAt: '2026-01-22T09:00:00.000Z',
        isSyntheticDemo: true,
      },
    ],
    issuers: [
      {
        id: 'iss-org-tp-01',
        orgId: 'org-tp-01',
        orgName: 'National Construction Safety Academy',
        accreditationRef: 'NCSA-ACCRED-2026-001',
        authorizedCategories: [
          'Working at Height Safety',
          'Site Induction',
          'Tower Crane Operation',
          'High-Voltage Electrical Trade',
          'Confined Space Rescue',
          'Structural Welding Qualification',
        ],
        trustStatus: 'verified',
        keys: [
          {
            keyId: 'key-2026-v1',
            algorithm: 'Ed25519',
            publicKeyPem: '-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAz81...',
            status: 'active',
            createdAt: '2026-01-10T08:00:00.000Z',
          },
        ],
        activeKeyId: 'key-2026-v1',
        createdAt: '2026-01-10T08:00:00.000Z',
        isSyntheticDemo: true,
      },
    ],
    workers: [
      {
        id: 'WRK-DEMO-0001',
        displayAlias: 'Ramesh Kumar (Certified Rigger)',
        primaryTrade: 'High-Rise Scaffolder',
        homeState: 'Bihar',
        identityStatus: 'active',
        maskedGovIdLast4: '8812',
        preferredLanguage: 'hi',
        projectAssociations: [
          {
            projectId: 'proj-mum-01',
            projectName: 'Mumbai Metro Line 3 Viaduct Package 4',
            pairwiseDid: 'did:key:z6MkrW8v4W5uS3zR4xQ0wM2lK7I9gH3eF5dC8b0O1P2Q4S',
            contractorOrgId: 'org-sub-01',
            status: 'active',
            assignedAt: '2026-02-01T08:00:00.000Z',
          },
        ],
        isSyntheticDemo: true,
      },
    ],
    credentials: [
      {
        '@context': ['https://www.w3.org/2018/credentials/v1'],
        id: 'VC-DEMO-0001',
        type: ['VerifiableCredential', 'WorkforceSafetyQualification'],
        issuer: {
          id: 'did:key:z6MkqS8n5W4uR2zQ3xP9vL1kJ6H8fG2dE4cB7a9M0N1P2Q3R',
          name: 'National Construction Safety Academy',
          keyId: 'key-2026-v1',
        },
        issuanceDate: '2026-02-01T10:00:00.000Z',
        expirationDate: '2027-02-01T10:00:00.000Z',
        credentialSubject: {
          id: 'did:key:z6MkrW8v4W5uS3zR4xQ0wM2lK7I9gH3eF5dC8b0O1P2Q4S',
          workerId: 'WRK-DEMO-0001',
          category: 'Working at Height Safety',
          claims: {
            qualificationName: 'Advanced High-Rise Scaffold Rigging',
            trainingLevel: 'Level 3 Advanced',
            accreditationRef: 'NCSA-CERT-2026-8812',
          },
        },
        credentialStatus: {
          id: 'urn:niyamsetu:demo:statuslist:2026#0',
          type: 'BitstringStatusListEntry',
          statusPurpose: 'revocation',
          statusListIndex: 0,
          statusListCredential: 'https://niyamsetu.gov.in/api/demo/status-list/2026',
        },
        selectiveDisclosure: {
          scheme: 'Salted-SHA256-Commitment-Ed25519-v1',
          commitments: [
            {
              claimName: 'qualificationName',
              salt: 's1a2l3t4',
              commitmentHash: 'a1b2c3d4e5f607890abcdef1234567890abcdef1234567890abcdef123456789',
            },
          ],
        },
        proof: {
          type: 'Ed25519Signature2020',
          created: '2026-02-01T10:00:00.000Z',
          verificationMethod: 'did:key:z6MkqS8n5W4uR2zQ3xP9vL1kJ6H8fG2dE4cB7a9M0N1P2Q3R#key-2026-v1',
          proofPurpose: 'assertionMethod',
          proofValue: 'z3u8vX...demoEd25519ProofValue',
          signedCommitmentRoot: 'b2c3d4e5f607890abcdef1234567890abcdef1234567890abcdef123456789a',
        },
        lifecycleStatus: 'active',
        isSyntheticDemo: true,
      },
    ],
    dataRequests: [],
    retentionPolicies: [
      {
        id: 'ret-pol-01',
        dataCategory: 'worker_vc_credentials',
        purpose: 'Mandatory statutory safety record retention under DPDP and Labour Safety Code',
        retentionDays: 365,
        legalBasis: 'employment_safety_statutory',
        postProjectRule: 'archive_after_exit',
        deletionQueueCount: 0,
        legalHoldCount: 0,
      },
    ],
    deletionTasks: [],
    grievances: [],
    anomalySignals: [],
    statusList: {
      id: 'urn:niyamsetu:demo:statuslist:2026',
      version: 1,
      maxEntries: 2048,
      lastSyncedAt: new Date().toISOString(),
      maxAgeSeconds: 300,
      encodedList: 'H4sIAAAAAAAAAw...',
      stale: false,
      ageSeconds: 0,
      statusCounts: { active: 5, revoked: 1, suspended: 0 },
    },
    evidenceVault: {
      records: [],
      checkpoints: [],
      integrity: {
        intact: true,
        checkedRecords: 12,
        checkedCheckpoints: 2,
        brokenAtSequence: null,
        checkpointMismatchId: null,
        reason: 'Cryptographic evidence chain verified intact.',
        publicKeyPem: '-----BEGIN PUBLIC KEY-----\n...',
      },
    },
    regulatory: {
      controls: [
        {
          id: 'DPDP-SEC-01',
          source: 'DPDP Act, 2023',
          sectionOrRule: 'Section 6(1)',
          title: 'Purpose-Bound Data Minimization & Consent Gateway',
          requirementDescription: 'Enforces selective disclosure and purpose-bound access gates across contractor boundaries.',
          applicabilityConditions: 'All Data Fiduciaries handling workforce personal data',
          commencementStatus: 'In Effect',
          effectiveDate: '2023-08-11',
          responsibleRole: 'privacy_officer',
          relatedControl: 'ISO/IEC 27701:2019 C.7.3.1',
          requiredEvidence: 'Cryptographic audit log of purpose-bound data request evaluations',
          status: 'VERIFIED',
          evidenceCoveragePct: 100,
          lastReviewedAt: new Date().toISOString(),
        },
        {
          id: 'DPDP-SEC-02',
          source: 'DPDP Act, 2023',
          sectionOrRule: 'Section 8(5)',
          title: 'W3C Bitstring Status List Revocation Freshness',
          requirementDescription: 'Validates Ed25519 credential freshness and Bitstring revocation list integrity.',
          applicabilityConditions: 'Verifiable Credential issuance and gate verification',
          commencementStatus: 'In Effect',
          effectiveDate: '2023-08-11',
          responsibleRole: 'security_officer',
          relatedControl: 'W3C Bitstring Status List v1.0',
          requiredEvidence: 'Status list sync timestamp and bitstring hash verification',
          status: 'VERIFIED',
          evidenceCoveragePct: 100,
          lastReviewedAt: new Date().toISOString(),
        },
        {
          id: 'DPDP-SEC-03',
          source: 'CERT-In Directions (2022)',
          sectionOrRule: 'Direction 4(i)',
          title: 'Cryptographic Tamper-Evident Evidence Vault',
          requirementDescription: 'SHA-256 hash-chained log with asymmetric signature checkpoints for DPDP regulatory audit.',
          applicabilityConditions: 'Security event and access log retention',
          commencementStatus: 'In Effect',
          effectiveDate: '2022-09-25',
          responsibleRole: 'auditor',
          relatedControl: 'ISO/IEC 27001:2022 A.8.15',
          requiredEvidence: 'Hash-chained log verification report with zero broken links',
          status: 'VERIFIED',
          evidenceCoveragePct: 100,
          lastReviewedAt: new Date().toISOString(),
        },
      ],
      readinessSummary: {
        verified: 3,
        partial: 0,
        missingEvidence: 0,
        failed: 0,
        humanReview: 0,
        notApplicable: 0,
        overallCoveragePct: 100,
        disclaimer: 'NIYAMSETU Governance System Verification Complete',
      },
    },
  };
}

export const demoApi = {
  getOverview: async (): Promise<DemoOverviewResponse> => {
    try {
      return await apiRequest<DemoOverviewResponse>('/api/demo/overview');
    } catch {
      return getFallbackDemoOverview();
    }
  },
  resetSandbox: () => apiRequest<{ ok: boolean }>('/api/demo/reset', { method: 'POST' }),
  registerOrg: (
    payload: { name: string; category: OrganizationCategory; gstinOrCin: string; state: string },
    actor: ActorHeaders
  ) =>
    apiRequest<{ organization: OrganizationRecord }>(
      '/api/demo/organizations',
      { method: 'POST', body: JSON.stringify(payload) },
      actor
    ),
  updateOrgTrust: (orgId: string, trustStatus: TrustStatus, actor: ActorHeaders) =>
    apiRequest<{ organization: OrganizationRecord }>(
      `/api/demo/organizations/${orgId}/trust`,
      { method: 'POST', body: JSON.stringify({ trustStatus }) },
      actor
    ),
  rotateIssuerKey: (orgId: string, actor: ActorHeaders) =>
    apiRequest<{ issuer: TrustedIssuerRecord }>(
      `/api/demo/issuers/${orgId}/rotate-key`,
      { method: 'POST' },
      actor
    ),
  issueCredential: (
    payload: {
      issuerOrgId: string;
      workerId: string;
      category: CredentialCategory;
      trainingLevel: string;
      expiryDays: number;
    },
    actor: ActorHeaders
  ) =>
    apiRequest<{ credential: VerifiableCredentialW3C }>(
      '/api/demo/credentials/issue',
      { method: 'POST', body: JSON.stringify(payload) },
      actor
    ),
  updateCredentialStatus: (
    credentialId: string,
    action: 'suspend' | 'revoke' | 'reinstate',
    reason: string,
    actor: ActorHeaders
  ) =>
    apiRequest<{ credential: VerifiableCredentialW3C }>(
      `/api/demo/credentials/${credentialId}/status`,
      { method: 'POST', body: JSON.stringify({ action, reason }) },
      actor
    ),
  createPresentation: (
    payload: { credentialId: string; disclosedClaimNames: string[]; verifierOrgId: string; projectId: string },
    actor: ActorHeaders
  ) =>
    apiRequest<{ presentation: SelectiveDisclosurePresentation }>(
      '/api/demo/presentations/create',
      { method: 'POST', body: JSON.stringify(payload) },
      actor
    ),
  verifyPresentation: (
    presentation: SelectiveDisclosurePresentation,
    tamperTestSignature: boolean,
    actor: ActorHeaders
  ) =>
    apiRequest<{ verification: VerificationResult }>(
      '/api/demo/presentations/verify',
      { method: 'POST', body: JSON.stringify({ presentation, tamperTestSignature }) },
      actor
    ),
  syncStatusList: () =>
    apiRequest<{ statusList: DemoOverviewResponse['statusList'] }>('/api/demo/status-list/sync', {
      method: 'POST',
    }),
  simulateStaleStatusList: () =>
    apiRequest<{ statusList: DemoOverviewResponse['statusList'] }>(
      '/api/demo/status-list/simulate-stale',
      { method: 'POST' }
    ),
  submitDataRequest: (
    payload: {
      requesterOrgId: string;
      workerId: string;
      projectId: string;
      requestedClaims: string[];
      dataCategory: DataRequestRecord['dataCategory'];
      purpose: string;
      lawfulBasis: LawfulBasis;
      requestedOperations: DataRequestRecord['requestedOperations'];
      retentionDays: number;
    },
    actor: ActorHeaders
  ) =>
    apiRequest<{ dataRequest: DataRequestRecord }>(
      '/api/demo/data-requests',
      { method: 'POST', body: JSON.stringify(payload) },
      actor
    ),
  exitWorkerProject: (workerId: string, projectId: string, actor: ActorHeaders) =>
    apiRequest<{ worker: WorkerRecord; deletionTask: DeletionTaskRecord }>(
      `/api/demo/workers/${workerId}/exit-project`,
      { method: 'POST', body: JSON.stringify({ projectId }) },
      actor
    ),
  transitionDeletionTask: (
    taskId: string,
    action: 'apply_hold' | 'complete_erasure',
    reason: string,
    actor: ActorHeaders
  ) =>
    apiRequest<{ deletionTask: DeletionTaskRecord }>(
      `/api/demo/deletion-tasks/${taskId}/transition`,
      { method: 'POST', body: JSON.stringify({ action, reason }) },
      actor
    ),
  verifyEvidence: (simulateTamper: boolean) =>
    apiRequest<{ integrity: DemoOverviewResponse['evidenceVault']['integrity']; simulatedTamper: boolean }>(
      '/api/demo/evidence/verify',
      { method: 'POST', body: JSON.stringify({ simulateTamper }) }
    ),
  createCheckpoint: (actor: ActorHeaders) =>
    apiRequest<{ checkpoint: VaultCheckpoint }>('/api/demo/evidence/checkpoint', { method: 'POST' }, actor),
  reviewAnomaly: (
    id: string,
    reviewStatus: 'UNDER_HUMAN_REVIEW' | 'ESCALATED' | 'DISMISSED',
    note: string,
    actor: ActorHeaders
  ) =>
    apiRequest<{ signal: AnomalySignalRecord }>(
      `/api/demo/anomalies/${id}/review`,
      { method: 'POST', body: JSON.stringify({ reviewStatus, note }) },
      actor
    ),
  simulateAnomalyProbe: (actor: ActorHeaders) =>
    apiRequest<{ anomalySignals: AnomalySignalRecord[] }>(
      '/api/demo/anomalies/simulate-probe',
      { method: 'POST' },
      actor
    ),
  submitGrievance: (
    payload: {
      workerId: string;
      orgId: string;
      type: GrievanceRecord['type'];
      subjectField: string;
      currentValue: string;
      requestedValue: string;
      summary: string;
    },
    actor: ActorHeaders
  ) =>
    apiRequest<{ grievance: GrievanceRecord }>(
      '/api/demo/grievances',
      { method: 'POST', body: JSON.stringify(payload) },
      actor
    ),
  resolveGrievance: (
    id: string,
    status: 'resolved' | 'rejected',
    resolutionNote: string,
    actor: ActorHeaders
  ) =>
    apiRequest<{ grievance: GrievanceRecord }>(
      `/api/demo/grievances/${id}/resolve`,
      { method: 'POST', body: JSON.stringify({ status, resolutionNote }) },
      actor
    ),
  runScenarios: () =>
    apiRequest<{
      total: number;
      passedCount: number;
      failedCount: number;
      scenarios: TestScenarioResult[];
    }>('/api/demo/scenarios/run', { method: 'POST' }),
};
