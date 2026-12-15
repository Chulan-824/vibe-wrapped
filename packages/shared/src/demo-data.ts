import type { AgentSource, WrappedReportData } from './schema.js';

function buildDemoHeatmap(year: number): WrappedReportData['activityDistribution']['dailyHeatmap'] {
  const days: WrappedReportData['activityDistribution']['dailyHeatmap'] = [];
  const start = new Date(Date.UTC(year, 0, 1));
  const end = new Date(Date.UTC(year, 11, 31));
  let seed = 20261214;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  const agents: AgentSource[] = ['codex', 'claude-code', 'antigravity'];

  for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const iso = d.toISOString().slice(0, 10);
    const month = d.getUTCMonth();
    const r = nextRand();
    const active = r > 0.22;
    const count = active ? Math.floor(Math.pow(nextRand(), 1.6) * 120) + 4 : 0;
    const level: 0 | 1 | 2 | 3 | 4 =
      count === 0 ? 0 : count <= 16 ? 1 : count <= 38 ? 2 : count <= 72 ? 3 : 4;
    const dominantAgent: AgentSource | undefined = active
      ? month < 5
        ? nextRand() > 0.35
          ? 'claude-code'
          : 'codex'
        : month < 9
          ? nextRand() > 0.3
            ? 'codex'
            : 'claude-code'
          : agents[Math.floor(nextRand() * agents.length)]
      : undefined;
    days.push({
      date: iso,
      count,
      sessions: active ? Math.max(1, Math.round(count / 14)) : 0,
      level,
      dominantAgent,
    });
  }
  return days;
}

export function createDemoWrappedReport(year = 2026): WrappedReportData {
  const heatmap = buildDemoHeatmap(year);
  const hourlyWeights = [
    180, 145, 112, 68, 28, 9, 6, 12, 48, 165, 310, 390,
    240, 295, 420, 485, 510, 440, 290, 340, 460, 530, 470, 330,
  ];
  const hourlySum = hourlyWeights.reduce((a, b) => a + b, 0);

  return {
    schemaVersion: '1.0.0',
    meta: {
      year,
      dateRangeStart: `${year}-01-01`,
      dateRangeEnd: `${year}-12-14`,
      timezone: 'Asia/Shanghai',
      logicalDayCutoffHour: 5,
      generatedAt: new Date().toISOString(),
      detectedAgents: ['codex', 'claude-code', 'antigravity'],
      isDemo: true,
      llmEnriched: true,
      llmProvider: 'demo',
      llmModel: 'demo-narrative',
      privacyMaskedByDefault: false,
    },
    overview: {
      totalUserMessages: 6331,
      totalAssistantMessages: 11842,
      totalSessions: 942,
      activeDays: 284,
      longestStreakDays: 47,
      longestStreakRange: {
        start: `${year}-09-14`,
        end: `${year}-10-30`,
      },
      totalUserChars: 742810,
      estimatedActiveHours: 418.5,
      totalTokens: {
        input: 682_400_000,
        output: 41_900_000,
        total: 724_300_000,
      },
      primaryAgent: 'codex',
      agentBreakdown: [
        { agent: 'codex', messages: 3292, sessions: 512, sharePct: 52.0, tokens: 412_000_000 },
        { agent: 'claude-code', messages: 2152, sessions: 304, sharePct: 34.0, tokens: 238_000_000 },
        { agent: 'antigravity', messages: 887, sessions: 126, sharePct: 14.0, tokens: 74_300_000 },
      ],
      modelBreakdown: [
        { model: 'gpt-5.3-codex', messages: 3120, sharePct: 45.2 },
        { model: 'claude-sonnet-4-5', messages: 1940, sharePct: 28.1 },
        { model: 'gemini-3-pro', messages: 980, sharePct: 14.2 },
        { model: 'claude-opus-4-5', messages: 520, sharePct: 7.5 },
        { model: 'o3', messages: 345, sharePct: 5.0 },
      ],
      topProjects: [
        { projectName: 'vibe-wrapped', projectAlias: 'Project-01', messages: 1420, sessions: 198, sharePct: 22.4 },
        { projectName: 'flow-engine', projectAlias: 'Project-02', messages: 1105, sessions: 164, sharePct: 17.5 },
        { projectName: 'canvas-kit', projectAlias: 'Project-03', messages: 890, sessions: 121, sharePct: 14.1 },
        { projectName: 'dev-notes', projectAlias: 'Project-04', messages: 642, sessions: 95, sharePct: 10.1 },
        { projectName: 'pulse-cli', projectAlias: 'Project-05', messages: 518, sessions: 79, sharePct: 8.2 },
      ],
    },
    lateNightRecord: {
      cutoffHour: 5,
      hasRecord: true,
      recordTimestampLocal: `${year}-10-22T04:18:00+08:00`,
      logicalDate: `${year}-10-21`,
      displayTime: '04:18',
      minutesPastMidnight: 258,
      sessionStartLocal: `${year}-10-21T23:42:00+08:00`,
      sessionTurnCount: 31,
      classification: 'deep_grind',
      lateNightTotalNights: 58,
      lateNightMessages: 533,
      lateNightSharePct: 8.4,
      agent: 'claude-code',
      projectName: 'flow-engine',
      projectAlias: 'Project-02',
      topKeywords: ['SQLite', 'WAL', '重构', '异步队列', '类型推导'],
      storyCaption: '凌晨 4 点 18 分，整座城市都在沉睡，只有你和 AI 还在死磕最后一块硬骨头。',
    },
    vocabulary: {
      topTechTerms: [
        { term: 'TypeScript', count: 642, sessionDf: 312, score: 98.4, lang: 'en', category: 'stack' },
        { term: '重构', count: 518, sessionDf: 268, score: 91.2, lang: 'zh', category: 'action' },
        { term: 'React', count: 486, sessionDf: 245, score: 86.5, lang: 'en', category: 'stack' },
        { term: '排查', count: 412, sessionDf: 221, score: 80.1, lang: 'zh', category: 'action' },
        { term: 'Tailwind', count: 356, sessionDf: 184, score: 74.8, lang: 'en', category: 'stack' },
        { term: 'SQLite', count: 310, sessionDf: 142, score: 71.3, lang: 'en', category: 'stack' },
        { term: '架构', count: 294, sessionDf: 176, score: 66.2, lang: 'zh', category: 'domain' },
        { term: 'MCP', count: 278, sessionDf: 130, score: 65.4, lang: 'en', category: 'stack' },
        { term: '优化', count: 265, sessionDf: 169, score: 61.8, lang: 'zh', category: 'action' },
        { term: '鉴权', count: 224, sessionDf: 98, score: 58.7, lang: 'zh', category: 'domain' },
        { term: '并发', count: 198, sessionDf: 87, score: 54.1, lang: 'zh', category: 'domain' },
        { term: 'Schema', count: 185, sessionDf: 102, score: 51.9, lang: 'en', category: 'domain' },
        { term: 'Vite', count: 172, sessionDf: 94, score: 48.6, lang: 'en', category: 'stack' },
        { term: '联调', count: 158, sessionDf: 81, score: 45.2, lang: 'zh', category: 'action' },
        { term: 'Next.js', count: 146, sessionDf: 76, score: 42.9, lang: 'en', category: 'stack' },
        { term: '状态管理', count: 134, sessionDf: 72, score: 40.4, lang: 'zh', category: 'domain' },
      ],
      catchphrases: [
        { phrase: '先给方案', count: 74 },
        { phrase: '先别写代码', count: 52 },
        { phrase: '帮我排查一下', count: 47 },
        { phrase: '极简一点', count: 36 },
        { phrase: '为什么还是报错', count: 29 },
      ],
      topLanguages: [
        { lang: 'TypeScript', mentions: 1420, sharePct: 48.2 },
        { lang: 'Python', mentions: 610, sharePct: 20.7 },
        { lang: 'Go', mentions: 390, sharePct: 13.2 },
        { lang: 'SQL', mentions: 285, sharePct: 9.7 },
        { lang: 'Bash', mentions: 242, sharePct: 8.2 },
      ],
      toneProfile: {
        politenessScore: 62,
        avgPromptChars: 117,
        codePasteRatio: 24.5,
      },
    },
    activityDistribution: {
      dailyHeatmap: heatmap,
      busiestDay: {
        date: `${year}-10-18`,
        count: 148,
        sessions: 11,
        dominantAgent: 'codex',
      },
      busiestMonth: {
        month: `${year}-10`,
        messages: 842,
        sessions: 118,
      },
      hourlyCircadian: hourlyWeights.map((m, hour) => ({
        hour,
        messages: m,
        sessionStarts: Math.max(1, Math.round(m / 9)),
        sharePct: Number(((m / hourlySum) * 100).toFixed(1)),
      })),
      quietWindow: {
        startHour: 5,
        endHour: 8,
        label: '05:00 - 08:00',
      },
      chronotype: {
        id: 'night_owl',
        label: '午夜极客',
        tagline: '夜色越深，你的思路越清晰',
        circularMeanHour: 19.6,
        peakHour: 21,
      },
      weekdayVsWeekend: {
        weekdayAvgMessages: 24.6,
        weekendAvgMessages: 17.8,
        weekendRatio: 0.72,
        matrix7x24: Array.from({ length: 7 }, (_, d) =>
          hourlyWeights.map((w) => Math.round(w * (d >= 5 ? 0.1 : 0.16)))
        ),
      },
      monthlyTrend: Array.from({ length: 12 }, (_, idx) => {
        const m = String(idx + 1).padStart(2, '0');
        const base = [340, 380, 460, 510, 490, 540, 610, 650, 720, 842, 680, 420][idx];
        return { month: `${year}-${m}`, messages: base, sessions: Math.round(base / 7) };
      }),
    },
    narrative: {
      filterSummary: {
        totalUserTurns: 6331,
        filteredRoutineOrSkillTurns: 1842,
        meaningfulHumanTurns: 4489,
        meaningfulSessions: 688,
        topFilteredSkills: [
          { name: '/git-commit-zh', count: 142 },
          { name: '/compact', count: 58 },
          { name: '/orchestration', count: 31 },
        ],
      },
      themes: [
        {
          id: 'theme-1',
          title: '复杂前端架构与可视化重构',
          tagline: '从零重构交互引擎与高质感组件体系',
          sharePct: 31.4,
          sessionCount: 216,
          peakMonths: ['2026-09', '2026-10'],
          keywords: ['React', 'Tailwind', '组件', '动画', '重构'],
          sampleProjects: ['Project-01', 'Project-03'],
          colorToken: '#34d399',
        },
        {
          id: 'theme-2',
          title: '多 Agent 编排与工作流自动化',
          tagline: '把重复工程劳动变成可复用的 Agent 管线',
          sharePct: 24.8,
          sessionCount: 171,
          peakMonths: ['2026-11', '2026-12'],
          keywords: ['Agent', 'MCP', 'Schema', '并发', '编排'],
          sampleProjects: ['Project-02', 'Project-03'],
          colorToken: '#38bdf8',
        },
        {
          id: 'theme-3',
          title: '数据存储、索引与性能排障',
          tagline: '与 SQLite WAL 锁、接口延迟和冷启动死磕到底',
          sharePct: 19.6,
          sessionCount: 135,
          peakMonths: ['2026-06', '2026-08'],
          keywords: ['SQLite', 'WAL', '排查', '优化', '索引'],
          sampleProjects: ['Project-02', 'Project-05'],
          colorToken: '#a78bfa',
        },
        {
          id: 'theme-4',
          title: '业务中台与接口契约联调',
          tagline: '在复杂权限与状态边界里守住清晰契约',
          sharePct: 14.2,
          sessionCount: 98,
          peakMonths: ['2026-03', '2026-04'],
          keywords: ['接口', '鉴权', '联调', '类型', '表单'],
          sampleProjects: ['Project-01', 'Project-04'],
          colorToken: '#f59e0b',
        },
        {
          id: 'theme-5',
          title: '个人工具箱与知识沉淀',
          tagline: '把日常灵光一闪变成真正顺手的小产品',
          sharePct: 10.0,
          sessionCount: 68,
          peakMonths: ['2026-01', '2026-12'],
          keywords: ['Markdown', '总结', '卡片', '导出', '设计'],
          sampleProjects: ['Project-04', 'Project-05'],
          colorToken: '#f472b6',
        },
      ],
      quarterlyShift: {
        headline: '从上半年业务基建与接口契约，一路演进到下半年多 Agent 编排与高质感产品体验',
        quarters: [
          { quarter: 'Q1', focus: '中台契约与基础重构', sessionCount: 124 },
          { quarter: 'Q2', focus: '数据存储与性能深水区', sessionCount: 158 },
          { quarter: 'Q3', focus: '可视化交互与架构升级', sessionCount: 194 },
          { quarter: 'Q4', focus: '多 Agent 编排与工具产品化', sessionCount: 212 },
        ],
      },
      debugStory: {
        hasStory: true,
        title: '凌晨四点的 WAL 锁表突围战',
        logicalDate: `${year}-10-21`,
        timeRange: '23:42 - 04:18',
        turnCount: 31,
        agent: 'claude-code',
        projectName: 'flow-engine',
        projectAlias: 'Project-02',
        keywords: ['SQLite', 'WAL', '并发', '快照', '锁表'],
        acts: {
          symptom: '本地增量扫描在并发写入时频繁触发数据库锁死，重启后仍反复卡住。',
          plotTwist: '调大超时阈值依然报错，深挖才发现是正在运行的宿主进程长占 WAL checkpoint。',
          breakthrough: '改为只读快照拷贝至临时目录再解析，零写锁零干扰，十万条记录秒级跑通。',
        },
        punchline: '打不过锁表，就带着快照体面绕过它。',
      },
      humanHighlights: [
        {
          id: 'hl-1',
          tag: '产品灵光',
          quote: '我想要那种一页一页翻下去的年度回顾体验，既能看完整动画故事，也能随时保存独立分享卡片。',
          commentary: '一句话定下了整套双模式卡片引擎的灵魂。',
          date: `${year}-12-14`,
          time: '22:10',
          agent: 'antigravity',
          projectName: 'vibe-wrapped',
          projectAlias: 'Project-01',
        },
        {
          id: 'hl-2',
          tag: '架构拍板',
          quote: '先别急着写代码，先把数据契约和模块边界理清楚，不然后面全在返工。',
          commentary: '资深工程直觉：省下三天踩坑往往只靠开头十分钟。',
          date: `${year}-09-18`,
          time: '16:24',
          agent: 'codex',
          projectName: 'flow-engine',
          projectAlias: 'Project-02',
        },
        {
          id: 'hl-3',
          tag: '审美洁癖',
          quote: '当前的字体还有数字的展示非常奇怪，很扁平，需要重新调出挺拔的比例。',
          commentary: '绝不向「差不多就行」的像素妥协。',
          date: `${year}-12-14`,
          time: '22:54',
          agent: 'antigravity',
          projectName: 'vibe-wrapped',
          projectAlias: 'Project-01',
        },
      ],
    },
    persona: {
      archetypeId: 'midnight-architect',
      title: '午夜重构架构师',
      subtitle: '白天拆解需求，深夜与 AI 一起重塑代码边界',
      traits: [
        { label: '深夜常客', evidence: '全年 58 个凌晨仍有提交与对话，最晚至 04:18' },
        { label: '多 Agent 指挥官', evidence: '熟练切换 Codex / Claude Code / Antigravity' },
        { label: '先思后行派', evidence: '年度高频口头禅「先给方案」出现 74 次' },
      ],
      yearOneLiner: '这一年，你与 AI 并肩敲下 6,331 次灵感，在 284 个日夜里把想法变成了现实。',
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
