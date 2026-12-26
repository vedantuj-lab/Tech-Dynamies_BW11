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

export const demoApi = {
  getOverview: () => apiRequest<DemoOverviewResponse>('/api/demo/overview'),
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
