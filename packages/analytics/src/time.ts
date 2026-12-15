import type { AgentSource, UnifiedMessage, WrappedReportData } from '@vibe-wrapped/shared';

export const DEFAULT_TIMEZONE = 'Asia/Shanghai';
export const DEFAULT_CUTOFF_HOUR = 5;
const SESSION_GAP_MS = 45 * 60 * 1000;
const MAX_ACTIVE_GAP_MIN = 15;
const BASELINE_TURN_MIN = 2;

export interface LocalTimeParts {
  year: number;
  month: number;
  day: number;
  dateStr: string;
  hour: number;
  minute: number;
  second: number;
  /** 0 = Monday .. 6 = Sunday */
  weekday: number;
  epochMs: number;
  localIso: string;
}

export interface EnrichedMessage {
  message: UnifiedMessage;
  local: LocalTimeParts;
  logicalDate: string;
  logicalMinuteOfDay: number;
  logicalSessionId: string;
}

export interface CodingSession {
  id: string;
  sourceAgent: AgentSource;
  nativeThreadId: string;
  projectName: string;
  projectAlias: string;
  messages: EnrichedMessage[];
  userMessages: EnrichedMessage[];
  startMs: number;
  endMs: number;
  startLocal: LocalTimeParts;
  endLocal: LocalTimeParts;
  estimatedActiveMinutes: number;
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function resolveTimezone(tz?: string): string {
  const candidate = tz?.trim() || DEFAULT_TIMEZONE;
  if (formatterCache.has(candidate)) {
    return candidate;
  }
  try {
    getFormatter(candidate);
    return candidate;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

function getFormatter(timezone: string): Intl.DateTimeFormat {
  let fmt = formatterCache.get(timezone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
      timeZoneName: 'longOffset',
    });
    formatterCache.set(timezone, fmt);
  }
  return fmt;
}

function normalizeOffset(rawTzName: string | undefined): string {
  if (!rawTzName || rawTzName === 'GMT' || rawTzName === 'UTC') {
    return 'Z';
  }
  const stripped = rawTzName.replace(/^GMT/, '');
  if (/^[+-]\d{2}:\d{2}$/.test(stripped)) {
    return stripped;
  }
  return 'Z';
}

export function decomposeLocalTime(timestampUtc: string, timezone: string): LocalTimeParts | null {
  const date = new Date(timestampUtc);
  const epochMs = date.getTime();
  if (Number.isNaN(epochMs)) {
    return null;
  }

  const fmt = getFormatter(timezone);
  const parts = fmt.formatToParts(date);

  let year = 0;
  let month = 0;
  let day = 0;
  let hour = 0;
  let minute = 0;
  let second = 0;
  let offset = 'Z';

  for (const part of parts) {
    switch (part.type) {
      case 'year':
        year = Number(part.value);
        break;
      case 'month':
        month = Number(part.value);
        break;
      case 'day':
        day = Number(part.value);
        break;
      case 'hour':
        hour = Number(part.value);
        if (hour === 24) hour = 0;
        break;
      case 'minute':
        minute = Number(part.value);
        break;
      case 'second':
        second = Number(part.value);
        break;
      case 'timeZoneName':
        offset = normalizeOffset(part.value);
        break;
      default:
        break;
    }
  }

  const dateStr = `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}`;
  const utcDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const weekday = (utcDay + 6) % 7; // 0 = Mon .. 6 = Sun
  const localIso = `${dateStr}T${pad2(hour)}:${pad2(minute)}:${pad2(second)}${offset}`;

  return {
    year,
    month,
    day,
    dateStr,
    hour,
    minute,
    second,
    weekday,
    epochMs,
    localIso,
  };
}

export function previousCalendarDay(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const prev = new Date(Date.UTC(y, m - 1, d - 1));
  return `${String(prev.getUTCFullYear()).padStart(4, '0')}-${pad2(prev.getUTCMonth() + 1)}-${pad2(prev.getUTCDate())}`;
}

export function computeLogicalDay(
  local: LocalTimeParts,
  cutoffHour: number
): { logicalDate: string; logicalMinuteOfDay: number } {
  if (local.hour < cutoffHour) {
    return {
      logicalDate: previousCalendarDay(local.dateStr),
      logicalMinuteOfDay: (local.hour + 24) * 60 + local.minute,
    };
  }
  return {
    logicalDate: local.dateStr,
    logicalMinuteOfDay: local.hour * 60 + local.minute,
  };
}

export function filterAndEnrichMessages(
  messages: UnifiedMessage[],
  year: number,
  timezone: string,
  cutoffHour: number
): EnrichedMessage[] {
  const enriched: EnrichedMessage[] = [];
  for (const message of messages) {
    const local = decomposeLocalTime(message.timestampUtc, timezone);
    if (!local || local.year !== year) {
      continue;
    }
    const { logicalDate, logicalMinuteOfDay } = computeLogicalDay(local, cutoffHour);
    enriched.push({
      message,
      local,
      logicalDate,
      logicalMinuteOfDay,
      logicalSessionId: '',
    });
  }
  enriched.sort((a, b) => {
    if (a.local.epochMs !== b.local.epochMs) {
      return a.local.epochMs - b.local.epochMs;
    }
    return a.message.id.localeCompare(b.message.id);
  });
  return enriched;
}

export function buildCodingSessions(enriched: EnrichedMessage[]): CodingSession[] {
  const grouped = new Map<string, EnrichedMessage[]>();
  for (const item of enriched) {
    const threadKey = item.message.nativeThreadId || item.message.sessionId || 'default';
    const key = `${item.message.sourceAgent}::${threadKey}`;
    let bucket = grouped.get(key);
    if (!bucket) {
      bucket = [];
      grouped.set(key, bucket);
    }
    bucket.push(item);
  }

  const sessions: CodingSession[] = [];

  for (const [groupKey, groupItems] of grouped.entries()) {
    groupItems.sort((a, b) => {
      if (a.local.epochMs !== b.local.epochMs) {
        return a.local.epochMs - b.local.epochMs;
      }
      return a.message.id.localeCompare(b.message.id);
    });

    let chunkStart = 0;
    let chunkIndex = 0;

    for (let i = 1; i <= groupItems.length; i++) {
      const isEnd = i === groupItems.length;
      const gapExceeded =
        !isEnd && groupItems[i].local.epochMs - groupItems[i - 1].local.epochMs > SESSION_GAP_MS;

      if (isEnd || gapExceeded) {
        const slice = groupItems.slice(chunkStart, i);
        const sessionId = `${groupKey}#${chunkIndex}`;
        chunkIndex += 1;

        for (const item of slice) {
          item.logicalSessionId = sessionId;
        }

        const userMessages = slice.filter((m) => m.message.role === 'user');
        let activeMinutes = BASELINE_TURN_MIN;
        if (slice.length > 1) {
          for (let j = 1; j < slice.length; j++) {
            const diffMin = (slice[j].local.epochMs - slice[j - 1].local.epochMs) / 60_000;
            activeMinutes += Math.min(MAX_ACTIVE_GAP_MIN, Math.max(0, diffMin));
          }
        }

        const first = slice[0];
        const last = slice[slice.length - 1];
        const representative = userMessages[0] ?? first;

        sessions.push({
          id: sessionId,
          sourceAgent: first.message.sourceAgent,
          nativeThreadId: first.message.nativeThreadId || first.message.sessionId,
          projectName: representative.message.projectName,
          projectAlias: representative.message.projectAlias,
          messages: slice,
          userMessages,
          startMs: first.local.epochMs,
          endMs: last.local.epochMs,
          startLocal: first.local,
          endLocal: last.local,
          estimatedActiveMinutes: activeMinutes,
        });

        chunkStart = i;
      }
    }
  }

  sessions.sort((a, b) => a.startMs - b.startMs);
  return sessions;
}

export function enumerateYearDates(year: number): Array<{ date: string; weekday: number }> {
  const result: Array<{ date: string; weekday: number }> = [];
  const start = new Date(Date.UTC(year, 0, 1));
  const end = new Date(Date.UTC(year, 11, 31));
  for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const date = `${String(d.getUTCFullYear()).padStart(4, '0')}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
    const weekday = (d.getUTCDay() + 6) % 7;
    result.push({ date, weekday });
  }
  return result;
}

export function computeLongestStreak(
  activeDates: string[],
  fallbackYear: number
): { longestStreakDays: number; longestStreakRange: { start: string; end: string } } {
  const uniqueSorted = Array.from(new Set(activeDates)).sort();
  if (uniqueSorted.length === 0) {
    const fallback = `${fallbackYear}-01-01`;
    return {
      longestStreakDays: 0,
      longestStreakRange: { start: fallback, end: fallback },
    };
  }

  const toDayNumber = (dateStr: string): number => {
    const [y, m, d] = dateStr.split('-').map(Number);
    return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
  };

  let bestLen = 1;
  let bestStart = uniqueSorted[0];
  let bestEnd = uniqueSorted[0];

  let currLen = 1;
  let currStart = uniqueSorted[0];
  let prevNum = toDayNumber(uniqueSorted[0]);

  for (let i = 1; i < uniqueSorted.length; i++) {
    const currDate = uniqueSorted[i];
    const currNum = toDayNumber(currDate);
    if (currNum === prevNum + 1) {
      currLen += 1;
    } else {
      currLen = 1;
      currStart = currDate;
    }

    if (currLen > bestLen) {
      bestLen = currLen;
      bestStart = currStart;
      bestEnd = currDate;
    }
    prevNum = currNum;
  }

  return {
    longestStreakDays: bestLen,
    longestStreakRange: { start: bestStart, end: bestEnd },
  };
}

export function computeQuietWindow(
  hourlyCounts: number[]
): WrappedReportData['activityDistribution']['quietWindow'] {
  let bestStart = 4;
  let bestSum = Number.POSITIVE_INFINITY;

  const sleepDistance = (hour: number): number => {
    const diff = Math.abs(hour - 4);
    return Math.min(diff, 24 - diff);
  };

  for (let h = 0; h < 24; h++) {
    const sum =
      (hourlyCounts[h] ?? 0) +
      (hourlyCounts[(h + 1) % 24] ?? 0) +
      (hourlyCounts[(h + 2) % 24] ?? 0);
    if (sum < bestSum || (sum === bestSum && sleepDistance(h) < sleepDistance(bestStart))) {
      bestSum = sum;
      bestStart = h;
    }
  }

  const endHour = (bestStart + 3) % 24;
  return {
    startHour: bestStart,
    endHour,
    label: `${pad2(bestStart)}:00 - ${pad2(endHour)}:00`,
  };
}

export function computeChronotype(
  userMessages: EnrichedMessage[],
  hourlyCounts: number[]
): WrappedReportData['activityDistribution']['chronotype'] {
  if (userMessages.length === 0) {
    return {
      id: 'daylight_builder',
      label: '白昼构筑师',
      tagline: '节奏稳定高效，在黄金工作时段输出最稳',
      circularMeanHour: 14.0,
      peakHour: 14,
    };
  }

  let sumSin = 0;
  let sumCos = 0;
  let lateCount = 0;
  let morningCount = 0;

  for (const item of userMessages) {
    const hourFloat = item.local.hour + item.local.minute / 60;
    const angle = (hourFloat / 24) * 2 * Math.PI;
    sumSin += Math.sin(angle);
    sumCos += Math.cos(angle);

    if (item.local.hour >= 22 || item.local.hour < 5) {
      lateCount += 1;
    } else if (item.local.hour >= 5 && item.local.hour < 12) {
      morningCount += 1;
    }
  }

  const n = userMessages.length;
  const meanAngle = Math.atan2(sumSin, sumCos);
  const rawMeanHour = ((meanAngle / (2 * Math.PI)) * 24 + 24) % 24;
  const circularMeanHour = Number(rawMeanHour.toFixed(1));
  const concentration = Math.hypot(sumSin, sumCos) / n;

  let peakHour = 0;
  let peakCount = -1;
  let activeHoursCount = 0;
  for (let h = 0; h < 24; h++) {
    const c = hourlyCounts[h] ?? 0;
    if (c > 0) activeHoursCount += 1;
    if (c > peakCount) {
      peakCount = c;
      peakHour = h;
    }
  }

  const lateShare = lateCount / n;
  const morningShare = morningCount / n;

  if (concentration < 0.18 && activeHoursCount >= 18) {
    return {
      id: 'always_on',
      label: '全天候航行者',
      tagline: '昼夜皆是战场，灵感随时在线',
      circularMeanHour,
      peakHour,
    };
  }

  if (circularMeanHour >= 19 || circularMeanHour < 5 || lateShare >= 0.3) {
    return {
      id: 'night_owl',
      label: '午夜极客',
      tagline: '夜色越深，你的思路越清晰',
      circularMeanHour,
      peakHour,
    };
  }

  if ((circularMeanHour >= 5 && circularMeanHour < 12) || (morningShare >= 0.45 && circularMeanHour < 13)) {
    return {
      id: 'early_bird',
      label: '晨光破晓者',
      tagline: '别人还在赖床，你已经和 AI 推完第一波代码',
      circularMeanHour,
      peakHour,
    };
  }

  return {
    id: 'daylight_builder',
    label: '白昼构筑师',
    tagline: '节奏稳定高效，在黄金工作时段输出最稳',
    circularMeanHour,
    peakHour,
  };
}
