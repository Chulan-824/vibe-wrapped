import { AGENT_LABELS, type AgentSource, type WrappedReportData } from '@vibe-wrapped/shared';
import { pad2 } from './time.js';

interface PersonaInput {
  detectedAgents: AgentSource[];
  overview: WrappedReportData['overview'];
  lateNightRecord: WrappedReportData['lateNightRecord'];
  vocabulary: WrappedReportData['vocabulary'];
  activityDistribution: WrappedReportData['activityDistribution'];
}

const ARCHITECT_TERMS = new Set(['架构', '重构', '设计', '方案', 'Schema', 'SQLite', 'PostgreSQL', '数据库', '状态管理', '规范']);
const DEBUG_TERMS = new Set(['排查', '报错', '修复', '调试', '并发', '死锁', '内存泄漏', 'OOM', 'WAL', '日志']);
const UI_TERMS = new Set(['React', 'Vue', 'Tailwind', 'CSS', 'SVG', 'HTML', 'Framer Motion', 'Motion', '组件', '样式', '动画', '卡片', '热力图', 'UI', 'UX', '主题', '皮肤']);

function countMatchingTerms(topTerms: string[], target: Set<string>): number {
  let count = 0;
  for (const term of topTerms) {
    if (target.has(term)) count += 1;
  }
  return count;
}

function chooseArchetype(input: PersonaInput): {
  archetypeId: string;
  title: string;
  subtitle: string;
} {
  const { detectedAgents, overview, lateNightRecord, vocabulary, activityDistribution } = input;
  const chrono = activityDistribution.chronotype.id;
  const top10Terms = vocabulary.topTechTerms.slice(0, 10).map((t) => t.term);

  const archHits = countMatchingTerms(top10Terms, ARCHITECT_TERMS);
  const debugHits = countMatchingTerms(top10Terms, DEBUG_TERMS);
  const uiHits = countMatchingTerms(top10Terms, UI_TERMS);

  if (overview.totalUserMessages === 0) {
    return {
      archetypeId: 'quiet-observer',
      title: '静候启程的探索者',
      subtitle: '空白画布已经就位，等待你的第一行 AI 协作记录',
    };
  }

  if (chrono === 'always_on') {
    return {
      archetypeId: 'always-on-commander',
      title: '全天候多端指挥官',
      subtitle: '昼夜流转不停歇，随时调度最趁手的 AI 搭档推进交付',
    };
  }

  if (chrono === 'night_owl' || lateNightRecord.lateNightTotalNights >= 20) {
    if (debugHits > archHits && debugHits >= 2) {
      return {
        archetypeId: 'midnight-debugger',
        title: '暗夜排障猎手',
        subtitle: '别人向 Bug 妥协的深夜，你和 AI 刚刚进入最佳心流',
      };
    }
    return {
      archetypeId: 'midnight-architect',
      title: '午夜重构架构师',
      subtitle: '白天拆解需求，深夜与 AI 一起重塑代码边界',
    };
  }

  if (chrono === 'early_bird') {
    return {
      archetypeId: 'dawn-sprinter',
      title: '晨光先驱工程师',
      subtitle: '在世界醒来之前，你已经和 AI 跑通了今天的第一个里程碑',
    };
  }

  if (detectedAgents.length >= 3 && overview.totalSessions >= 100) {
    return {
      archetypeId: 'multi-agent-orchestrator',
      title: '多 Agent 编排大师',
      subtitle: '按场景切换不同 AI 搭档，把复杂工程拆成丝滑流水线',
    };
  }

  if (uiHits >= 3) {
    return {
      archetypeId: 'daylight-craftsman',
      title: '白昼界面雕琢师',
      subtitle: '在规律的日光节拍里，把每一个交互细节打磨到顺手',
    };
  }

  if (archHits >= 2) {
    return {
      archetypeId: 'daylight-architect',
      title: '稳健系统构筑师',
      subtitle: '先理清边界与结构，再让 AI 高效把方案落地成代码',
    };
  }

  return {
    archetypeId: 'pragmatic-builder',
    title: '务实全栈践行者',
    subtitle: '节奏克制、目标清晰，用稳定高频的对话把想法变成现实',
  };
}

export function synthesizePersona(input: PersonaInput): WrappedReportData['persona'] {
  const { detectedAgents, overview, lateNightRecord, vocabulary, activityDistribution } = input;
  const archetype = chooseArchetype(input);

  const traits: Array<{ label: string; evidence: string }> = [];

  // Trait 1: Rhythm / Late-night / Streak
  if (lateNightRecord.hasRecord && lateNightRecord.lateNightTotalNights >= 5) {
    traits.push({
      label: '深夜常客',
      evidence: `全年 ${lateNightRecord.lateNightTotalNights} 个凌晨仍在对话，最晚至 ${lateNightRecord.displayTime}`,
    });
  } else if (overview.longestStreakDays >= 7) {
    traits.push({
      label: '持续打卡王',
      evidence: `最长连续 ${overview.longestStreakDays} 天与 AI 并肩编码（${overview.longestStreakRange.start} 至 ${overview.longestStreakRange.end}）`,
    });
  } else {
    const chrono = activityDistribution.chronotype;
    traits.push({
      label: chrono.label,
      evidence: `峰值活跃出现在 ${pad2(chrono.peakHour)}:00，最安静窗口为 ${activityDistribution.quietWindow.label}`,
    });
  }

  // Trait 2: Agent diversity / Core stack
  if (detectedAgents.length >= 2) {
    const names = detectedAgents
      .slice(0, 3)
      .map((a) => AGENT_LABELS[a])
      .join(' / ');
    const primaryShare = overview.agentBreakdown[0]?.sharePct ?? 0;
    traits.push({
      label: '多 Agent 指挥官',
      evidence: `熟练切换 ${names}，主力 ${AGENT_LABELS[overview.primaryAgent]} 占 ${primaryShare}%`,
    });
  } else if (vocabulary.topTechTerms.length >= 2) {
    const topNames = vocabulary.topTechTerms
      .slice(0, 3)
      .map((t) => t.term)
      .join(' / ');
    traits.push({
      label: '高频技术聚焦',
      evidence: `全年核心关键词锁定在 ${topNames}`,
    });
  } else {
    traits.push({
      label: '专一搭档派',
      evidence: `全年与 ${AGENT_LABELS[overview.primaryAgent]} 共完成 ${overview.totalSessions} 场对话`,
    });
  }

  // Trait 3: Catchphrase / Communication style
  if (vocabulary.catchphrases.length > 0) {
    const topPhrase = vocabulary.catchphrases[0];
    const phraseLabel =
      /方案|先别|拆解|设计|分析/.test(topPhrase.phrase)
        ? '先思后行派'
        : /排查|报错|为什么|修复/.test(topPhrase.phrase)
          ? '刨根问底派'
          : '鲜明口头禅';
    traits.push({
      label: phraseLabel,
      evidence: `年度高频口头禅「${topPhrase.phrase}」出现 ${topPhrase.count} 次`,
    });
  } else if (vocabulary.toneProfile.politenessScore >= 45) {
    traits.push({
      label: '礼貌协作官',
      evidence: `提问礼貌指数 ${vocabulary.toneProfile.politenessScore}/100，平均每轮 ${vocabulary.toneProfile.avgPromptChars} 字`,
    });
  } else {
    traits.push({
      label: '直击要点派',
      evidence: `平均每条提问 ${vocabulary.toneProfile.avgPromptChars} 字，代码粘贴占比 ${vocabulary.toneProfile.codePasteRatio}%`,
    });
  }

  const yearOneLiner =
    overview.totalUserMessages > 0
      ? `这一年，你与 AI 并肩敲下 ${overview.totalUserMessages.toLocaleString('en-US')} 次对话，在 ${overview.activeDays} 个日夜里投入约 ${overview.estimatedActiveHours} 小时，把想法一步步变成了现实。`
      : '这一年尚未记录到与 AI 的对话足迹，准备好开启下一段并肩编码的旅程吧。';

  return {
    archetypeId: archetype.archetypeId,
    title: archetype.title,
    subtitle: archetype.subtitle,
    traits,
    yearOneLiner,
  };
}
