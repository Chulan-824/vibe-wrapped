import type {
  HumanFilterSummary,
  HumanQuoteCandidate,
  SessionCard,
} from '@vibe-wrapped/shared';
import { assessHumanTurn, type HumanSignal, type HumanTurnAssessment } from './human-filter.js';
import { pad2, type CodingSession, type EnrichedMessage } from './time.js';
import { extractSessionKeywords } from './vocabulary.js';

export interface DistillationResult {
  filterSummary: HumanFilterSummary;
  sessionCards: SessionCard[];
  debugCandidates: SessionCard[];
  humanQuoteCandidates: HumanQuoteCandidate[];
}

type SessionSignal = SessionCard['signals'][number];

const QUOTE_URL_REGEX = /https?:\/\/\S+/i;
const QUOTE_FILE_PATH_REGEX =
  /(?:~\/|\/(?:Users|home|var|tmp|etc|opt|usr|Applications)\/|[A-Za-z]:\\|(?:^|[\s(`"'])(?:\.\.?\/)?[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)+\.[A-Za-z0-9]{1,6}\b|(?:^|[\s(`"'])(?:\.\.?\/)?(?:src|packages|apps|lib|dist|components|pages|server|client|api|scripts)\/[A-Za-z0-9._/-]+)/;
const QUOTE_CODE_REGEX =
  /```|=>|[{}]|;\s*$|console\.[a-z]+\(|<\/[a-zA-Z]+>|\b(?:const|let|var|function|import|export|return|interface|SELECT|INSERT|UPDATE|DELETE)\s+[A-Za-z0-9_[{*]/;
const QUOTE_ENGLISH_LOG_REGEX =
  /\b(?:Error|TypeError|SyntaxError|ReferenceError|Exception|Traceback|WARN|WARNING|INFO|DEBUG|TRACE|FATAL|HTTP\/\d|exit code|status code|stack trace|npm ERR!|pnpm ERR!)\b/;
const CJK_REGEX = /[\u4e00-\u9fff]/;

function flattenText(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function smartTruncate(text: string, maxLen: number): string {
  const flat = flattenText(text);
  if (flat.length <= maxLen) return flat;

  const slice = flat.slice(0, maxLen - 1);
  // Try to cut cleanly at sentence/clause boundary if it preserves >= 60% of budget
  const minCut = Math.floor((maxLen - 1) * 0.6);
  const boundaryMatch = slice.slice(minCut).search(/[。！？；，,!?;:\s](?=[^。！？；，,!?;:\s]*$)/);
  if (boundaryMatch >= 0) {
    const cutIdx = minCut + boundaryMatch;
    if (cutIdx >= minCut) {
      return `${slice.slice(0, cutIdx).trimEnd()}…`;
    }
  }
  return `${slice.trimEnd()}…`;
}

function normalizeForDedup(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, '')
    .trim();
}

function toBigrams(normalized: string): Set<string> {
  const set = new Set<string>();
  if (normalized.length < 2) {
    if (normalized) set.add(normalized);
    return set;
  }
  for (let i = 0; i < normalized.length - 1; i++) {
    set.add(normalized.slice(i, i + 2));
  }
  return set;
}

function isNearDuplicate(normA: string, bigramsA: Set<string>, normB: string, bigramsB: Set<string>): boolean {
  if (!normA || !normB) return false;
  if (normA === normB) return true;

  const prefixLen = Math.min(14, normA.length, normB.length);
  if (prefixLen >= 10 && normA.slice(0, prefixLen) === normB.slice(0, prefixLen)) {
    return true;
  }

  let intersection = 0;
  for (const bg of bigramsA) {
    if (bigramsB.has(bg)) intersection += 1;
  }
  const union = bigramsA.size + bigramsB.size - intersection;
  return union > 0 && intersection / union >= 0.72;
}

function computeQuarter(month: number): 'Q1' | 'Q2' | 'Q3' | 'Q4' {
  if (month <= 3) return 'Q1';
  if (month <= 6) return 'Q2';
  if (month <= 9) return 'Q3';
  return 'Q4';
}

function pivotTurnScore(assessment: HumanTurnAssessment): number {
  let score = assessment.interestingScore * 0.25;
  for (const sig of assessment.signals) {
    if (sig === 'frustration') score += 35;
    else if (sig === 'architecture') score += 25;
    else if (sig === 'debug_loop') score += 20;
    else if (sig === 'creative') score += 15;
    else if (sig === 'resolved') score += 10;
  }
  return score;
}

function isCleanStandaloneQuote(text: string): boolean {
  const quote = flattenText(text);
  if (quote.length < 20 || quote.length > 130) return false;
  if (quote.includes('[REDACTED_')) return false;
  if (QUOTE_URL_REGEX.test(quote)) return false;
  if (QUOTE_FILE_PATH_REGEX.test(quote)) return false;
  if (QUOTE_CODE_REGEX.test(quote)) return false;
  if ((quote.match(/`/g) ?? []).length >= 2) return false;
  if (quote.includes('|')) return false;

  const hasCjk = CJK_REGEX.test(quote);
  if (!hasCjk && QUOTE_ENGLISH_LOG_REGEX.test(quote)) {
    return false;
  }

  // Reject pure English diagnostic/log lines with high symbol/digit/uppercase density
  const nonWs = quote.replace(/\s+/g, '');
  if (nonWs.length > 0) {
    const noisyChars = (
      nonWs.match(/[^\u4e00-\u9fffA-Za-z，。！？；：、,.!?;:~～"'“”‘’()（）\-—]/g) ?? []
    ).length;
    if (noisyChars / nonWs.length > 0.16) {
      return false;
    }
    if (!hasCjk) {
      const upperOrDigit = (nonWs.match(/[A-Z0-9_:=[\]/\\]/g) ?? []).length;
      if (upperOrDigit / nonWs.length > 0.35) {
        return false;
      }
    }
  }

  return true;
}

function toCleanedEnrichedMessage(msg: EnrichedMessage, cleanedText: string): EnrichedMessage {
  return {
    ...msg,
    message: {
      ...msg.message,
      userProse: cleanedText,
    },
  };
}

interface RawQuoteEntry {
  msg: EnrichedMessage;
  assessment: HumanTurnAssessment;
  quote: string;
  norm: string;
  bigrams: Set<string>;
}

function selectDiverseQuotes(entries: RawQuoteEntry[], maxCount: number): HumanQuoteCandidate[] {
  // Sort by interestingScore desc, then recency desc
  entries.sort((a, b) => {
    if (b.assessment.interestingScore !== a.assessment.interestingScore) {
      return b.assessment.interestingScore - a.assessment.interestingScore;
    }
    return b.msg.local.epochMs - a.msg.local.epochMs;
  });

  // Deduplicate near-identical prefixes / quotes first
  const uniquePool: RawQuoteEntry[] = [];
  for (const entry of entries) {
    let dup = false;
    for (const kept of uniquePool) {
      if (isNearDuplicate(entry.norm, entry.bigrams, kept.norm, kept.bigrams)) {
        dup = true;
        break;
      }
    }
    if (!dup) {
      uniquePool.push(entry);
    }
  }

  // Greedy diversity selection balancing interestingScore with spread across dates, projects, and tags
  const selected: RawQuoteEntry[] = [];
  const usedIndices = new Set<number>();
  const dateCounts = new Map<string, number>();
  const projectCounts = new Map<string, number>();
  const tagCounts = new Map<string, number>();

  const targetCount = Math.min(maxCount, uniquePool.length);

  for (let step = 0; step < targetCount; step++) {
    let bestIdx = -1;
    let bestEffectiveScore = Number.NEGATIVE_INFINITY;

    // Prefer keeping <= 2 quotes per date if alternatives exist
    let hasUnderDateCap = false;
    for (let i = 0; i < uniquePool.length; i++) {
      if (usedIndices.has(i)) continue;
      if ((dateCounts.get(uniquePool[i].msg.local.dateStr) ?? 0) < 2) {
        hasUnderDateCap = true;
        break;
      }
    }

    for (let i = 0; i < uniquePool.length; i++) {
      if (usedIndices.has(i)) continue;
      const item = uniquePool[i];
      const dCount = dateCounts.get(item.msg.local.dateStr) ?? 0;
      if (hasUnderDateCap && dCount >= 2) continue;

      const pKey = item.msg.message.projectAlias || item.msg.message.projectName || 'default';
      const pCount = projectCounts.get(pKey) ?? 0;
      const tCount = tagCounts.get(item.assessment.suggestedTag) ?? 0;

      const effectiveScore =
        item.assessment.interestingScore - dCount * 14 - pCount * 7 - tCount * 8;

      if (effectiveScore > bestEffectiveScore) {
        bestEffectiveScore = effectiveScore;
        bestIdx = i;
      }
    }

    if (bestIdx < 0) break;
    usedIndices.add(bestIdx);
    const chosen = uniquePool[bestIdx];
    selected.push(chosen);

    const dateKey = chosen.msg.local.dateStr;
    const projKey = chosen.msg.message.projectAlias || chosen.msg.message.projectName || 'default';
    const tagKey = chosen.assessment.suggestedTag;

    dateCounts.set(dateKey, (dateCounts.get(dateKey) ?? 0) + 1);
    projectCounts.set(projKey, (projectCounts.get(projKey) ?? 0) + 1);
    tagCounts.set(tagKey, (tagCounts.get(tagKey) ?? 0) + 1);
  }

  return selected.map((entry, idx) => ({
    id: `q_${pad2(idx + 1)}`,
    quote: entry.quote,
    date: entry.msg.local.dateStr,
    time: `${pad2(entry.msg.local.hour)}:${pad2(entry.msg.local.minute)}`,
    agent: entry.msg.message.sourceAgent,
    projectName: entry.msg.message.projectName,
    projectAlias: entry.msg.message.projectAlias,
    suggestedTag: entry.assessment.suggestedTag,
    keywords: extractSessionKeywords([toCleanedEnrichedMessage(entry.msg, entry.quote)], 4),
    interestingScore: entry.assessment.interestingScore,
  }));
}

export function distillNarrativeInputs(
  sessions: CodingSession[],
  userMessages: EnrichedMessage[],
  cutoffHour: number
): DistillationResult {
  const assessmentCache = new WeakMap<EnrichedMessage, HumanTurnAssessment>();
  const skillFilterCounts = new Map<string, number>();

  let filteredRoutineOrSkillTurns = 0;
  let meaningfulHumanTurns = 0;
  const rawQuoteEntries: RawQuoteEntry[] = [];

  for (const msg of userMessages) {
    const assessment = assessHumanTurn(msg.message.userProse);
    assessmentCache.set(msg, assessment);

    if (assessment.isRoutineOrSkillOnly) {
      filteredRoutineOrSkillTurns += 1;
      if (assessment.detectedSkillName) {
        skillFilterCounts.set(
          assessment.detectedSkillName,
          (skillFilterCounts.get(assessment.detectedSkillName) ?? 0) + 1
        );
      }
    } else {
      meaningfulHumanTurns += 1;
      if (assessment.interestingScore >= 40 && isCleanStandaloneQuote(assessment.cleanedHumanText)) {
        const quote = flattenText(assessment.cleanedHumanText);
        const norm = normalizeForDedup(quote);
        rawQuoteEntries.push({
          msg,
          assessment,
          quote,
          norm,
          bigrams: toBigrams(norm),
        });
      }
    }
  }

  const getAssessment = (msg: EnrichedMessage): HumanTurnAssessment => {
    const cached = assessmentCache.get(msg);
    if (cached) return cached;
    const computed = assessHumanTurn(msg.message.userProse);
    assessmentCache.set(msg, computed);
    return computed;
  };

  const sessionCards: SessionCard[] = [];

  for (const session of sessions) {
    if (session.userMessages.length === 0) continue;

    const meaningfulTurns: Array<{ msg: EnrichedMessage; assessment: HumanTurnAssessment }> = [];
    let totalCleanedChars = 0;

    for (const msg of session.userMessages) {
      const assessment = getAssessment(msg);
      if (!assessment.isRoutineOrSkillOnly) {
        meaningfulTurns.push({ msg, assessment });
        totalCleanedChars += assessment.cleanedHumanText.length;
      }
    }

    if (meaningfulTurns.length === 0 || totalCleanedChars < 14) {
      continue;
    }

    const firstTurn = meaningfulTurns[0];
    const opening = smartTruncate(firstTurn.assessment.cleanedHumanText, 90);
    const openingNorm = normalizeForDedup(opening);

    let pivot: string | undefined;
    let pivotNorm = '';
    if (meaningfulTurns.length >= 3) {
      let bestMiddleIdx = -1;
      let bestMiddleScore = Number.NEGATIVE_INFINITY;
      for (let i = 1; i < meaningfulTurns.length - 1; i++) {
        const candidateText = smartTruncate(meaningfulTurns[i].assessment.cleanedHumanText, 80);
        const candidateNorm = normalizeForDedup(candidateText);
        if (!candidateNorm || candidateNorm === openingNorm) continue;
        const score = pivotTurnScore(meaningfulTurns[i].assessment);
        if (score > bestMiddleScore) {
          bestMiddleScore = score;
          bestMiddleIdx = i;
        }
      }
      if (bestMiddleIdx >= 0) {
        pivot = smartTruncate(meaningfulTurns[bestMiddleIdx].assessment.cleanedHumanText, 80);
        pivotNorm = normalizeForDedup(pivot);
      }
    }

    let closing: string | undefined;
    if (meaningfulTurns.length >= 2) {
      const lastTurn = meaningfulTurns[meaningfulTurns.length - 1];
      const closingCandidate = smartTruncate(lastTurn.assessment.cleanedHumanText, 80);
      const closingNorm = normalizeForDedup(closingCandidate);
      if (closingNorm && closingNorm !== openingNorm && closingNorm !== pivotNorm) {
        closing = closingCandidate;
      }
    }

    const cleanedMessages = meaningfulTurns.map(({ msg, assessment }) =>
      toCleanedEnrichedMessage(msg, assessment.cleanedHumanText)
    );
    const keywords = extractSessionKeywords(cleanedMessages, 5);

    const signalSet = new Set<SessionSignal>();
    for (const { assessment } of meaningfulTurns) {
      for (const sig of assessment.signals as HumanSignal[]) {
        signalSet.add(sig);
      }
    }
    const isLateNight =
      cutoffHour > 0 &&
      session.userMessages.some((m) => m.local.hour >= 0 && m.local.hour < cutoffHour);
    if (isLateNight) {
      signalSet.add('late_night');
    }

    const signals = Array.from(signalSet);
    const turnCount = meaningfulTurns.length;
    const turnBoost = turnCount <= 1 ? 0 : Math.min(25, Math.round(Math.log2(turnCount) * 8));

    const dramaScore =
      (signalSet.has('late_night') ? 25 : 0) +
      turnBoost +
      (signalSet.has('frustration') ? 22 : 0) +
      (signalSet.has('debug_loop') ? 16 : 0) +
      (signalSet.has('resolved') ? 14 : 0) +
      (pivot ? 10 : 0) +
      (signalSet.has('architecture') ? 4 : 0);

    const monthNum = session.startLocal.month;
    const month = `${String(session.startLocal.year).padStart(4, '0')}-${pad2(monthNum)}`;
    const quarter = computeQuarter(monthNum);
    const timeRange = `${pad2(session.startLocal.hour)}:${pad2(session.startLocal.minute)} - ${pad2(session.endLocal.hour)}:${pad2(session.endLocal.minute)}`;

    sessionCards.push({
      sid: session.id,
      logicalDate: firstTurn.msg.logicalDate,
      month,
      quarter,
      timeRange,
      agent: session.sourceAgent,
      projectName: session.projectName,
      projectAlias: session.projectAlias,
      meaningfulTurns: turnCount,
      totalTurns: session.userMessages.length,
      keywords,
      opening,
      ...(pivot ? { pivot } : {}),
      ...(closing ? { closing } : {}),
      signals,
      dramaScore,
    });
  }

  const topFilteredSkills = Array.from(skillFilterCounts.entries())
    .sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      return a[0].localeCompare(b[0]);
    })
    .slice(0, 8)
    .map(([name, count]) => ({ name, count }));

  const filterSummary: HumanFilterSummary = {
    totalUserTurns: userMessages.length,
    filteredRoutineOrSkillTurns,
    meaningfulHumanTurns,
    meaningfulSessions: sessionCards.length,
    topFilteredSkills,
  };

  const debugCandidates = sessionCards
    .filter(
      (card) =>
        card.meaningfulTurns >= 2 &&
        card.signals.some(
          (sig) => sig === 'debug_loop' || sig === 'frustration' || sig === 'late_night'
        )
    )
    .sort((a, b) => {
      if (b.dramaScore !== a.dramaScore) return b.dramaScore - a.dramaScore;
      if (b.meaningfulTurns !== a.meaningfulTurns) return b.meaningfulTurns - a.meaningfulTurns;
      return b.logicalDate.localeCompare(a.logicalDate);
    })
    .slice(0, 6);

  const humanQuoteCandidates = selectDiverseQuotes(rawQuoteEntries, 14);

  return {
    filterSummary,
    sessionCards,
    debugCandidates,
    humanQuoteCandidates,
  };
}
