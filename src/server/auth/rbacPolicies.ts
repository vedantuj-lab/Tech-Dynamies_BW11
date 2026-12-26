import type { UserRole } from '../../shared/types.ts';

export type PortalKey = 'organization' | 'worker' | 'training_provider' | 'auditor';

export type RbacPermission =
  | 'auth:manage_users'
  | 'auth:manage_org_users'
  | 'auth:manage_roles'
  | 'auth:manage_sessions'
  | 'org:read'
  | 'org:register'
  | 'org:verify'
  | 'project:read'
  | 'project:manage'
  | 'issuer:rotate_key'
  | 'issuer:issue_credential'
  | 'credential:read'
  | 'credential:status_update'
  | 'presentation:create'
  | 'presentation:verify'
  | 'data_request:evaluate'
  | 'data_request:bulk_export'
  | 'worker:view_own'
  | 'worker:submit_grievance'
  | 'grievance:resolve'
  | 'retention:manage'
  | 'evidence:read'
  | 'evidence:verify'
  | 'security:investigate'
  | 'regulatory:assess'
  | 'sandbox:reset'
  | 'scenarios:run';

export interface RolePolicyDefinition {
  role: UserRole;
  label: string;
  scope: 'platform' | 'organization' | 'project' | 'worker';
  selfRegisterAllowed: boolean;
  allowedPortals: PortalKey[];
  permissions: RbacPermission[];
  abacRules: string[];
  deniedCapabilities: string[];
}

export const ELEVATED_GOVERNANCE_ROLES: ReadonlySet<UserRole> = new Set<UserRole>([
  'platform_super_admin',
  'security_officer',
  'privacy_officer',
  'auditor',
]);

export const SELF_REGISTER_ALLOWED_ROLES: ReadonlySet<UserRole> = new Set<UserRole>([
  'infrastructure_owner',
  'principal_contractor_admin',
  'subcontractor_admin',
  'training_provider',
  'credential_verifier',
  'project_manager',
  'worker',
]);

export const ROLE_PERMISSION_POLICIES: Record<UserRole, RolePolicyDefinition> = {
  platform_super_admin: {
    role: 'platform_super_admin',
    label: 'Platform Super Admin',
    scope: 'platform',
    selfRegisterAllowed: false,
    allowedPortals: ['organization', 'worker', 'training_provider', 'auditor'],
    permissions: [
      'auth:manage_users',
      'auth:manage_org_users',
      'auth:manage_roles',
      'auth:manage_sessions',
      'org:read',
      'org:register',
      'org:verify',
      'project:read',
      'project:manage',
      'issuer:rotate_key',
      'issuer:issue_credential',
      'credential:read',
      'credential:status_update',
      'presentation:create',
      'presentation:verify',
      'data_request:evaluate',
      'worker:view_own',
      'worker:submit_grievance',
      'grievance:resolve',
      'retention:manage',
      'evidence:read',
      'evidence:verify',
      'security:investigate',
      'regulatory:assess',
      'sandbox:reset',
      'scenarios:run',
    ],
    abacRules: [
      'Account status must be active',
      'Cannot self-suspend or leave zero active Platform Super Admins',
      'All governance actions append immutable Evidence Vault entries',
    ],
    deniedCapabilities: ['Direct raw plaintext Aadhaar/PAN retrieval'],
  },
  infrastructure_owner: {
    role: 'infrastructure_owner',
    label: 'Infrastructure Owner',
    scope: 'organization',
    selfRegisterAllowed: true,
    allowedPortals: ['organization', 'auditor'],
    permissions: [
      'auth:manage_org_users',
      'org:read',
      'org:register',
      'project:read',
      'project:manage',
      'credential:read',
      'presentation:verify',
      'data_request:evaluate',
      'evidence:read',
      'evidence:verify',
      'regulatory:assess',
      'scenarios:run',
    ],
    abacRules: [
      'Restricted to owned organizations and owned infrastructure projects',
      'Organization trustStatus must be verified for live cross-org exchanges',
    ],
    deniedCapabilities: ['Platform-wide role escalation', 'Issuing training credentials', 'Resolving DPDP grievances'],
  },
  principal_contractor_admin: {
    role: 'principal_contractor_admin',
    label: 'Principal Contractor Admin',
    scope: 'organization',
    selfRegisterAllowed: true,
    allowedPortals: ['organization'],
    permissions: [
      'auth:manage_org_users',
      'org:read',
      'org:register',
      'project:read',
      'project:manage',
      'credential:read',
      'presentation:verify',
      'data_request:evaluate',
      'retention:manage',
      'evidence:read',
      'scenarios:run',
    ],
    abacRules: [
      'Organization-level tenant isolation enforced on all mutations',
      'Project access limited to assigned projects',
    ],
    deniedCapabilities: ['Cross-tenant subcontractor reads outside shared projects', 'Modifying organization trust status'],
  },
  subcontractor_admin: {
    role: 'subcontractor_admin',
    label: 'Subcontractor Admin',
    scope: 'organization',
    selfRegisterAllowed: true,
    allowedPortals: ['organization'],
    permissions: [
      'auth:manage_org_users',
      'org:read',
      'project:read',
      'credential:read',
      'presentation:verify',
      'data_request:evaluate',
      'evidence:read',
    ],
    abacRules: [
      'Strict organization-level and assigned-project boundary',
      'Cannot request data outside verified project participation',
    ],
    deniedCapabilities: ['Org trust verification', 'Issuing credentials', 'Cross-project probing', 'Role elevation'],
  },
  training_provider: {
    role: 'training_provider',
    label: 'Training Provider',
    scope: 'organization',
    selfRegisterAllowed: true,
    allowedPortals: ['training_provider'],
    permissions: [
      'auth:manage_org_users',
      'org:read',
      'credential:read',
      'issuer:rotate_key',
      'issuer:issue_credential',
      'credential:status_update',
      'presentation:verify',
      'evidence:read',
    ],
    abacRules: [
      'Category guardrail: issuer.authorizedCategories must include requested credential category',
      'Cannot rotate Ed25519 keys or revoke credentials belonging to another training provider',
    ],
    deniedCapabilities: ['Cross-issuer key rotation', 'Evaluating contractor data requests', 'Managing project rosters'],
  },
  credential_verifier: {
    role: 'credential_verifier',
    label: 'Credential Verifier',
    scope: 'project',
    selfRegisterAllowed: true,
    allowedPortals: ['organization'],
    permissions: [
      'org:read',
      'project:read',
      'credential:read',
      'presentation:verify',
      'data_request:evaluate',
    ],
    abacRules: [
      'Project-level assignment required for gate verification and data request evaluation',
      'Receives only minimized selective-disclosure claims',
    ],
    deniedCapabilities: ['Issuing credentials', 'Viewing Evidence Vault admin trails', 'Retention deletion'],
  },
  project_manager: {
    role: 'project_manager',
    label: 'Project Manager',
    scope: 'project',
    selfRegisterAllowed: true,
    allowedPortals: ['organization'],
    permissions: [
      'org:read',
      'project:read',
      'project:manage',
      'credential:read',
      'presentation:verify',
      'data_request:evaluate',
    ],
    abacRules: [
      'Project-level boundary: assignedProjectIds must include target project',
      'Least-privilege guardrail: data_request:bulk_export is explicitly denied',
    ],
    deniedCapabilities: ['Bulk worker personal record export', 'Cross-project unauthorized access', 'Security anomaly dismissal'],
  },
  security_officer: {
    role: 'security_officer',
    label: 'Security Officer',
    scope: 'platform',
    selfRegisterAllowed: false,
    allowedPortals: ['organization', 'auditor'],
    permissions: [
      'auth:manage_sessions',
      'org:read',
      'project:read',
      'evidence:read',
      'evidence:verify',
      'security:investigate',
      'regulatory:assess',
      'scenarios:run',
    ],
    abacRules: [
      'Human-only review: anomaly scores cannot trigger automatic employment termination',
      'Can revoke compromised active sessions across tenants',
    ],
    deniedCapabilities: ['Issuing credentials', 'Altering immutable evidence hashes'],
  },
  privacy_officer: {
    role: 'privacy_officer',
    label: 'Privacy Officer',
    scope: 'platform',
    selfRegisterAllowed: false,
    allowedPortals: ['organization', 'auditor'],
    permissions: [
      'org:read',
      'project:read',
      'retention:manage',
      'grievance:resolve',
      'evidence:read',
      'evidence:verify',
      'regulatory:assess',
      'scenarios:run',
    ],
    abacRules: [
      'Legal hold guardrail prevents deletion completion while statutory hold is active',
      'Oversees DPDP consent, data minimization, and worker grievances',
    ],
    deniedCapabilities: ['Issuing credentials', 'Modifying security anomaly dispositions'],
  },
  auditor: {
    role: 'auditor',
    label: 'Auditor',
    scope: 'platform',
    selfRegisterAllowed: false,
    allowedPortals: ['auditor'],
    permissions: [
      'org:read',
      'project:read',
      'credential:read',
      'evidence:read',
      'evidence:verify',
      'regulatory:assess',
      'scenarios:run',
    ],
    abacRules: [
      'Strictly read-only oversight: cannot modify operational records, organizations, credentials, or grievances',
    ],
    deniedCapabilities: ['All operational state mutations', 'Issuing/revoking credentials', 'Managing users or roles'],
  },
  worker: {
    role: 'worker',
    label: 'Worker',
    scope: 'worker',
    selfRegisterAllowed: true,
    allowedPortals: ['worker'],
    permissions: [
      'org:read',
      'project:read',
      'credential:read',
      'presentation:create',
      'worker:view_own',
      'worker:submit_grievance',
    ],
    abacRules: [
      'Self-ownership isolation: workerId attribute must match target worker record',
      'Can create selective-disclosure presentations and submit grievances only for own identity',
    ],
    deniedCapabilities: ['Viewing other workers records', 'Approving org trust', 'Reviewing security anomalies'],
  },
};

export function hasRbacPermission(role: UserRole, permission: RbacPermission): boolean {
  return ROLE_PERMISSION_POLICIES[role]?.permissions.includes(permission) ?? false;
}

export function canPortalBeAccessed(role: UserRole, portal: PortalKey): boolean {
  return ROLE_PERMISSION_POLICIES[role]?.allowedPortals.includes(portal) ?? false;
}

export interface AbacEvaluationContext {
  actorUserId: string;
  actorRole: UserRole;
  actorOrgId: string;
  actorAssignedProjectIds: string[];
  actorWorkerId?: string;
  accountStatus: 'active' | 'invited' | 'suspended' | 'deactivated';
  targetOrgId?: string;
  targetProjectId?: string;
  targetWorkerId?: string;
  sharedProjectOrgIds?: string[];
  requestedOperation?: 'read' | 'write' | 'export';
}

export function evaluateAbacPolicy(ctx: AbacEvaluationContext): {
  allowed: boolean;
  reason: string;
} {
  if (ctx.accountStatus !== 'active') {
    return {
      allowed: false,
      reason: `Access denied: account status '${ctx.accountStatus}' is not active.`,
    };
  }

  // Project Manager least-privilege bulk export block
  if (ctx.actorRole === 'project_manager' && ctx.requestedOperation === 'export') {
    return {
      allowed: false,
      reason: 'ABAC policy denied: Project Managers are prohibited from bulk-exporting worker records.',
    };
  }

  // Platform oversight roles
  const isPlatformOversight =
    ctx.actorRole === 'platform_super_admin' ||
    ctx.actorRole === 'auditor' ||
    ctx.actorRole === 'security_officer' ||
    ctx.actorRole === 'privacy_officer';

  if (ctx.actorRole === 'auditor' && ctx.requestedOperation === 'write') {
    return {
      allowed: false,
      reason: 'ABAC policy denied: Auditor role is strictly read-only and cannot mutate operational records.',
    };
  }

  // Worker strict self-ownership boundary
  if (ctx.actorRole === 'worker' && ctx.targetWorkerId) {
    if (!ctx.actorWorkerId || ctx.actorWorkerId !== ctx.targetWorkerId) {
      return {
        allowed: false,
        reason: `ABAC policy denied: Worker '${ctx.actorUserId}' cannot access records of another worker '${ctx.targetWorkerId}'.`,
      };
    }
  }

  // Organization-level tenant isolation
  if (ctx.targetOrgId && !isPlatformOversight && ctx.actorRole !== 'worker') {
    const shared = ctx.sharedProjectOrgIds ?? [];
    const sameOrg = ctx.actorOrgId === ctx.targetOrgId;
    const sharedProject = shared.includes(ctx.actorOrgId) && shared.includes(ctx.targetOrgId);
    if (!sameOrg && !sharedProject) {
      return {
        allowed: false,
        reason: `Cross-tenant isolation denied: organization '${ctx.actorOrgId}' cannot access tenant '${ctx.targetOrgId}'.`,
      };
    }
  }

  // Project-level assignment check for project-scoped roles
  const isProjectScopedRole =
    ctx.actorRole === 'project_manager' ||
    ctx.actorRole === 'credential_verifier' ||
    ctx.actorRole === 'subcontractor_admin';

  if (ctx.targetProjectId && isProjectScopedRole) {
    if (!ctx.actorAssignedProjectIds.includes(ctx.targetProjectId)) {
      return {
        allowed: false,
        reason: `Project permission denied: actor is not assigned to project '${ctx.targetProjectId}'.`,
      };
    }
  }

  return { allowed: true, reason: 'ABAC and tenant/project policy checks passed.' };
}
