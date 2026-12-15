import { z } from 'zod';

export const AgentSourceSchema = z.enum([
  'codex',
  'claude-code',
  'antigravity',
  'pi',
  'vscode-chat',
  'grok',
  'hermes',
  'dsh',
  'devin',
  'other',
]);
export type AgentSource = z.infer<typeof AgentSourceSchema>;

export const AGENT_LABELS: Record<AgentSource, string> = {
  codex: 'Codex',
  'claude-code': 'Claude Code',
  antigravity: 'Antigravity',
  pi: 'Pi',
  'vscode-chat': 'VS Code Chat',
  grok: 'Grok CLI',
  hermes: 'Hermes',
  dsh: 'DeepSeek Harness',
  devin: 'Devin',
  other: 'Other',
};

export const AGENT_COLORS: Record<AgentSource, string> = {
  codex: '#22c55e',
  'claude-code': '#f97316',
  antigravity: '#38bdf8',
  pi: '#a855f7',
  'vscode-chat': '#3b82f6',
  grok: '#ec4899',
  hermes: '#eab308',
  dsh: '#14b8a6',
  devin: '#6366f1',
  other: '#94a3b8',
};

export const CodeBlockMetaSchema = z.object({
  lang: z.string(),
  lineCount: z.number().int().nonnegative(),
});

export const TokenUsageSchema = z.object({
  input: z.number().nonnegative(),
  output: z.number().nonnegative(),
  cacheRead: z.number().nonnegative().optional(),
  cacheWrite: z.number().nonnegative().optional(),
});
export type TokenUsage = z.infer<typeof TokenUsageSchema>;

export const UnifiedMessageSchema = z.object({
  id: z.string(),
  sourceAgent: AgentSourceSchema,
  sessionId: z.string(),
  nativeThreadId: z.string(),
  role: z.enum(['user', 'assistant', 'system']),
  timestampUtc: z.string(),
  model: z.string().optional(),
  projectId: z.string(),
  projectName: z.string(),
  projectAlias: z.string(),
  userProse: z.string(),
  codeBlocks: z.array(CodeBlockMetaSchema),
  toolCallNames: z.array(z.string()),
  charCount: z.number().int().nonnegative(),
  tokenUsage: TokenUsageSchema.optional(),
  sanitized: z.boolean(),
});
export type UnifiedMessage = z.infer<typeof UnifiedMessageSchema>;

export const ScanStatsSchema = z.object({
  agent: AgentSourceSchema,
  filesScanned: z.number().int().nonnegative(),
  messagesImported: z.number().int().nonnegative(),
  userMessages: z.number().int().nonnegative(),
  skippedNonUserOrNoise: z.number().int().nonnegative(),
  warnings: z.array(z.string()),
});
export type ScanStats = z.infer<typeof ScanStatsSchema>;

export const CardAspectSchema = z.enum(['9:16', '1:1', '16:9']);
export type CardAspect = z.infer<typeof CardAspectSchema>;

export const CardThemeSchema = z.enum(['midnight', 'editorial', 'terminal']);
export type CardTheme = z.infer<typeof CardThemeSchema>;

export const SlideTypeSchema = z.enum([
  'cover',
  'overview',
  'heatmap',
  'circadian',
  'late_night',
  'vocabulary',
  'themes',
  'debug_story',
  'human_moments',
  'summary_poster',
]);
export type SlideType = z.infer<typeof SlideTypeSchema>;

export const NarrativeThemeClusterSchema = z.object({
  id: z.string(),
  title: z.string(),
  tagline: z.string(),
  sharePct: z.number().nonnegative(),
  sessionCount: z.number().int().nonnegative(),
  peakMonths: z.array(z.string()),
  keywords: z.array(z.string()),
  sampleProjects: z.array(z.string()),
  colorToken: z.string(),
});
export type NarrativeThemeCluster = z.infer<typeof NarrativeThemeClusterSchema>;

export const DebugStorySchema = z.object({
  hasStory: z.boolean(),
  title: z.string(),
  logicalDate: z.string(),
  timeRange: z.string(),
  turnCount: z.number().int().nonnegative(),
  agent: AgentSourceSchema,
  projectName: z.string(),
  projectAlias: z.string(),
  keywords: z.array(z.string()),
  acts: z.object({
    symptom: z.string(),
    plotTwist: z.string(),
    breakthrough: z.string(),
  }),
  punchline: z.string(),
});
export type DebugStory = z.infer<typeof DebugStorySchema>;

export const HumanHighlightSchema = z.object({
  id: z.string(),
  tag: z.string(),
  quote: z.string(),
  commentary: z.string(),
  date: z.string(),
  time: z.string(),
  agent: AgentSourceSchema,
  projectName: z.string(),
  projectAlias: z.string(),
});
export type HumanHighlight = z.infer<typeof HumanHighlightSchema>;

export const NarrativeSectionSchema = z.object({
  filterSummary: z.object({
    totalUserTurns: z.number().int().nonnegative(),
    filteredRoutineOrSkillTurns: z.number().int().nonnegative(),
    meaningfulHumanTurns: z.number().int().nonnegative(),
    meaningfulSessions: z.number().int().nonnegative(),
    topFilteredSkills: z.array(
      z.object({
        name: z.string(),
        count: z.number().int().nonnegative(),
      })
    ),
  }),
  themes: z.array(NarrativeThemeClusterSchema),
  quarterlyShift: z.object({
    headline: z.string(),
    quarters: z.array(
      z.object({
        quarter: z.string(),
        focus: z.string(),
        sessionCount: z.number().int().nonnegative(),
      })
    ),
  }),
  debugStory: DebugStorySchema,
  humanHighlights: z.array(HumanHighlightSchema),
});
export type NarrativeSection = z.infer<typeof NarrativeSectionSchema>;

export const WrappedReportDataSchema = z.object({
  schemaVersion: z.literal('1.0.0'),
  meta: z.object({
    year: z.number().int(),
    dateRangeStart: z.string(),
    dateRangeEnd: z.string(),
    timezone: z.string(),
    logicalDayCutoffHour: z.number().int().min(0).max(8),
    generatedAt: z.string(),
    detectedAgents: z.array(AgentSourceSchema),
    isDemo: z.boolean().default(false),
    llmEnriched: z.boolean().default(false),
    llmProvider: z.string().optional(),
    llmModel: z.string().optional(),
    privacyMaskedByDefault: z.boolean().default(false),
  }),
  overview: z.object({
    totalUserMessages: z.number().int().nonnegative(),
    totalAssistantMessages: z.number().int().nonnegative(),
    totalSessions: z.number().int().nonnegative(),
    activeDays: z.number().int().nonnegative(),
    longestStreakDays: z.number().int().nonnegative(),
    longestStreakRange: z.object({
      start: z.string(),
      end: z.string(),
    }),
    totalUserChars: z.number().int().nonnegative(),
    estimatedActiveHours: z.number().nonnegative(),
    totalTokens: z
      .object({
        input: z.number().nonnegative(),
        output: z.number().nonnegative(),
        total: z.number().nonnegative(),
      })
      .optional(),
    primaryAgent: AgentSourceSchema,
    agentBreakdown: z.array(
      z.object({
        agent: AgentSourceSchema,
        messages: z.number().int().nonnegative(),
        sessions: z.number().int().nonnegative(),
        sharePct: z.number().nonnegative(),
        tokens: z.number().nonnegative().optional(),
      })
    ),
    modelBreakdown: z.array(
      z.object({
        model: z.string(),
        messages: z.number().int().nonnegative(),
        sharePct: z.number().nonnegative(),
      })
    ),
    topProjects: z.array(
      z.object({
        projectName: z.string(),
        projectAlias: z.string(),
        messages: z.number().int().nonnegative(),
        sessions: z.number().int().nonnegative(),
        sharePct: z.number().nonnegative(),
      })
    ),
  }),
  lateNightRecord: z.object({
    cutoffHour: z.number().int(),
    hasRecord: z.boolean(),
    recordTimestampLocal: z.string(),
    logicalDate: z.string(),
    displayTime: z.string(),
    minutesPastMidnight: z.number().int(),
    sessionStartLocal: z.string(),
    sessionTurnCount: z.number().int().nonnegative(),
    classification: z.enum(['deep_grind', 'early_inspiration']),
    lateNightTotalNights: z.number().int().nonnegative(),
    lateNightMessages: z.number().int().nonnegative(),
    lateNightSharePct: z.number().nonnegative(),
    agent: AgentSourceSchema,
    projectName: z.string(),
    projectAlias: z.string(),
    topKeywords: z.array(z.string()),
    storyCaption: z.string(),
  }),
  vocabulary: z.object({
    topTechTerms: z.array(
      z.object({
        term: z.string(),
        count: z.number().int().nonnegative(),
        sessionDf: z.number().int().nonnegative(),
        score: z.number().nonnegative(),
        lang: z.enum(['zh', 'en', 'mixed']),
        category: z.enum(['stack', 'domain', 'action']),
      })
    ),
    catchphrases: z.array(
      z.object({
        phrase: z.string(),
        count: z.number().int().nonnegative(),
      })
    ),
    topLanguages: z.array(
      z.object({
        lang: z.string(),
        mentions: z.number().int().nonnegative(),
        sharePct: z.number().nonnegative(),
      })
    ),
    toneProfile: z.object({
      politenessScore: z.number().min(0).max(100),
      avgPromptChars: z.number().nonnegative(),
      codePasteRatio: z.number().min(0).max(100),
    }),
  }),
  activityDistribution: z.object({
    dailyHeatmap: z.array(
      z.object({
        date: z.string(),
        count: z.number().int().nonnegative(),
        sessions: z.number().int().nonnegative(),
        level: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
        dominantAgent: AgentSourceSchema.optional(),
      })
    ),
    busiestDay: z.object({
      date: z.string(),
      count: z.number().int().nonnegative(),
      sessions: z.number().int().nonnegative(),
      dominantAgent: AgentSourceSchema.optional(),
    }),
    busiestMonth: z.object({
      month: z.string(),
      messages: z.number().int().nonnegative(),
      sessions: z.number().int().nonnegative(),
    }),
    hourlyCircadian: z.array(
      z.object({
        hour: z.number().int().min(0).max(23),
        messages: z.number().int().nonnegative(),
        sessionStarts: z.number().int().nonnegative(),
        sharePct: z.number().nonnegative(),
      })
    ),
    quietWindow: z.object({
      startHour: z.number().int().min(0).max(23),
      endHour: z.number().int().min(0).max(23),
      label: z.string(),
    }),
    chronotype: z.object({
      id: z.enum(['early_bird', 'daylight_builder', 'night_owl', 'always_on']),
      label: z.string(),
      tagline: z.string(),
      circularMeanHour: z.number().min(0).max(24),
      peakHour: z.number().int().min(0).max(23),
    }),
    weekdayVsWeekend: z.object({
      weekdayAvgMessages: z.number().nonnegative(),
      weekendAvgMessages: z.number().nonnegative(),
      weekendRatio: z.number().nonnegative(),
      matrix7x24: z.array(z.array(z.number().int().nonnegative())),
    }),
    monthlyTrend: z.array(
      z.object({
        month: z.string(),
        messages: z.number().int().nonnegative(),
        sessions: z.number().int().nonnegative(),
      })
    ),
  }),
  narrative: NarrativeSectionSchema.optional(),
  persona: z.object({
    archetypeId: z.string(),
    title: z.string(),
    subtitle: z.string(),
    traits: z.array(
      z.object({
        label: z.string(),
        evidence: z.string(),
      })
    ),
    yearOneLiner: z.string(),
  }),
  cardsManifest: z.array(
    z.object({
      slideId: z.string(),
      type: SlideTypeSchema,
      title: z.string(),
      enabled: z.boolean(),
      shareable: z.boolean(),
    })
  ),
});
export type WrappedReportData = z.infer<typeof WrappedReportDataSchema>;
