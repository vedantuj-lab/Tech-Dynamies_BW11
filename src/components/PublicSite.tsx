import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  FileCheck2,
  KeyRound,
  Lock,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type { OrganizationCategory } from '../shared/types.ts';

const orgRegSchema = z.object({
  name: z.string().min(3, 'Organization legal name must be at least 3 characters').max(140),
  category: z.enum([
    'infrastructure_owner',
    'principal_contractor',
    'subcontractor',
    'training_provider',
    'workforce_agency',
  ]),
  gstinOrCin: z.string().min(6, 'Enter valid GSTIN / CIN / Accreditation ID').max(32),
  state: z.string().min(2, 'Enter primary state of operation').max(60),
});

type OrgRegForm = z.infer<typeof orgRegSchema>;

interface PublicSiteProps {
  isAuthenticated: boolean;
  userEmail?: string | null;
  onGoogleSignIn: () => Promise<void>;
  onEnterDemoPortal: (portal: 'organization' | 'worker' | 'training_provider' | 'auditor') => void;
  onEnterProductionWorkspace: () => void;
  onRegisterOrgDemo: (data: {
    name: string;
    category: OrganizationCategory;
    gstinOrCin: string;
    state: string;
  }) => Promise<void>;
  onRegisterOrgProd: (data: {
    name: string;
    category: OrganizationCategory;
    gstinOrCin: string;
    state: string;
  }) => Promise<void>;
}

export const PublicSite: React.FC<PublicSiteProps> = ({
  isAuthenticated,
  userEmail,
  onGoogleSignIn,
  onEnterDemoPortal,
  onEnterProductionWorkspace,
  onRegisterOrgDemo,
  onRegisterOrgProd,
}) => {
  const [regStatus, setRegStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<OrgRegForm>({
    resolver: zodResolver(orgRegSchema),
    defaultValues: {
      name: '',
      category: 'principal_contractor',
      gstinOrCin: '',
      state: 'Maharashtra',
    },
  });

  const handleOrgSubmit = async (values: OrgRegForm) => {
    setRegStatus(null);
    try {
      if (isAuthenticated) {
        await onRegisterOrgProd(values);
        setRegStatus({
          type: 'success',
          text: `Registered "${values.name}" in Firestore with initial trust status pending_verification. Verification by Platform Governance is required before credential issuance.`,
        });
      } else {
        await onRegisterOrgDemo(values);
        setRegStatus({
          type: 'success',
          text: `Registered "${values.name} (Demo)" in the Synthetic Sandbox with trustStatus=pending_verification. Sign in with Google to register in live Firestore.`,
        });
      }
      reset();
    } catch (err) {
      setRegStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Organization registration failed.',
      });
    }
  };

  const handleSignInClick = async () => {
    setAuthBusy(true);
    try {
      await onGoogleSignIn();
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F3EE] text-[#171A18]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#F5F3EE]/95 backdrop-blur border-b border-[#DED9CE]">
        <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a href="#top" className="font-display text-lg font-bold tracking-tight text-[#171A18] whitespace-nowrap shrink-0">
            NIYAMSETU
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4A504B]">
            <a href="#about" className="hover:text-[#143D2B] transition-colors whitespace-nowrap shrink-0">About</a>
            <a href="#how-it-works" className="hover:text-[#143D2B] transition-colors whitespace-nowrap shrink-0">How It Works</a>
            <a href="#privacy" className="hover:text-[#143D2B] transition-colors whitespace-nowrap shrink-0">Privacy Architecture</a>
            <a href="#security" className="hover:text-[#143D2B] transition-colors whitespace-nowrap shrink-0">Security</a>
            <a href="#register" className="hover:text-[#143D2B] transition-colors whitespace-nowrap shrink-0">Register</a>
          </nav>

          <div className="flex items-center shrink-0">
            {isAuthenticated ? (
              <button
                type="button"
                onClick={onEnterProductionWorkspace}
                className="px-4 py-2 text-xs font-semibold bg-[#143D2B] text-[#F5F3EE] rounded hover:bg-[#0F3022] transition-colors whitespace-nowrap shrink-0"
              >
                Open Workspace
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onEnterDemoPortal('organization')}
                className="px-4 py-2 text-xs font-semibold bg-[#143D2B] text-[#F5F3EE] rounded hover:bg-[#0F3022] transition-colors whitespace-nowrap shrink-0"
              >
                Sign In / Enter
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section id="top" className="max-w-[1280px] mx-auto px-6 pt-12 pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between py-2">
            <div>
              <p className="text-xs font-mono text-[#9A7B4F] mb-4">
                NIYAMSETU – SITE TRUST · India Construction & Infrastructure
              </p>
              <h1
                className="font-display font-bold text-[#171A18] tracking-tight leading-[1.08] mb-5"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', textWrap: 'balance' }}
              >
                Verify What Matters. Share Only What Is Authorized.
              </h1>
              <p className="text-base text-[#4A504B] leading-relaxed max-w-xl mb-8">
                A privacy-preserving workforce credential exchange and DPDP governance platform enabling infrastructure owners, contractors, training institutes, and workers to verify safety qualifications without overexposing personal data.
              </p>

              <div className="flex flex-wrap items-center gap-4 mb-8">
                <button
                  type="button"
                  onClick={() => onEnterDemoPortal('organization')}
                  className="px-5 py-3 text-sm font-semibold bg-[#143D2B] text-[#F5F3EE] rounded hover:bg-[#0F3022] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <span>Explore Synthetic Sandbox</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleSignInClick}
                  disabled={authBusy}
                  className="px-5 py-3 text-sm font-semibold bg-white border border-[#171A18] text-[#171A18] rounded hover:bg-[#ECE9E1] transition-colors whitespace-nowrap"
                >
                  {isAuthenticated ? `Signed in (${userEmail})` : authBusy ? 'Signing In...' : 'Sign In with Google'}
                </button>
              </div>
            </div>

            <div className="pt-6 border-t border-[#DED9CE] grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
              <div>
                <div className="font-mono font-semibold text-[#171A18] tabular-nums">W3C VC + Ed25519</div>
                <div className="text-[#5C635D] mt-0.5">Signed credentials</div>
              </div>
              <div>
                <div className="font-mono font-semibold text-[#171A18] tabular-nums">Salted SD-Proofs</div>
                <div className="text-[#5C635D] mt-0.5">Selective disclosure</div>
              </div>
              <div>
                <div className="font-mono font-semibold text-[#171A18] tabular-nums">Bitstring Status</div>
                <div className="text-[#5C635D] mt-0.5">Freshness enforced</div>
              </div>
              <div>
                <div className="font-mono font-semibold text-[#171A18] tabular-nums">DPDP 2023 / 2025</div>
                <div className="text-[#5C635D] mt-0.5">Provision-mapped</div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[340px] rounded-lg overflow-hidden border border-[#DED9CE] bg-[#1E221F] relative">
              <img
                src="/src/assets/images/hero_infrastructure_site_1798267566398.jpg"
                alt="Engineers inspecting plans on an Indian elevated metro viaduct construction project"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#171A18]/90 via-[#171A18]/50 to-transparent p-6 text-[#F5F3EE]">
                <p className="text-xs font-mono text-[#D5C3A1]">Zero Biometric Surveillance · Software-Only Governance</p>
                <p className="text-sm mt-1">
                  Pairwise project identifiers prevent cross-contractor tracking while keeping safety verification immediate.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Portal Entry Strip */}
      <section className="border-y border-[#DED9CE] bg-white">
        <div className="max-w-[1280px] mx-auto px-6 py-8 grid grid-cols-1 md:grid-cols-4 gap-6">
          <button
            type="button"
            onClick={() => onEnterDemoPortal('organization')}
            className="text-left p-5 border border-[#DED9CE] rounded-lg hover:border-[#143D2B] transition-colors bg-[#F5F3EE]/50"
          >
            <Building2 className="w-5 h-5 text-[#143D2B] mb-3" />
            <div className="font-display font-semibold text-sm text-[#171A18]">Organization Dashboard</div>
            <p className="text-xs text-[#5C635D] mt-1">
              Manage projects, data exchange gateway, retention schedules, ML anomaly triage, and DPDP controls.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onEnterDemoPortal('worker')}
            className="text-left p-5 border border-[#DED9CE] rounded-lg hover:border-[#143D2B] transition-colors bg-[#F5F3EE]/50"
          >
            <UserCheck className="w-5 h-5 text-[#143D2B] mb-3" />
            <div className="font-display font-semibold text-sm text-[#171A18]">Worker Portal</div>
            <p className="text-xs text-[#5C635D] mt-1">
              Inspect credential wallet, create selective-disclosure proofs, view sharing history, and file grievances.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onEnterDemoPortal('training_provider')}
            className="text-left p-5 border border-[#DED9CE] rounded-lg hover:border-[#143D2B] transition-colors bg-[#F5F3EE]/50"
          >
            <FileCheck2 className="w-5 h-5 text-[#143D2B] mb-3" />
            <div className="font-display font-semibold text-sm text-[#171A18]">Training Provider Portal</div>
            <p className="text-xs text-[#5C635D] mt-1">
              Issue category-scoped W3C credentials, rotate Ed25519 keys, and publish revocation status lists.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onEnterDemoPortal('auditor')}
            className="text-left p-5 border border-[#DED9CE] rounded-lg hover:border-[#143D2B] transition-colors bg-[#F5F3EE]/50"
          >
            <ShieldCheck className="w-5 h-5 text-[#143D2B] mb-3" />
            <div className="font-display font-semibold text-sm text-[#171A18]">Auditor Portal</div>
            <p className="text-xs text-[#5C635D] mt-1">
              Verify hash-chained evidence checkpoints, review DPDP readiness, and run all 13 security test scenarios.
            </p>
          </button>
        </div>
      </section>

      {/* About & Problem Statement */}
      <section id="about" className="max-w-[1280px] mx-auto px-6 py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-5">
            <p className="text-xs font-mono text-[#9A7B4F] mb-2">01. Sector Problem</p>
            <h2 className="font-display text-3xl font-bold text-[#171A18] tracking-tight mb-4" style={{ textWrap: 'balance' }}>
              Eliminating Repeated Document Collection Across Multi-Tier Sites
            </h2>
            <p className="text-sm text-[#4A504B] leading-relaxed">
              Every project transition forces workers to hand photocopies of identity, bank, and safety records to principal contractors, subcontractors, and gate agencies—creating unmonitored shadow copies and forging risks.
            </p>
          </div>
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="p-5 bg-white border border-[#DED9CE] rounded-lg">
              <div className="font-display font-semibold text-sm text-[#171A18]">Purpose Limitation & Minimization</div>
              <p className="text-xs text-[#5C635D] mt-2 leading-relaxed">
                Gate verifiers receive cryptographic confirmation that a safety certification is active without seeing residential addresses or unrelated attributes.
              </p>
            </div>
            <div className="p-5 bg-white border border-[#DED9CE] rounded-lg">
              <div className="font-display font-semibold text-sm text-[#171A18]">Cross-Project Containment</div>
              <p className="text-xs text-[#5C635D] mt-2 leading-relaxed">
                Exiting Project A revokes Project A authorization and triggers retention evaluation while preserving the worker's wallet and Project B access.
              </p>
            </div>
            <div className="p-5 bg-white border border-[#DED9CE] rounded-lg">
              <div className="font-display font-semibold text-sm text-[#171A18]">Category-Bound Issuer Trust</div>
              <p className="text-xs text-[#5C635D] mt-2 leading-relaxed">
                A valid Ed25519 signature alone is never enough; the Trusted Issuer Registry enforces exact qualification categories per accredited institute.
              </p>
            </div>
            <div className="p-5 bg-white border border-[#DED9CE] rounded-lg">
              <div className="font-display font-semibold text-sm text-[#171A18]">Human-Reviewed Governance</div>
              <p className="text-xs text-[#5C635D] mt-2 leading-relaxed">
                ML anomaly alerts and worker correction disputes always route to Security or Privacy Officers—never automated punitive employment actions.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works & Privacy Architecture */}
      <section id="how-it-works" className="bg-[#171A18] text-[#F5F3EE] py-16">
        <div className="max-w-[1280px] mx-auto px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6">
              <p className="text-xs font-mono text-[#B69868] mb-2">02. How It Works · Privacy Architecture</p>
              <h2 className="font-display text-3xl font-bold tracking-tight mb-6" style={{ textWrap: 'balance' }}>
                Four-Stage Verifiable Exchange Lifecycle
              </h2>
              <div className="space-y-5">
                <div className="border-t border-[#2E342F] pt-4">
                  <div className="text-xs font-mono text-[#B69868]">01 / Accredited Issuance</div>
                  <div className="text-sm font-semibold mt-1">Trusted Issuer signs salted claim commitments with Ed25519</div>
                  <p className="text-xs text-[#B5BCB6] mt-1">
                    Each claim is salted and hashed independently; W3C Bitstring Status List allocates a revocation index.
                  </p>
                </div>
                <div className="border-t border-[#2E342F] pt-4">
                  <div className="text-xs font-mono text-[#B69868]">02 / Selective Disclosure</div>
                  <div className="text-sm font-semibold mt-1">Worker reveals only required claims using pairwise project DIDs</div>
                  <p className="text-xs text-[#B5BCB6] mt-1">
                    Unselected claims remain cryptographically blinded while the presentation stays mathematically verifiable.
                  </p>
                </div>
                <div className="border-t border-[#2E342F] pt-4">
                  <div className="text-xs font-mono text-[#B69868]">03 / Purpose-Bound Gateway</div>
                  <div className="text-sm font-semibold mt-1">Backend policy engine evaluates trust, necessity, and status freshness</div>
                  <p className="text-xs text-[#B5BCB6] mt-1">
                    Excessive fields like Aadhaar or bank details are stripped or blocked server-side; stale status lists fail closed.
                  </p>
                </div>
                <div className="border-t border-[#2E342F] pt-4">
                  <div className="text-xs font-mono text-[#B69868]">04 / Cryptographic Vault & Retention</div>
                  <div className="text-sm font-semibold mt-1">Append-only SHA-256 chain + HMAC/Ed25519 checkpoints</div>
                  <p className="text-xs text-[#B5BCB6] mt-1">
                    Independent checkpoints detect database rewrite tampering while distinguishing authorization revocation from statutory holds.
                  </p>
                </div>
              </div>
            </div>

            <div id="privacy" className="lg:col-span-6">
              <div className="rounded-lg overflow-hidden border border-[#2E342F] bg-[#1E221F]">
                <img
                  src="/src/assets/images/privacy_vault_architecture_1798267566579.jpg"
                  alt="Architectural vault representing cryptographic evidence integrity"
                  referrerPolicy="no-referrer"
                  className="w-full h-[360px] object-cover"
                />
                <div className="p-6 border-t border-[#2E342F]">
                  <div className="flex items-center gap-2 text-xs font-mono text-[#B69868] mb-2">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Zero-Trust Boundary Guarantees</span>
                  </div>
                  <p className="text-xs text-[#D0D5D0] leading-relaxed">
                    Private signing keys reside strictly in protected server memory/KMS boundaries. Worker PII is isolated from verifier views, and pairwise identifiers minimize cross-site correlation without overclaiming absolute anonymity.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Security & Worker Information */}
      <section id="security" className="max-w-[1280px] mx-auto px-6 py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-5">
            <div className="h-full rounded-lg overflow-hidden border border-[#DED9CE] bg-white flex flex-col">
              <img
                src="/src/assets/images/worker_credential_field_1798267568192.jpg"
                alt="Construction safety engineer verifying qualifications on tablet"
                referrerPolicy="no-referrer"
                className="w-full h-64 object-cover"
              />
              <div className="p-6 flex-1">
                <p className="text-xs font-mono text-[#9A7B4F] mb-1">Worker Information</p>
                <h3 className="font-display text-lg font-bold text-[#171A18] mb-2">
                  Transparent Worker Rights Under DPDP
                </h3>
                <ul className="space-y-2 text-xs text-[#4A504B]">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#143D2B] shrink-0 mt-0.5" />
                    <span>Inspect every organization and project that requested your credential claims.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#143D2B] shrink-0 mt-0.5" />
                    <span>Submit credential correction requests, disputes, and erasure grievances with human review.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#143D2B] shrink-0 mt-0.5" />
                    <span>No facial recognition, continuous GPS tracking, or automated worker scoring.</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col justify-between bg-white border border-[#DED9CE] rounded-lg p-8">
            <div>
              <p className="text-xs font-mono text-[#9A7B4F] mb-2">03. Security & ML Intelligence</p>
              <h3 className="font-display text-2xl font-bold text-[#171A18] mb-4">
                Defence-in-Depth Across Cryptography, Policy & Behavioural Monitoring
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mt-6">
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#171A18]">
                    <KeyRound className="w-4 h-4 text-[#143D2B]" />
                    <span>11-Role RBAC & Tenant Isolation</span>
                  </div>
                  <p className="text-xs text-[#5C635D] mt-1.5 leading-relaxed">
                    Every API route enforces backend role permissions and organization tenant boundaries—blocking cross-tenant probes with HTTP 403.
                  </p>
                </div>
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#171A18]">
                    <ShieldCheck className="w-4 h-4 text-[#143D2B]" />
                    <span>Isolation Forest & LOF Detection</span>
                  </div>
                  <p className="text-xs text-[#5C635D] mt-1.5 leading-relaxed">
                    Multivariate behavioural analysis flags bulk scraping, off-hours enumeration, and high denial spikes for Security Officer investigation.
                  </p>
                </div>
              </div>
            </div>

            <div id="register" className="mt-8 pt-8 border-t border-[#DED9CE]">
              <h4 className="font-display text-base font-bold text-[#171A18] mb-1">
                Organization Registration
              </h4>
              <p className="text-xs text-[#5C635D] mb-4">
                New organizations start in <span className="font-mono">pending_verification</span> and cannot issue or verify credentials until verified by governance administrators.
              </p>

              <form onSubmit={handleSubmit(handleOrgSubmit)} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#373D38] mb-1">Organization Name</label>
                  <input
                    {...register('name')}
                    placeholder="e.g. Konkan Metro Works Pvt Ltd"
                    className="w-full px-3 py-2 text-sm bg-[#F5F3EE] border border-[#DED9CE] rounded focus:outline-none focus:border-[#143D2B]"
                  />
                  {errors.name && <p className="text-xs text-[#B91C1C] mt-1">{errors.name.message}</p>}
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#373D38] mb-1">Organization Category</label>
                  <select
                    {...register('category')}
                    className="w-full px-3 py-2 text-sm bg-[#F5F3EE] border border-[#DED9CE] rounded focus:outline-none focus:border-[#143D2B]"
                  >
                    <option value="infrastructure_owner">Infrastructure Owner</option>
                    <option value="principal_contractor">Principal Contractor</option>
                    <option value="subcontractor">Subcontractor</option>
                    <option value="training_provider">Training Provider</option>
                    <option value="workforce_agency">Workforce Agency</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#373D38] mb-1">GSTIN / CIN / Accreditation Ref</label>
                  <input
                    {...register('gstinOrCin')}
                    placeholder="27AABCK1234F1Z5"
                    className="w-full px-3 py-2 text-sm bg-[#F5F3EE] border border-[#DED9CE] rounded font-mono focus:outline-none focus:border-[#143D2B]"
                  />
                  {errors.gstinOrCin && <p className="text-xs text-[#B91C1C] mt-1">{errors.gstinOrCin.message}</p>}
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#373D38] mb-1">Primary State</label>
                  <input
                    {...register('state')}
                    placeholder="Maharashtra"
                    className="w-full px-3 py-2 text-sm bg-[#F5F3EE] border border-[#DED9CE] rounded focus:outline-none focus:border-[#143D2B]"
                  />
                  {errors.state && <p className="text-xs text-[#B91C1C] mt-1">{errors.state.message}</p>}
                </div>

                <div className="sm:col-span-2 flex items-center justify-between gap-4 pt-2">
                  <span className="text-xs text-[#5C635D]">
                    Target: {isAuthenticated ? 'Live Firestore Workspace' : 'Synthetic Demonstration Sandbox'}
                  </span>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-5 py-2 text-xs font-semibold bg-[#143D2B] text-[#F5F3EE] rounded hover:bg-[#0F3022] transition-colors whitespace-nowrap"
                  >
                    {isSubmitting ? 'Submitting...' : 'Submit Registration'}
                  </button>
                </div>
              </form>

              {regStatus && (
                <div
                  className={`mt-4 p-3 rounded border text-xs ${
                    regStatus.type === 'success'
                      ? 'bg-[#EEF5F0] border-[#B6D4BE] text-[#143D2B]'
                      : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                  }`}
                >
                  {regStatus.text}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-[#DED9CE] bg-white">
        <div className="max-w-[1280px] mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#5C635D]">
          <div>NIYAMSETU – SITE TRUST · Governance-support platform for India's infrastructure workforce.</div>
          <div className="flex items-center gap-6">
            <button type="button" onClick={() => onEnterDemoPortal('organization')} className="hover:text-[#171A18]">
              Organization Portal
            </button>
            <button type="button" onClick={() => onEnterDemoPortal('worker')} className="hover:text-[#171A18]">
              Worker Portal
            </button>
            <button type="button" onClick={() => onEnterDemoPortal('auditor')} className="hover:text-[#171A18]">
              Auditor Portal
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
