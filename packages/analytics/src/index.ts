import {
  WrappedReportDataSchema,
  type AgentSource,
  type AnalyzeOptions,
  type UnifiedMessage,
  type WrappedReportData,
} from '@vibe-wrapped/shared';
import {
  DEFAULT_CUTOFF_HOUR,
  buildCodingSessions,
  computeChronotype,
  computeLongestStreak,
  computeQuietWindow,
  enumerateYearDates,
  filterAndEnrichMessages,
  pad2,
  resolveTimezone,
} from './time.js';
import { analyzeLateNight } from './late-night.js';
import { analyzeVocabulary } from './vocabulary.js';
import { synthesizePersona } from './persona.js';
import { distillNarrativeInputs } from './session-cards.js';
import { buildLocalClustersAsync, buildLocalClustersSync } from './clustering.js';
import {
  buildDeterministicNarrative,
  buildLlmDryRunPayload,
  enrichWithLlmNarrative,
  type LlmDryRunAuditPayload,
  type NarrativeEnrichmentResult,
} from './narrative-engine.js';
import {
  estimateTokens,
  extractJsonFromText,
  resolveLlmProvider,
  type ResolvedLlmClient,
} from './llm-providers.js';

export {
  buildDeterministicNarrative,
  buildLlmDryRunPayload,
  enrichWithLlmNarrative,
  estimateTokens,
  extractJsonFromText,
  resolveLlmProvider,
  type LlmDryRunAuditPayload,
  type NarrativeEnrichmentResult,
  type ResolvedLlmClient,
};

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

const FIXED_CARDS_MANIFEST: WrappedReportData['cardsManifest'] = [
  { slideId: 'cover', type: 'cover', title: '年度开篇', enabled: true, shareable: true },
  { slideId: 'overview', type: 'overview', title: '年度总览', enabled: true, shareable: true },
  { slideId: 'heatmap', type: 'heatmap', title: '365 天热力图', enabled: true, shareable: true },
  { slideId: 'circadian', type: 'circadian', title: '24 小时生物钟', enabled: true, shareable: true },
  { slideId: 'late_night', type: 'late_night', title: '深夜最晚时刻', enabled: true, shareable: true },
  { slideId: 'vocabulary', type: 'vocabulary', title: '年度热词与口头禅', enabled: true, shareable: true },
  { slideId: 'themes', type: 'themes', title: '年度探索方向', enabled: true, shareable: true },
  { slideId: 'debug_story', type: 'debug_story', title: '硬核排障三幕剧', enabled: true, shareable: true },
  { slideId: 'human_moments', type: 'human_moments', title: '有趣人类发言录', enabled: true, shareable: true },
  { slideId: 'summary_poster', type: 'summary_poster', title: '年度编程人格海报', enabled: true, shareable: true },
];

function clampCutoffHour(cutoffHour?: number): number {
  if (typeof cutoffHour !== 'number' || Number.isNaN(cutoffHour)) {
    return DEFAULT_CUTOFF_HOUR;
  }
  return Math.max(0, Math.min(8, Math.round(cutoffHour)));
}

function percentile(sortedAsc: number[], p: number): number {
  if (sortedAsc.length === 0) return 0;
  const idx = Math.min(
    sortedAsc.length - 1,
    Math.max(0, Math.floor((sortedAsc.length - 1) * p))
  );
  return sortedAsc[idx];
}

function normalizeModelName(raw?: string): string | null {
  if (!raw) return null;
  let s = raw.trim();
  if (!s) return null;
  if (s.includes('/')) {
    const parts = s.split('/');
    s = parts[parts.length - 1].trim();
  }
  s = s.replace(/:latest$/i, '');
  s = s.replace(/-\d{8}$/, '');
  s = s.trim().toLowerCase();
  if (!s || s === 'unknown' || s === 'default' || s === 'auto' || s === 'none') {
    return null;
  }
  return s;
}

function isValidProjectName(name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed) return false;
  return !GENERIC_PROJECT_NAMES.has(trimmed.toLowerCase());
}

function computeBaseReport(
  messages: UnifiedMessage[],
  options?: AnalyzeOptions
) {
  const year = options?.year ?? new Date().getFullYear();
  const timezone = resolveTimezone(options?.timezone);
  const cutoffHour = clampCutoffHour(options?.cutoffHour);
  const privacyMaskedByDefault = options?.privacyMaskedByDefault ?? false;

  const enriched = filterAndEnrichMessages(messages, year, timezone, cutoffHour);
  const sessions = buildCodingSessions(enriched);

  const userMessages = enriched.filter((m) => m.message.role === 'user');
  const assistantMessages = enriched.filter((m) => m.message.role === 'assistant');

  const userSessions = sessions.filter((s) => s.userMessages.length > 0);
  const effectiveSessions = userSessions.length > 0 ? userSessions : sessions;

  const totalUserMessages = userMessages.length;
  const totalAssistantMessages = assistantMessages.length;
  const totalSessions = effectiveSessions.length;
  const totalUserChars = userMessages.reduce((sum, item) => sum + item.message.charCount, 0);
  const estimatedActiveMinutes = effectiveSessions.reduce(
    (sum, s) => sum + s.estimatedActiveMinutes,
    0
  );
  const estimatedActiveHours = Number((estimatedActiveMinutes / 60).toFixed(1));

  // Date range observed
  const dateRangeStart = enriched.length > 0 ? enriched[0].local.dateStr : `${year}-01-01`;
  const dateRangeEnd =
    enriched.length > 0 ? enriched[enriched.length - 1].local.dateStr : `${year}-12-31`;

  // Token usage aggregation (across all messages with tokenUsage)
  let hasAnyTokens = false;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  const agentTokenMap = new Map<AgentSource, number>();

  for (const item of enriched) {
    const usage = item.message.tokenUsage;
    if (!usage) continue;
    hasAnyTokens = true;
    const msgInput = usage.input + (usage.cacheRead ?? 0) + (usage.cacheWrite ?? 0);
    const msgOutput = usage.output;
    totalInputTokens += msgInput;
    totalOutputTokens += msgOutput;
    const msgTotal = msgInput + msgOutput;
    agentTokenMap.set(
      item.message.sourceAgent,
      (agentTokenMap.get(item.message.sourceAgent) ?? 0) + msgTotal
    );
  }

  const totalTokens = hasAnyTokens
    ? {
        input: Math.round(totalInputTokens),
        output: Math.round(totalOutputTokens),
        total: Math.round(totalInputTokens + totalOutputTokens),
      }
    : undefined;

  // Agent breakdown
  const agentMsgMap = new Map<AgentSource, number>();
  const agentSessionMap = new Map<AgentSource, number>();
  const allSeenAgents = new Set<AgentSource>();

  for (const item of enriched) {
    allSeenAgents.add(item.message.sourceAgent);
  }
  for (const item of userMessages) {
    agentMsgMap.set(
      item.message.sourceAgent,
      (agentMsgMap.get(item.message.sourceAgent) ?? 0) + 1
    );
  }
  for (const s of effectiveSessions) {
    agentSessionMap.set(s.sourceAgent, (agentSessionMap.get(s.sourceAgent) ?? 0) + 1);
  }

  const agentBreakdown = Array.from(allSeenAgents)
    .map((agent) => {
      const msgCount = agentMsgMap.get(agent) ?? 0;
      const sessCount = agentSessionMap.get(agent) ?? 0;
      const sharePct =
        totalUserMessages > 0
          ? Number(((msgCount / totalUserMessages) * 100).toFixed(1))
          : 0;
      const tokens = agentTokenMap.has(agent) ? Math.round(agentTokenMap.get(agent)!) : undefined;
      return {
        agent,
        messages: msgCount,
        sessions: sessCount,
        sharePct,
        ...(tokens !== undefined ? { tokens } : {}),
      };
    })
    .sort((a, b) => {
      if (b.messages !== a.messages) return b.messages - a.messages;
      return b.sessions - a.sessions;
    });

  const detectedAgents = agentBreakdown.map((item) => item.agent);
  const primaryAgent: AgentSource = detectedAgents[0] ?? 'other';

  // Model breakdown (normalized, top 8)
  const modelCounts = new Map<string, number>();
  let totalModelTagged = 0;
  for (const item of enriched) {
    const normalized = normalizeModelName(item.message.model);
    if (!normalized) continue;
    modelCounts.set(normalized, (modelCounts.get(normalized) ?? 0) + 1);
    totalModelTagged += 1;
  }

  const modelBreakdown = Array.from(modelCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([model, count]) => ({
      model,
      messages: count,
      sharePct:
        totalModelTagged > 0 ? Number(((count / totalModelTagged) * 100).toFixed(1)) : 0,
    }));

  // Top projects (top 8 excluding empty/generic)
  const projectMap = new Map<
    string,
    { alias: string; messages: number; sessions: Set<string> }
  >();
  for (const item of userMessages) {
    const rawName = item.message.projectName.trim();
    if (!isValidProjectName(rawName)) continue;
    let entry = projectMap.get(rawName);
    if (!entry) {
      entry = {
        alias: item.message.projectAlias.trim() || rawName,
        messages: 0,
        sessions: new Set<string>(),
      };
      projectMap.set(rawName, entry);
    }
    entry.messages += 1;
    if (item.logicalSessionId) {
      entry.sessions.add(item.logicalSessionId);
    }
  }

  const topProjects = Array.from(projectMap.entries())
    .sort((a, b) => {
      if (b[1].messages !== a[1].messages) return b[1].messages - a[1].messages;
      return b[1].sessions.size - a[1].sessions.size;
    })
    .slice(0, 8)
    .map(([projectName, stat], idx) => ({
      projectName,
      projectAlias: stat.alias || `Project-${pad2(idx + 1)}`,
      messages: stat.messages,
      sessions: stat.sessions.size,
      sharePct:
        totalUserMessages > 0
          ? Number(((stat.messages / totalUserMessages) * 100).toFixed(1))
          : 0,
    }));

  // Daily heatmap & streak
  const dayStats = new Map<
    string,
    { count: number; sessions: Set<string>; agentCounts: Map<AgentSource, number> }
  >();
  for (const item of userMessages) {
    const dateKey = item.local.dateStr;
    let stat = dayStats.get(dateKey);
    if (!stat) {
      stat = { count: 0, sessions: new Set<string>(), agentCounts: new Map<AgentSource, number>() };
      dayStats.set(dateKey, stat);
    }
    stat.count += 1;
    if (item.logicalSessionId) {
      stat.sessions.add(item.logicalSessionId);
    }
    stat.agentCounts.set(
      item.message.sourceAgent,
      (stat.agentCounts.get(item.message.sourceAgent) ?? 0) + 1
    );
  }

  const nonZeroCounts = Array.from(dayStats.values())
    .map((s) => s.count)
    .filter((c) => c > 0)
    .sort((a, b) => a - b);

  const p25 = percentile(nonZeroCounts, 0.25);
  const p50 = percentile(nonZeroCounts, 0.5);
  const p80 = percentile(nonZeroCounts, 0.8);

  const yearDates = enumerateYearDates(year);
  const activeDates: string[] = [];
  let activeWeekdays = 0;
  let activeWeekends = 0;
  let weekdayMessages = 0;
  let weekendMessages = 0;

  const dailyHeatmap: WrappedReportData['activityDistribution']['dailyHeatmap'] = yearDates.map(
    ({ date, weekday }) => {
      const stat = dayStats.get(date);
      const count = stat?.count ?? 0;
      const sessCount = stat?.sessions.size ?? 0;

      let dominantAgent: AgentSource | undefined;
      if (stat && count > 0) {
        activeDates.push(date);
        if (weekday < 5) {
          activeWeekdays += 1;
          weekdayMessages += count;
        } else {
          activeWeekends += 1;
          weekendMessages += count;
        }

        let bestCount = -1;
        for (const [agent, c] of stat.agentCounts.entries()) {
          if (c > bestCount) {
            bestCount = c;
            dominantAgent = agent;
          }
        }
      }

      let level: 0 | 1 | 2 | 3 | 4 = 0;
      if (count > 0) {
        if (count <= p25) level = 1;
        else if (count <= p50) level = 2;
        else if (count <= p80) level = 3;
        else level = 4;
      }

      return {
        date,
        count,
        sessions: sessCount,
        level,
        ...(dominantAgent ? { dominantAgent } : {}),
      };
    }
  );

  const activeDays = activeDates.length;
  const { longestStreakDays, longestStreakRange } = computeLongestStreak(activeDates, year);

  // Busiest day
  let busiestDay = dailyHeatmap[0];
  for (const entry of dailyHeatmap) {
    if (
      entry.count > busiestDay.count ||
      (entry.count === busiestDay.count && entry.sessions > busiestDay.sessions)
    ) {
      busiestDay = entry;
    }
  }

  // Monthly trend (12 months)
  const monthMsgCounts = new Array<number>(12).fill(0);
  const monthSessions: Array<Set<string>> = Array.from({ length: 12 }, () => new Set<string>());

  for (const item of userMessages) {
    const mIdx = item.local.month - 1;
    if (mIdx >= 0 && mIdx < 12) {
      monthMsgCounts[mIdx] += 1;
      if (item.logicalSessionId) {
        monthSessions[mIdx].add(item.logicalSessionId);
      }
    }
  }

  const monthlyTrend: WrappedReportData['activityDistribution']['monthlyTrend'] = Array.from(
    { length: 12 },
    (_, idx) => ({
      month: `${year}-${pad2(idx + 1)}`,
      messages: monthMsgCounts[idx],
      sessions: monthSessions[idx].size,
    })
  );

  let busiestMonth = monthlyTrend[0];
  for (const entry of monthlyTrend) {
    if (
      entry.messages > busiestMonth.messages ||
      (entry.messages === busiestMonth.messages && entry.sessions > busiestMonth.sessions)
    ) {
      busiestMonth = entry;
    }
  }

  // 24-hour circadian + 7x24 matrix
  const hourlyCounts = new Array<number>(24).fill(0);
  const hourlySessionStarts = new Array<number>(24).fill(0);
  const matrix7x24: number[][] = Array.from({ length: 7 }, () => new Array<number>(24).fill(0));

  for (const item of userMessages) {
    hourlyCounts[item.local.hour] += 1;
    matrix7x24[item.local.weekday][item.local.hour] += 1;
  }

  for (const s of effectiveSessions) {
    hourlySessionStarts[s.startLocal.hour] += 1;
  }

  const hourlyCircadian: WrappedReportData['activityDistribution']['hourlyCircadian'] = Array.from(
    { length: 24 },
    (_, hour) => ({
      hour,
      messages: hourlyCounts[hour],
      sessionStarts: hourlySessionStarts[hour],
      sharePct:
        totalUserMessages > 0
          ? Number(((hourlyCounts[hour] / totalUserMessages) * 100).toFixed(1))
          : 0,
    })
  );

  const quietWindow = computeQuietWindow(hourlyCounts);
  const chronotype = computeChronotype(userMessages, hourlyCounts);

  const weekdayAvgMessages =
    activeWeekdays > 0 ? Number((weekdayMessages / activeWeekdays).toFixed(1)) : 0;
  const weekendAvgMessages =
    activeWeekends > 0 ? Number((weekendMessages / activeWeekends).toFixed(1)) : 0;
  const weekendRatio =
    weekdayAvgMessages > 0
      ? Number((weekendAvgMessages / weekdayAvgMessages).toFixed(2))
      : weekendAvgMessages > 0
        ? 1
        : 0;

  const overview: WrappedReportData['overview'] = {
    totalUserMessages,
    totalAssistantMessages,
    totalSessions,
    activeDays,
    longestStreakDays,
    longestStreakRange,
    totalUserChars,
    estimatedActiveHours,
    ...(totalTokens ? { totalTokens } : {}),
    primaryAgent,
    agentBreakdown,
    modelBreakdown,
    topProjects,
  };

  const activityDistribution: WrappedReportData['activityDistribution'] = {
    dailyHeatmap,
    busiestDay: {
      date: busiestDay.date,
      count: busiestDay.count,
      sessions: busiestDay.sessions,
      ...(busiestDay.dominantAgent ? { dominantAgent: busiestDay.dominantAgent } : {}),
    },
    busiestMonth: {
      month: busiestMonth.month,
      messages: busiestMonth.messages,
      sessions: busiestMonth.sessions,
    },
    hourlyCircadian,
    quietWindow,
    chronotype,
    weekdayVsWeekend: {
      weekdayAvgMessages,
      weekendAvgMessages,
      weekendRatio,
      matrix7x24,
    },
    monthlyTrend,
  };

  const vocabulary = analyzeVocabulary(enriched, userMessages);
  const lateNightRecord = analyzeLateNight({
    userMessages,
    sessions: effectiveSessions,
    cutoffHour,
    year,
    primaryAgent,
  });

  const persona = synthesizePersona({
    detectedAgents,
    overview,
    lateNightRecord,
    vocabulary,
    activityDistribution,
  });

  const baseReport: WrappedReportData = {
    schemaVersion: '1.0.0',
    meta: {
      year,
      dateRangeStart,
      dateRangeEnd,
      timezone,
      logicalDayCutoffHour: cutoffHour,
      generatedAt: new Date().toISOString(),
      detectedAgents,
      isDemo: false,
      llmEnriched: false,
      privacyMaskedByDefault,
    },
    overview,
    lateNightRecord,
    vocabulary,
    activityDistribution,
    persona,
    cardsManifest: FIXED_CARDS_MANIFEST.map((c) => ({ ...c })),
  };

  return {
    baseReport,
    effectiveSessions,
    userMessages,
    cutoffHour,
  };
}

export function analyzeMessages(
  messages: UnifiedMessage[],
  options?: AnalyzeOptions
): WrappedReportData {
  const { baseReport, effectiveSessions, userMessages, cutoffHour } = computeBaseReport(
    messages,
    options
  );

  const distilled = distillNarrativeInputs(effectiveSessions, userMessages, cutoffHour);
  const draft = buildLocalClustersSync(distilled);
  const narrative = buildDeterministicNarrative(draft, baseReport);

  return WrappedReportDataSchema.parse({
    ...baseReport,
    narrative,
  });
}

export async function analyzeMessagesAsync(
  messages: UnifiedMessage[],
  options?: AnalyzeOptions
): Promise<WrappedReportData> {
  const { baseReport, effectiveSessions, userMessages, cutoffHour } = computeBaseReport(
    messages,
    options
  );

  const distilled = distillNarrativeInputs(effectiveSessions, userMessages, cutoffHour);
  const draft = await buildLocalClustersAsync(distilled, {
    useLocalEmbedding: options?.llm?.useLocalEmbedding,
    ollamaBaseUrl: options?.llm?.provider === 'ollama' ? options.llm.baseUrl : undefined,
    onProgress: options?.llm?.onProgress,
  });

  const enriched = await enrichWithLlmNarrative(draft, baseReport, options?.llm);

  return WrappedReportDataSchema.parse({
    ...baseReport,
    meta: {
      ...baseReport.meta,
      llmEnriched: enriched.llmEnriched,
      ...(enriched.llmProvider ? { llmProvider: enriched.llmProvider } : {}),
      ...(enriched.llmModel ? { llmModel: enriched.llmModel } : {}),
    },
    narrative: enriched.narrative,
    persona: enriched.persona,
  });
}
