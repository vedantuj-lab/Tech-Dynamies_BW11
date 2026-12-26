import type { RegulatoryControlItem, RegulatoryStatus } from '../../shared/types.ts';

export interface RegulatoryMetricsSnapshot {
  verifiedEvidenceCount: number;
  evidenceChainIntact: boolean;
  hasActiveRetentionPolicies: boolean;
  openGrievancesCount: number;
  resolvedGrievancesCount: number;
  staleStatusListDetected: boolean;
  activeAnomalyReviewsCount: number;
  minimizationGateActive: boolean;
}

export function evaluateRegulatoryControls(metrics: RegulatoryMetricsSnapshot): {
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
} {
  const nowIso = new Date().toISOString();

  const controls: RegulatoryControlItem[] = [
    {
      id: 'REG-DPDP-S5',
      source: 'DPDP Act, 2023',
      sectionOrRule: 'Section 5 & Rule 3 (DPDP Rules, 2025)',
      title: 'Itemised Notice & Purpose Specification',
      requirementDescription:
        'Provide clear, standalone notice specifying personal data categories, explicit purpose, and worker rights prior to or at data exchange.',
      applicabilityConditions: 'Applies to all Data Fiduciaries collecting or exchanging workforce credentials under consent.',
      commencementStatus: 'Phased Commencement (Rules notified 2025; operational transition window)',
      effectiveDate: 'Phased per Gazette Notification',
      responsibleRole: 'privacy_officer',
      relatedControl: 'Purpose-Bound Data Exchange Gateway (Module 6)',
      requiredEvidence: 'Signed Data Request policy traces with explicit purpose & lawful basis',
      status: metrics.minimizationGateActive && metrics.evidenceChainIntact ? 'VERIFIED' : 'PARTIAL',
      evidenceCoveragePct: metrics.minimizationGateActive ? 94 : 65,
      lastReviewedAt: nowIso,
    },
    {
      id: 'REG-DPDP-S6',
      source: 'DPDP Act, 2023',
      sectionOrRule: 'Section 6 & Section 7',
      title: 'Consent, Certain Legitimate Uses & Withdrawal',
      requirementDescription:
        'Ensure consent is free, specific, informed, and limited to specified purposes, or backed by statutory employment-safety legitimate use without excessive PII.',
      applicabilityConditions: 'All cross-organization credential verification and site induction workflows.',
      commencementStatus: 'Operational Provision (subject to Central Government commencement schedule)',
      effectiveDate: 'Phased per Gazette Notification',
      responsibleRole: 'privacy_officer',
      relatedControl: 'Selective Disclosure Engine & Worker Portal (Modules 5, 12)',
      requiredEvidence: 'Selective disclosure presentation logs & consent withdrawal audit records',
      status: metrics.verifiedEvidenceCount >= 5 ? 'VERIFIED' : 'PARTIAL',
      evidenceCoveragePct: metrics.verifiedEvidenceCount >= 5 ? 92 : 60,
      lastReviewedAt: nowIso,
    },
    {
      id: 'REG-DPDP-S8-4',
      source: 'DPDP Act, 2023',
      sectionOrRule: 'Section 8(4) & Section 8(5)',
      title: 'Data Accuracy & Reasonable Security Safeguards',
      requirementDescription:
        'Maintain completeness and accuracy when data is used for decisions affecting workers, and enforce cryptographic safeguards against unauthorized access.',
      applicabilityConditions: 'All credential issuers, contractors, and platform operators.',
      commencementStatus: 'Operational Provision (subject to Rules 2025 Safeguards Schedule)',
      effectiveDate: 'Phased per Gazette Notification',
      responsibleRole: 'security_officer',
      relatedControl: 'Ed25519 VC Verification, Bitstring Status List & Vault (Modules 4, 7, 10)',
      requiredEvidence: 'Cryptographic signature verification + intact evidence checkpoints',
      status: metrics.evidenceChainIntact && !metrics.staleStatusListDetected ? 'VERIFIED' : 'HUMAN_REVIEW',
      evidenceCoveragePct: metrics.evidenceChainIntact ? (metrics.staleStatusListDetected ? 78 : 96) : 35,
      lastReviewedAt: nowIso,
    },
    {
      id: 'REG-DPDP-S8-7',
      source: 'DPDP Act, 2023',
      sectionOrRule: 'Section 8(7) & Rule 8 (DPDP Rules, 2025)',
      title: 'Purpose-Bound Retention & Erasure Upon Exit',
      requirementDescription:
        'Cease retention once specified project purpose is no longer served unless retention is required by statutory law (e.g., BOCW / safety logs).',
      applicabilityConditions: 'Triggered when workers exit projects or contracts conclude.',
      commencementStatus: 'Rule 8 Schedule (Construction & infrastructure statutory holds preserved)',
      effectiveDate: 'Phased per Gazette Notification',
      responsibleRole: 'privacy_officer',
      relatedControl: 'Cross-Project Authorization & Retention Manager (Modules 8, 9)',
      requiredEvidence: 'Project exit authorization revocations & legal-hold distinction records',
      status: metrics.hasActiveRetentionPolicies ? 'VERIFIED' : 'MISSING_EVIDENCE',
      evidenceCoveragePct: metrics.hasActiveRetentionPolicies ? 90 : 25,
      lastReviewedAt: nowIso,
    },
    {
      id: 'REG-DPDP-S12-13',
      source: 'DPDP Act, 2023',
      sectionOrRule: 'Section 12 & Section 13',
      title: 'Right to Correction, Erasure & Grievance Redressal',
      requirementDescription:
        'Provide accessible worker channels to request correction/erasure of records and resolve grievances within prescribed timelines with human review.',
      applicabilityConditions: 'All registered workers across principal contractors and subcontractors.',
      commencementStatus: 'Operational Provision (Rules 2025 timeline norms)',
      effectiveDate: 'Phased per Gazette Notification',
      responsibleRole: 'privacy_officer',
      relatedControl: 'Worker Rights & Dispute Management (Module 12)',
      requiredEvidence: 'Grievance intake logs, SLA tracking & human resolution records',
      status: metrics.openGrievancesCount > 0 ? 'HUMAN_REVIEW' : 'VERIFIED',
      evidenceCoveragePct: metrics.resolvedGrievancesCount > 0 ? 88 : 74,
      lastReviewedAt: nowIso,
    },
    {
      id: 'REG-DPDP-S18',
      source: 'DPDP Act, 2023',
      sectionOrRule: 'Section 18–26 (Data Protection Board Establishment)',
      title: 'Board Establishment & Regulatory Adjudication Readiness',
      requirementDescription:
        'Maintain verifiable audit trails and independent evidence packages capable of inspection by the Data Protection Board of India.',
      applicabilityConditions: 'Board provisions commenced earlier than operational fiduciary duties.',
      commencementStatus: 'Commenced (Board establishment framework)',
      effectiveDate: 'Notified Commencement',
      responsibleRole: 'auditor',
      relatedControl: 'Cryptographic Evidence Vault & Auditor Portal (Module 10)',
      requiredEvidence: 'Tamper-evident hash chain + independent HMAC/Ed25519 checkpoints',
      status: metrics.evidenceChainIntact ? 'VERIFIED' : 'FAILED',
      evidenceCoveragePct: metrics.evidenceChainIntact ? 95 : 20,
      lastReviewedAt: nowIso,
    },
    {
      id: 'REG-CERTIN-2022',
      source: 'CERT-In Directions (2022)',
      sectionOrRule: 'Direction 1–4 (28 April 2022)',
      title: 'NTP Time Sync, 180-Day Security Log Retention & 6-Hour Reporting Readiness',
      requirementDescription:
        'Maintain synchronized ICT logs securely for a rolling 180-day period and maintain incident triage workflow for anomalous access patterns.',
      applicabilityConditions: 'All platform infrastructure, security monitoring, and API gateways operating in India.',
      commencementStatus: 'In Force (Effective 27 June 2022)',
      effectiveDate: '2022-06-27',
      responsibleRole: 'security_officer',
      relatedControl: 'Behavioural Security Intelligence & Audit Vault (Modules 10, 11)',
      requiredEvidence: 'ML anomaly triage logs, UTC timestamps & incident escalation records',
      status: metrics.activeAnomalyReviewsCount > 0 ? 'PARTIAL' : 'VERIFIED',
      evidenceCoveragePct: metrics.activeAnomalyReviewsCount > 0 ? 84 : 93,
      lastReviewedAt: nowIso,
    },
    {
      id: 'REG-DPDP-S9',
      source: 'DPDP Act, 2023',
      sectionOrRule: 'Section 9 (Children Personal Data)',
      title: 'Verifiable Parental Consent for Minors',
      requirementDescription: 'Prohibition on processing personal data of minors without verifiable parental consent.',
      applicabilityConditions: 'Not applicable to adult licensed industrial construction workforce (18+ statutory minimum).',
      commencementStatus: 'Statutory Policy Exclusion Verified',
      effectiveDate: 'Phased per Gazette Notification',
      responsibleRole: 'privacy_officer',
      relatedControl: 'Workforce Age & Eligibility Attestation',
      requiredEvidence: 'Adult workforce eligibility policy attestation',
      status: 'NOT_APPLICABLE',
      evidenceCoveragePct: 100,
      lastReviewedAt: nowIso,
    },
  ];

  const counts: Record<RegulatoryStatus, number> = {
    VERIFIED: 0,
    PARTIAL: 0,
    MISSING_EVIDENCE: 0,
    FAILED: 0,
    NOT_APPLICABLE: 0,
    HUMAN_REVIEW: 0,
  };
  let pctSum = 0;
  for (const c of controls) {
    counts[c.status] += 1;
    pctSum += c.evidenceCoveragePct;
  }

  return {
    controls,
    readinessSummary: {
      verified: counts.VERIFIED,
      partial: counts.PARTIAL,
      missingEvidence: counts.MISSING_EVIDENCE,
      failed: counts.FAILED,
      humanReview: counts.HUMAN_REVIEW,
      notApplicable: counts.NOT_APPLICABLE,
      overallCoveragePct: Math.round(pctSum / controls.length),
      disclaimer:
        'Governance-support assessment only. This tool organizes technical evidence and provision-specific readiness indicators; it does not certify legal compliance or replace formal legal counsel.',
    },
  };
}
