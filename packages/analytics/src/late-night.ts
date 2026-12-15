import type { AgentSource, WrappedReportData } from '@vibe-wrapped/shared';
import { pad2, type CodingSession, type EnrichedMessage } from './time.js';
import { extractSessionKeywords } from './vocabulary.js';

interface LateNightCandidate {
  item: EnrichedMessage;
  session: CodingSession | undefined;
  classification: 'deep_grind' | 'early_inspiration';
  sessionTurnCount: number;
}

function isInLateNightWindow(item: EnrichedMessage, cutoffHour: number): boolean {
  if (cutoffHour <= 0) return false;
  const maxLogicalMinute = (24 + cutoffHour) * 60;
  return item.logicalMinuteOfDay >= 1440 && item.logicalMinuteOfDay < maxLogicalMinute;
}

function classifyCandidate(
  candidate: EnrichedMessage,
  session: CodingSession | undefined,
  cutoffHour: number
): 'deep_grind' | 'early_inspiration' {
  if (!session) {
    return 'early_inspiration';
  }

  const startedBefore0230 =
    session.startLocal.dateStr < candidate.local.dateStr ||
    (session.startLocal.dateStr === candidate.local.dateStr &&
      session.startLocal.hour * 60 + session.startLocal.minute < 150);

  let lateNightTurnsInSession = 0;
  for (const msg of session.userMessages) {
    if (isInLateNightWindow(msg, cutoffHour)) {
      lateNightTurnsInSession += 1;
    }
  }

  if (startedBefore0230 || lateNightTurnsInSession >= 2) {
    return 'deep_grind';
  }
  return 'early_inspiration';
}

function buildLateNightCaption(params: {
  hasRecord: boolean;
  hour: number;
  minute: number;
  displayTime: string;
  classification: 'deep_grind' | 'early_inspiration';
  sessionTurnCount: number;
  lateNightTotalNights: number;
}): string {
  const { hasRecord, hour, minute, displayTime, classification, sessionTurnCount, lateNightTotalNights } =
    params;

  if (!hasRecord) {
    if (displayTime === '--:--') {
      return '今年还没有检测到深夜编码记录，规律作息就是最强的生产力。';
    }
    return `今年没有跨过午夜的编码记录，最晚一次对话定格在 ${displayTime}——守住作息边界，本身就是一种稀缺超能力。`;
  }

  const minutePart = minute === 0 ? '整' : ` ${minute} 分`;
  const timePhrase = `凌晨 ${hour} 点${minutePart}`;

  if (classification === 'deep_grind') {
    if (hour >= 3) {
      return `${timePhrase}，整座城市都在沉睡，只有你和 AI 历经 ${sessionTurnCount} 轮拉锯，还在死磕最后一块硬骨头。`;
    }
    if (lateNightTotalNights >= 20) {
      return `${timePhrase}，这是你今年第 ${lateNightTotalNights} 个深夜档之一——夜色越深，你的心流反而越稳。`;
    }
    return `${timePhrase}，窗外彻底安静下来，你和 AI 在 ${sessionTurnCount} 轮连续对话里把难题一点点啃穿。`;
  }

  return `${timePhrase}，一道灵感突然敲门，你抓起键盘和 AI 快速记下了这颗清醒的火种。`;
}

export function analyzeLateNight(params: {
  userMessages: EnrichedMessage[];
  sessions: CodingSession[];
  cutoffHour: number;
  year: number;
  primaryAgent: AgentSource;
}): WrappedReportData['lateNightRecord'] {
  const { userMessages, sessions, cutoffHour, year, primaryAgent } = params;
  const sessionMap = new Map<string, CodingSession>();
  for (const s of sessions) {
    sessionMap.set(s.id, s);
  }

  const allLateNightUserMsgs = userMessages.filter((item) => isInLateNightWindow(item, cutoffHour));
  const lateNightNightsSet = new Set(allLateNightUserMsgs.map((item) => item.logicalDate));
  const lateNightTotalNights = lateNightNightsSet.size;
  const lateNightMessages = allLateNightUserMsgs.length;
  const lateNightSharePct =
    userMessages.length > 0
      ? Number(((lateNightMessages / userMessages.length) * 100).toFixed(1))
      : 0;

  const meaningfulLateNight = allLateNightUserMsgs.filter((item) => item.message.charCount >= 4);
  const candidatePool = meaningfulLateNight.length > 0 ? meaningfulLateNight : allLateNightUserMsgs;

  if (candidatePool.length > 0) {
    const evaluated: LateNightCandidate[] = candidatePool.map((item) => {
      const session = sessionMap.get(item.logicalSessionId);
      const classification = classifyCandidate(item, session, cutoffHour);
      const sessionTurnCount = session ? session.userMessages.length : 1;
      return { item, session, classification, sessionTurnCount };
    });

    const deepGrinds = evaluated.filter((c) => c.classification === 'deep_grind');
    const rankedPool = deepGrinds.length > 0 ? deepGrinds : evaluated;

    rankedPool.sort((a, b) => {
      if (b.item.logicalMinuteOfDay !== a.item.logicalMinuteOfDay) {
        return b.item.logicalMinuteOfDay - a.item.logicalMinuteOfDay;
      }
      if (b.sessionTurnCount !== a.sessionTurnCount) {
        return b.sessionTurnCount - a.sessionTurnCount;
      }
      return b.item.local.epochMs - a.item.local.epochMs;
    });

    const winner = rankedPool[0];
    const displayTime = `${pad2(winner.item.local.hour)}:${pad2(winner.item.local.minute)}`;
    const minutesPastMidnight = winner.item.local.hour * 60 + winner.item.local.minute;
    const topKeywords = winner.session
      ? extractSessionKeywords(winner.session.messages, 5)
      : extractSessionKeywords([winner.item], 5);

    return {
      cutoffHour,
      hasRecord: true,
      recordTimestampLocal: winner.item.local.localIso,
      logicalDate: winner.item.logicalDate,
      displayTime,
      minutesPastMidnight,
      sessionStartLocal: winner.session
        ? winner.session.startLocal.localIso
        : winner.item.local.localIso,
      sessionTurnCount: winner.sessionTurnCount,
      classification: winner.classification,
      lateNightTotalNights,
      lateNightMessages,
      lateNightSharePct,
      agent: winner.item.message.sourceAgent,
      projectName: winner.item.message.projectName,
      projectAlias: winner.item.message.projectAlias,
      topKeywords,
      storyCaption: buildLateNightCaption({
        hasRecord: true,
        hour: winner.item.local.hour,
        minute: winner.item.local.minute,
        displayTime,
        classification: winner.classification,
        sessionTurnCount: winner.sessionTurnCount,
        lateNightTotalNights,
      }),
    };
  }

  // Zero late-night messages: pick the latest evening/overall user message with honest hasRecord: false
  const meaningfulOverall = userMessages.filter((item) => item.message.charCount >= 4);
  const fallbackPool = meaningfulOverall.length > 0 ? meaningfulOverall : userMessages;

  if (fallbackPool.length > 0) {
    let latest = fallbackPool[0];
    let latestMinute = latest.local.hour * 60 + latest.local.minute;
    for (let i = 1; i < fallbackPool.length; i++) {
      const curr = fallbackPool[i];
      const currMinute = curr.local.hour * 60 + curr.local.minute;
      if (
        currMinute > latestMinute ||
        (currMinute === latestMinute && curr.local.epochMs > latest.local.epochMs)
      ) {
        latest = curr;
        latestMinute = currMinute;
      }
    }

    const session = sessionMap.get(latest.logicalSessionId);
    const displayTime = `${pad2(latest.local.hour)}:${pad2(latest.local.minute)}`;
    const topKeywords = session
      ? extractSessionKeywords(session.messages, 5)
      : extractSessionKeywords([latest], 5);

    return {
      cutoffHour,
      hasRecord: false,
      recordTimestampLocal: latest.local.localIso,
      logicalDate: latest.logicalDate,
      displayTime,
      minutesPastMidnight: 0,
      sessionStartLocal: session ? session.startLocal.localIso : latest.local.localIso,
      sessionTurnCount: session ? session.userMessages.length : 1,
      classification: 'early_inspiration',
      lateNightTotalNights: 0,
      lateNightMessages: 0,
      lateNightSharePct: 0,
      agent: latest.message.sourceAgent,
      projectName: latest.message.projectName,
      projectAlias: latest.message.projectAlias,
      topKeywords,
      storyCaption: buildLateNightCaption({
        hasRecord: false,
        hour: latest.local.hour,
        minute: latest.local.minute,
        displayTime,
        classification: 'early_inspiration',
        sessionTurnCount: session ? session.userMessages.length : 1,
        lateNightTotalNights: 0,
      }),
    };
  }

  const emptyDate = `${year}-01-01`;
  return {
    cutoffHour,
    hasRecord: false,
    recordTimestampLocal: `${emptyDate}T00:00:00Z`,
    logicalDate: emptyDate,
    displayTime: '--:--',
    minutesPastMidnight: 0,
    sessionStartLocal: `${emptyDate}T00:00:00Z`,
    sessionTurnCount: 0,
    classification: 'early_inspiration',
    lateNightTotalNights: 0,
    lateNightMessages: 0,
    lateNightSharePct: 0,
    agent: primaryAgent,
    projectName: '',
    projectAlias: '',
    topKeywords: [],
    storyCaption: buildLateNightCaption({
      hasRecord: false,
      hour: 0,
      minute: 0,
      displayTime: '--:--',
      classification: 'early_inspiration',
      sessionTurnCount: 0,
      lateNightTotalNights: 0,
    }),
  };
}
