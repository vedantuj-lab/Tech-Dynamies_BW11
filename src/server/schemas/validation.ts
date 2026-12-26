import { z } from 'zod';

export const VALID_ROLES = [
  'platform_super_admin',
  'infrastructure_owner',
  'principal_contractor_admin',
  'subcontractor_admin',
  'training_provider',
  'credential_verifier',
  'project_manager',
  'security_officer',
  'privacy_officer',
  'auditor',
  'worker',
] as const;

export const VALID_CATEGORIES = [
  'Working at Height Safety',
  'Site Induction',
  'Tower Crane Operation',
  'High-Voltage Electrical Trade',
  'Confined Space Rescue',
  'Structural Welding Qualification',
] as const;

export const orgCreateSchema = z.object({
  name: z.string().min(3).max(140),
  category: z.enum([
    'infrastructure_owner',
    'principal_contractor',
    'subcontractor',
    'training_provider',
    'workforce_agency',
  ]),
  gstinOrCin: z.string().min(4).max(32),
  state: z.string().min(2).max(60),
});

export const orgTrustSchema = z.object({
  trustStatus: z.enum(['verified', 'suspended', 'revoked', 'pending_verification']),
});

export const issueCredentialSchema = z.object({
  issuerOrgId: z.string().min(2),
  workerId: z.string().min(2),
  category: z.enum(VALID_CATEGORIES),
  trainingLevel: z.string().min(2).max(60).default('Level-2 Certified'),
  expiryDays: z.number().int().min(-30).max(1825).default(365),
});

export const credStatusSchema = z.object({
  action: z.enum(['suspend', 'revoke', 'reinstate']),
  reason: z.string().min(3).max(200),
});

export const presentationCreateSchema = z.object({
  credentialId: z.string().min(2),
  disclosedClaimNames: z.array(z.string()).min(1).max(12),
  verifierOrgId: z.string().min(2),
  projectId: z.string().min(2),
});

export const verifyPresentationSchema = z.object({
  presentation: z.any(),
  tamperTestSignature: z.boolean().optional(),
});

export const dataRequestSchema = z.object({
  requesterOrgId: z.string().min(2),
  workerId: z.string().min(2),
  projectId: z.string().min(2),
  requestedClaims: z.array(z.string()).min(1).max(12),
  dataCategory: z.enum([
    'safety_qualification',
    'site_induction',
    'identity_pii',
    'medical_fitness',
    'financial_bank',
  ]),
  purpose: z.string().min(3).max(240),
  lawfulBasis: z.enum(['consent', 'legal_obligation', 'employment_safety_statutory']),
  requestedOperations: z.array(z.enum(['verify', 'view', 'retain_for_audit', 'export'])).min(1),
  retentionDays: z.number().int().min(1).max(3650).default(90),
});

export const anomalyReviewSchema = z.object({
  reviewStatus: z.enum(['UNDER_HUMAN_REVIEW', 'ESCALATED', 'DISMISSED']),
  note: z.string().min(3).max(300),
});

export const grievanceCreateSchema = z.object({
  workerId: z.string().min(2),
  orgId: z.string().min(2),
  type: z.enum([
    'correction_request',
    'credential_dispute',
    'unauthorized_access_grievance',
    'erasure_request',
  ]),
  subjectField: z.string().min(2).max(80),
  currentValue: z.string().min(1).max(120),
  requestedValue: z.string().min(1).max(120),
  summary: z.string().min(5).max(500),
});

export const bootstrapAdminSchema = z.object({
  email: z.string().email().max(254),
  displayName: z.string().min(2).max(120),
  password: z.string().min(12).max(128),
  passcode: z.string().max(128).optional(),
});

export const registerUserSchema = z.object({
  email: z.string().email().max(254),
  displayName: z.string().min(2).max(120),
  password: z.string().min(12).max(128),
  role: z.enum(VALID_ROLES),
  orgId: z.string().min(2).max(80).default('org-sub-01'),
  assignedProjectIds: z.array(z.string().min(2)).max(20).optional(),
  workerId: z.string().min(2).max(80).optional(),
});

export const loginSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(1).max(128),
});

export const demoLoginSchema = z.object({
  persona: z.enum(['platform_admin', 'organization_manager', 'training_provider', 'worker']),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(16).max(4096),
});

export const firebaseExchangeSchema = z.object({
  idToken: z.string().min(20).max(8192),
});

export const adminProvisionUserSchema = z.object({
  email: z.string().email().max(254),
  displayName: z.string().min(2).max(120),
  password: z.string().min(12).max(128),
  role: z.enum(VALID_ROLES),
  orgId: z.string().min(2).max(80),
  assignedProjectIds: z.array(z.string().min(2)).min(1).max(20),
  workerId: z.string().min(2).max(80).optional(),
});

export const accountStatusUpdateSchema = z.object({
  status: z.enum(['active', 'suspended', 'deactivated']),
});

export const userRoleUpdateSchema = z.object({
  role: z.enum(VALID_ROLES).optional(),
  assignedProjectIds: z.array(z.string().min(2)).min(1).max(20).optional(),
});

export const authorizeCheckSchema = z.object({
  permission: z.string().min(3).max(80),
  targetOrgId: z.string().optional(),
  targetProjectId: z.string().optional(),
  targetWorkerId: z.string().optional(),
  sharedProjectOrgIds: z.array(z.string()).optional(),
  requestedOperation: z.enum(['read', 'write', 'export']).default('read'),
});

