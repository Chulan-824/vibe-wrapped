import type {
  NarrativeDraftBundle,
  SessionCard,
  TopicClusterDraft,
} from '@vibe-wrapped/shared';
import type { DistillationResult } from './session-cards.js';

export interface ClusterOptions {
  targetClusters?: number;
  useLocalEmbedding?: boolean;
  ollamaBaseUrl?: string;
  embeddingModel?: string;
  onProgress?: (msg: string) => void;
}

const CLUSTER_COLORS = [
  '#34d399',
  '#38bdf8',
  '#a78bfa',
  '#f59e0b',
  '#f472b6',
  '#2dd4bf',
] as const;

const QUARTERS = ['Q1', 'Q2', 'Q3', 'Q4'] as const;
const MAX_TFIDF_FEATURES = 512;
const MAX_OLLAMA_CARDS = 600;
const OLLAMA_BATCH_SIZE = 64;
const OLLAMA_BATCH_TIMEOUT_MS = 10_000;
const BASE_SEED = 0x56494245; // 'VIBE'

const GENERIC_PROJECT_NAMES = new Set([
  '',
  'unknown',
  'default',
  'untitled',
  'none',
  'null',
  'undefined',
  'tmp',
  'temp',
  'home',
  'root',
  'desktop',
  'downloads',
  'documents',
  'users',
  'user',
  'workspace',
  'projects',
  'project',
  'general chat',
  '/',
  '.',
  '~',
]);

const CLUSTER_STOPWORDS = new Set([
  '的', '了', '在', '是', '我', '有', '和', '就', '不', '都', '一', '上', '也', '很', '到',
  '说', '要', '去', '你', '会', '没有', '看', '好', '这', '那', '里', '为', '与', '对', '把',
  '被', '让', '给', '从', '中', '下', '再', '还', '已经', '比较', '非常', '但是', '因为', '所以',
  '而且', '同时', '其他', '所有', '一些', '这些', '那些', '什么', '怎么', '如何', '是否', '能否',
  '可能', '应该', '必须', '希望', '想要', '觉得', '感觉', '知道', '使用', '通过', '根据', '按照',
  '关于', '对于', '还是', '只是', '不是', '为了', '帮我', '一下', '看看', '为什么', '可以', '这个',
  '那个', '需要', '现在', '目前', '一个', '然后', '就是', '如果', '以及', '或者', '进行', '处理',
  '问题', '东西', '代码', '文件', '内容', '帮忙', '改成', '修改', '加上', '去掉', '删除', '一下吧',
  'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'was', 'one', 'our', 'out',
  'has', 'how', 'its', 'new', 'now', 'see', 'way', 'who', 'did', 'get', 'let', 'use', 'with',
  'from', 'have', 'this', 'that', 'just', 'need', 'want', 'make', 'help', 'please', 'code', 'file',
  'check', 'look', 'also', 'like', 'some', 'more', 'into', 'only', 'when', 'what', 'where', 'here',
  'there', 'still', 'using', 'first', 'then', 'about', 'after', 'before', 'should', 'would', 'could',
]);

const CJK_REGEX = /[\u4e00-\u9fff]/;
const LATIN_REGEX = /[A-Za-z]/;
const zhSegmenter = new Intl.Segmenter('zh-CN', { granularity: 'word' });

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function dotProduct(a: Float32Array, b: Float32Array): number {
  let sum = 0;
  const len = a.length;
  for (let i = 0; i < len; i++) {
    sum += a[i] * b[i];
  }
  return sum;
}

function l2NormalizeInPlace(vec: Float32Array): number {
  let sumSq = 0;
  for (let i = 0; i < vec.length; i++) {
    sumSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(sumSq);
  if (norm > 1e-12) {
    const inv = 1 / norm;
    for (let i = 0; i < vec.length; i++) {
      vec[i] *= inv;
    }
  }
  return norm;
}

function tokenizeCardForTfidf(card: SessionCard): Map<string, number> {
  const tf = new Map<string, number>();

  const addTerm = (term: string, weight: number) => {
    const key = term.trim().toLowerCase();
    if (!key || key.length > 28) return;
    if (CLUSTER_STOPWORDS.has(key)) return;
    tf.set(key, (tf.get(key) ?? 0) + weight);
  };

  // Boost distilled session keywords
  for (const kw of card.keywords) {
    addTerm(kw, 2.5);
  }

  // Segment opening, pivot, closing
  const prose = [card.opening, card.pivot ?? '', card.closing ?? ''].join(' ');
  const cleaned = prose
    .replace(/\[REDACTED_[A-Z_]+\]/g, ' ')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/`+/g, ' ');

  for (const seg of zhSegmenter.segment(cleaned)) {
    if (!seg.isWordLike) continue;
    const raw = seg.segment.trim();
    if (!raw || raw.length > 24 || /^\d+$/.test(raw)) continue;

    const hasCjk = CJK_REGEX.test(raw);
    const hasLatin = LATIN_REGEX.test(raw);
    if (!hasCjk && !hasLatin) continue;
    if (hasCjk && !hasLatin && raw.length < 2) continue;
    if (!hasCjk && hasLatin && raw.length < 2) continue;

    addTerm(raw, 1.0);
  }

  // Light project context signal if projectName is meaningful
  const proj = card.projectName.trim().toLowerCase();
  if (proj && !GENERIC_PROJECT_NAMES.has(proj)) {
    addTerm(`proj:${proj}`, 0.7);
  }

  return tf;
}

interface TfidfSpace {
  vectors: Float32Array[];
  vocab: string[];
  vocabIndex: Map<string, number>;
  idf: Float32Array;
}

function buildTfidfSpace(cards: SessionCard[]): TfidfSpace {
  const n = cards.length;
  if (n === 0) {
    return {
      vectors: [],
      vocab: [],
      vocabIndex: new Map(),
      idf: new Float32Array(0),
    };
  }

  const docTerms = cards.map((card) => tokenizeCardForTfidf(card));
  const dfMap = new Map<string, number>();
  const totalWeightMap = new Map<string, number>();

  for (const tf of docTerms) {
    for (const [term, w] of tf.entries()) {
      dfMap.set(term, (dfMap.get(term) ?? 0) + 1);
      totalWeightMap.set(term, (totalWeightMap.get(term) ?? 0) + w);
    }
  }

  const minDf = n >= 12 ? 2 : 1;
  const maxDfRatio = n >= 10 ? 0.85 : 1.01;

  let candidates: Array<{ term: string; df: number; score: number }> = [];
  for (const [term, df] of dfMap.entries()) {
    if (df < minDf) continue;
    if (df / n > maxDfRatio) continue;
    const idfVal = Math.log((n + 1) / (df + 1)) + 1;
    const score = (totalWeightMap.get(term) ?? df) * idfVal;
    candidates.push({ term, df, score });
  }

  // Fallback if strict df bounds filtered everything
  if (candidates.length === 0) {
    for (const [term, df] of dfMap.entries()) {
      const idfVal = Math.log((n + 1) / (df + 1)) + 1;
      candidates.push({ term, df, score: (totalWeightMap.get(term) ?? df) * idfVal });
    }
  }

  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.term.localeCompare(b.term);
  });

  candidates = candidates.slice(0, MAX_TFIDF_FEATURES);

  const dim = Math.max(1, candidates.length);
  const vocab = candidates.map((c) => c.term);
  const vocabIndex = new Map<string, number>();
  const idf = new Float32Array(dim);

  for (let i = 0; i < candidates.length; i++) {
    vocabIndex.set(candidates[i].term, i);
    idf[i] = Math.log((n + 1) / (candidates[i].df + 1)) + 1;
  }

  const vectors: Float32Array[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const vec = new Float32Array(dim);
    const tf = docTerms[i];
    for (const [term, w] of tf.entries()) {
      const idx = vocabIndex.get(term);
      if (idx !== undefined) {
        vec[idx] = (1 + Math.log(w)) * idf[idx];
      }
    }
    l2NormalizeInPlace(vec);
    vectors[i] = vec;
  }

  return { vectors, vocab, vocabIndex, idf };
}

interface KMeansRunResult {
  assignments: Int32Array;
  centroids: Float32Array[];
  objective: number;
}

function initKMeansPlusPlus(
  vectors: Float32Array[],
  k: number,
  rng: () => number
): Float32Array[] {
  const n = vectors.length;
  const dim = vectors[0].length;
  const centroids: Float32Array[] = [];
  const chosen = new Set<number>();

  // Pick first centroid deterministically via seeded RNG
  const firstIdx = Math.floor(rng() * n);
  chosen.add(firstIdx);
  centroids.push(new Float32Array(vectors[firstIdx]));

  const minDistSq = new Float64Array(n).fill(Number.POSITIVE_INFINITY);

  for (let c = 1; c < k; c++) {
    const lastCentroid = centroids[c - 1];
    let weightSum = 0;

    for (let i = 0; i < n; i++) {
      if (chosen.has(i)) {
        minDistSq[i] = 0;
        continue;
      }
      const sim = dotProduct(vectors[i], lastCentroid);
      const dist = Math.max(0, 1 - sim);
      const distSq = dist * dist;
      if (distSq < minDistSq[i]) {
        minDistSq[i] = distSq;
      }
      weightSum += minDistSq[i];
    }

    let nextIdx = -1;
    if (weightSum > 1e-12) {
      let target = rng() * weightSum;
      for (let i = 0; i < n; i++) {
        if (chosen.has(i)) continue;
        target -= minDistSq[i];
        if (target <= 0) {
          nextIdx = i;
          break;
        }
      }
    }

    if (nextIdx < 0) {
      for (let i = 0; i < n; i++) {
        if (!chosen.has(i)) {
          nextIdx = i;
          break;
        }
      }
    }

    if (nextIdx < 0) {
      nextIdx = c % n;
    }

    chosen.add(nextIdx);
    const vec = new Float32Array(dim);
    vec.set(vectors[nextIdx]);
    centroids.push(vec);
  }

  return centroids;
}

function runSphericalKMeansOnce(
  vectors: Float32Array[],
  k: number,
  seed: number,
  maxIter = 30
): KMeansRunResult {
  const n = vectors.length;
  const dim = vectors[0].length;
  const rng = createSeededRng(seed);

  const centroids = initKMeansPlusPlus(vectors, k, rng);
  const assignments = new Int32Array(n).fill(-1);
  const bestSims = new Float32Array(n);

  for (let iter = 0; iter < maxIter; iter++) {
    let changed = false;

    // Assignment step
    for (let i = 0; i < n; i++) {
      const vec = vectors[i];
      let bestC = 0;
      let bestSim = Number.NEGATIVE_INFINITY;
      for (let c = 0; c < k; c++) {
        const sim = dotProduct(vec, centroids[c]);
        if (sim > bestSim) {
          bestSim = sim;
          bestC = c;
        }
      }
      bestSims[i] = bestSim;
      if (assignments[i] !== bestC) {
        assignments[i] = bestC;
        changed = true;
      }
    }

    if (!changed && iter > 0) {
      break;
    }

    // Update step
    const counts = new Int32Array(k);
    const sums: Float32Array[] = Array.from({ length: k }, () => new Float32Array(dim));

    for (let i = 0; i < n; i++) {
      const c = assignments[i];
      counts[c] += 1;
      const sumVec = sums[c];
      const vec = vectors[i];
      for (let d = 0; d < dim; d++) {
        sumVec[d] += vec[d];
      }
    }

    // Recover any empty cluster by stealing the farthest point from its current centroid
    for (let c = 0; c < k; c++) {
      if (counts[c] === 0) {
        let worstIdx = -1;
        let worstSim = Number.POSITIVE_INFINITY;
        for (let i = 0; i < n; i++) {
          if (counts[assignments[i]] <= 1) continue;
          if (bestSims[i] < worstSim) {
            worstSim = bestSims[i];
            worstIdx = i;
          }
        }
        if (worstIdx >= 0) {
          const prevC = assignments[worstIdx];
          counts[prevC] -= 1;
          counts[c] = 1;
          assignments[worstIdx] = c;
          const vec = vectors[worstIdx];
          for (let d = 0; d < dim; d++) {
            sums[prevC][d] -= vec[d];
            sums[c][d] = vec[d];
          }
        }
      }
    }

    for (let c = 0; c < k; c++) {
      if (counts[c] > 0) {
        l2NormalizeInPlace(sums[c]);
        centroids[c] = sums[c];
      }
    }
  }

  let objective = 0;
  for (let i = 0; i < n; i++) {
    objective += dotProduct(vectors[i], centroids[assignments[i]]);
  }

  return { assignments, centroids, objective };
}

function runSphericalKMeansBest(vectors: Float32Array[], k: number): KMeansRunResult {
  const seeds = [BASE_SEED, BASE_SEED + 101, BASE_SEED + 203];
  let best: KMeansRunResult | null = null;
  for (const seed of seeds) {
    const run = runSphericalKMeansOnce(vectors, k, seed);
    if (!best || run.objective > best.objective) {
      best = run;
    }
  }
  return best!;
}

function computeCosineSilhouette(
  vectors: Float32Array[],
  assignments: Int32Array,
  k: number
): number {
  const n = vectors.length;
  if (n <= k || k < 2) return -1;

  // Subsample deterministically up to 240 points for fast O(m^2) silhouette
  const maxSample = 240;
  const indices: number[] = [];
  if (n <= maxSample) {
    for (let i = 0; i < n; i++) indices.push(i);
  } else {
    const step = n / maxSample;
    for (let s = 0; s < maxSample; s++) {
      indices.push(Math.min(n - 1, Math.floor(s * step)));
    }
  }

  const m = indices.length;
  const clusterSums = new Float64Array(k);
  const clusterCounts = new Int32Array(k);
  let totalSil = 0;

  for (let idxA = 0; idxA < m; idxA++) {
    const i = indices[idxA];
    const ci = assignments[i];
    const vi = vectors[i];

    clusterSums.fill(0);
    clusterCounts.fill(0);

    for (let idxB = 0; idxB < m; idxB++) {
      if (idxA === idxB) continue;
      const j = indices[idxB];
      const cj = assignments[j];
      const dist = Math.max(0, 1 - dotProduct(vi, vectors[j]));
      clusterSums[cj] += dist;
      clusterCounts[cj] += 1;
    }

    const a = clusterCounts[ci] > 0 ? clusterSums[ci] / clusterCounts[ci] : 0;
    let b = Number.POSITIVE_INFINITY;
    for (let c = 0; c < k; c++) {
      if (c === ci || clusterCounts[c] === 0) continue;
      const avgDist = clusterSums[c] / clusterCounts[c];
      if (avgDist < b) b = avgDist;
    }

    if (!Number.isFinite(b)) continue;
    const denom = Math.max(a, b);
    totalSil += denom > 1e-12 ? (b - a) / denom : 0;
  }

  return totalSil / m;
}

function chooseBestClustering(
  vectors: Float32Array[],
  targetClusters?: number
): KMeansRunResult {
  const n = vectors.length;
  if (n <= 1) {
    return {
      assignments: new Int32Array(n).fill(0),
      centroids: n === 1 ? [new Float32Array(vectors[0])] : [],
      objective: n,
    };
  }

  if (typeof targetClusters === 'number' && Number.isFinite(targetClusters) && targetClusters >= 1) {
    const k = Math.max(1, Math.min(Math.round(targetClusters), Math.min(8, n)));
    if (k === 1) {
      const centroid = new Float32Array(vectors[0].length);
      for (const v of vectors) {
        for (let d = 0; d < centroid.length; d++) centroid[d] += v[d];
      }
      l2NormalizeInPlace(centroid);
      return {
        assignments: new Int32Array(n).fill(0),
        centroids: [centroid],
        objective: 0,
      };
    }
    return runSphericalKMeansBest(vectors, k);
  }

  if (n <= 3) {
    const centroid = new Float32Array(vectors[0].length);
    for (const v of vectors) {
      for (let d = 0; d < centroid.length; d++) centroid[d] += v[d];
    }
    l2NormalizeInPlace(centroid);
    return {
      assignments: new Int32Array(n).fill(0),
      centroids: [centroid],
      objective: 0,
    };
  }

  let candidateKs: number[];
  if (n < 10) {
    candidateKs = [Math.min(3, n)];
  } else if (n < 25) {
    candidateKs = [3, 4];
  } else {
    candidateKs = [5, 6];
  }

  if (candidateKs.length === 1) {
    return runSphericalKMeansBest(vectors, candidateKs[0]);
  }

  let bestRun: KMeansRunResult | null = null;
  let bestSil = Number.NEGATIVE_INFINITY;

  for (const k of candidateKs) {
    const run = runSphericalKMeansBest(vectors, k);
    const sil = computeCosineSilhouette(vectors, run.assignments, k);
    if (!bestRun || sil > bestSil) {
      bestSil = sil;
      bestRun = run;
    }
  }

  return bestRun!;
}

function roundSharesTo100(counts: number[]): number[] {
  const total = counts.reduce((acc, c) => acc + c, 0);
  if (total === 0 || counts.length === 0) {
    return counts.map(() => 0);
  }

  // Largest-remainder method in tenths (sum = 1000 => 100.0%)
  const exactTenths = counts.map((c) => (c / total) * 1000);
  const floored = exactTenths.map((v) => Math.floor(v));
  let remainder = 1000 - floored.reduce((acc, v) => acc + v, 0);

  const order = exactTenths
    .map((v, idx) => ({ idx, frac: v - floored[idx] }))
    .sort((a, b) => {
      if (b.frac !== a.frac) return b.frac - a.frac;
      return a.idx - b.idx;
    });

  for (let i = 0; i < order.length && remainder > 0; i++) {
    floored[order[i].idx] += 1;
    remainder -= 1;
  }

  return floored.map((t) => Number((t / 10).toFixed(1)));
}

function computeQuarterlyCounts(
  sessionCards: SessionCard[]
): NarrativeDraftBundle['quarterlyCounts'] {
  const buckets = new Map<
    'Q1' | 'Q2' | 'Q3' | 'Q4',
    { count: number; keywordCounts: Map<string, number> }
  >();

  for (const q of QUARTERS) {
    buckets.set(q, { count: 0, keywordCounts: new Map() });
  }

  for (const card of sessionCards) {
    const bucket = buckets.get(card.quarter);
    if (!bucket) continue;
    bucket.count += 1;
    for (const kw of card.keywords) {
      bucket.keywordCounts.set(kw, (bucket.keywordCounts.get(kw) ?? 0) + 1);
    }
  }

  return QUARTERS.map((quarter) => {
    const bucket = buckets.get(quarter)!;
    const topKeywords = Array.from(bucket.keywordCounts.entries())
      .sort((a, b) => {
        if (b[1] !== a[1]) return b[1] - a[1];
        return a[0].localeCompare(b[0]);
      })
      .slice(0, 4)
      .map(([kw]) => kw);

    return {
      quarter,
      sessionCount: bucket.count,
      topKeywords,
    };
  });
}

function buildTopicClusters(
  cards: SessionCard[],
  assignments: Int32Array,
  vectorsForMedoids: Float32Array[],
  centroidsForMedoids: Float32Array[],
  medoidIndexMap?: Int32Array
): TopicClusterDraft[] {
  if (cards.length === 0) return [];

  const groups = new Map<number, number[]>();
  for (let i = 0; i < cards.length; i++) {
    const c = assignments[i];
    let list = groups.get(c);
    if (!list) {
      list = [];
      groups.set(c, list);
    }
    list.push(i);
  }

  // Sort non-empty clusters by sessionCount descending
  const sortedClusterEntries = Array.from(groups.entries())
    .filter(([, memberIndices]) => memberIndices.length > 0)
    .sort((a, b) => {
      if (b[1].length !== a[1].length) return b[1].length - a[1].length;
      return a[0] - b[0];
    });

  const totalClusters = sortedClusterEntries.length;

  // Compute keyword document frequency across clusters so cluster keywords stay distinctive
  const kwClusterDf = new Map<string, number>();
  const clusterKwCounts = new Map<number, Map<string, number>>();

  for (const [clusterId, memberIndices] of sortedClusterEntries) {
    const kwMap = new Map<string, number>();
    for (const cardIdx of memberIndices) {
      for (const kw of cards[cardIdx].keywords) {
        kwMap.set(kw, (kwMap.get(kw) ?? 0) + 1);
      }
    }
    clusterKwCounts.set(clusterId, kwMap);
    for (const kw of kwMap.keys()) {
      kwClusterDf.set(kw, (kwClusterDf.get(kw) ?? 0) + 1);
    }
  }

  const shares = roundSharesTo100(sortedClusterEntries.map(([, list]) => list.length));

  return sortedClusterEntries.map(([clusterId, memberIndices], rankIdx) => {
    // Top 2 peakMonths
    const monthCounts = new Map<string, number>();
    // Top 2 sampleProjects (using projectAlias for privacy safety when sent to LLM)
    const projectAliasCounts = new Map<string, number>();
    const fallbackAliasCounts = new Map<string, number>();

    for (const cardIdx of memberIndices) {
      const card = cards[cardIdx];
      monthCounts.set(card.month, (monthCounts.get(card.month) ?? 0) + 1);

      const alias = card.projectAlias.trim() || card.projectName.trim();
      const rawNameLower = card.projectName.trim().toLowerCase();
      if (alias) {
        if (!GENERIC_PROJECT_NAMES.has(rawNameLower)) {
          projectAliasCounts.set(alias, (projectAliasCounts.get(alias) ?? 0) + 1);
        } else {
          fallbackAliasCounts.set(alias, (fallbackAliasCounts.get(alias) ?? 0) + 1);
        }
      }
    }

    const peakMonths = Array.from(monthCounts.entries())
      .sort((a, b) => {
        if (b[1] !== a[1]) return b[1] - a[1];
        return a[0].localeCompare(b[0]);
      })
      .slice(0, 2)
      .map(([month]) => month);

    const effectiveProjectCounts =
      projectAliasCounts.size > 0 ? projectAliasCounts : fallbackAliasCounts;
    const sampleProjects = Array.from(effectiveProjectCounts.entries())
      .sort((a, b) => {
        if (b[1] !== a[1]) return b[1] - a[1];
        return a[0].localeCompare(b[0]);
      })
      .slice(0, 2)
      .map(([alias]) => alias);

    // Top 5 representative keywords weighted by cluster distinctiveness
    const kwMap = clusterKwCounts.get(clusterId) ?? new Map<string, number>();
    const keywords = Array.from(kwMap.entries())
      .map(([kw, freq]) => {
        const cdf = kwClusterDf.get(kw) ?? 1;
        const distinctiveness = 1 + Math.log(1 + totalClusters / cdf);
        return { kw, freq, score: freq * distinctiveness };
      })
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (b.freq !== a.freq) return b.freq - a.freq;
        return a.kw.localeCompare(b.kw);
      })
      .slice(0, 5)
      .map((item) => item.kw);

    // Top 5 medoid SessionCards closest to cluster centroid
    const centroid = centroidsForMedoids[clusterId];
    const scoredMembers = memberIndices.map((cardIdx) => {
      const vecIdx = medoidIndexMap ? medoidIndexMap[cardIdx] : cardIdx;
      const sim =
        centroid && vecIdx >= 0 && vecIdx < vectorsForMedoids.length
          ? dotProduct(vectorsForMedoids[vecIdx], centroid)
          : -1;
      const card = cards[cardIdx];
      const richnessBonus =
        (card.meaningfulTurns >= 2 ? 0.03 : 0) + (card.pivot ? 0.02 : 0);
      return { card, sim: sim + richnessBonus };
    });

    scoredMembers.sort((a, b) => {
      if (b.sim !== a.sim) return b.sim - a.sim;
      if (b.card.meaningfulTurns !== a.card.meaningfulTurns) {
        return b.card.meaningfulTurns - a.card.meaningfulTurns;
      }
      return b.card.logicalDate.localeCompare(a.card.logicalDate);
    });

    const medoidCards = scoredMembers.slice(0, 5).map((item) => item.card);

    return {
      id: `cluster_${rankIdx + 1}`,
      sessionCount: memberIndices.length,
      sharePct: shares[rankIdx] ?? 0,
      peakMonths,
      keywords,
      sampleProjects,
      medoidCards,
      colorToken: CLUSTER_COLORS[rankIdx % CLUSTER_COLORS.length],
    };
  });
}

function formatCardForEmbedding(card: SessionCard): string {
  const parts = [
    card.keywords.length > 0 ? `关键词: ${card.keywords.join(', ')}` : '',
    card.opening,
    card.pivot ?? '',
    card.closing ?? '',
  ].filter(Boolean);
  return parts.join(' | ').slice(0, 320);
}

function sampleIndicesUniformly(total: number, limit: number): number[] {
  if (total <= limit) {
    return Array.from({ length: total }, (_, i) => i);
  }
  const indices: number[] = [];
  const step = total / limit;
  for (let i = 0; i < limit; i++) {
    indices.push(Math.min(total - 1, Math.floor(i * step)));
  }
  return indices;
}

async function fetchOllamaEmbeddingsBatch(
  baseUrl: string,
  model: string,
  texts: string[]
): Promise<Float32Array[] | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), OLLAMA_BATCH_TIMEOUT_MS);

  try {
    const res = await fetch(`${baseUrl}/api/embed`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        input: texts,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      return null;
    }

    const payload = (await res.json()) as { embeddings?: unknown };
    if (!Array.isArray(payload?.embeddings) || payload.embeddings.length !== texts.length) {
      return null;
    }

    const expectedDim =
      Array.isArray(payload.embeddings[0]) && payload.embeddings[0].length > 0
        ? payload.embeddings[0].length
        : 0;
    if (expectedDim === 0) {
      return null;
    }

    const out: Float32Array[] = new Array(texts.length);
    for (let i = 0; i < texts.length; i++) {
      const row = payload.embeddings[i];
      if (!Array.isArray(row) || row.length !== expectedDim) {
        return null;
      }
      const vec = new Float32Array(expectedDim);
      for (let d = 0; d < expectedDim; d++) {
        const val = Number(row[d]);
        vec[d] = Number.isFinite(val) ? val : 0;
      }
      l2NormalizeInPlace(vec);
      out[i] = vec;
    }

    return out;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function tryEmbedCardsWithOllama(
  cards: SessionCard[],
  options: ClusterOptions
): Promise<{ sampleIndices: number[]; embeddings: Float32Array[] } | null> {
  const baseUrl = (options.ollamaBaseUrl ?? 'http://127.0.0.1:11434').replace(/\/+$/, '');
  const model = options.embeddingModel ?? 'bge-m3';
  const sampleIndices = sampleIndicesUniformly(cards.length, MAX_OLLAMA_CARDS);
  const sampleTexts = sampleIndices.map((idx) => formatCardForEmbedding(cards[idx]));

  const embeddings: Float32Array[] = [];
  const totalBatches = Math.ceil(sampleTexts.length / OLLAMA_BATCH_SIZE);

  for (let b = 0; b < totalBatches; b++) {
    const start = b * OLLAMA_BATCH_SIZE;
    const batch = sampleTexts.slice(start, start + OLLAMA_BATCH_SIZE);
    options.onProgress?.(
      `Generating local Ollama (${model}) embeddings: batch ${b + 1}/${totalBatches}`
    );

    const batchVecs = await fetchOllamaEmbeddingsBatch(baseUrl, model, batch);
    if (!batchVecs) {
      return null;
    }
    for (const v of batchVecs) {
      embeddings.push(v);
    }
  }

  return { sampleIndices, embeddings };
}

export function buildLocalClustersSync(
  distilled: DistillationResult,
  options?: ClusterOptions
): NarrativeDraftBundle {
  const { filterSummary, sessionCards, debugCandidates, humanQuoteCandidates } = distilled;
  const quarterlyCounts = computeQuarterlyCounts(sessionCards);

  if (sessionCards.length === 0) {
    return {
      filterSummary,
      sessionCards,
      clusters: [],
      quarterlyCounts,
      debugCandidates,
      humanQuoteCandidates,
      clusteringMethod: 'tfidf-kmeans',
    };
  }

  options?.onProgress?.(`Clustering ${sessionCards.length} session cards via local TF-IDF`);

  const space = buildTfidfSpace(sessionCards);
  const result = chooseBestClustering(space.vectors, options?.targetClusters);
  const clusters = buildTopicClusters(
    sessionCards,
    result.assignments,
    space.vectors,
    result.centroids
  );

  return {
    filterSummary,
    sessionCards,
    clusters,
    quarterlyCounts,
    debugCandidates,
    humanQuoteCandidates,
    clusteringMethod: 'tfidf-kmeans',
  };
}

export async function buildLocalClustersAsync(
  distilled: DistillationResult,
  options?: ClusterOptions
): Promise<NarrativeDraftBundle> {
  const { filterSummary, sessionCards, debugCandidates, humanQuoteCandidates } = distilled;

  if (!options?.useLocalEmbedding || sessionCards.length < 2) {
    return buildLocalClustersSync(distilled, options);
  }

  const embedded = await tryEmbedCardsWithOllama(sessionCards, options);
  if (!embedded || embedded.embeddings.length === 0) {
    options.onProgress?.('Local Ollama embeddings unavailable; falling back to TF-IDF clustering');
    return buildLocalClustersSync(distilled, options);
  }

  const { sampleIndices, embeddings } = embedded;
  const sampleRun = chooseBestClustering(embeddings, options.targetClusters);
  const k = sampleRun.centroids.length;

  // Map sample cluster assignments to full sessionCards list
  const fullAssignments = new Int32Array(sessionCards.length).fill(-1);
  const medoidIndexMap = new Int32Array(sessionCards.length).fill(-1);

  for (let s = 0; s < sampleIndices.length; s++) {
    const cardIdx = sampleIndices[s];
    fullAssignments[cardIdx] = sampleRun.assignments[s];
    medoidIndexMap[cardIdx] = s;
  }

  // If sessionCards exceeded MAX_OLLAMA_CARDS, assign remaining cards via TF-IDF centroids
  if (sampleIndices.length < sessionCards.length) {
    const tfidfSpace = buildTfidfSpace(sessionCards);
    const dim = tfidfSpace.vectors[0]?.length ?? 1;
    const tfidfCentroids: Float32Array[] = Array.from({ length: k }, () => new Float32Array(dim));

    for (let s = 0; s < sampleIndices.length; s++) {
      const cardIdx = sampleIndices[s];
      const c = sampleRun.assignments[s];
      const vec = tfidfSpace.vectors[cardIdx];
      const sum = tfidfCentroids[c];
      for (let d = 0; d < dim; d++) {
        sum[d] += vec[d];
      }
    }
    for (let c = 0; c < k; c++) {
      l2NormalizeInPlace(tfidfCentroids[c]);
    }

    for (let i = 0; i < sessionCards.length; i++) {
      if (fullAssignments[i] !== -1) continue;
      const vec = tfidfSpace.vectors[i];
      let bestC = 0;
      let bestSim = Number.NEGATIVE_INFINITY;
      for (let c = 0; c < k; c++) {
        const sim = dotProduct(vec, tfidfCentroids[c]);
        if (sim > bestSim) {
          bestSim = sim;
          bestC = c;
        }
      }
      fullAssignments[i] = bestC;
    }
  }

  const clusters = buildTopicClusters(
    sessionCards,
    fullAssignments,
    embeddings,
    sampleRun.centroids,
    medoidIndexMap
  );

  return {
    filterSummary,
    sessionCards,
    clusters,
    quarterlyCounts: computeQuarterlyCounts(sessionCards),
    debugCandidates,
    humanQuoteCandidates,
    clusteringMethod: 'ollama-bge-m3-kmeans',
  };
}
