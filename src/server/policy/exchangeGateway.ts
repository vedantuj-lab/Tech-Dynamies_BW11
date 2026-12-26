import type {
  DataRequestRecord,
  LawfulBasis,
  OrganizationRecord,
  PolicyDecision,
  ProjectRecord,
  UserRole,
  WorkerRecord,
} from '../../shared/types.ts';

export type PermissionAction =
  | 'org:manage'
  | 'org:verify'
  | 'project:manage'
  | 'issuer:register'
  | 'issuer:issue_credential'
  | 'credential:verify'
  | 'data_request:create'
  | 'data_request:bulk_export'
  | 'worker:view_own'
  | 'worker:submit_grievance'
  | 'retention:manage'
  | 'evidence:read'
  | 'evidence:verify'
  | 'security:investigate'
  | 'regulatory:assess';

const ROLE_PERMISSIONS: Record<UserRole, PermissionAction[]> = {
  platform_super_admin: [
    'org:manage', 'org:verify', 'project:manage', 'issuer:register', 'credential:verify',
    'data_request:create', 'retention:manage', 'evidence:read', 'evidence:verify',
    'security:investigate', 'regulatory:assess',
  ],
  infrastructure_owner: [
    'org:manage', 'project:manage', 'credential:verify', 'data_request:create',
    'evidence:read', 'evidence:verify', 'regulatory:assess',
  ],
  principal_contractor_admin: [
    'org:manage', 'project:manage', 'credential:verify', 'data_request:create',
    'retention:manage', 'evidence:read',
  ],
  subcontractor_admin: [
    'credential:verify', 'data_request:create', 'evidence:read',
  ],
  training_provider: [
    'issuer:issue_credential', 'credential:verify', 'evidence:read',
  ],
  credential_verifier: [
    'credential:verify', 'data_request:create',
  ],
  project_manager: [
    'project:manage', 'credential:verify', 'data_request:create',
  ],
  security_officer: [
    'security:investigate', 'evidence:read', 'evidence:verify', 'regulatory:assess',
  ],
  privacy_officer: [
    'retention:manage', 'evidence:read', 'evidence:verify', 'regulatory:assess',
  ],
  auditor: [
    // Auditor can inspect evidence & regulatory controls, never modify operational records
    'evidence:read', 'evidence:verify', 'regulatory:assess',
  ],
  worker: [
    'worker:view_own', 'worker:submit_grievance',
  ],
};

export function hasRolePermission(role: UserRole, action: PermissionAction): boolean {
  return ROLE_PERMISSIONS[role]?.includes(action) ?? false;
}

// Enforce tenant isolation: cross-tenant requests outside authorized project boundaries are blocked
export function checkTenantAccess(params: {
  actorRole: UserRole;
  actorOrgId: string;
  targetOrgId: string;
  sharedProjectOrgIds?: string[];
}): { allowed: boolean; reason: string } {
  const { actorRole, actorOrgId, targetOrgId, sharedProjectOrgIds = [] } = params;
  if (actorRole === 'platform_super_admin' || actorRole === 'auditor' || actorRole === 'security_officer' || actorRole === 'privacy_officer') {
    return { allowed: true, reason: `Role '${actorRole}' permitted for governance/audit oversight.` };
  }
  if (actorOrgId === targetOrgId) {
    return { allowed: true, reason: 'Same-organization tenant boundary satisfied.' };
  }
  if (sharedProjectOrgIds.includes(actorOrgId) && sharedProjectOrgIds.includes(targetOrgId)) {
    return { allowed: true, reason: 'Both organizations participate in the authorized project.' };
  }
  return {
    allowed: false,
    reason: `Cross-tenant access denied: organization '${actorOrgId}' has no authorized relationship with tenant '${targetOrgId}'.`,
  };
}

const NECESSARY_CLAIMS_BY_PURPOSE: Record<DataRequestRecord['dataCategory'], string[]> = {
  safety_qualification: ['qualificationValid', 'category', 'trainingLevel', 'expiryYear'],
  site_induction: ['inductionCompleted', 'siteCode', 'validUntil'],
  identity_pii: ['pairwiseDid', 'tradeRole'],
  medical_fitness: ['fitForHeightWork', 'clearanceValidUntil'],
  financial_bank: [], // Blocked unless statutory payroll authority
};

export function evaluateDataExchangePolicy(params: {
  requesterOrg: OrganizationRecord | undefined;
  requesterRole: UserRole;
  project: ProjectRecord | undefined;
  worker: WorkerRecord | undefined;
  requestedClaims: string[];
  dataCategory: DataRequestRecord['dataCategory'];
  purpose: string;
  lawfulBasis: LawfulBasis;
  requestedOperations: DataRequestRecord['requestedOperations'];
  expiresAt: string;
  retentionDays: number;
  hasActiveRestriction?: boolean;
}): {
  decision: PolicyDecision;
  approvedClaims: string[];
  blockedClaims: string[];
  policyTrace: string[];
} {
  const trace: string[] = [];

  if (!params.requesterOrg || !params.project || !params.worker) {
    trace.push('INCOMPLETE: Missing requester organization, project, or worker reference.');
    return { decision: 'INCOMPLETE', approvedClaims: [], blockedClaims: params.requestedClaims, policyTrace: trace };
  }

  // 1. Role capability check
  if (!hasRolePermission(params.requesterRole, 'data_request:create')) {
    trace.push(`DENIED: Role '${params.requesterRole}' is not authorized to initiate cross-org data requests.`);
    return { decision: 'DENIED', approvedClaims: [], blockedClaims: params.requestedClaims, policyTrace: trace };
  }

  // 2. Bulk export restriction for Project Managers
  if (params.requesterRole === 'project_manager' && params.requestedOperations.includes('export')) {
    trace.push('DENIED: Project Managers cannot bulk-export worker personal records (least-privilege rule).');
    return { decision: 'DENIED', approvedClaims: [], blockedClaims: params.requestedClaims, policyTrace: trace };
  }

  // 3. Organization trust status
  if (params.requesterOrg.trustStatus !== 'verified') {
    trace.push(`DENIED: Requester organization '${params.requesterOrg.name}' trust status is '${params.requesterOrg.trustStatus}'.`);
    return { decision: 'DENIED', approvedClaims: [], blockedClaims: params.requestedClaims, policyTrace: trace };
  }

  // 4. Project authorization check (Module 8: Cross-Project Authorization)
  const workerProjectAssoc = params.worker.projectAssociations.find(
    (a) => a.projectId === params.project!.id && a.status === 'active'
  );
  if (!workerProjectAssoc) {
    trace.push(
      `DENIED: Worker '${params.worker.displayAlias}' does not have an active authorization for project '${params.project.name}'.`
    );
    return { decision: 'DENIED', approvedClaims: [], blockedClaims: params.requestedClaims, policyTrace: trace };
  }

  const orgInProject =
    params.project.ownerOrgId === params.requesterOrg.id ||
    params.project.contractorOrgIds.includes(params.requesterOrg.id);
  if (!orgInProject) {
    trace.push(
      `DENIED: Organization '${params.requesterOrg.name}' is not an authorized participant in project '${params.project.name}'.`
    );
    return { decision: 'DENIED', approvedClaims: [], blockedClaims: params.requestedClaims, policyTrace: trace };
  }

  // 5. Request expiry & purpose completeness
  const expDate = new Date(params.expiresAt);
  if (Number.isNaN(expDate.getTime()) || expDate.getTime() <= Date.now()) {
    trace.push('DENIED: Data request expiration timestamp is invalid or already expired.');
    return { decision: 'DENIED', approvedClaims: [], blockedClaims: params.requestedClaims, policyTrace: trace };
  }
  if (!params.purpose || params.purpose.trim().length < 8) {
    trace.push('INCOMPLETE: Purpose specification is too vague for DPDP purpose limitation compliance.');
    return { decision: 'INCOMPLETE', approvedClaims: [], blockedClaims: params.requestedClaims, policyTrace: trace };
  }

  // 6. Existing worker restriction / dispute hold
  if (params.hasActiveRestriction || params.worker.identityStatus !== 'active') {
    trace.push('HUMAN_REVIEW: Active processing restriction or identity hold requires Privacy Officer review.');
    return { decision: 'HUMAN_REVIEW', approvedClaims: [], blockedClaims: params.requestedClaims, policyTrace: trace };
  }

  // 7. Data Minimization & Excessive Disclosure Filtering
  const allowedPool = NECESSARY_CLAIMS_BY_PURPOSE[params.dataCategory] ?? [];
  const excessivePiiFields = new Set([
    'aadhaarNumber',
    'panNumber',
    'homeAddress',
    'bankAccountNumber',
    'personalPhone',
    'dateOfBirth',
    'casteOrReligion',
  ]);

  const approvedClaims: string[] = [];
  const blockedClaims: string[] = [];

  for (const claim of params.requestedClaims) {
    if (excessivePiiFields.has(claim) || (allowedPool.length > 0 && !allowedPool.includes(claim))) {
      blockedClaims.push(claim);
    } else if (params.dataCategory === 'financial_bank') {
      blockedClaims.push(claim);
    } else {
      approvedClaims.push(claim);
    }
  }

  if (approvedClaims.length === 0) {
    trace.push(
      `DENIED: All requested fields (${blockedClaims.join(', ')}) violate data minimization for purpose '${params.purpose}'.`
    );
    return { decision: 'DENIED', approvedClaims: [], blockedClaims, policyTrace: trace };
  }

  if (blockedClaims.length > 0) {
    trace.push(
      `APPROVED (NARROWED): Data minimization policy stripped excessive fields [${blockedClaims.join(', ')}] and approved only [${approvedClaims.join(', ')}].`
    );
    return { decision: 'APPROVED', approvedClaims, blockedClaims, policyTrace: trace };
  }

  trace.push(
    `APPROVED: Verified organization '${params.requesterOrg.name}', active project assignment '${params.project.code}', lawful basis '${params.lawfulBasis}', retention ${params.retentionDays}d.`
  );
  return { decision: 'APPROVED', approvedClaims, blockedClaims, policyTrace: trace };
}
