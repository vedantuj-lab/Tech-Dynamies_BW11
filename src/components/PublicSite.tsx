import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  Award,
  Building2,
  CheckCircle2,
  Database,
  Eye,
  FileCheck2,
  Fingerprint,
  HardHat,
  KeyRound,
  Layers,
  Lock,
  Scale,
  ShieldCheck,
  UserCheck,
  Users,
  Zap,
} from 'lucide-react';
import type { OrganizationCategory } from '../shared/types.ts';

import heroImg from '../assets/images/hero_infrastructure_site_1798267566398.jpg';
import vaultImg from '../assets/images/privacy_vault_architecture_1798267566579.jpg';
import trainingImg from '../assets/images/training_institute_lab_1798267567770.jpg';
import workerImg from '../assets/images/worker_credential_field_1798267568192.jpg';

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
  const [activeUseCase, setActiveUseCase] = useState<number>(0);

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
          text: `Registered "${values.name} (Demo)" in the Synthetic Sandbox with trustStatus=pending_verification. Enter the Portal to inspect your record.`,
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

  const useCases = [
    {
      role: 'Infrastructure Owners & Government Authorities',
      badge: 'Owner / Rail & Highway Authorities',
      description: 'Enforce site safety compliance across dozens of contractors with zero exposure to unneeded worker PII.',
      features: ['Automated Purpose-Bound Data Exchange Gateway', 'Real-time Bitstring Status List Revocation Monitoring', 'Immutable Audit Trails in Cryptographic Evidence Vault'],
      img: heroImg,
    },
    {
      role: 'Principal EPC Contractors',
      badge: 'Main Contractor / Site Operations',
      description: 'Instantly verify subcontractor safety qualifications at gate entry without collecting paper trade certificates.',
      features: ['Ed25519 Verifiable Presentation Verification', 'Automated Minimization of Aadhaar / Bank details', 'Project Exit Access Isolation without invalidating credentials'],
      img: workerImg,
    },
    {
      role: 'Subcontractors & Specialized Agencies',
      badge: 'Subcontractor / Workforce Provider',
      description: 'Streamline workforce onboarding while retaining complete tenant isolation and legal identity protection.',
      features: ['Pairwise Pseudonymous DIDs (did:niyamsetu:pairwise:...)', 'Cross-Project Authorization Isolation', 'DPDP Act 2023 Processing Restriction Compliance'],
      img: vaultImg,
    },
    {
      role: 'Accredited Training Providers',
      badge: 'Training Institute / Certification Body',
      description: 'Issue cryptographic W3C Verifiable Credentials signed with Ed25519 keypairs and manage status lists.',
      features: ['Ed25519 Keypair Rotation & Key History Management', 'Salted SHA-256 Claim Commitment Generation', 'Instant Revocation & Suspension via Bitstring Status Lists'],
      img: trainingImg,
    },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col selection:bg-emerald-500 selection:text-slate-950">
      {/* 1. Glass Navigation Bar */}
      <header className="sticky top-0 z-40 bg-slate-950/80 backdrop-blur-xl border-b border-slate-800/80">
        <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a href="#top" className="font-display text-xl font-bold tracking-tight text-white flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center font-black text-sm text-slate-950">N</span>
            <span>NIYAMSETU</span>
            <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">Site Trust</span>
          </a>

          <nav className="hidden md:flex items-center gap-8 text-xs font-semibold text-slate-300">
            <a href="#architecture" className="hover:text-emerald-400 transition-colors">Architecture</a>
            <a href="#features" className="hover:text-emerald-400 transition-colors">Features</a>
            <a href="#how-it-works" className="hover:text-emerald-400 transition-colors">How It Works</a>
            <a href="#use-cases" className="hover:text-emerald-400 transition-colors">Use Cases</a>
            <a href="#register" className="hover:text-emerald-400 transition-colors">Register Org</a>
          </nav>

          <div className="flex items-center gap-3">
            {isAuthenticated ? (
              <button
                type="button"
                onClick={onEnterProductionWorkspace}
                className="px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-slate-950 rounded-xl transition-all shadow-lg shadow-emerald-950/50 flex items-center gap-2"
              >
                <span>Open Workspace</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onEnterDemoPortal('organization')}
                className="px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-slate-950 rounded-xl transition-all shadow-lg shadow-emerald-950/50 flex items-center gap-2"
              >
                <span>Sign In / Enter</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* 2. Hero Section */}
      <section id="top" className="relative pt-16 pb-24 px-6 bg-grad-midnight-violet overflow-hidden">
        <div className="absolute -top-32 -left-32 w-96 h-96 bg-emerald-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute top-1/2 -right-32 w-96 h-96 bg-purple-500/20 rounded-full blur-3xl pointer-events-none" />

        <div className="max-w-[1280px] mx-auto grid lg:grid-cols-12 gap-12 items-center relative z-10">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="lg:col-span-7 space-y-6"
          >
            <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-slate-900/80 border border-emerald-500/30 text-emerald-300 text-xs font-mono shadow-md">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              <span>DPDP Act 2023 & DPDP Rules 2025 Verified Platform</span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-[1.1]">
              Verify What Matters.<br />
              <span className="animated-gradient-text">Share Only What Is Authorized.</span>
            </h1>

            <p className="text-sm sm:text-base text-slate-300 max-w-2xl leading-relaxed">
              NIYAMSETU – SITE TRUST is India's privacy-preserving workforce credential exchange and cross-organizational data governance platform for major construction, metro rail, and mega-infrastructure projects.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => onEnterDemoPortal('organization')}
                className="px-6 py-3.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-xl text-xs sm:text-sm transition-all shadow-xl shadow-emerald-950/60 flex items-center gap-2.5"
              >
                <span>Explore NIYAMSETU Portals</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => onEnterDemoPortal('worker')}
                className="px-6 py-3.5 bg-slate-900/80 hover:bg-slate-800 text-slate-100 font-semibold rounded-xl text-xs sm:text-sm border border-slate-700 transition-all flex items-center gap-2"
              >
                <Fingerprint className="w-4 h-4 text-emerald-400" />
                <span>Worker Credential Wallet</span>
              </button>
            </div>

            {/* Stats Ticker */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-8 border-t border-slate-800/80">
              <div>
                <div className="font-display text-2xl font-black text-white">100%</div>
                <div className="text-[11px] text-slate-400 font-medium mt-0.5">Zero-Trust Privacy</div>
              </div>
              <div>
                <div className="font-display text-2xl font-black text-emerald-400">11 Roles</div>
                <div className="text-[11px] text-slate-400 font-medium mt-0.5">RBAC/ABAC Matrix</div>
              </div>
              <div>
                <div className="font-display text-2xl font-black text-sky-400">31 Tables</div>
                <div className="text-[11px] text-slate-400 font-medium mt-0.5">Normalized Postgres</div>
              </div>
              <div>
                <div className="font-display text-2xl font-black text-purple-400">0.22 ms</div>
                <div className="text-[11px] text-slate-400 font-medium mt-0.5">ML Anomaly Scoring</div>
              </div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="lg:col-span-5 relative"
          >
            <div className="relative rounded-2xl overflow-hidden border border-slate-700/80 shadow-2xl glass-panel p-2">
              <img
                src={heroImg}
                alt="Infrastructure Construction Site Safety Verification"
                className="w-full h-80 sm:h-96 object-cover rounded-xl"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/20 to-transparent rounded-xl" />
              <div className="absolute bottom-6 left-6 right-6 p-4 rounded-xl bg-slate-900/90 backdrop-blur border border-slate-700/80 text-xs">
                <div className="flex items-center justify-between text-emerald-400 font-mono font-bold mb-1">
                  <span>SITE GATE COMPLIANCE ACTIVE</span>
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                </div>
                <p className="text-slate-300">
                  Worker ID <span className="font-mono text-white">WRK-DEMO-0001</span> verified height safety qualification via Ed25519 selective disclosure presentation.
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 3. Construction Showcase Grid */}
      <section id="architecture" className="py-20 px-6 bg-slate-900 border-y border-slate-800">
        <div className="max-w-[1280px] mx-auto space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <h2 className="font-display text-3xl font-extrabold text-white">
              Built for India's Infrastructure Mega-Projects
            </h2>
            <p className="text-xs sm:text-sm text-slate-400">
              Cross-organizational verification across metro lines, highways, power plants, and industrial complexes without compromising privacy.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            <div className="glass-card rounded-2xl p-5 space-y-4">
              <img src={workerImg} alt="Site Gate Verification" className="w-full h-48 object-cover rounded-xl" />
              <div>
                <span className="text-[10px] font-mono font-bold text-emerald-400 uppercase tracking-wider">Gate Safety Verification</span>
                <h3 className="font-display text-base font-bold text-white mt-1">Site Induction & Safety Credentials</h3>
                <p className="text-xs text-slate-400 mt-1">
                  Instant gate entry verification using W3C Verifiable Credentials and Salted SHA-256 claim commitments.
                </p>
              </div>
            </div>

            <div className="glass-card rounded-2xl p-5 space-y-4">
              <img src={vaultImg} alt="Cryptographic Vault" className="w-full h-48 object-cover rounded-xl" />
              <div>
                <span className="text-[10px] font-mono font-bold text-purple-400 uppercase tracking-wider">Cryptographic Evidence Vault</span>
                <h3 className="font-display text-base font-bold text-white mt-1">SHA-256 Append-Only Audit Chains</h3>
                <p className="text-xs text-slate-400 mt-1">
                  Sequence-linked hash chains and HMAC-SHA256 signed checkpoints guarantee tamper-proof audit trails.
                </p>
              </div>
            </div>

            <div className="glass-card rounded-2xl p-5 space-y-4 sm:col-span-2 lg:col-span-1">
              <img src={trainingImg} alt="Training Academy" className="w-full h-48 object-cover rounded-xl" />
              <div>
                <span className="text-[10px] font-mono font-bold text-amber-400 uppercase tracking-wider">Trusted Issuer Registry</span>
                <h3 className="font-display text-base font-bold text-white mt-1">Accredited Training Institutes</h3>
                <p className="text-xs text-slate-400 mt-1">
                  Ed25519 signing key management, key rotation history, and category-level credential authorization.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Feature Deep Dive (10 Cards) */}
      <section id="features" className="py-20 px-6 bg-slate-950">
        <div className="max-w-[1280px] mx-auto space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <h2 className="font-display text-3xl font-extrabold text-white">
              Enterprise Governance & Security Features
            </h2>
            <p className="text-xs sm:text-sm text-slate-400">
              Engineered with modern cryptography, zero-trust RBAC/ABAC policy decision engines, and real-time security intelligence.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            <div className="glass-card p-6 rounded-2xl space-y-3 border-t-2 border-t-emerald-500">
              <Award className="w-8 h-8 text-emerald-400" />
              <h3 className="font-display text-base font-bold text-white">Workforce Credential Exchange</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Issue and store tamper-evident safety training, site induction, equipment operation, and trade qualification credentials.
              </p>
            </div>

            <div className="glass-card p-6 rounded-2xl space-y-3 border-t-2 border-t-sky-500">
              <Eye className="w-8 h-8 text-sky-400" />
              <h3 className="font-display text-base font-bold text-white">Selective Disclosure Engine</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Workers share only necessary qualification claims without exposing personal identity documents or unnecessary PII.
              </p>
            </div>

            <div className="glass-card p-6 rounded-2xl space-y-3 border-t-2 border-t-purple-500">
              <ShieldCheck className="w-8 h-8 text-purple-400" />
              <h3 className="font-display text-base font-bold text-white">Purpose-Bound Exchange Gateway</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Evaluates requester, recipient, project, lawful basis, data necessity, and expiry before granting data access.
              </p>
            </div>

            <div className="glass-card p-6 rounded-2xl space-y-3 border-t-2 border-t-amber-500">
              <KeyRound className="w-8 h-8 text-amber-400" />
              <h3 className="font-display text-base font-bold text-white">Trusted Issuer Registry</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Maintains accredited training providers, Ed25519 signing key history, key rotation, and category authorization boundaries.
              </p>
            </div>

            <div className="glass-card p-6 rounded-2xl space-y-3 border-t-2 border-t-rose-500">
              <Zap className="w-8 h-8 text-rose-400" />
              <h3 className="font-display text-base font-bold text-white">Bitstring Revocation Sync</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Real-time W3C Bitstring Status List synchronization with fail-closed freshness policies for stale status handling.
              </p>
            </div>

            <div className="glass-card p-6 rounded-2xl space-y-3 border-t-2 border-t-cyan-500">
              <Database className="w-8 h-8 text-cyan-400" />
              <h3 className="font-display text-base font-bold text-white">Cryptographic Evidence Vault</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                SHA-256 sequence-linked hash chains and HMAC signed checkpoints ensure all decisions remain independently verifiable.
              </p>
            </div>

            <div className="glass-card p-6 rounded-2xl space-y-3 border-t-2 border-t-teal-500">
              <Scale className="w-8 h-8 text-teal-400" />
              <h3 className="font-display text-base font-bold text-white">Privacy Governance Engine</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Clause-by-clause assessment of DPDP Act 2023, DPDP Rules 2025, and CERT-In directions readiness.
              </p>
            </div>

            <div className="glass-card p-6 rounded-2xl space-y-3 border-t-2 border-t-indigo-500">
              <Activity className="w-8 h-8 text-indigo-400" />
              <h3 className="font-display text-base font-bold text-white">Behavioural Security Intelligence</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Isolation Forest and LOF ML scoring detect abnormal access spikes and probe attempts for Security Officer human review.
              </p>
            </div>

            <div className="glass-card p-6 rounded-2xl space-y-3 border-t-2 border-t-emerald-400">
              <UserCheck className="w-8 h-8 text-emerald-300" />
              <h3 className="font-display text-base font-bold text-white">Worker Rights & Dispute Portal</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Dedicated worker portal for inspecting data-sharing history, submitting correction grievances, and configuring privacy.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Organization Use Cases */}
      <section id="use-cases" className="py-20 px-6 bg-slate-900 border-t border-slate-800">
        <div className="max-w-[1280px] mx-auto space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <h2 className="font-display text-3xl font-extrabold text-white">
              Tailored Workflows for Every Stakeholder
            </h2>
            <p className="text-xs sm:text-sm text-slate-400">
              Dedicated, permission-gated experiences built for infrastructure authorities, EPC contractors, training academies, and workers.
            </p>
          </div>

          <div className="grid lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-5 space-y-3">
              {useCases.map((uc, idx) => (
                <button
                  key={uc.role}
                  type="button"
                  onClick={() => setActiveUseCase(idx)}
                  className={`w-full p-4 rounded-xl text-left border transition-all ${
                    activeUseCase === idx
                      ? 'bg-emerald-500/10 border-emerald-500 text-white shadow-lg'
                      : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <div className="text-xs font-mono font-bold text-emerald-400">{uc.badge}</div>
                  <div className="font-display text-sm font-bold mt-1">{uc.role}</div>
                </button>
              ))}
            </div>

            <div className="lg:col-span-7 glass-panel p-6 sm:p-8 rounded-2xl border border-slate-700/80 space-y-6">
              <img
                src={useCases[activeUseCase].img}
                alt={useCases[activeUseCase].role}
                className="w-full h-64 object-cover rounded-xl"
              />
              <div>
                <h3 className="font-display text-xl font-bold text-white">{useCases[activeUseCase].role}</h3>
                <p className="text-xs sm:text-sm text-slate-300 mt-2 leading-relaxed">
                  {useCases[activeUseCase].description}
                </p>
              </div>

              <div className="space-y-2">
                {useCases[activeUseCase].features.map((feat) => (
                  <div key={feat} className="flex items-center gap-2.5 text-xs text-slate-200">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{feat}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Interactive Organization Registration Form */}
      <section id="register" className="py-20 px-6 bg-slate-950 border-t border-slate-800">
        <div className="max-w-2xl mx-auto space-y-8">
          <div className="text-center space-y-2">
            <span className="text-xs font-mono text-emerald-400 font-bold uppercase tracking-wider">Enterprise Onboarding</span>
            <h2 className="font-display text-3xl font-extrabold text-white">Register Your Organization</h2>
            <p className="text-xs text-slate-400">
              Submit legal onboarding details to receive initial trust status <span className="font-mono text-amber-400">pending_verification</span>.
            </p>
          </div>

          <form onSubmit={handleSubmit(handleOrgSubmit)} className="glass-panel p-6 sm:p-8 rounded-2xl border border-slate-700/80 space-y-4">
            {regStatus && (
              <div className={`p-4 rounded-xl text-xs ${regStatus.type === 'success' ? 'bg-emerald-950/60 border border-emerald-500/40 text-emerald-200' : 'bg-rose-950/60 border border-rose-500/40 text-rose-200'}`}>
                {regStatus.text}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Organization Legal Name</label>
              <input
                type="text"
                {...register('name')}
                placeholder="e.g. Maharashtra Metro Construction Ltd"
                className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
              />
              {errors.name && <p className="text-[11px] text-rose-400 mt-1">{errors.name.message}</p>}
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Organization Category</label>
                <select
                  {...register('category')}
                  className="w-full px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                >
                  <option value="infrastructure_owner">Infrastructure Owner</option>
                  <option value="principal_contractor">Principal Contractor</option>
                  <option value="subcontractor">Subcontractor</option>
                  <option value="training_provider">Training Provider</option>
                  <option value="workforce_agency">Workforce Agency</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">GSTIN / CIN / Accreditation ID</label>
                <input
                  type="text"
                  {...register('gstinOrCin')}
                  placeholder="27AAACM1234F1Z5"
                  className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                />
                {errors.gstinOrCin && <p className="text-[11px] text-rose-400 mt-1">{errors.gstinOrCin.message}</p>}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Primary State of Operation</label>
              <input
                type="text"
                {...register('state')}
                placeholder="Maharashtra"
                className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-xl text-xs transition-all shadow-xl shadow-emerald-950/60 flex items-center justify-center gap-2"
            >
              <Building2 className="w-4 h-4" />
              <span>{isSubmitting ? 'Registering Organization...' : 'Submit Organization Registration'}</span>
            </button>
          </form>
        </div>
      </section>

      {/* 7. Final Call To Action */}
      <section className="py-16 px-6 bg-grad-forest-mint border-t border-slate-800 text-center relative overflow-hidden">
        <div className="max-w-3xl mx-auto space-y-6 relative z-10">
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-white">
            Ready to Experience Zero-Trust Workforce Credential Exchange?
          </h2>
          <p className="text-xs sm:text-sm text-emerald-100 max-w-xl mx-auto">
            Explore pre-verified demonstration environments across all 11 actor roles or connect your live workspace.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
            <button
              type="button"
              onClick={() => onEnterDemoPortal('organization')}
              className="px-6 py-3 bg-slate-950 hover:bg-slate-900 text-emerald-400 font-bold rounded-xl text-xs transition-all shadow-xl flex items-center gap-2"
            >
              <span>Launch Demo Portal</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* 8. Footer */}
      <footer className="py-10 px-6 bg-slate-950 border-t border-slate-900 text-slate-400 text-xs">
        <div className="max-w-[1280px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 font-display font-bold text-white">
            <span className="w-6 h-6 rounded bg-emerald-600 flex items-center justify-center text-slate-950 font-black text-xs">N</span>
            <span>NIYAMSETU – SITE TRUST</span>
          </div>
          <p className="text-[11px] text-slate-500">
            © 2026 NIYAMSETU. DPDP Act 2023 & DPDP Rules 2025 Compliant Architecture.
          </p>
        </div>
      </footer>
    </div>
  );
};
