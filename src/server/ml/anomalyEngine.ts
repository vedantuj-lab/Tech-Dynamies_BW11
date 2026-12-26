import type { AnomalySignalRecord, UserRole } from '../../shared/types.ts';

export interface BehavioralObservation {
  id: string;
  orgId: string;
  orgName: string;
  actorRole: UserRole;
  requestsPerHour: number;
  recordsAccessedPerReq: number;
  sensitivePiiRatio: number; // 0.0 - 1.0
  offHoursRatio: number; // 0.0 - 1.0
  denialRate: number; // 0.0 - 1.0
  crossProjectProbeCount: number;
  timestamp: string;
}

// Deterministic PRNG for reproducible Isolation Forest construction
function createPrng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface IsoNode {
  splitFeature: number;
  splitValue: number;
  left: IsoNode | null;
  right: IsoNode | null;
  size: number;
}

function harmonicC(n: number): number {
  if (n <= 1) return 0;
  if (n === 2) return 1;
  const H = Math.log(n - 1) + 0.5772156649;
  return 2 * H - (2 * (n - 1)) / n;
}

function buildIsoTree(points: number[][], depth: number, maxDepth: number, rand: () => number): IsoNode {
  if (depth >= maxDepth || points.length <= 1) {
    return { splitFeature: -1, splitValue: 0, left: null, right: null, size: points.length };
  }
  const dims = points[0].length;
  const splitFeature = Math.floor(rand() * dims);
  let minVal = Infinity;
  let maxVal = -Infinity;
  for (const p of points) {
    if (p[splitFeature] < minVal) minVal = p[splitFeature];
    if (p[splitFeature] > maxVal) maxVal = p[splitFeature];
  }
  if (maxVal - minVal <= 1e-9) {
    return { splitFeature: -1, splitValue: 0, left: null, right: null, size: points.length };
  }
  const splitValue = minVal + rand() * (maxVal - minVal);
  const leftPts: number[][] = [];
  const rightPts: number[][] = [];
  for (const p of points) {
    if (p[splitFeature] < splitValue) leftPts.push(p);
    else rightPts.push(p);
  }
  return {
    splitFeature,
    splitValue,
    left: buildIsoTree(leftPts, depth + 1, maxDepth, rand),
    right: buildIsoTree(rightPts, depth + 1, maxDepth, rand),
    size: points.length,
  };
}

function pathLength(point: number[], node: IsoNode, depth: number): number {
  if (!node.left || !node.right || node.splitFeature === -1) {
    return depth + harmonicC(node.size);
  }
  if (point[node.splitFeature] < node.splitValue) {
    return pathLength(point, node.left, depth + 1);
  }
  return pathLength(point, node.right, depth + 1);
}

function toVector(obs: BehavioralObservation): number[] {
  return [
    obs.requestsPerHour,
    obs.recordsAccessedPerReq,
    obs.sensitivePiiRatio,
    obs.offHoursRatio,
    obs.denialRate,
    obs.crossProjectProbeCount,
  ];
}

function standardize(vectors: number[][]): { normalized: number[][]; means: number[]; stds: number[] } {
  const dims = vectors[0].length;
  const n = vectors.length;
  const means = new Array<number>(dims).fill(0);
  const stds = new Array<number>(dims).fill(1);

  for (let d = 0; d < dims; d += 1) {
    let sum = 0;
    for (let i = 0; i < n; i += 1) sum += vectors[i][d];
    means[d] = sum / n;

    let sq = 0;
    for (let i = 0; i < n; i += 1) sq += (vectors[i][d] - means[d]) ** 2;
    stds[d] = Math.sqrt(sq / n) || 1;
  }

  const normalized = vectors.map((v) => v.map((val, d) => (val - means[d]) / stds[d]));
  return { normalized, means, stds };
}

function euclidean(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) sum += (a[i] - b[i]) ** 2;
  return Math.sqrt(sum);
}

// Local Outlier Factor (LOF) k-nearest computation
function computeLofScores(points: number[][], k = 4): number[] {
  const n = points.length;
  const effectiveK = Math.min(k, Math.max(1, n - 1));
  const distMatrix: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (__, j) => (i === j ? Infinity : euclidean(points[i], points[j])))
  );

  const kDist = new Array<number>(n).fill(0);
  const neighbors: number[][] = [];
  for (let i = 0; i < n; i += 1) {
    const sorted = distMatrix[i]
      .map((dist, idx) => ({ dist, idx }))
      .sort((a, b) => a.dist - b.dist);
    kDist[i] = sorted[effectiveK - 1].dist;
    neighbors.push(sorted.slice(0, effectiveK).map((x) => x.idx));
  }

  const lrd = new Array<number>(n).fill(1);
  for (let i = 0; i < n; i += 1) {
    let reachSum = 0;
    for (const nb of neighbors[i]) {
      reachSum += Math.max(kDist[nb], distMatrix[i][nb]);
    }
    lrd[i] = reachSum > 0 ? effectiveK / reachSum : 1;
  }

  return points.map((_, i) => {
    let lofSum = 0;
    for (const nb of neighbors[i]) {
      lofSum += lrd[nb] / (lrd[i] || 1e-6);
    }
    return Number((lofSum / effectiveK).toFixed(3));
  });
}

export function analyzeBehavioralSecurity(observations: BehavioralObservation[]): AnomalySignalRecord[] {
  if (observations.length < 3) return [];

  const rawVectors = observations.map(toVector);
  const { normalized } = standardize(rawVectors);

  // 1. Isolation Forest (40 trees)
  const numTrees = 40;
  const subsampleSize = Math.min(observations.length, 32);
  const maxDepth = Math.ceil(Math.log2(subsampleSize));
  const rand = createPrng(20260401);
  const trees: IsoNode[] = [];
  for (let t = 0; t < numTrees; t += 1) {
    const sample: number[][] = [];
    for (let s = 0; s < subsampleSize; s += 1) {
      sample.push(normalized[Math.floor(rand() * normalized.length)]);
    }
    trees.push(buildIsoTree(sample, 0, maxDepth, rand));
  }
  const cNorm = harmonicC(subsampleSize) || 1;
  const isoScores = normalized.map((pt) => {
    let totalPath = 0;
    for (const tree of trees) totalPath += pathLength(pt, tree, 0);
    const avgPath = totalPath / numTrees;
    return Number(Math.pow(2, -avgPath / cNorm).toFixed(3));
  });

  // 2. Local Outlier Factor (LOF)
  const lofScores = computeLofScores(normalized, 4);

  // 3. Evaluate Z-scores + Deterministic rules -> Signal generation (for Human Review only)
  const signals: AnomalySignalRecord[] = [];
  observations.forEach((obs, idx) => {
    const zMax = Number(Math.max(...normalized[idx].map((v) => Math.abs(v))).toFixed(2));
    const iso = isoScores[idx];
    const lof = lofScores[idx];

    const triggers: string[] = [];
    let riskCategory: AnomalySignalRecord['riskCategory'] = 'excessive_volume';

    if (obs.crossProjectProbeCount >= 3) {
      triggers.push(`Cross-project probing attempts (${obs.crossProjectProbeCount} denied boundaries)`);
      riskCategory = 'cross_tenant_probing';
    }
    if (obs.requestsPerHour >= 90 || obs.recordsAccessedPerReq >= 15) {
      triggers.push(`Elevated access rate (${obs.requestsPerHour} req/hr, ${obs.recordsAccessedPerReq} records/req)`);
      riskCategory = 'excessive_volume';
    }
    if (obs.sensitivePiiRatio >= 0.45) {
      triggers.push(`High sensitive PII field request ratio (${Math.round(obs.sensitivePiiRatio * 100)}%)`);
      riskCategory = 'pii_scope_creep';
    }
    if (obs.offHoursRatio >= 0.65) {
      triggers.push(`Off-hours batch access spike (${Math.round(obs.offHoursRatio * 100)}% between 23:00–05:00 IST)`);
      riskCategory = 'off_hours_enumeration';
    }
    if (obs.denialRate >= 0.4) {
      triggers.push(`Elevated policy gateway denial rate (${Math.round(obs.denialRate * 100)}%)`);
      riskCategory = 'high_denial_rate';
    }

    const combinedScore = Number(
      Math.min(0.99, iso * 0.45 + Math.min(1, (lof - 1) / 2.2) * 0.35 + (triggers.length > 0 ? 0.25 : 0)).toFixed(3)
    );

    if (combinedScore >= 0.58 || triggers.length >= 2) {
      signals.push({
        id: `ANOM-${String(signals.length + 1).padStart(4, '0')}`,
        affectedOrgId: obs.orgId,
        affectedOrgName: obs.orgName,
        actorRole: obs.actorRole,
        anomalyScore: combinedScore,
        isolationForestScore: iso,
        lofScore: lof,
        zScoreMax: zMax,
        riskCategory,
        triggeringEvents: triggers.length > 0 ? triggers : ['Statistical multivariate outlier across access baseline'],
        explanation: `Combined Isolation Forest (${iso}) and LOF (${lof}) signal flagged for Security Officer review. Note: An anomaly is a statistical indicator, not proof of malicious intent, and triggers no automated employment action.`,
        investigationRef: `INV-SEC-${obs.orgId.toUpperCase()}-${idx + 101}`,
        reviewStatus: signals.length === 0 ? 'UNDER_HUMAN_REVIEW' : 'OPEN',
        detectedAt: obs.timestamp,
      });
    }
  });

  return signals.sort((a, b) => b.anomalyScore - a.anomalyScore);
}
