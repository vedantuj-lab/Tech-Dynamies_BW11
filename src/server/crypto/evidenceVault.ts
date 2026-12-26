import crypto from 'node:crypto';
import type { EvidenceRecord, UserRole, VaultCheckpoint } from '../../shared/types.ts';

// Protected key management boundary: HMAC secret & Ed25519 checkpoint key never enter database tables
const VAULT_HMAC_SECRET =
  process.env['EVIDENCE_VAULT_HMAC_SECRET'] && process.env['EVIDENCE_VAULT_HMAC_SECRET'].length >= 16
    ? process.env['EVIDENCE_VAULT_HMAC_SECRET']
    : crypto.randomBytes(32).toString('hex');

const vaultKeyPair = crypto.generateKeyPairSync('ed25519');
const VAULT_CHECKPOINT_PUBLIC_PEM = vaultKeyPair.publicKey.export({ type: 'spki', format: 'pem' }).toString();

export function sha256(data: string): string {
  return crypto.createHash('sha256').update(data, 'utf8').digest('hex');
}

export class CryptographicEvidenceVault {
  private records: EvidenceRecord[] = [];
  private checkpoints: VaultCheckpoint[] = [];

  public append(params: {
    eventType: string;
    actorId: string;
    actorRole: UserRole;
    orgId: string;
    summary: string;
    payload: unknown;
    timestamp?: string;
  }): EvidenceRecord {
    const sequence = this.records.length + 1;
    const prevHash = this.records.length > 0 ? this.records[this.records.length - 1].recordHash : 'GENESIS_0000000000000000';
    const timestamp = params.timestamp ?? new Date().toISOString();
    const payloadHash = sha256(JSON.stringify(params.payload));
    const canonicalBody = JSON.stringify({
      sequence,
      eventType: params.eventType,
      actorId: params.actorId,
      actorRole: params.actorRole,
      orgId: params.orgId,
      summary: params.summary,
      payloadHash,
      prevHash,
      timestamp,
    });
    const recordHash = sha256(canonicalBody);

    const record: EvidenceRecord = {
      id: `EV-${String(sequence).padStart(5, '0')}`,
      sequence,
      eventType: params.eventType,
      actorId: params.actorId,
      actorRole: params.actorRole,
      orgId: params.orgId,
      summary: params.summary,
      payloadHash,
      prevHash,
      recordHash,
      timestamp,
    };

    this.records.push(record);
    return record;
  }

  public createSignedCheckpoint(): VaultCheckpoint {
    const latest = this.records[this.records.length - 1];
    const upToSequence = latest ? latest.sequence : 0;
    const headHash = latest ? latest.recordHash : 'GENESIS_0000000000000000';
    const createdAt = new Date().toISOString();
    const checkpointId = `CHK-${String(this.checkpoints.length + 1).padStart(4, '0')}`;
    const message = `${checkpointId}::${upToSequence}::${headHash}::${createdAt}`;

    const hmacSignature = crypto.createHmac('sha256', VAULT_HMAC_SECRET).update(message, 'utf8').digest('hex');
    const ed25519Signature = crypto.sign(null, Buffer.from(message, 'utf8'), vaultKeyPair.privateKey).toString('base64url');

    const checkpoint: VaultCheckpoint = {
      checkpointId,
      upToSequence,
      headHash,
      hmacSignature,
      ed25519Signature,
      createdAt,
    };
    this.checkpoints.push(checkpoint);
    return checkpoint;
  }

  public verifyIntegrity(recordsToCheck: EvidenceRecord[] = this.records): {
    intact: boolean;
    checkedRecords: number;
    checkedCheckpoints: number;
    brokenAtSequence: number | null;
    checkpointMismatchId: string | null;
    reason: string;
    publicKeyPem: string;
  } {
    let expectedPrev = 'GENESIS_0000000000000000';
    for (const rec of recordsToCheck) {
      if (rec.prevHash !== expectedPrev) {
        return {
          intact: false,
          checkedRecords: recordsToCheck.length,
          checkedCheckpoints: this.checkpoints.length,
          brokenAtSequence: rec.sequence,
          checkpointMismatchId: null,
          reason: `Hash chain break at sequence #${rec.sequence} (${rec.id}): prevHash mismatch.`,
          publicKeyPem: VAULT_CHECKPOINT_PUBLIC_PEM,
        };
      }
      const recomputed = sha256(
        JSON.stringify({
          sequence: rec.sequence,
          eventType: rec.eventType,
          actorId: rec.actorId,
          actorRole: rec.actorRole,
          orgId: rec.orgId,
          summary: rec.summary,
          payloadHash: rec.payloadHash,
          prevHash: rec.prevHash,
          timestamp: rec.timestamp,
        })
      );
      if (recomputed !== rec.recordHash) {
        return {
          intact: false,
          checkedRecords: recordsToCheck.length,
          checkedCheckpoints: this.checkpoints.length,
          brokenAtSequence: rec.sequence,
          checkpointMismatchId: null,
          reason: `Record content tampering detected at sequence #${rec.sequence} (${rec.id}): SHA-256 mismatch.`,
          publicKeyPem: VAULT_CHECKPOINT_PUBLIC_PEM,
        };
      }
      expectedPrev = rec.recordHash;
    }

    // Verify independent signed checkpoints against the record list (prevents full-DB rewrite attacks)
    for (const chk of this.checkpoints) {
      const message = `${chk.checkpointId}::${chk.upToSequence}::${chk.headHash}::${chk.createdAt}`;
      const expectedHmac = crypto.createHmac('sha256', VAULT_HMAC_SECRET).update(message, 'utf8').digest('hex');
      const sigOk = crypto.verify(
        null,
        Buffer.from(message, 'utf8'),
        vaultKeyPair.publicKey,
        Buffer.from(chk.ed25519Signature, 'base64url')
      );
      if (chk.hmacSignature !== expectedHmac || !sigOk) {
        return {
          intact: false,
          checkedRecords: recordsToCheck.length,
          checkedCheckpoints: this.checkpoints.length,
          brokenAtSequence: null,
          checkpointMismatchId: chk.checkpointId,
          reason: `Checkpoint signature invalid at ${chk.checkpointId}.`,
          publicKeyPem: VAULT_CHECKPOINT_PUBLIC_PEM,
        };
      }
      if (chk.upToSequence > 0) {
        const matched = recordsToCheck.find((r) => r.sequence === chk.upToSequence);
        if (!matched || matched.recordHash !== chk.headHash) {
          return {
            intact: false,
            checkedRecords: recordsToCheck.length,
            checkedCheckpoints: this.checkpoints.length,
            brokenAtSequence: chk.upToSequence,
            checkpointMismatchId: chk.checkpointId,
            reason: `Signed checkpoint ${chk.checkpointId} detected a rewrite of historical record #${chk.upToSequence}.`,
            publicKeyPem: VAULT_CHECKPOINT_PUBLIC_PEM,
          };
        }
      }
    }

    return {
      intact: true,
      checkedRecords: recordsToCheck.length,
      checkedCheckpoints: this.checkpoints.length,
      brokenAtSequence: null,
      checkpointMismatchId: null,
      reason: `All ${recordsToCheck.length} append-only records and ${this.checkpoints.length} signed checkpoints verified intact.`,
      publicKeyPem: VAULT_CHECKPOINT_PUBLIC_PEM,
    };
  }

  public getRecords(): EvidenceRecord[] {
    return [...this.records];
  }

  public getCheckpoints(): VaultCheckpoint[] {
    return [...this.checkpoints];
  }
}
