import crypto from 'node:crypto';
import type {
  CredentialCategory,
  SaltedClaimCommitment,
  SelectiveDisclosurePresentation,
  TrustedIssuerRecord,
  VerifiableCredentialW3C,
  VerificationResult,
} from '../../shared/types.ts';
import { BitstringStatusListManager } from './statusList.ts';

// Private keys stay strictly in server-side memory (never persisted to DB tables or serialized to API responses)
const privateKeyVault = new Map<string, crypto.KeyObject>();

export function generateIssuerKeyPair(issuerOrgId: string, keyId: string): {
  keyId: string;
  algorithm: 'Ed25519';
  publicKeyPem: string;
  createdAt: string;
} {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const fullKeyId = `${issuerOrgId}#${keyId}`;
  privateKeyVault.set(fullKeyId, privateKey);
  const publicKeyPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  return {
    keyId: fullKeyId,
    algorithm: 'Ed25519',
    publicKeyPem,
    createdAt: new Date().toISOString(),
  };
}

export function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

export function computeClaimCommitment(claimName: string, value: string | number | boolean, salt: string): string {
  return sha256Hex(`${salt}::${claimName}::${JSON.stringify(value)}`);
}

export function issueVerifiableCredential(params: {
  credentialId: string;
  issuer: TrustedIssuerRecord;
  workerId: string;
  pairwiseDid: string;
  category: CredentialCategory;
  claims: Record<string, string | number | boolean>;
  issuanceDate?: string;
  expirationDate: string;
  statusListIndex: number;
  statusListId: string;
  isSyntheticDemo: boolean;
}): VerifiableCredentialW3C {
  const { issuer } = params;
  if (issuer.trustStatus !== 'verified') {
    throw new Error(`Issuer ${issuer.orgName} is not in verified trust status.`);
  }
  if (!issuer.authorizedCategories.includes(params.category)) {
    throw new Error(`Issuer ${issuer.orgName} is not authorized to issue category '${params.category}'.`);
  }

  const privateKey = privateKeyVault.get(issuer.activeKeyId);
  if (!privateKey) {
    throw new Error(`Active signing key ${issuer.activeKeyId} unavailable in protected key store.`);
  }

  const issuanceDate = params.issuanceDate ?? new Date().toISOString();
  const commitments: SaltedClaimCommitment[] = Object.entries(params.claims).map(([claimName, value]) => {
    const salt = crypto.randomBytes(16).toString('hex');
    return {
      claimName,
      salt,
      commitmentHash: computeClaimCommitment(claimName, value, salt),
    };
  });

  // Canonical commitment root payload signed by the issuer's Ed25519 private key
  const signedPayloadObj = {
    id: params.credentialId,
    issuerOrgId: issuer.orgId,
    keyId: issuer.activeKeyId,
    subjectDid: params.pairwiseDid,
    category: params.category,
    issuanceDate,
    expirationDate: params.expirationDate,
    statusListIndex: params.statusListIndex,
    commitments: commitments.map((c) => ({ claimName: c.claimName, commitmentHash: c.commitmentHash })),
  };
  const signedCommitmentRoot = sha256Hex(JSON.stringify(signedPayloadObj));
  const signature = crypto.sign(null, Buffer.from(signedCommitmentRoot, 'utf8'), privateKey).toString('base64url');

  return {
    '@context': [
      'https://www.w3.org/2018/credentials/v1',
      'https://w3id.org/vc/status-list/2021/v1',
      'https://niyamsetu.gov.in/schemas/workforce-vc/v1',
    ],
    id: params.credentialId,
    type: ['VerifiableCredential', 'WorkforceQualificationCredential'],
    issuer: {
      id: `did:niyamsetu:org:${issuer.orgId}`,
      name: issuer.orgName,
      keyId: issuer.activeKeyId,
    },
    issuanceDate,
    expirationDate: params.expirationDate,
    credentialSubject: {
      id: params.pairwiseDid,
      workerId: params.workerId,
      category: params.category,
      claims: params.claims,
    },
    credentialStatus: {
      id: `${params.statusListId}#${params.statusListIndex}`,
      type: 'BitstringStatusListEntry',
      statusPurpose: 'revocation',
      statusListIndex: params.statusListIndex,
      statusListCredential: params.statusListId,
    },
    selectiveDisclosure: {
      scheme: 'Salted-SHA256-Commitment-Ed25519-v1',
      commitments,
    },
    proof: {
      type: 'Ed25519Signature2020',
      created: issuanceDate,
      verificationMethod: issuer.activeKeyId,
      proofPurpose: 'assertionMethod',
      proofValue: signature,
      signedCommitmentRoot,
    },
    lifecycleStatus: 'active',
    isSyntheticDemo: params.isSyntheticDemo,
  };
}

export function createSelectiveDisclosurePresentation(params: {
  credential: VerifiableCredentialW3C;
  disclosedClaimNames: string[];
  verifierOrgId: string;
  projectId: string;
  nonce?: string;
}): SelectiveDisclosurePresentation {
  const { credential, disclosedClaimNames } = params;
  const disclosedSet = new Set(disclosedClaimNames);

  const revealedClaims: SelectiveDisclosurePresentation['revealedClaims'] = [];
  const hiddenClaimNames: string[] = [];

  for (const commitment of credential.selectiveDisclosure.commitments) {
    if (disclosedSet.has(commitment.claimName)) {
      const value = credential.credentialSubject.claims[commitment.claimName];
      if (value !== undefined) {
        revealedClaims.push({
          claimName: commitment.claimName,
          value,
          salt: commitment.salt,
        });
      }
    } else {
      hiddenClaimNames.push(commitment.claimName);
    }
  }

  return {
    '@context': [
      'https://www.w3.org/2018/credentials/v1',
      'https://niyamsetu.gov.in/schemas/selective-disclosure/v1',
    ],
    type: ['VerifiablePresentation', 'SelectiveDisclosurePresentation'],
    holderPairwiseDid: credential.credentialSubject.id,
    verifierOrgId: params.verifierOrgId,
    projectId: params.projectId,
    nonce: params.nonce ?? crypto.randomBytes(12).toString('hex'),
    revealedClaims,
    hiddenClaimNames,
    credentialEnvelope: {
      id: credential.id,
      issuer: credential.issuer,
      issuanceDate: credential.issuanceDate,
      expirationDate: credential.expirationDate,
      category: credential.credentialSubject.category,
      credentialStatus: credential.credentialStatus,
      // Strip salts from commitments so hidden claims cannot be brute-forced or read!
      commitments: credential.selectiveDisclosure.commitments.map((c) => ({
        claimName: c.claimName,
        salt: '[REDACTED]',
        commitmentHash: c.commitmentHash,
      })),
      proof: credential.proof,
    },
    createdAt: new Date().toISOString(),
  };
}

export function verifyPresentation(params: {
  presentation: SelectiveDisclosurePresentation;
  issuersByOrgId: Map<string, TrustedIssuerRecord>;
  statusListManager: BitstringStatusListManager;
  now?: Date;
  overrideStatusListSyncedAt?: string;
}): VerificationResult {
  const { presentation, issuersByOrgId, statusListManager } = params;
  const now = params.now ?? new Date();
  const env = presentation.credentialEnvelope;
  const reasons: string[] = [];

  const issuerOrgId = env.issuer.id.replace('did:niyamsetu:org:', '');
  const issuer = issuersByOrgId.get(issuerOrgId);

  const issuerTrusted = Boolean(issuer && issuer.trustStatus === 'verified');
  if (!issuer) {
    reasons.push(`Issuer '${issuerOrgId}' is not registered in the Trusted Issuer Registry.`);
  } else if (issuer.trustStatus !== 'verified') {
    reasons.push(`Issuer '${issuer.orgName}' trust status is '${issuer.trustStatus}' (not verified).`);
  }

  const issuerAuthorizedForCategory = Boolean(
    issuer && issuer.authorizedCategories.includes(env.category)
  );
  if (issuer && !issuerAuthorizedForCategory) {
    reasons.push(
      `Issuer '${issuer.orgName}' is NOT authorized to issue category '${env.category}'. A valid signature alone does not grant category authority.`
    );
  }

  // 1. Verify Ed25519 signature using registered public key
  let signatureValid = false;
  if (issuer) {
    const keyRecord = issuer.keys.find((k) => k.keyId === env.proof.verificationMethod && k.status !== 'revoked');
    if (!keyRecord) {
      reasons.push(`Verification key '${env.proof.verificationMethod}' is missing or revoked.`);
    } else {
      try {
        const expectedRootPayload = {
          id: env.id,
          issuerOrgId: issuer.orgId,
          keyId: env.issuer.keyId,
          subjectDid: presentation.holderPairwiseDid,
          category: env.category,
          issuanceDate: env.issuanceDate,
          expirationDate: env.expirationDate,
          statusListIndex: env.credentialStatus.statusListIndex,
          commitments: env.commitments.map((c) => ({
            claimName: c.claimName,
            commitmentHash: c.commitmentHash,
          })),
        };
        const recomputedRoot = sha256Hex(JSON.stringify(expectedRootPayload));
        if (recomputedRoot !== env.proof.signedCommitmentRoot) {
          reasons.push('Credential envelope root hash mismatch (tampered metadata or commitments).');
        } else {
          const publicKey = crypto.createPublicKey(keyRecord.publicKeyPem);
          signatureValid = crypto.verify(
            null,
            Buffer.from(env.proof.signedCommitmentRoot, 'utf8'),
            publicKey,
            Buffer.from(env.proof.proofValue, 'base64url')
          );
          if (!signatureValid) {
            reasons.push('Ed25519 cryptographic signature verification failed.');
          }
        }
      } catch {
        reasons.push('Malformed cryptographic signature or public key.');
      }
    }
  }

  // 2. Verify each disclosed claim against its signed salted commitment
  let commitmentsVerified = true;
  if (presentation.revealedClaims.length === 0) {
    reasons.push('No claims were disclosed in the presentation.');
    commitmentsVerified = false;
  }
  for (const revealed of presentation.revealedClaims) {
    const commitment = env.commitments.find((c) => c.claimName === revealed.claimName);
    if (!commitment) {
      commitmentsVerified = false;
      reasons.push(`Revealed claim '${revealed.claimName}' has no signed commitment.`);
      break;
    }
    const checkHash = computeClaimCommitment(revealed.claimName, revealed.value, revealed.salt);
    if (checkHash !== commitment.commitmentHash) {
      commitmentsVerified = false;
      reasons.push(`Salted SHA-256 commitment verification failed for claim '${revealed.claimName}'.`);
      break;
    }
  }

  // 3. Check expiry
  const expDate = new Date(env.expirationDate);
  const notExpired = !Number.isNaN(expDate.getTime()) && expDate.getTime() > now.getTime();
  if (!notExpired) {
    reasons.push(`Credential expired on ${env.expirationDate}.`);
  }

  // 4. Check W3C Bitstring Status List & Freshness
  const { stale, ageSeconds } = statusListManager.isStale(now, params.overrideStatusListSyncedAt);
  let statusCheckOutcome: VerificationResult['statusCheckOutcome'] = 'ACTIVE';
  if (stale) {
    statusCheckOutcome = 'STALE_STATUS_LIST';
    reasons.push(
      `Status list is stale (last synced ${ageSeconds}s ago; max freshness ${statusListManager.getSnapshot().maxAgeSeconds}s). Failing closed / routing to manual review.`
    );
  } else {
    const encoded = statusListManager.encodeList();
    const bitState = BitstringStatusListManager.decodeBitAt(encoded, env.credentialStatus.statusListIndex);
    if (bitState === 1) {
      statusCheckOutcome = 'REVOKED';
      reasons.push(`Credential status index #${env.credentialStatus.statusListIndex} is REVOKED in Bitstring Status List.`);
    } else if (bitState === 2) {
      statusCheckOutcome = 'SUSPENDED';
      reasons.push(`Credential status index #${env.credentialStatus.statusListIndex} is SUSPENDED in Bitstring Status List.`);
    }
  }

  const allChecksPass =
    signatureValid &&
    issuerTrusted &&
    issuerAuthorizedForCategory &&
    notExpired &&
    commitmentsVerified &&
    statusCheckOutcome === 'ACTIVE';

  let policyAction: VerificationResult['policyAction'] = 'ACCEPT';
  if (!allChecksPass) {
    if (
      signatureValid &&
      commitmentsVerified &&
      notExpired &&
      (statusCheckOutcome === 'STALE_STATUS_LIST' || !issuerTrusted)
    ) {
      policyAction = 'HUMAN_REVIEW';
    } else {
      policyAction = 'REJECT';
    }
  }

  if (allChecksPass) {
    reasons.push(
      `Cryptographically verified Ed25519 signature, salted selective-disclosure commitments (${presentation.revealedClaims.length} disclosed, ${presentation.hiddenClaimNames.length} hidden), category authorization, and fresh Bitstring Status List.`
    );
  }

  return {
    valid: allChecksPass,
    signatureValid,
    issuerTrusted,
    issuerAuthorizedForCategory,
    notExpired,
    statusCheckOutcome,
    commitmentsVerified,
    revealedClaimCount: presentation.revealedClaims.length,
    hiddenClaimCount: presentation.hiddenClaimNames.length,
    policyAction,
    reasons,
    verifiedAt: now.toISOString(),
  };
}
