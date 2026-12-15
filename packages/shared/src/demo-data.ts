import type { AgentSource, WrappedReportData } from './schema.js';

function buildDemoHeatmap(year: number): WrappedReportData['activityDistribution']['dailyHeatmap'] {
  const days: WrappedReportData['activityDistribution']['dailyHeatmap'] = [];
  const start = new Date(Date.UTC(year, 0, 1));
  const end = new Date(Date.UTC(year, 11, 31));
  let seed = 20261215;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  const agents: AgentSource[] = [
    'codex',
    'claude-code',
    'pi',
    'antigravity',
    'devin',
    'grok',
    'hermes',
    'dsh',
  ];

  for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const iso = d.toISOString().slice(0, 10);
    const month = d.getUTCMonth();
    const r = nextRand();
    const active = r > 0.22;
    const count = active ? Math.floor(Math.pow(nextRand(), 1.55) * 145) + 6 : 0;
    const level: 0 | 1 | 2 | 3 | 4 =
      count === 0 ? 0 : count <= 18 ? 1 : count <= 42 ? 2 : count <= 82 ? 3 : 4;
    const dominantAgent: AgentSource | undefined = active
      ? month < 4
        ? nextRand() > 0.35
          ? 'claude-code'
          : 'codex'
        : month < 9
          ? nextRand() > 0.3
            ? 'codex'
            : 'claude-code'
          : agents[Math.floor(nextRand() * 4)]
      : undefined;
    days.push({
      date: iso,
      count,
      sessions: active ? Math.max(1, Math.round(count / 12)) : 0,
      level,
      dominantAgent,
    });
  }
  return days;
}

export function createDemoWrappedReport(year = 2026): WrappedReportData {
  const heatmap = buildDemoHeatmap(year);
  const activeDays = heatmap.filter((d) => d.count > 0).length;

  // Daylight-peak circadian weights (peak at 17:00, quiet window 04:00 - 07:00)
  const hourlyWeights = [
    112, 86, 64, 42, 12, 8, 9, 24, 148, 420, 690, 810,
    510, 620, 890, 980, 1090, 1240, 860, 610, 580, 640, 520, 310,
  ];
  const hourlySum = hourlyWeights.reduce((a, b) => a + b, 0);

  return {
    schemaVersion: '1.0.0',
    meta: {
      year,
      dateRangeStart: `${year}-01-04`,
      dateRangeEnd: `${year}-12-15`,
      timezone: 'Asia/Shanghai',
      logicalDayCutoffHour: 5,
      generatedAt: new Date().toISOString(),
      detectedAgents: [
        'codex',
        'claude-code',
        'pi',
        'antigravity',
        'devin',
        'grok',
        'hermes',
        'dsh',
      ],
      isDemo: true,
      llmEnriched: true,
      llmProvider: 'codex-cli',
      llmModel: 'demo-narrative',
      privacyMaskedByDefault: false,
    },
    overview: {
      totalUserMessages: 11263,
      totalAssistantMessages: 48620,
      totalSessions: 3860,
      activeDays,
      longestStreakDays: 34,
      longestStreakRange: {
        start: `${year}-11-01`,
        end: `${year}-12-04`,
      },
      totalUserChars: 2094918,
      estimatedActiveHours: 1084.5,
      totalTokens: {
        input: 16_840_000_000,
        output: 3_420_000_000,
        total: 20_260_000_000,
      },
      primaryAgent: 'codex',
      agentBreakdown: [
        { agent: 'codex', messages: 6690, sessions: 2280, sharePct: 59.4, tokens: 12_940_000_000 },
        { agent: 'claude-code', messages: 3322, sessions: 1120, sharePct: 29.5, tokens: 5_480_000_000 },
        { agent: 'pi', messages: 451, sessions: 198, sharePct: 4.0, tokens: 860_000_000 },
        { agent: 'antigravity', messages: 416, sessions: 154, sharePct: 3.7, tokens: 590_000_000 },
        { agent: 'devin', messages: 169, sessions: 56, sharePct: 1.5, tokens: 180_000_000 },
        { agent: 'grok', messages: 101, sessions: 28, sharePct: 0.9, tokens: 110_000_000 },
        { agent: 'hermes', messages: 68, sessions: 16, sharePct: 0.6, tokens: 60_000_000 },
        { agent: 'dsh', messages: 46, sessions: 8, sharePct: 0.4, tokens: 40_000_000 },
      ],
      modelBreakdown: [
        { model: 'gpt-5.3-codex', messages: 4980, sharePct: 44.2 },
        { model: 'claude-opus-4-5', messages: 2640, sharePct: 23.4 },
        { model: 'claude-sonnet-4-5', messages: 1910, sharePct: 17.0 },
        { model: 'gemini-2.5-pro', messages: 1120, sharePct: 9.9 },
        { model: 'deepseek-r1', messages: 613, sharePct: 5.5 },
      ],
      topProjects: [
        { projectName: 'vibe-wrapped', projectAlias: 'Project-01', messages: 2426, sessions: 798, sharePct: 21.5 },
        { projectName: 'agent-orchestrator', projectAlias: 'Project-02', messages: 1668, sessions: 492, sharePct: 14.8 },
        { projectName: 'mcp-devtools-kit', projectAlias: 'Project-03', messages: 1244, sessions: 365, sharePct: 11.0 },
        { projectName: 'llm-eval-bench', projectAlias: 'Project-04', messages: 939, sessions: 287, sharePct: 8.3 },
        { projectName: 'local-rag-cli', projectAlias: 'Project-05', messages: 727, sessions: 265, sharePct: 6.5 },
      ],
    },
    lateNightRecord: {
      cutoffHour: 5,
      hasRecord: true,
      recordTimestampLocal: `${year}-10-05T03:32:00+08:00`,
      logicalDate: `${year}-10-04`,
      displayTime: '03:32',
      minutesPastMidnight: 212,
      sessionStartLocal: `${year}-10-05T01:48:00+08:00`,
      sessionTurnCount: 11,
      classification: 'deep_grind',
      lateNightTotalNights: 64,
      lateNightMessages: 304,
      lateNightSharePct: 2.7,
      agent: 'codex',
      projectName: 'agent-orchestrator',
      projectAlias: 'Project-02',
      topKeywords: ['Agent', 'Worktree', '并发', 'MCP', '锁竞争'],
      storyCaption: '凌晨 3 点 32 分，城市早已入睡，你和 8 款 AI 搭档还在死磕最后一道并发边界。',
    },
    vocabulary: {
      topTechTerms: [
        { term: 'Agent', count: 1596, sessionDf: 1111, score: 100, lang: 'en', category: 'domain' },
        { term: 'TypeScript', count: 1348, sessionDf: 861, score: 94.2, lang: 'en', category: 'stack' },
        { term: 'MCP', count: 1221, sessionDf: 741, score: 91.5, lang: 'en', category: 'stack' },
        { term: 'Skill', count: 1180, sessionDf: 641, score: 89.8, lang: 'en', category: 'domain' },
        { term: 'Git', count: 1127, sessionDf: 598, score: 86.4, lang: 'en', category: 'stack' },
        { term: 'React', count: 1087, sessionDf: 574, score: 84.1, lang: 'en', category: 'stack' },
        { term: 'Prompt', count: 1046, sessionDf: 552, score: 81.9, lang: 'en', category: 'domain' },
        { term: 'Workflow', count: 998, sessionDf: 518, score: 79.5, lang: 'en', category: 'domain' },
        { term: '重构', count: 985, sessionDf: 496, score: 77.2, lang: 'zh', category: 'action' },
        { term: 'SQLite', count: 912, sessionDf: 468, score: 74.8, lang: 'en', category: 'stack' },
        { term: 'API', count: 894, sessionDf: 445, score: 72.1, lang: 'en', category: 'domain' },
        { term: 'Subagent', count: 856, sessionDf: 421, score: 69.6, lang: 'en', category: 'domain' },
        { term: '排查', count: 825, sessionDf: 409, score: 67.3, lang: 'zh', category: 'action' },
        { term: 'Context', count: 792, sessionDf: 388, score: 64.9, lang: 'en', category: 'domain' },
        { term: 'CLI', count: 754, sessionDf: 372, score: 62.4, lang: 'en', category: 'stack' },
        { term: 'Schema', count: 717, sessionDf: 356, score: 60.1, lang: 'en', category: 'domain' },
      ],
      catchphrases: [
        { phrase: '别猜，直接看源码再说', count: 42 },
        { phrase: '先别急着改，说说根因是什么', count: 35 },
        { phrase: '最小改动，别把整个文件重写了', count: 29 },
        { phrase: '这个流程封装成一个 Skill 吧', count: 24 },
        { phrase: '先跑一遍 build 确认没报错', count: 21 },
        { phrase: '别加兜底，直接修源头', count: 18 },
      ],
      topLanguages: [
        { lang: 'TypeScript', mentions: 1420, sharePct: 42.0 },
        { lang: 'Bash', mentions: 744, sharePct: 22.0 },
        { lang: 'Python', mentions: 541, sharePct: 16.0 },
        { lang: 'Go', mentions: 406, sharePct: 12.0 },
        { lang: 'JSON', mentions: 270, sharePct: 8.0 },
      ],
      toneProfile: {
        politenessScore: 28,
        avgPromptChars: 186,
        codePasteRatio: 14.2,
      },
    },
    activityDistribution: {
      dailyHeatmap: heatmap,
      busiestDay: {
        date: `${year}-11-18`,
        count: 178,
        sessions: 16,
        dominantAgent: 'codex',
      },
      busiestMonth: {
        month: `${year}-11`,
        messages: 1580,
        sessions: 492,
      },
      hourlyCircadian: hourlyWeights.map((m, hour) => ({
        hour,
        messages: m,
        sessionStarts: Math.max(1, Math.round(m / 8)),
        sharePct: Number(((m / hourlySum) * 100).toFixed(1)),
      })),
      quietWindow: {
        startHour: 4,
        endHour: 7,
        label: '04:00 - 07:00',
      },
      chronotype: {
        id: 'daylight_builder',
        label: '白昼构筑师',
        tagline: '日光正盛时火力全开，傍晚五点灵感冲顶',
        circularMeanHour: 15.8,
        peakHour: 17,
      },
      weekdayVsWeekend: {
        weekdayAvgMessages: 48.6,
        weekendAvgMessages: 24.2,
        weekendRatio: 0.5,
        matrix7x24: Array.from({ length: 7 }, (_, d) =>
          hourlyWeights.map((w) => Math.round(w * (d >= 5 ? 0.08 : 0.16)))
        ),
      },
      monthlyTrend: Array.from({ length: 12 }, (_, idx) => {
        const m = String(idx + 1).padStart(2, '0');
        const counts = [620, 680, 790, 860, 840, 910, 980, 1020, 1140, 1210, 1580, 633];
        const messages = counts[idx];
        return { month: `${year}-${m}`, messages, sessions: Math.round(messages / 3.1) };
      }),
    },
    narrative: {
      filterSummary: {
        totalUserTurns: 11263,
        filteredRoutineOrSkillTurns: 2684,
        meaningfulHumanTurns: 8579,
        meaningfulSessions: 3120,
        topFilteredSkills: [
          { name: '/git-commit-zh', count: 142 },
          { name: '/code-review-expert', count: 128 },
          { name: '/code-simplifier', count: 64 },
        ],
      },
      themes: [
        {
          id: 'cluster_1',
          title: '多 Agent 协同与 MCP 工具链',
          tagline: '把 Codex、Claude 与 MCP 串成顺手的本地流水线',
          sharePct: 28.4,
          sessionCount: 886,
          peakMonths: [`${year}-11`, `${year}-12`],
          keywords: ['Agent', 'MCP', 'Subagent', 'Workflow', '编排'],
          sampleProjects: ['Project-02', 'Project-03'],
          colorToken: '#d9480f',
        },
        {
          id: 'cluster_2',
          title: 'Skill 沉淀与工程自动化',
          tagline: '把代码审查、提交规范与验收流程写进可复用技能',
          sharePct: 24.1,
          sessionCount: 752,
          peakMonths: [`${year}-10`, `${year}-11`],
          keywords: ['Skill', 'Prompt', 'CLI', 'Git', '自动化'],
          sampleProjects: ['Project-01', 'Project-03'],
          colorToken: '#1d4ed8',
        },
        {
          id: 'cluster_3',
          title: '前端交互与可视化打磨',
          tagline: '围绕 React、TypeScript 与矢量 SVG 抠出像素质感',
          sharePct: 21.6,
          sessionCount: 674,
          peakMonths: [`${year}-06`, `${year}-08`],
          keywords: ['React', 'TypeScript', 'SVG', 'Tailwind', '重构'],
          sampleProjects: ['Project-01', 'Project-04'],
          colorToken: '#0f766e',
        },
        {
          id: 'cluster_4',
          title: '本地存储与零依赖 CLI 架构',
          tagline: '深挖 SQLite WAL 快照、并发隔离与纯本地离线交付',
          sharePct: 16.8,
          sessionCount: 524,
          peakMonths: [`${year}-04`, `${year}-09`],
          keywords: ['SQLite', 'CLI', 'Schema', 'WAL', '排查'],
          sampleProjects: ['Project-01', 'Project-05'],
          colorToken: '#b45309',
        },
        {
          id: 'cluster_5',
          title: 'AI 评测与提示词实验场',
          tagline: '对照不同模型边界，把玄学 Prompt 跑成可复现指标',
          sharePct: 9.1,
          sessionCount: 284,
          peakMonths: [`${year}-03`, `${year}-07`],
          keywords: ['Prompt', 'Context', 'API', '评测', '优化'],
          sampleProjects: ['Project-04', 'Project-05'],
          colorToken: '#7c3aed',
        },
      ],
      quarterlyShift: {
        headline: '从单兵对话写组件，进化到多 Agent 并行编排与全自动工具链落地',
        quarters: [
          { quarter: 'Q1', focus: 'React 组件体系与 TypeScript 类型契约', sessionCount: 580 },
          { quarter: 'Q2', focus: '本地 SQLite 存储与零依赖 CLI 架构', sessionCount: 740 },
          { quarter: 'Q3', focus: '自定义 MCP 工具链与工作流编排', sessionCount: 820 },
          { quarter: 'Q4', focus: '多 Agent 并行调度与 Skill 工程化', sessionCount: 980 },
        ],
      },
      debugStory: {
        hasStory: true,
        title: '凌晨两点，我和 AI 互相怀疑对方改错了分支',
        logicalDate: `${year}-11-21`,
        timeRange: '01:48 - 02:27',
        turnCount: 11,
        agent: 'codex',
        projectName: 'agent-orchestrator',
        projectAlias: 'Project-02',
        keywords: ['Worktree', '并发', 'Git', 'Agent', '排查'],
        acts: {
          symptom: '凌晨 01:48，刚修好的构建莫名又红了，diff 里多出一堆熟悉又陌生的改动。',
          plotTwist: '盘问三轮才破案：俩并发 Subagent 共用同一工作目录，你写一行我覆写一行。',
          breakthrough: '02:27，果断改用独立 Git Worktree 隔离，两个 Agent 握手言和，构建全绿。',
        },
        punchline: '排查 39 分钟并发玄学，原来是两个 AI 在同一个分支里激情互删代码。',
      },
      humanHighlights: [
        {
          id: 'hl-1',
          tag: '编排底线',
          quote: '每次跑自动化验收都要我手动提醒，那到底是我在用 Agent，还是 Agent 在用我？',
          commentary: '直击灵魂的反问：谁才是这个工作区的真正编排器。',
          date: `${year}-12-01`,
          time: '22:41',
          agent: 'codex',
          projectName: 'agent-orchestrator',
          projectAlias: 'Project-02',
        },
        {
          id: 'hl-2',
          tag: '像素验收官',
          quote: '为什么这两块卡片视觉上差了 1px 没对齐？别说差不多，肉眼验收过不了关。',
          commentary: '1 像素的缝隙，也没能逃过人类工程师的火眼金睛。',
          date: `${year}-08-18`,
          time: '16:08',
          agent: 'claude-code',
          projectName: 'vibe-wrapped',
          projectAlias: 'Project-01',
        },
        {
          id: 'hl-3',
          tag: '极简克制',
          quote: '别为了这一处改动重写整个文件，也别加一堆没用的兜底，直接修根因。',
          commentary: '最简短的约束，往往最能治好 AI 的过度发挥。',
          date: `${year}-10-12`,
          time: '17:20',
          agent: 'antigravity',
          projectName: 'vibe-wrapped',
          projectAlias: 'Project-01',
        },
      ],
    },
    persona: {
      archetypeId: 'cyber-foreman',
      title: '赛博包工头',
      subtitle: '给 8 款 AI 派活写代码，顺手把重复流程全封成 Skill',
      traits: [
        {
          label: '多端派活王',
          evidence: '同时调度 8 款本地 Agent，202 亿 Token 见证前沿工程落地',
        },
        {
          label: '根因死磕派',
          evidence: '42 次追问源码根因，绝不放过任何一句糊弄的补丁',
        },
        {
          label: '嘴硬心软官',
          evidence: '嘴上喊着别重写整个文件，转头又给 AI 写好了新 Skill',
        },
      ],
      yearOneLiner: `这 ${activeDays} 天里，你教会了 8 款 AI 写代码和跑流水线，唯一没教会的是让它们自己背锅。`,
    },
    cardsManifest: [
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
    ],
  };
}
