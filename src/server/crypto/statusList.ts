import zlib from 'node:zlib';

export type BitstringState = 0 | 1 | 2; // 0 = Active (00), 1 = Revoked (01), 2 = Suspended (10)

export interface BitstringStatusListState {
  id: string;
  version: number;
  maxEntries: number;
  lastSyncedAt: string;
  maxAgeSeconds: number;
  encodedList: string;
  statusCounts: {
    active: number;
    revoked: number;
    suspended: number;
  };
}

export class BitstringStatusListManager {
  private readonly listId: string;
  private readonly maxEntries: number;
  private readonly bits: Uint8Array;
  private version = 1;
  private lastSyncedAt: Date;
  private maxAgeSeconds: number;
  private allocatedCount = 0;

  constructor(listId = 'urn:niyamsetu:statuslist:2026:main', maxEntries = 2048, maxAgeSeconds = 300) {
    this.listId = listId;
    this.maxEntries = maxEntries;
    // 2 bits per entry -> 4 entries per byte
    this.bits = new Uint8Array(Math.ceil(maxEntries / 4));
    this.lastSyncedAt = new Date();
    this.maxAgeSeconds = maxAgeSeconds;
  }

  public allocateIndex(): number {
    const idx = this.allocatedCount;
    if (idx >= this.maxEntries) {
      throw new Error('Status list capacity exceeded.');
    }
    this.allocatedCount += 1;
    return idx;
  }

  public setStatus(index: number, state: BitstringState): void {
    if (index < 0 || index >= this.maxEntries) {
      throw new Error(`Invalid statusListIndex: ${index}`);
    }
    const byteIdx = Math.floor(index / 4);
    const bitShift = (index % 4) * 2;
    const clearMask = ~(0b11 << bitShift);
    this.bits[byteIdx] = (this.bits[byteIdx] & clearMask) | ((state & 0b11) << bitShift);
    this.version += 1;
    this.lastSyncedAt = new Date();
  }

  public getStatus(index: number): BitstringState {
    if (index < 0 || index >= this.maxEntries) {
      return 1; // fail-closed
    }
    const byteIdx = Math.floor(index / 4);
    const bitShift = (index % 4) * 2;
    const val = (this.bits[byteIdx] >> bitShift) & 0b11;
    if (val === 1 || val === 2) return val;
    return 0;
  }

  public encodeList(): string {
    const compressed = zlib.gzipSync(Buffer.from(this.bits));
    return compressed.toString('base64url');
  }

  public static decodeBitAt(encodedList: string, index: number): BitstringState {
    const raw = zlib.gunzipSync(Buffer.from(encodedList, 'base64url'));
    const byteIdx = Math.floor(index / 4);
    if (byteIdx >= raw.length) return 1;
    const bitShift = (index % 4) * 2;
    const val = (raw[byteIdx] >> bitShift) & 0b11;
    if (val === 1 || val === 2) return val;
    return 0;
  }

  public isStale(now = new Date(), overrideLastSyncedAt?: string): { stale: boolean; ageSeconds: number } {
    const syncedTime = overrideLastSyncedAt ? new Date(overrideLastSyncedAt) : this.lastSyncedAt;
    const ageSeconds = Math.max(0, Math.floor((now.getTime() - syncedTime.getTime()) / 1000));
    return {
      stale: ageSeconds > this.maxAgeSeconds,
      ageSeconds,
    };
  }

  public syncNow(): void {
    this.lastSyncedAt = new Date();
  }

  public simulateStaleForAudit(secondsAgo: number): void {
    this.lastSyncedAt = new Date(Date.now() - secondsAgo * 1000);
  }

  public getSnapshot(): BitstringStatusListState {
    let active = 0;
    let revoked = 0;
    let suspended = 0;
    for (let i = 0; i < this.allocatedCount; i += 1) {
      const s = this.getStatus(i);
      if (s === 0) active += 1;
      else if (s === 1) revoked += 1;
      else suspended += 1;
    }

    return {
      id: this.listId,
      version: this.version,
      maxEntries: this.maxEntries,
      lastSyncedAt: this.lastSyncedAt.toISOString(),
      maxAgeSeconds: this.maxAgeSeconds,
      encodedList: this.encodeList(),
      statusCounts: { active, revoked, suspended },
    };
  }
}
