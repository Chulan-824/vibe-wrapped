import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  AGENT_LABELS,
  DebugStorySchema,
  HumanHighlightSchema,
  NarrativeSectionSchema,
  NarrativeThemeClusterSchema,
  WrappedReportDataSchema,
  type DebugStory,
  type HumanHighlight,
  type HumanQuoteCandidate,
  type LlmOptions,
  type NarrativeDraftBundle,
  type NarrativeSection,
  type NarrativeThemeCluster,
  type SessionCard,
  type TopicClusterDraft,
  type WrappedReportData,
} from '@vibe-wrapped/shared';
import { estimateTokens, resolveLlmProvider } from './llm-providers.js';

export interface LlmPromptPair {
  systemPrompt: string;
  userPrompt: string;
  estimatedInputTokens: number;
}

export interface LlmDryRunAuditPayload {
  schemaVersion: '1.0.0';
  generatedAt: string;
  year: number;
  clusteringMethod: NarrativeDraftBundle['clusteringMethod'];
  privacyGuarantees: string[];
  totalEstimatedInputTokens: number;
  filterSummary: NarrativeDraftBundle['filterSummary'];
  sampleSessionCards: Array<{
    sid: string;
    logicalDate: string;
    month: string;
    quarter: SessionCard['quarter'];
    timeRange: string;
    agent: SessionCard['agent'];
    projectAlias: string;
    meaningfulTurns: number;
    totalTurns: number;
    keywords: string[];
    opening: string;
    pivot?: string;
    closing?: string;
    signals: SessionCard['signals'];
    dramaScore: number;
  }>;
  calls: {
    call1_themes_and_quarters: LlmPromptPair;
    call2_debug_and_highlights: LlmPromptPair;
    call3_persona_and_oneliner: LlmPromptPair;
  };
}

export interface NarrativeEnrichmentResult {
  narrative: NarrativeSection;
  persona: WrappedReportData['persona'];
  llmEnriched: boolean;
  llmProvider?: string;
  llmModel?: string;
  dryRunPath?: string;
}

interface DomainBucket {
  id: string;
  pattern: RegExp;
  shortLabel: string;
  titles: string[];
  taglines: Array<(k1: string, k2: string) => string>;
}

const DOMAIN_BUCKETS: DomainBucket[] = [
  {
    id: 'frontend',
    pattern:
      /^(react|vue|svelte|next\.?js|nuxt|astro|tailwind|css|scss|html|svg|vite|ui|ux|canvas|framer|motion|antd|shadcn|dom|webgl|three\.?js|组件|样式|布局|页面|交互|动画|卡片|可视化|前端|主题|皮肤|响应式|设计稿)$/i,
    shortLabel: '前端交互与视觉打磨',
    titles: ['前端交互与组件架构', '高质感界面与可视化打磨', '交互引擎与视觉体验升级'],
    taglines: [
      (k1, k2) => `围绕 ${k1} 与 ${k2}，把页面手感、排版比例与交互细节打磨到位`,
      (k1, k2) => `从 ${k1} 到 ${k2}，持续雕琢视觉层级与顺滑组件体验`,
      (k1, k2) => `在 ${k1} 与 ${k2} 的反复推敲里，把界面从能用做到耐看`,
    ],
  },
  {
    id: 'agent',
    pattern:
      /^(agent|agents|mcp|llm|prompt|skill|skills|workflow|codex|claude|openai|anthropic|gemini|ollama|embedding|rag|swarm|orca|subagent|tool|编排|智能体|工作流|提示词|自动化|工具链|上下文|插件)$/i,
    shortLabel: '多 Agent 编排与自动化',
    titles: ['多 Agent 编排与自动化', 'AI 协作管线与智能体实践', '自动化工具链与提示词工程'],
    taglines: [
      (k1, k2) => `用 ${k1} 和 ${k2} 把重复工程劳动沉淀为可复用的自动化管线`,
      (k1, k2) => `持续打通 ${k1}、${k2} 与多 Agent 协同闭环`,
      (k1, k2) => `让 ${k1} 与 ${k2} 成为顺手的工程杠杆，把精力留给关键决策`,
    ],
  },
  {
    id: 'data_perf',
    pattern:
      /^(sqlite|postgres|postgresql|mysql|redis|sql|wal|index|schema|db|database|cache|queue|async|worker|stream|oom|memory|cpu|perf|性能|排查|锁|锁表|并发|索引|数据库|缓存|内存|延迟|慢查询|存储|迁移|快照|事务)$/i,
    shortLabel: '数据存储与性能排查',
    titles: ['数据存储与性能排查', '底层存储与并发深水区', '状态持久化与系统调优'],
    taglines: [
      (k1, k2) => `聚焦 ${k1} 与 ${k2}，在数据一致性与性能边界里拆解硬骨头`,
      (k1, k2) => `从 ${k1} 到 ${k2}，把隐蔽瓶颈和并发隐患逐个击破`,
      (k1, k2) => `守住 ${k1} 与 ${k2} 的稳定性底线，让慢查询和锁竞争无处遁形`,
    ],
  },
  {
    id: 'backend_api',
    pattern:
      /^(api|rest|graphql|rpc|grpc|http|https|auth|jwt|oauth|webhook|server|node|nodejs|go|golang|python|rust|java|express|fastify|nest|gin|接口|服务端|后端|鉴权|权限|联调|契约|路由|中间件|微服务|登录|表单|中台)$/i,
    shortLabel: '接口契约与服务端联调',
    titles: ['接口契约与服务端联调', '服务端架构与权限治理', '业务中台与 API 演进'],
    taglines: [
      (k1, k2) => `围绕 ${k1} 与 ${k2} 厘清服务契约，稳步打通前后端联调`,
      (k1, k2) => `在 ${k1} 与 ${k2} 的复杂边界里守住清晰可控的接口设计`,
      (k1, k2) => `把 ${k1} 和 ${k2} 理顺成干净的服务层，减少联调返工`,
    ],
  },
  {
    id: 'engineering',
    pattern:
      /^(refactor|test|lint|ci|cd|git|github|docker|k8s|build|bundle|monorepo|pnpm|npm|typescript|ts|tsconfig|eslint|prettier|cli|shell|bash|重构|架构|类型|规范|拆解|提效|脚手架|工程化|构建|部署|审查|review|边界|模块|依赖)$/i,
    shortLabel: '工程提效与代码重构',
    titles: ['工程提效与代码重构', '类型安全与模块边界重塑', '研发基建与可维护性升级'],
    taglines: [
      (k1, k2) => `以 ${k1} 和 ${k2} 为抓手，持续还清技术债并收紧模块边界`,
      (k1, k2) => `先立 ${k1} 规范与 ${k2} 契约，让代码库保持轻盈可演进`,
      (k1, k2) => `反复打磨 ${k1} 与 ${k2}，把隐性复杂度整理成清晰结构`,
    ],
  },
  {
    id: 'product',
    pattern:
      /^(prd|doc|docs|markdown|wiki|obsidian|export|pdf|report|design|plan|spec|demo|note|产品|文档|需求|总结|报告|方案|原型|知识库|笔记|灵感|探索|工具|内容|文案|演示|梳理)$/i,
    shortLabel: '产品探索与工具打磨',
    titles: ['产品探索与工具打磨', '需求拆解与知识工具化', '创意落地与个人效率系统'],
    taglines: [
      (k1, k2) => `把 ${k1} 与 ${k2} 里的零散灵感打磨成真正顺手的小产品`,
      (k1, k2) => `围绕 ${k1} 和 ${k2} 快速验证想法，让好点子当天就能跑起来`,
      (k1, k2) => `从 ${k1} 梳理到 ${k2} 落地，持续沉淀属于自己的工具箱`,
    ],
  },
];

const FALLBACK_COLORS = ['#34d399', '#38bdf8', '#a78bfa', '#f59e0b', '#f472b6', '#2dd4bf'];

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildProjectAliasMap(
  draft: NarrativeDraftBundle,
  baseReport: WrappedReportData
): Map<string, string> {
  const map = new Map<string, string>();
  const register = (name?: string, alias?: string) => {
    const cleanName = name?.trim();
    const cleanAlias = alias?.trim();
    if (!cleanName || !cleanAlias) return;
    if (!map.has(cleanName)) {
      map.set(cleanName, cleanAlias);
    }
  };

  for (const proj of baseReport.overview.topProjects) {
    register(proj.projectName, proj.projectAlias);
  }
  register(baseReport.lateNightRecord.projectName, baseReport.lateNightRecord.projectAlias);

  for (const card of draft.sessionCards) {
    register(card.projectName, card.projectAlias);
  }
  for (const card of draft.debugCandidates) {
    register(card.projectName, card.projectAlias);
  }
  for (const cand of draft.humanQuoteCandidates) {
    register(cand.projectName, cand.projectAlias);
  }
  for (const cluster of draft.clusters) {
    for (const card of cluster.medoidCards) {
      register(card.projectName, card.projectAlias);
    }
  }
  return map;
}

function stripRawCodeForNarrative(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' [代码片段] ')
    .replace(/`[^`]{28,}`/g, ' [代码] ')
    .replace(/(?:\/Users\/|\/home\/|[A-Za-z]:\\)[^\s"'`<>|]+/g, '[本地路径]')
    .replace(/\b(sk-[A-Za-z0-9_-]{8,}|AIza[0-9A-Za-z_-]{16,}|ghp_[A-Za-z0-9]{16,}|xox[baprs]-[A-Za-z0-9-]+)\b/g, '[密钥]')
    .replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, '$1[令牌]')
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[邮箱]')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
}

function redactTextForLlm(
  raw: string,
  projectAliasMap: Map<string, string>,
  maxLen: number
): string {
  let cleaned = stripRawCodeForNarrative(raw);
  // Replace longest project names first to avoid partial collisions
  const sortedEntries = Array.from(projectAliasMap.entries())
    .filter(([name]) => name.length >= 3)
    .sort((a, b) => b[0].length - a[0].length);

  for (const [name, alias] of sortedEntries) {
    if (name === alias) continue;
    const regex = new RegExp(escapeRegExp(name), 'gi');
    cleaned = cleaned.replace(regex, alias);
  }
  return truncateText(cleaned, maxLen);
}

function aliasProjectListForLlm(
  projects: string[],
  projectAliasMap: Map<string, string>
): string[] {
  const result: string[] = [];
  let syntheticIdx = projectAliasMap.size + 1;
  for (const proj of projects) {
    const trimmed = proj.trim();
    if (!trimmed) continue;
    let mapped = projectAliasMap.get(trimmed);
    if (!mapped) {
      mapped = /^Project-\d+$/i.test(trimmed)
        ? trimmed
        : `Project-${String(syntheticIdx++).padStart(2, '0')}`;
    }
    if (!result.includes(mapped)) {
      result.push(mapped);
    }
  }
  return result;
}

function scoreBucket(keywords: string[], bucket: DomainBucket): number {
  let score = 0;
  for (let i = 0; i < keywords.length; i++) {
    const kw = keywords[i].trim();
    if (!kw) continue;
    const weight = Math.max(1, 5 - i);
    if (bucket.pattern.test(kw)) {
      score += weight * 2;
    } else {
      // Partial token match for compound terms like "前端组件" or "sqlite-wal"
      const parts = kw.split(/[\s/_-]+/).filter(Boolean);
      if (parts.some((p) => bucket.pattern.test(p))) {
        score += weight;
      }
    }
  }
  return score;
}

function classifyKeywordsToBucket(keywords: string[]): DomainBucket | null {
  let bestBucket: DomainBucket | null = null;
  let bestScore = 0;
  for (const bucket of DOMAIN_BUCKETS) {
    const score = scoreBucket(keywords, bucket);
    if (score > bestScore) {
      bestScore = score;
      bestBucket = bucket;
    }
  }
  return bestScore > 0 ? bestBucket : null;
}

function synthesizeClusterCopy(
  cluster: TopicClusterDraft,
  usedTitles: Set<string>,
  bucketUsage: Map<string, number>,
  index: number
): { title: string; tagline: string } {
  const kws = cluster.keywords.filter((k) => k.trim().length > 0);
  const k1 = kws[0] ?? '核心模块';
  const k2 = kws[1] ?? kws[0] ?? '系统演进';

  const bucket = classifyKeywordsToBucket(kws);
  if (bucket) {
    const count = bucketUsage.get(bucket.id) ?? 0;
    bucketUsage.set(bucket.id, count + 1);

    let title = bucket.titles[count] ?? '';
    if (!title || usedTitles.has(title)) {
      const candidate = `「${k1}」${bucket.shortLabel}`;
      title = usedTitles.has(candidate)
        ? `${k1} 与 ${k2} 专项攻坚`
        : candidate;
    }
    usedTitles.add(title);
    const taglineBuilder = bucket.taglines[count % bucket.taglines.length];
    return {
      title,
      tagline: taglineBuilder(k1, k2),
    };
  }

  // No predefined bucket hit: synthesize idiomatic Chinese title from top keywords
  const candidateTitles = [
    kws.length >= 2 ? `${k1} 与 ${k2} 核心实战` : `${k1} 深度探索与实践`,
    kws.length >= 2 ? `围绕 ${k1} / ${k2} 的工程攻坚` : `${k1} 专项打磨与演进`,
    `高频工程实战与日常打磨 #${index + 1}`,
  ];
  const title = candidateTitles.find((t) => !usedTitles.has(t)) ?? candidateTitles[0];
  usedTitles.add(title);

  const tagline =
    kws.length >= 2
      ? `累计 ${cluster.sessionCount} 场对话，持续围绕 ${k1}、${k2} 推进交付`
      : `累计 ${cluster.sessionCount} 场对话，聚焦核心场景稳步推进`;

  return { title, tagline };
}

function synthesizeQuarterlyShift(
  draft: NarrativeDraftBundle
): NarrativeSection['quarterlyShift'] {
  const quarterOrder: Array<'Q1' | 'Q2' | 'Q3' | 'Q4'> = ['Q1', 'Q2', 'Q3', 'Q4'];
  const countMap = new Map(draft.quarterlyCounts.map((q) => [q.quarter, q]));
  const totalSessions = draft.quarterlyCounts.reduce((acc, q) => acc + q.sessionCount, 0);

  const quarters = quarterOrder.map((quarter) => {
    const entry = countMap.get(quarter);
    const sessionCount = entry?.sessionCount ?? 0;
    const topKeywords = (entry?.topKeywords ?? []).filter((k) => k.trim().length > 0);

    if (sessionCount === 0) {
      return {
        quarter,
        focus: totalSessions > 0 ? '蓄力休整与零散探索' : '暂未记录对话',
        sessionCount: 0,
      };
    }

    const bucket = classifyKeywordsToBucket(topKeywords);
    const k1 = topKeywords[0];
    const k2 = topKeywords[1];

    let focus: string;
    if (bucket && k1) {
      focus = `${bucket.shortLabel}（${k1}${k2 ? ` / ${k2}` : ''}）`;
    } else if (k1 && k2) {
      focus = `聚焦 ${k1} 与 ${k2} 实战推进`;
    } else if (k1) {
      focus = `围绕 ${k1} 持续迭代`;
    } else {
      focus = '日常开发与问题攻坚';
    }

    return {
      quarter,
      focus: truncateText(focus, 28),
      sessionCount,
    };
  });

  const activeQuarters = quarters.filter((q) => q.sessionCount > 0);
  if (activeQuarters.length === 0) {
    return {
      headline: '这一年尚未积累足够的深度对话样本，等待下一段探索开启',
      quarters,
    };
  }

  const peak = activeQuarters.reduce((best, cur) =>
    cur.sessionCount > best.sessionCount ? cur : best
  );

  if (activeQuarters.length === 1) {
    return {
      headline: `全年主力火力集中在 ${peak.quarter}（${peak.sessionCount} 场），核心围绕「${peak.focus}」展开攻坚`,
      quarters,
    };
  }

  const first = activeQuarters[0];
  const last = activeQuarters[activeQuarters.length - 1];
  const headline =
    first.focus === last.focus
      ? `全年持续深耕「${peak.focus}」，在 ${peak.quarter} 迎来最密集的 ${peak.sessionCount} 场对话高峰`
      : `从 ${first.quarter} 的「${first.focus}」一路演进至 ${last.quarter} 的「${last.focus}」，${peak.quarter} 创下 ${peak.sessionCount} 场峰值`;

  return {
    headline,
    quarters,
  };
}

function synthesizeDeterministicDebugStory(
  draft: NarrativeDraftBundle,
  baseReport: WrappedReportData
): DebugStory {
  const top = draft.debugCandidates[0];
  if (!top) {
    return {
      hasStory: false,
      title: '这一年风平浪静，暂无硬核排障长战记录',
      logicalDate: `${baseReport.meta.year}-01-01`,
      timeRange: '--:-- - --:--',
      turnCount: 0,
      agent: baseReport.overview.primaryAgent,
      projectName: baseReport.overview.topProjects[0]?.projectName ?? '',
      projectAlias: baseReport.overview.topProjects[0]?.projectAlias ?? 'Project-01',
      keywords: [],
      acts: {
        symptom: '全年未检测到多轮拉锯式的排障长会话。',
        plotTwist: '绝大多数问题都在几轮高效沟通内顺利定位。',
        breakthrough: '保持这份顺滑、低内耗的工程手感。',
      },
      punchline: '没有惊心动魄的通宵救火，本身就是最好的工程嘉奖。',
    };
  }

  const turnCount = Math.max(top.totalTurns, top.meaningfulTurns);
  const kws = top.keywords.filter(Boolean).slice(0, 5);
  const mainKw = kws[0] ?? '疑难故障';
  const secondaryKw = kws[1] ?? kws[0] ?? '边界问题';
  const isLateNight = top.signals.includes('late_night');
  const isResolved = top.signals.includes('resolved');
  const hasFrustration = top.signals.includes('frustration');

  const openingClean = truncateText(stripRawCodeForNarrative(top.opening), 90);
  const pivotClean = top.pivot ? truncateText(stripRawCodeForNarrative(top.pivot), 90) : '';
  const closingClean = top.closing ? truncateText(stripRawCodeForNarrative(top.closing), 90) : '';

  const title = isLateNight
    ? `深夜「${mainKw}」${turnCount} 轮突围战`
    : `「${mainKw}」${turnCount} 轮硬核排障实录`;

  const symptom = openingClean
    ? `起手便撞上棘手现场：「${openingClean}」，围绕 ${mainKw} 迅速拉响排障警报。`
    : `在 ${top.timeRange} 围绕 ${mainKw} 与 ${secondaryKw} 遭遇连续异常，一场 ${turnCount} 轮硬仗就此打响。`;

  const plotTwist = pivotClean
    ? `排查推进到中段意外反转：「${pivotClean}」，不得不推翻表象重新核对根因。`
    : hasFrustration
      ? `前几轮尝试接连踩空，围绕 ${mainKw} 和 ${secondaryKw} 反复排查链路与状态边界。`
      : `深入定位后发现问题远比表层报错复杂，连续拆解 ${mainKw} 与 ${secondaryKw} 的耦合细节。`;

  const breakthrough = closingClean
    ? `拉锯至第 ${turnCount} 轮迎来转机：「${closingClean}」，最终将问题稳稳收口。`
    : isResolved
      ? `历经 ${turnCount} 轮抽丝剥茧后终于锁定症结，验证通过顺利收官。`
      : `耗时 ${turnCount} 轮摸清整条故障链路，为后续彻底根治攒足了关键线索。`;

  const punchline = isLateNight
    ? '夜深不是放弃的理由，往往是最后一块拼图归位的时刻。'
    : isResolved
      ? '每一个让人抓狂的 Bug，最终都成了最扎实的技术肌肉记忆。'
      : '死磕到底的耐心，本身就是工程师最稀缺的武器。';

  return {
    hasStory: true,
    title,
    logicalDate: top.logicalDate,
    timeRange: top.timeRange,
    turnCount,
    agent: top.agent,
    projectName: top.projectName,
    projectAlias: top.projectAlias,
    keywords: kws,
    acts: {
      symptom,
      plotTwist,
      breakthrough,
    },
    punchline,
  };
}

function buildTagCommentary(cand: HumanQuoteCandidate): string {
  const tag = cand.suggestedTag.trim();
  const hour = Number(cand.time.split(':')[0]);
  const isLate = !Number.isNaN(hour) && (hour >= 23 || hour < 5);

  if (/产品|灵光|创意|想法|方向/.test(tag)) {
    return isLate
      ? '深夜灵光往往最值钱，一句话点亮了整个产品的灵魂。'
      : '直觉精准的一句构想，瞬间把需求从「能用」拉到了「有意思」。';
  }
  if (/架构|拍板|边界|规范|设计/.test(tag)) {
    return '资深工程直觉：省下三天返工，往往只靠开头这一句拍板。';
  }
  if (/审美|洁癖|视觉|细节|体验|样式/.test(tag)) {
    return '绝不向「差不多就行」的像素妥协，质感全藏在较真里。';
  }
  if (/排障|执念|吐槽|崩溃|抓狂|报错/.test(tag)) {
    return isLate
      ? '凌晨还在和离谱 Bug 对线，隔着屏幕都能感受到那股执念。'
      : '真实到令人会心一笑的排障瞬间，每个写代码的人都懂。';
  }
  if (/灵魂|发问|反思|追问|原理/.test(tag)) {
    return '不满足于贴一段能跑的代码，非要把底层为什么问个水落石出。';
  }
  if (/效率|极简|提效|自动化/.test(tag)) {
    return '把复杂度挡在门外，用最克制的方案解决最烦人的重复劳动。';
  }
  if (isLate) {
    return `深夜 ${cand.time} 的清醒发言，属于夜色里的真实人类高光。`;
  }
  return '褪去模板指令后的真实表达，一眼能看出你的工程品味与脾气。';
}

function synthesizeDeterministicHighlights(
  draft: NarrativeDraftBundle
): HumanHighlight[] {
  const candidates = draft.humanQuoteCandidates;
  if (candidates.length === 0) return [];

  const selected: HumanQuoteCandidate[] = [];
  const usedQuotes = new Set<string>();
  const usedTags = new Set<string>();
  const usedDates = new Set<string>();

  const normalizeKey = (q: string) => q.replace(/\s+/g, '').slice(0, 32).toLowerCase();

  // Pass 1: maximize diversity across tag & date
  for (const cand of candidates) {
    if (selected.length >= 4) break;
    const cleanQuote = truncateText(stripRawCodeForNarrative(cand.quote), 120);
    if (cleanQuote.length < 8) continue;
    const key = normalizeKey(cleanQuote);
    if (usedQuotes.has(key)) continue;

    if (!usedTags.has(cand.suggestedTag) && !usedDates.has(cand.date)) {
      selected.push({ ...cand, quote: cleanQuote });
      usedQuotes.add(key);
      usedTags.add(cand.suggestedTag);
      usedDates.add(cand.date);
    }
  }

  // Pass 2: fill up to 3–4 items relaxing tag/date uniqueness
  for (const cand of candidates) {
    if (selected.length >= 4) break;
    const cleanQuote = truncateText(stripRawCodeForNarrative(cand.quote), 120);
    if (cleanQuote.length < 8) continue;
    const key = normalizeKey(cleanQuote);
    if (usedQuotes.has(key)) continue;

    selected.push({ ...cand, quote: cleanQuote });
    usedQuotes.add(key);
  }

  return selected.map((cand) => ({
    id: cand.id,
    tag: cand.suggestedTag.trim() || '真实瞬间',
    quote: cand.quote,
    commentary: buildTagCommentary(cand),
    date: cand.date,
    time: cand.time,
    agent: cand.agent,
    projectName: cand.projectName,
    projectAlias: cand.projectAlias,
  }));
}

/**
 * High-craft Zero-LLM deterministic narrative generator.
 * Always produces valid, idiomatic Chinese narrative sections from real local clusters & candidates.
 */
export function buildDeterministicNarrative(
  draft: NarrativeDraftBundle,
  baseReport: WrappedReportData
): NarrativeSection {
  const usedTitles = new Set<string>();
  const bucketUsage = new Map<string, number>();

  const themes: NarrativeThemeCluster[] = draft.clusters.map((cluster, idx) => {
    const { title, tagline } = synthesizeClusterCopy(cluster, usedTitles, bucketUsage, idx);
    return {
      id: cluster.id,
      title,
      tagline,
      sharePct: cluster.sharePct,
      sessionCount: cluster.sessionCount,
      peakMonths: cluster.peakMonths,
      keywords: cluster.keywords.slice(0, 6),
      sampleProjects: cluster.sampleProjects,
      colorToken: cluster.colorToken || FALLBACK_COLORS[idx % FALLBACK_COLORS.length],
    };
  });

  const quarterlyShift = synthesizeQuarterlyShift(draft);
  const debugStory = synthesizeDeterministicDebugStory(draft, baseReport);
  const humanHighlights = synthesizeDeterministicHighlights(draft);

  return NarrativeSectionSchema.parse({
    filterSummary: draft.filterSummary,
    themes,
    quarterlyShift,
    debugStory,
    humanHighlights,
  });
}

function buildCall1Prompts(
  draft: NarrativeDraftBundle,
  projectAliasMap: Map<string, string>,
  year: number
): LlmPromptPair {
  const systemPrompt = [
    '你是 Vibe Wrapped 年度报告的中文资深技术编辑，擅长从聚类特征中提炼精准、有品味、不悬浮的年度主题标题与季度演进叙事。',
    '严格约束：',
    '1. 严禁虚构数字、项目或事实；严格保留输入中的聚类 id 和季度名 Q1~Q4。',
    '2. 标题简洁有力（6~14 个中文字符），避免「Cluster 1」「综合开发」等空泛措辞。',
    '3. tagline 为一句凝练的中文副标题（12~28 字），有画面感和工程实感。',
    '4. 仅输出合法 JSON 对象，格式：',
    '{"themes":[{"id":"...","title":"...","tagline":"..."}],"quarterlyHeadline":"...","quarters":[{"quarter":"Q1","focus":"..."}]}',
  ].join('\n');

  const compactClusters = draft.clusters.map((c) => ({
    id: c.id,
    sharePct: c.sharePct,
    sessionCount: c.sessionCount,
    peakMonths: c.peakMonths,
    keywords: c.keywords.slice(0, 8),
    sampleProjects: aliasProjectListForLlm(c.sampleProjects, projectAliasMap),
    medoidCards: c.medoidCards.slice(0, 4).map((card) => ({
      month: card.month,
      timeRange: card.timeRange,
      turnCount: card.totalTurns,
      projectAlias: card.projectAlias,
      keywords: card.keywords.slice(0, 6),
      signals: card.signals,
      opening: redactTextForLlm(card.opening, projectAliasMap, 90),
      ...(card.pivot ? { pivot: redactTextForLlm(card.pivot, projectAliasMap, 70) } : {}),
      ...(card.closing ? { closing: redactTextForLlm(card.closing, projectAliasMap, 70) } : {}),
    })),
  }));

  const userPrompt = JSON.stringify(
    {
      year,
      clusters: compactClusters,
      quarterlyCounts: draft.quarterlyCounts,
    },
    null,
    2
  );

  return {
    systemPrompt,
    userPrompt,
    estimatedInputTokens: estimateTokens(systemPrompt) + estimateTokens(userPrompt),
  };
}

function buildCall2Prompts(
  draft: NarrativeDraftBundle,
  projectAliasMap: Map<string, string>,
  year: number
): LlmPromptPair {
  const systemPrompt = [
    '你是 Vibe Wrapped 年度报告的中文故事策划，负责两件事：',
    '(A) 从候选排障会话中挑选最有戏剧张力的一场，改写成紧凑生动的三幕剧（symptom / plotTwist / breakthrough）与一句金句 punchline；',
    '(B) 从候选人类发言中挑选 3~4 条最有趣、最真实、最有洞察或最让人会心一笑的发言，给出精炼标签 tag（2~5 字）与风趣点评 commentary（14~36 字）。',
    '严格约束：',
    '1. 主动忽略任何残留的常规 Skill/命令/机械指令/复制粘贴模板，只挑真实的人类思考、吐槽、拍板或审美瞬间。',
    '2. 严禁捏造原话、日期、轮次或项目名；不要在输出中贴出原始代码。',
    '3. debugStoryIndex 必须是 debugCandidates 中的合法数组下标（从 0 开始）；highlights 中的 id 必须原样取自 humanQuoteCandidates。',
    '4. 仅输出合法 JSON 对象，格式：',
    '{"debugStoryIndex":0,"title":"...","acts":{"symptom":"...","plotTwist":"...","breakthrough":"..."},"punchline":"...","highlights":[{"id":"...","tag":"...","commentary":"..."}]}',
  ].join('\n');

  const top5Debug = draft.debugCandidates.slice(0, 5).map((card, index) => ({
    index,
    logicalDate: card.logicalDate,
    timeRange: card.timeRange,
    turnCount: Math.max(card.totalTurns, card.meaningfulTurns),
    agent: card.agent,
    projectAlias: card.projectAlias,
    keywords: card.keywords.slice(0, 6),
    signals: card.signals,
    dramaScore: card.dramaScore,
    opening: redactTextForLlm(card.opening, projectAliasMap, 120),
    ...(card.pivot ? { pivot: redactTextForLlm(card.pivot, projectAliasMap, 110) } : {}),
    ...(card.closing ? { closing: redactTextForLlm(card.closing, projectAliasMap, 110) } : {}),
  }));

  const top10Quotes = draft.humanQuoteCandidates.slice(0, 10).map((cand) => ({
    id: cand.id,
    date: cand.date,
    time: cand.time,
    agent: cand.agent,
    projectAlias: cand.projectAlias,
    suggestedTag: cand.suggestedTag,
    keywords: cand.keywords.slice(0, 5),
    quote: redactTextForLlm(cand.quote, projectAliasMap, 140),
  }));

  const userPrompt = JSON.stringify(
    {
      year,
      debugCandidates: top5Debug,
      humanQuoteCandidates: top10Quotes,
    },
    null,
    2
  );

  return {
    systemPrompt,
    userPrompt,
    estimatedInputTokens: estimateTokens(systemPrompt) + estimateTokens(userPrompt),
  };
}

function buildCall3Prompts(
  baseReport: WrappedReportData,
  themeTitles: string[]
): LlmPromptPair {
  const systemPrompt = [
    '你是 Vibe Wrapped 年度报告的中文人格画像文案官，负责根据年度客观统计生成专属「年度编程人格」海报文案。',
    '严格约束：',
    '1. 所有 evidence 和 yearOneLiner 中引用的数字必须严格来自输入统计，禁止编造任何数字。',
    '2. title 为 4~10 字的鲜明中文人格称号；subtitle 为一句 12~26 字的凝练解读。',
    '3. traits 必须恰好包含 3 条，每条含 label（3~8 字）和 evidence（12~34 字，带具体数据依据）。',
    '4. yearOneLiner 为一句有温度、克制不油腻的年度收官金句（24~56 字）。',
    '5. 仅输出合法 JSON 对象，格式：',
    '{"title":"...","subtitle":"...","traits":[{"label":"...","evidence":"..."},{"label":"...","evidence":"..."},{"label":"...","evidence":"..."}],"yearOneLiner":"..."}',
  ].join('\n');

  const summaryInput = {
    year: baseReport.meta.year,
    overview: {
      totalUserMessages: baseReport.overview.totalUserMessages,
      totalSessions: baseReport.overview.totalSessions,
      activeDays: baseReport.overview.activeDays,
      longestStreakDays: baseReport.overview.longestStreakDays,
      estimatedActiveHours: baseReport.overview.estimatedActiveHours,
      detectedAgents: baseReport.meta.detectedAgents.map((a) => AGENT_LABELS[a] ?? a),
      primaryAgent: AGENT_LABELS[baseReport.overview.primaryAgent] ?? baseReport.overview.primaryAgent,
      primaryAgentSharePct: baseReport.overview.agentBreakdown[0]?.sharePct ?? 0,
    },
    chronotype: baseReport.activityDistribution.chronotype,
    quietWindow: baseReport.activityDistribution.quietWindow.label,
    lateNightRecord: {
      hasRecord: baseReport.lateNightRecord.hasRecord,
      displayTime: baseReport.lateNightRecord.displayTime,
      lateNightTotalNights: baseReport.lateNightRecord.lateNightTotalNights,
      lateNightSharePct: baseReport.lateNightRecord.lateNightSharePct,
      topKeywords: baseReport.lateNightRecord.topKeywords.slice(0, 5),
    },
    topTechTerms: baseReport.vocabulary.topTechTerms.slice(0, 10).map((t) => ({
      term: t.term,
      count: t.count,
    })),
    catchphrases: baseReport.vocabulary.catchphrases.slice(0, 5),
    toneProfile: baseReport.vocabulary.toneProfile,
    themeTitles: themeTitles.slice(0, 6),
  };

  const userPrompt = JSON.stringify(summaryInput, null, 2);

  return {
    systemPrompt,
    userPrompt,
    estimatedInputTokens: estimateTokens(systemPrompt) + estimateTokens(userPrompt),
  };
}

/**
 * Builds the exact redacted 3-call LLM audit bundle (strictly projectAlias only, zero raw code/secrets).
 */
export function buildLlmDryRunPayload(
  draft: NarrativeDraftBundle,
  baseReport: WrappedReportData
): LlmDryRunAuditPayload {
  const projectAliasMap = buildProjectAliasMap(draft, baseReport);
  const deterministic = buildDeterministicNarrative(draft, baseReport);

  const call1 = buildCall1Prompts(draft, projectAliasMap, baseReport.meta.year);
  const call2 = buildCall2Prompts(draft, projectAliasMap, baseReport.meta.year);
  const call3 = buildCall3Prompts(
    baseReport,
    deterministic.themes.map((t) => t.title)
  );

  const sampleSessionCards = draft.sessionCards.slice(0, 10).map((card) => ({
    sid: card.sid,
    logicalDate: card.logicalDate,
    month: card.month,
    quarter: card.quarter,
    timeRange: card.timeRange,
    agent: card.agent,
    projectAlias: card.projectAlias,
    meaningfulTurns: card.meaningfulTurns,
    totalTurns: card.totalTurns,
    keywords: card.keywords.slice(0, 6),
    opening: redactTextForLlm(card.opening, projectAliasMap, 120),
    ...(card.pivot ? { pivot: redactTextForLlm(card.pivot, projectAliasMap, 100) } : {}),
    ...(card.closing ? { closing: redactTextForLlm(card.closing, projectAliasMap, 100) } : {}),
    signals: card.signals,
    dramaScore: card.dramaScore,
  }));

  return {
    schemaVersion: '1.0.0',
    generatedAt: new Date().toISOString(),
    year: baseReport.meta.year,
    clusteringMethod: draft.clusteringMethod,
    privacyGuarantees: [
      '仅发送脱敏后的 projectAlias（如 Project-01），不包含真实本地项目名或目录路径',
      '已剔除代码块、绝对路径、邮箱与常见密钥/令牌模式',
      '所有统计数字、日期、原话与轮次在落盘前执行硬事实绑定（LLM 不可篡改）',
    ],
    totalEstimatedInputTokens:
      call1.estimatedInputTokens + call2.estimatedInputTokens + call3.estimatedInputTokens,
    filterSummary: draft.filterSummary,
    sampleSessionCards,
    calls: {
      call1_themes_and_quarters: call1,
      call2_debug_and_highlights: call2,
      call3_persona_and_oneliner: call3,
    },
  };
}

function asRecord(val: unknown): Record<string, unknown> | null {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : null;
}

function asNonEmptyString(val: unknown, maxLen: number): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  return truncateText(trimmed, maxLen);
}

function applyCall1Output(
  raw: unknown,
  baselineThemes: NarrativeThemeCluster[],
  baselineQuarterly: NarrativeSection['quarterlyShift']
): {
  themes: NarrativeThemeCluster[];
  quarterlyShift: NarrativeSection['quarterlyShift'];
  applied: boolean;
} {
  const obj = asRecord(raw);
  if (!obj) {
    throw new Error('Call 1 输出不是合法 JSON 对象');
  }

  let applied = false;

  // Bind themes by deterministic cluster id (hard fact-binding on all numeric/factual fields)
  const llmThemeMap = new Map<string, { title?: string; tagline?: string }>();
  if (Array.isArray(obj.themes)) {
    for (const item of obj.themes) {
      const rec = asRecord(item);
      if (!rec) continue;
      const id = asNonEmptyString(rec.id, 64);
      if (!id) continue;
      const title = asNonEmptyString(rec.title, 32) ?? undefined;
      const tagline = asNonEmptyString(rec.tagline, 80) ?? undefined;
      if (title || tagline) {
        llmThemeMap.set(id, { title, tagline });
      }
    }
  }

  const mergedThemes: NarrativeThemeCluster[] = baselineThemes.map((base) => {
    const patch = llmThemeMap.get(base.id);
    if (!patch) return base;
    const candidate: NarrativeThemeCluster = {
      ...base,
      title: patch.title ?? base.title,
      tagline: patch.tagline ?? base.tagline,
    };
    const parsed = NarrativeThemeClusterSchema.safeParse(candidate);
    if (parsed.success) {
      applied = true;
      return parsed.data;
    }
    return base;
  });

  // Bind quarterlyShift preserving deterministic quarter order & sessionCount
  const llmQuarterMap = new Map<string, string>();
  if (Array.isArray(obj.quarters)) {
    for (const item of obj.quarters) {
      const rec = asRecord(item);
      if (!rec) continue;
      const q = asNonEmptyString(rec.quarter, 8);
      const focus = asNonEmptyString(rec.focus, 40);
      if (q && focus) {
        llmQuarterMap.set(q.toUpperCase(), focus);
      }
    }
  }

  const llmHeadline = asNonEmptyString(obj.quarterlyHeadline, 120);
  const candidateQuarterly: NarrativeSection['quarterlyShift'] = {
    headline: llmHeadline ?? baselineQuarterly.headline,
    quarters: baselineQuarterly.quarters.map((q) => ({
      quarter: q.quarter,
      sessionCount: q.sessionCount,
      focus: q.sessionCount > 0 ? (llmQuarterMap.get(q.quarter) ?? q.focus) : q.focus,
    })),
  };

  const parsedQuarterly = NarrativeSectionSchema.shape.quarterlyShift.safeParse(candidateQuarterly);
  const finalQuarterly = parsedQuarterly.success ? parsedQuarterly.data : baselineQuarterly;
  if (parsedQuarterly.success && (llmHeadline || llmQuarterMap.size > 0)) {
    applied = true;
  }

  return {
    themes: mergedThemes,
    quarterlyShift: finalQuarterly,
    applied,
  };
}

function applyCall2Output(
  raw: unknown,
  draft: NarrativeDraftBundle,
  baselineDebugStory: DebugStory,
  baselineHighlights: HumanHighlight[]
): {
  debugStory: DebugStory;
  humanHighlights: HumanHighlight[];
  applied: boolean;
} {
  const obj = asRecord(raw);
  if (!obj) {
    throw new Error('Call 2 输出不是合法 JSON 对象');
  }

  let applied = false;
  let finalDebugStory = baselineDebugStory;

  // Hard Fact-Binding for Debug Story
  const top5Debug = draft.debugCandidates.slice(0, 5);
  if (top5Debug.length > 0) {
    const rawIdx = typeof obj.debugStoryIndex === 'number' ? Math.trunc(obj.debugStoryIndex) : 0;
    const chosenIdx = rawIdx >= 0 && rawIdx < top5Debug.length ? rawIdx : 0;
    const chosenCard = top5Debug[chosenIdx];

    const actsObj = asRecord(obj.acts);
    const title = asNonEmptyString(obj.title, 48);
    const symptom = actsObj ? asNonEmptyString(actsObj.symptom, 140) : null;
    const plotTwist = actsObj ? asNonEmptyString(actsObj.plotTwist, 140) : null;
    const breakthrough = actsObj ? asNonEmptyString(actsObj.breakthrough, 140) : null;
    const punchline = asNonEmptyString(obj.punchline, 90);

    if (title && symptom && plotTwist && breakthrough && punchline) {
      const candidateDebug: DebugStory = {
        hasStory: true,
        title,
        logicalDate: chosenCard.logicalDate,
        timeRange: chosenCard.timeRange,
        turnCount: Math.max(chosenCard.totalTurns, chosenCard.meaningfulTurns),
        agent: chosenCard.agent,
        projectName: chosenCard.projectName,
        projectAlias: chosenCard.projectAlias,
        keywords: chosenCard.keywords.slice(0, 5),
        acts: {
          symptom,
          plotTwist,
          breakthrough,
        },
        punchline,
      };
      const parsedDebug = DebugStorySchema.safeParse(candidateDebug);
      if (parsedDebug.success) {
        finalDebugStory = parsedDebug.data;
        applied = true;
      }
    }
  }

  // Hard Fact-Binding for Human Highlights (only pick IDs from top10 deterministic candidates)
  let finalHighlights = baselineHighlights;
  const top10Map = new Map(draft.humanQuoteCandidates.slice(0, 10).map((c) => [c.id, c]));
  if (Array.isArray(obj.highlights) && top10Map.size > 0) {
    const seenIds = new Set<string>();
    const boundHighlights: HumanHighlight[] = [];
    for (const item of obj.highlights) {
      if (boundHighlights.length >= 4) break;
      const rec = asRecord(item);
      if (!rec) continue;
      const id = asNonEmptyString(rec.id, 64);
      if (!id || seenIds.has(id)) continue;
      const source = top10Map.get(id);
      if (!source) continue;

      const tag = asNonEmptyString(rec.tag, 16) ?? source.suggestedTag;
      const commentary = asNonEmptyString(rec.commentary, 80);
      if (!commentary) continue;

      const candidateHighlight: HumanHighlight = {
        id: source.id,
        tag,
        quote: truncateText(stripRawCodeForNarrative(source.quote), 140),
        commentary,
        date: source.date,
        time: source.time,
        agent: source.agent,
        projectName: source.projectName,
        projectAlias: source.projectAlias,
      };
      const parsedHl = HumanHighlightSchema.safeParse(candidateHighlight);
      if (parsedHl.success) {
        seenIds.add(id);
        boundHighlights.push(parsedHl.data);
      }
    }

    if (boundHighlights.length > 0) {
      finalHighlights = boundHighlights;
      applied = true;
    }
  }

  return {
    debugStory: finalDebugStory,
    humanHighlights: finalHighlights,
    applied,
  };
}

function applyCall3Output(
  raw: unknown,
  basePersona: WrappedReportData['persona']
): {
  persona: WrappedReportData['persona'];
  applied: boolean;
} {
  const obj = asRecord(raw);
  if (!obj) {
    throw new Error('Call 3 输出不是合法 JSON 对象');
  }

  const title = asNonEmptyString(obj.title, 28);
  const subtitle = asNonEmptyString(obj.subtitle, 72);
  const yearOneLiner = asNonEmptyString(obj.yearOneLiner, 140);
  if (!title || !subtitle || !yearOneLiner || !Array.isArray(obj.traits)) {
    throw new Error('Call 3 缺少必要的人格字段');
  }

  const validTraits: Array<{ label: string; evidence: string }> = [];
  for (const item of obj.traits) {
    const rec = asRecord(item);
    if (!rec) continue;
    const label = asNonEmptyString(rec.label, 20);
    const evidence = asNonEmptyString(rec.evidence, 80);
    if (label && evidence) {
      validTraits.push({ label, evidence });
    }
  }

  // Strictly require exact 3 traits
  if (validTraits.length !== 3) {
    throw new Error(`Call 3 traits 数量须为 3，实际为 ${validTraits.length}`);
  }

  const candidate: WrappedReportData['persona'] = {
    archetypeId: basePersona.archetypeId,
    title,
    subtitle,
    traits: validTraits,
    yearOneLiner,
  };

  const parsed = WrappedReportDataSchema.shape.persona.safeParse(candidate);
  if (!parsed.success) {
    throw new Error('Call 3 人格结构未通过 Schema 校验');
  }

  return {
    persona: parsed.data,
    applied: true,
  };
}

/**
 * 3-Call Map-Reduce Narrative Engine with Zero-LLM Fallback & Dry-Run Audit.
 */
export async function enrichWithLlmNarrative(
  draft: NarrativeDraftBundle,
  baseReport: WrappedReportData,
  llmOptions?: LlmOptions
): Promise<NarrativeEnrichmentResult> {
  const deterministicNarrative = buildDeterministicNarrative(draft, baseReport);
  let mergedNarrative: NarrativeSection = deterministicNarrative;
  let mergedPersona: WrappedReportData['persona'] = baseReport.persona;

  // Dry-run mode: write redacted 3-call payload to disk without any outbound LLM call
  if (llmOptions?.dryRun) {
    const auditPayload = buildLlmDryRunPayload(draft, baseReport);
    const outPath = path.resolve(
      llmOptions.dryRunOutPath ??
        path.join(os.homedir(), '.vibe-wrapped', `llm-dry-run-${baseReport.meta.year}.json`)
    );
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, `${JSON.stringify(auditPayload, null, 2)}\n`, 'utf8');
    llmOptions.onProgress?.(
      `Dry-Run 审计包已导出至 ${outPath}（3 轮调用合计约 ${auditPayload.totalEstimatedInputTokens} tokens，未发送外部请求）`
    );
    return {
      narrative: deterministicNarrative,
      persona: mergedPersona,
      llmEnriched: false,
      dryRunPath: outPath,
    };
  }

  if (!llmOptions || llmOptions.provider === 'none') {
    return {
      narrative: deterministicNarrative,
      persona: mergedPersona,
      llmEnriched: false,
    };
  }

  const client = await resolveLlmProvider({
    ...llmOptions,
    preferredAgents: llmOptions.preferredAgents ?? baseReport.meta.detectedAgents,
  });
  if (!client) {
    return {
      narrative: deterministicNarrative,
      persona: mergedPersona,
      llmEnriched: false,
    };
  }

  llmOptions.onProgress?.(`已启用 LLM 叙事增强：${client.provider} (${client.model})`);
  const projectAliasMap = buildProjectAliasMap(draft, baseReport);
  let anyCallSucceeded = false;

  // Call 1 & Call 2 are independent — run concurrently to cut CLI / API latency
  const hasClusterOrQuarterData =
    draft.clusters.length > 0 || draft.quarterlyCounts.some((q) => q.sessionCount > 0);
  const hasStoryCandidates =
    draft.debugCandidates.length > 0 || draft.humanQuoteCandidates.length > 0;

  if (hasClusterOrQuarterData || hasStoryCandidates) {
    llmOptions.onProgress?.('LLM Call 1 & 2/3 并行执行：提炼年度探索方向、排障三幕剧与人类高光...');
  }

  const [call1Result, call2Result] = await Promise.all([
    hasClusterOrQuarterData
      ? (async () => {
          try {
            const prompt1 = buildCall1Prompts(draft, projectAliasMap, baseReport.meta.year);
            const res1 = await client.callJson({
              systemPrompt: prompt1.systemPrompt,
              userPrompt: prompt1.userPrompt,
              temperature: 0.4,
            });
            return applyCall1Output(
              res1.data,
              deterministicNarrative.themes,
              deterministicNarrative.quarterlyShift
            );
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            llmOptions.onProgress?.(`LLM Call 1 回退至本地归纳：${msg}`);
            return null;
          }
        })()
      : Promise.resolve(null),
    hasStoryCandidates
      ? (async () => {
          try {
            const prompt2 = buildCall2Prompts(draft, projectAliasMap, baseReport.meta.year);
            const res2 = await client.callJson({
              systemPrompt: prompt2.systemPrompt,
              userPrompt: prompt2.userPrompt,
              temperature: 0.5,
            });
            return applyCall2Output(
              res2.data,
              draft,
              deterministicNarrative.debugStory,
              deterministicNarrative.humanHighlights
            );
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            llmOptions.onProgress?.(`LLM Call 2 回退至本地归纳：${msg}`);
            return null;
          }
        })()
      : Promise.resolve(null),
  ]);

  if (call1Result) {
    mergedNarrative = {
      ...mergedNarrative,
      themes: call1Result.themes,
      quarterlyShift: call1Result.quarterlyShift,
    };
    if (call1Result.applied) {
      anyCallSucceeded = true;
    }
  }

  if (call2Result) {
    mergedNarrative = {
      ...mergedNarrative,
      debugStory: call2Result.debugStory,
      humanHighlights: call2Result.humanHighlights,
    };
    if (call2Result.applied) {
      anyCallSucceeded = true;
    }
  }

  // Call 3 — 年度编程人格与金句
  if (baseReport.overview.totalUserMessages > 0) {
    try {
      llmOptions.onProgress?.('LLM Call 3/3：生成年度编程人格画像与收官金句...');
      const prompt3 = buildCall3Prompts(
        baseReport,
        mergedNarrative.themes.map((t) => t.title)
      );
      const res3 = await client.callJson({
        systemPrompt: prompt3.systemPrompt,
        userPrompt: prompt3.userPrompt,
        temperature: 0.5,
      });
      const updated3 = applyCall3Output(res3.data, mergedPersona);
      mergedPersona = updated3.persona;
      if (updated3.applied) {
        anyCallSucceeded = true;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      llmOptions.onProgress?.(`LLM Call 3 回退至本地人格：${msg}`);
    }
  }

  const validatedNarrative = NarrativeSectionSchema.parse(mergedNarrative);
  const validatedPersona = WrappedReportDataSchema.shape.persona.parse(mergedPersona);

  return {
    narrative: validatedNarrative,
    persona: validatedPersona,
    llmEnriched: anyCallSucceeded,
    ...(anyCallSucceeded ? { llmProvider: client.provider, llmModel: client.model } : {}),
  };
}
