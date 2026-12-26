export type UserRole =
  | 'platform_super_admin'
  | 'infrastructure_owner'
  | 'principal_contractor_admin'
  | 'subcontractor_admin'
  | 'training_provider'
  | 'credential_verifier'
  | 'project_manager'
  | 'security_officer'
  | 'privacy_officer'
  | 'auditor'
  | 'worker';

export type OrganizationCategory =
  | 'infrastructure_owner'
  | 'principal_contractor'
  | 'subcontractor'
  | 'training_provider'
  | 'workforce_agency';

export type TrustStatus = 'pending_verification' | 'verified' | 'suspended' | 'revoked';

export type CredentialCategory =
  | 'Working at Height Safety'
  | 'Site Induction'
  | 'Tower Crane Operation'
  | 'High-Voltage Electrical Trade'
  | 'Confined Space Rescue'
  | 'Structural Welding Qualification';

export type CredentialLifecycleStatus = 'active' | 'suspended' | 'revoked' | 'expired' | 'replaced';

export type PolicyDecision = 'APPROVED' | 'DENIED' | 'HUMAN_REVIEW' | 'INCOMPLETE';

export type LawfulBasis = 'consent' | 'legal_obligation' | 'employment_safety_statutory';

export type RegulatoryStatus =
  | 'VERIFIED'
  | 'PARTIAL'
  | 'MISSING_EVIDENCE'
  | 'FAILED'
  | 'NOT_APPLICABLE'
  | 'HUMAN_REVIEW';

export interface OrganizationRecord {
  id: string;
  name: string;
  category: OrganizationCategory;
  gstinOrCin: string;
  state: string;
  trustStatus: TrustStatus;
  projectIds: string[];
  memberCount: number;
  createdAt: string;
  isSyntheticDemo: boolean;
}

export interface ProjectRecord {
  id: string;
  name: string;
  code: string;
  location: string;
  ownerOrgId: string;
  contractorOrgIds: string[];
  status: 'active' | 'completed' | 'archived';
  workerCount: number;
  createdAt: string;
  isSyntheticDemo: boolean;
}

export interface IssuerKeyRecord {
  keyId: string;
  algorithm: 'Ed25519';
  publicKeyPem: string;
  status: 'active' | 'rotated' | 'revoked';
  createdAt: string;
  rotatedAt?: string;
}

export interface TrustedIssuerRecord {
  id: string;
  orgId: string;
  orgName: string;
  accreditationRef: string;
  authorizedCategories: CredentialCategory[];
  trustStatus: TrustStatus;
  keys: IssuerKeyRecord[];
  activeKeyId: string;
  createdAt: string;
  isSyntheticDemo: boolean;
}

export interface WorkerProjectAssociation {
  projectId: string;
  projectName: string;
  pairwiseDid: string;
  contractorOrgId: string;
  status: 'active' | 'exited' | 'revoked';
  assignedAt: string;
  exitedAt?: string;
}

export interface WorkerRecord {
  id: string;
  displayAlias: string;
  primaryTrade: string;
  homeState: string;
  identityStatus: 'active' | 'restricted' | 'suspended';
  projectAssociations: WorkerProjectAssociation[];
  maskedGovIdLast4: string;
  preferredLanguage: string;
  isSyntheticDemo: boolean;
}

export interface SaltedClaimCommitment {
  claimName: string;
  salt: string;
  commitmentHash: string;
}

export interface VerifiableCredentialW3C {
  '@context': string[];
  id: string;
  type: string[];
  issuer: {
    id: string;
    name: string;
    keyId: string;
  };
  issuanceDate: string;
  expirationDate: string;
  credentialSubject: {
    id: string; // pairwise DID
    workerId: string;
    category: CredentialCategory;
    claims: Record<string, string | number | boolean>;
  };
  credentialStatus: {
    id: string;
    type: 'BitstringStatusListEntry';
    statusPurpose: 'revocation' | 'suspension';
    statusListIndex: number;
    statusListCredential: string;
  };
  selectiveDisclosure: {
    scheme: 'Salted-SHA256-Commitment-Ed25519-v1';
    commitments: SaltedClaimCommitment[];
  };
  proof: {
    type: 'Ed25519Signature2020';
    created: string;
    verificationMethod: string;
    proofPurpose: 'assertionMethod';
    proofValue: string;
    signedCommitmentRoot: string;
  };
  lifecycleStatus: CredentialLifecycleStatus;
  replacedByCredentialId?: string;
  isSyntheticDemo: boolean;
}

export interface SelectiveDisclosurePresentation {
  '@context': string[];
  type: ['VerifiablePresentation', 'SelectiveDisclosurePresentation'];
  holderPairwiseDid: string;
  verifierOrgId: string;
  projectId: string;
  nonce: string;
  revealedClaims: Array<{
    claimName: string;
    value: string | number | boolean;
    salt: string;
  }>;
  hiddenClaimNames: string[];
  credentialEnvelope: {
    id: string;
    issuer: VerifiableCredentialW3C['issuer'];
    issuanceDate: string;
    expirationDate: string;
    category: CredentialCategory;
    credentialStatus: VerifiableCredentialW3C['credentialStatus'];
    commitments: SaltedClaimCommitment[];
    proof: VerifiableCredentialW3C['proof'];
  };
  createdAt: string;
}

export interface VerificationResult {
  valid: boolean;
  signatureValid: boolean;
  issuerTrusted: boolean;
  issuerAuthorizedForCategory: boolean;
  notExpired: boolean;
  statusCheckOutcome: 'ACTIVE' | 'REVOKED' | 'SUSPENDED' | 'STALE_STATUS_LIST';
  commitmentsVerified: boolean;
  revealedClaimCount: number;
  hiddenClaimCount: number;
  policyAction: 'ACCEPT' | 'REJECT' | 'HUMAN_REVIEW';
  reasons: string[];
  verifiedAt: string;
}

export interface DataRequestRecord {
  id: string;
  requesterOrgId: string;
  requesterOrgName: string;
  requesterRole: UserRole;
  recipientOrgId: string;
  workerId: string;
  projectId: string;
  requestedClaims: string[];
  approvedClaims: string[];
  blockedClaims: string[];
  dataCategory: 'safety_qualification' | 'site_induction' | 'identity_pii' | 'medical_fitness' | 'financial_bank';
  purpose: string;
  lawfulBasis: LawfulBasis;
  requestedOperations: Array<'verify' | 'view' | 'retain_for_audit' | 'export'>;
  expiresAt: string;
  retentionDays: number;
  decision: PolicyDecision;
  policyTrace: string[];
  createdAt: string;
  isSyntheticDemo: boolean;
}

export interface RetentionPolicyRecord {
  id: string;
  dataCategory: string;
  purpose: string;
  retentionDays: number;
  legalBasis: string;
  postProjectRule: string;
  deletionQueueCount: number;
  legalHoldCount: number;
}

export interface DeletionTaskRecord {
  id: string;
  workerId: string;
  projectId: string;
  dataCategory: string;
  actionType: 'revoked_authorization' | 'restricted_processing' | 'retained_statutory' | 'scheduled_erasure' | 'erased';
  eligibleAt: string;
  legalHold: boolean;
  legalHoldReason?: string;
  assignedToRole: UserRole;
  status: 'pending_review' | 'approved_for_erasure' | 'completed' | 'held';
  evidenceNote: string;
  createdAt: string;
}

export interface EvidenceRecord {
  id: string;
  sequence: number;
  eventType: string;
  actorId: string;
  actorRole: UserRole;
  orgId: string;
  summary: string;
  payloadHash: string;
  prevHash: string;
  recordHash: string;
  timestamp: string;
}

export interface VaultCheckpoint {
  checkpointId: string;
  upToSequence: number;
  headHash: string;
  hmacSignature: string;
  ed25519Signature: string;
  createdAt: string;
}

export interface AnomalySignalRecord {
  id: string;
  affectedOrgId: string;
  affectedOrgName: string;
  actorRole: UserRole;
  anomalyScore: number;
  isolationForestScore: number;
  lofScore: number;
  zScoreMax: number;
  riskCategory: 'excessive_volume' | 'cross_tenant_probing' | 'off_hours_enumeration' | 'high_denial_rate' | 'pii_scope_creep';
  triggeringEvents: string[];
  explanation: string;
  investigationRef: string;
  reviewStatus: 'OPEN' | 'UNDER_HUMAN_REVIEW' | 'ESCALATED' | 'DISMISSED';
  humanReviewerNote?: string;
  detectedAt: string;
}

export interface GrievanceRecord {
  id: string;
  workerId: string;
  orgId: string;
  type: 'correction_request' | 'credential_dispute' | 'unauthorized_access_grievance' | 'erasure_request';
  subjectField: string;
  currentValue: string;
  requestedValue: string;
  summary: string;
  status: 'submitted' | 'human_review' | 'resolved' | 'rejected';
  resolutionNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RegulatoryControlItem {
  id: string;
  source: 'DPDP Act, 2023' | 'DPDP Rules, 2025' | 'CERT-In Directions (2022)';
  sectionOrRule: string;
  title: string;
  requirementDescription: string;
  applicabilityConditions: string;
  commencementStatus: string;
  effectiveDate: string;
  responsibleRole: UserRole;
  relatedControl: string;
  requiredEvidence: string;
  status: RegulatoryStatus;
  evidenceCoveragePct: number;
  lastReviewedAt: string;
}

export interface TestScenarioResult {
  id: number;
  code: string;
  title: string;
  module: string;
  expectedOutcome: string;
  actualOutcome: string;
  passed: boolean;
  details: Record<string, unknown>;
  executedAt: string;
}
