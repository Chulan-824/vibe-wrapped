import { useCallback, useMemo, useRef, useState } from 'react';
import { domToPng } from 'modern-screenshot';
import {
  Award,
  Check,
  Clock,
  Download,
  FileCode2,
  Flame,
  Loader2,
  Moon,
  Quote,
  Sparkles,
  Wrench,
} from 'lucide-react';
import {
  AGENT_COLORS,
  AGENT_LABELS,
  type CardTheme,
  type WrappedReportData,
} from '@vibe-wrapped/shared';
import { CARD_THEMES } from '../lib/themes';
import {
  formatCharsZh,
  formatDateRange,
  formatNumber,
  formatShortDate,
  formatTokensZh,
  hexToRgba,
  resolveProjectName,
} from '../lib/format';

interface LongLandingViewProps {
  data: WrappedReportData;
  theme: CardTheme;
  privacyMask: boolean;
  onExportLongSvg: () => void;
  onNotify: (message: string, variant?: 'info' | 'error') => void;
}

const CATEGORY_LABELS = {
  stack: '技术栈',
  action: '工程动作',
  domain: '领域词',
} as const;

const LANG_PALETTE = ['#38bdf8', '#34d399', '#a78bfa', '#f59e0b', '#f472b6'];
const STICKER_TILTS = [-1.4, 1.2, -1, 1.4, -0.8];

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildMasker(data: WrappedReportData, privacyMask: boolean): (input: string) => string {
  if (!privacyMask) return (input) => input;

  const pairs = new Map<string, string>();
  for (const proj of data.overview.topProjects) {
    if (proj.projectName && proj.projectName.length >= 2 && proj.projectAlias) {
      pairs.set(proj.projectName, proj.projectAlias);
    }
  }
  if (data.lateNightRecord.projectName && data.lateNightRecord.projectAlias) {
    pairs.set(data.lateNightRecord.projectName, data.lateNightRecord.projectAlias);
  }
  if (data.narrative?.debugStory.projectName && data.narrative.debugStory.projectAlias) {
    pairs.set(data.narrative.debugStory.projectName, data.narrative.debugStory.projectAlias);
  }

  const ordered = Array.from(pairs.entries()).sort((a, b) => b[0].length - a[0].length);
  if (ordered.length === 0) return (input) => input;

  return (input: string) => {
    let result = input;
    for (const [realName, alias] of ordered) {
      if (realName === alias) continue;
      result = result.replace(new RegExp(escapeRegExp(realName), 'gi'), alias);
    }
    return result;
  };
}

export function LongLandingView({
  data,
  theme,
  privacyMask,
  onExportLongSvg,
  onNotify,
}: LongLandingViewProps) {
  const tokens = CARD_THEMES[theme];
  const posterRef = useRef<HTMLDivElement>(null);

  const [isExportingPng, setIsExportingPng] = useState(false);
  const [exportedPng, setExportedPng] = useState(false);
  const [heatmapColorMode, setHeatmapColorMode] = useState<'classic' | 'agent'>('classic');
  const [selectedTerm, setSelectedTerm] = useState<string | null>(null);

  const maskText = useMemo(() => buildMasker(data, privacyMask), [data, privacyMask]);

  const { meta, overview, lateNightRecord, vocabulary, activityDistribution, persona, narrative } =
    data;

  const headingClass = tokens.useMonoHeadings
    ? 'font-mono-tech'
    : tokens.useSerifAccents
      ? 'font-serif-editorial'
      : 'font-display';

  const featuredTerms = vocabulary.topTechTerms.slice(0, 4);
  const secondaryTerms = vocabulary.topTechTerms.slice(4, 18);
  const allShownTerms = vocabulary.topTechTerms.slice(0, 18);
  const activeTerm = allShownTerms.find((t) => t.term === selectedTerm) ?? allShownTerms[0] ?? null;

  const secondaryScores = secondaryTerms.map((t) => t.score);
  const minScore = Math.min(...secondaryScores, 0);
  const maxScore = Math.max(...secondaryScores, 1);

  const getSecondaryFontSize = (score: number) => {
    const ratio = maxScore === minScore ? 0.5 : (score - minScore) / (maxScore - minScore);
    return Math.round(12 + ratio * 7);
  };

  const topCatchphrase = vocabulary.catchphrases[0] ?? null;
  const restCatchphrases = vocabulary.catchphrases.slice(1, 6);
  const topLanguages = vocabulary.topLanguages.slice(0, 5);
  const traits = persona.traits.slice(0, 3);

  const toneStyleLabel =
    vocabulary.toneProfile.politenessScore >= 55
      ? '礼貌协作派'
      : vocabulary.toneProfile.avgPromptChars >= 120
        ? '上下文详述派'
        : '精炼直球派';

  // Build 53x7 heatmap cells
  const heatmapGrid = useMemo(() => {
    const heatmap = activityDistribution.dailyHeatmap;
    if (heatmap.length === 0) return { cells: [], cols: 53, monthCols: [] };
    const firstDow = new Date(`${heatmap[0].date}T00:00:00Z`).getUTCDay();
    const seenMonths = new Set<number>();
    const monthCols: Array<{ month: number; col: number }> = [];

    const cells = heatmap.map((d, idx) => {
      const offset = firstDow + idx;
      const col = Math.floor(offset / 7);
      const row = offset % 7;
      const month = Number(d.date.slice(5, 7));
      if (!seenMonths.has(month)) {
        seenMonths.add(month);
        monthCols.push({ month, col });
      }
      return {
        date: d.date,
        count: d.count,
        level: d.level,
        dominantAgent: d.dominantAgent,
        col,
        row,
      };
    });
    const cols = Math.max(53, cells[cells.length - 1].col + 1);
    return { cells, cols, monthCols };
  }, [activityDistribution.dailyHeatmap]);

  // Build 24h polar clock bars
  const polarBars = useMemo(() => {
    const counts = new Array<number>(24).fill(0);
    for (const h of activityDistribution.hourlyCircadian) {
      if (h.hour >= 0 && h.hour < 24) {
        counts[h.hour] = h.messages;
      }
    }
    const maxVal = Math.max(1, ...counts);
    const cx = 110;
    const cy = 110;
    const innerR = 36;
    const maxLen = 46;
    const peakHour = activityDistribution.chronotype.peakHour;

    return counts.map((val, hour) => {
      const ratio = val / maxVal;
      const len = val === 0 ? 4 : Math.max(7, ratio * maxLen);
      const angle = (hour / 24) * Math.PI * 2 - Math.PI / 2;
      const x1 = cx + Math.cos(angle) * innerR;
      const y1 = cy + Math.sin(angle) * innerR;
      const x2 = cx + Math.cos(angle) * (innerR + len);
      const y2 = cy + Math.sin(angle) * (innerR + len);
      const isPeak = hour === peakHour;
      const isLateNight = hour <= 4 || hour >= 22;
      const color = isPeak
        ? tokens.accent
        : isLateNight
          ? tokens.accentTertiary
          : tokens.accentSecondary;
      const opacity = isPeak ? 1 : val === 0 ? 0.16 : 0.35 + ratio * 0.65;

      return { hour, x1, y1, x2, y2, isPeak, color, opacity };
    });
  }, [
    activityDistribution.hourlyCircadian,
    activityDistribution.chronotype.peakHour,
    tokens.accent,
    tokens.accentSecondary,
    tokens.accentTertiary,
  ]);

  const heroKpis = [
    {
      label: '总提问数',
      tag: 'PROMPTS',
      value: formatNumber(overview.totalUserMessages),
      sub: `${formatNumber(overview.totalSessions)} 场对话`,
      color: tokens.accent,
    },
    {
      label: '活跃天数',
      tag: 'ACTIVE DAYS',
      value: `${overview.activeDays} 天`,
      sub: activityDistribution.busiestDay.date
        ? `最忙 ${formatShortDate(activityDistribution.busiestDay.date)}`
        : `${meta.year} 年度`,
      color: tokens.accentSecondary,
    },
    {
      label: lateNightRecord.hasRecord ? '最晚时刻' : '灵感峰值',
      tag: 'LATE NIGHT',
      value: lateNightRecord.hasRecord
        ? lateNightRecord.displayTime
        : `${String(activityDistribution.chronotype.peakHour).padStart(2, '0')}:00`,
      sub: lateNightRecord.hasRecord
        ? `全年 ${lateNightRecord.lateNightTotalNights} 个凌晨`
        : activityDistribution.chronotype.label,
      color: tokens.accentTertiary,
    },
    {
      label: '最长连击',
      tag: 'STREAK',
      value: `${overview.longestStreakDays} 天`,
      sub:
        overview.longestStreakDays > 0 && overview.longestStreakRange.start
          ? `${overview.longestStreakRange.start.slice(5)} ~ ${overview.longestStreakRange.end.slice(5)}`
          : '持续探索中',
      color: '#f59e0b',
    },
  ];

  const handleExportPng = useCallback(async () => {
    if (isExportingPng || !posterRef.current) return;
    setIsExportingPng(true);
    try {
      if (document.fonts?.ready) {
        await document.fonts.ready;
      }
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      });

      const node = posterRef.current;
      if (!node) return;

      const dataUrl = await domToPng(node, {
        scale: 2,
        backgroundColor: tokens.exportBg,
      });

      const filename = `vibe-wrapped-${meta.year}-landing-${theme}.png`;
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();

      setExportedPng(true);
      onNotify('已导出 2× 高清年度长图 PNG');
      window.setTimeout(() => setExportedPng(false), 2200);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '导出长图 PNG 失败，请重试', 'error');
    } finally {
      setIsExportingPng(false);
    }
  }, [isExportingPng, meta.year, theme, tokens.exportBg, onNotify]);

  const tokenSummaryText =
    overview.totalTokens && overview.totalTokens.total > 0
      ? `累计 Token ${formatTokensZh(overview.totalTokens.total)}`
      : `累计输入 ${formatCharsZh(overview.totalUserChars)}`;

  const topThemes = narrative?.themes.slice(0, 4) ?? [];
  const maxThemeShare = Math.max(1, ...topThemes.map((t) => t.sharePct));
  const topHighlights = narrative?.humanHighlights.slice(0, 3) ?? [];

  return (
    <div className="w-full max-w-[820px] mx-auto px-3 sm:px-6 py-5 pb-16">
      {/* Compact Export Action Bar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-zinc-900/60 border border-white/8 px-3.5 py-2.5">
        <div className="flex items-center gap-2 text-xs text-zinc-400">
          <span className="font-mono-tech text-zinc-200 font-semibold">{meta.year}</span>
          <span className="text-zinc-600">·</span>
          <span>年度长图总览</span>
          <span className="hidden sm:inline text-zinc-600">·</span>
          <span className="hidden sm:inline text-[11px] text-zinc-500">
            聚焦人格 · 高频词 · AI 口头禅
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isExportingPng}
            onClick={() => void handleExportPng()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-zinc-950 transition-colors cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed"
          >
            {isExportingPng ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : exportedPng ? (
              <Check className="w-3.5 h-3.5" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>
              {isExportingPng ? '导出长图中...' : exportedPng ? '已保存 PNG' : '导出 2× 长图 PNG'}
            </span>
          </button>

          <button
            type="button"
            onClick={onExportLongSvg}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-white/8 hover:bg-white/14 text-zinc-100 border border-white/12 transition-colors cursor-pointer"
          >
            <FileCode2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>导出矢量长图 SVG</span>
          </button>
        </div>
      </div>

      {/* Exportable Long Landing Poster Canvas */}
      <div className="rounded-[28px] overflow-hidden shadow-2xl ring-1 ring-white/12">
        <div
          ref={posterRef}
          className="relative w-full overflow-hidden select-none"
          style={{
            background: tokens.cardBg,
            color: tokens.textPrimary,
          }}
        >
          {/* Subtle Ambient Glows */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 w-[420px] h-[420px] rounded-full blur-3xl"
            style={{ background: hexToRgba(tokens.accent, tokens.isDark ? 0.16 : 0.1) }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-[34%] -left-28 w-[380px] h-[380px] rounded-full blur-3xl"
            style={{ background: hexToRgba(tokens.accentSecondary, tokens.isDark ? 0.13 : 0.08) }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-16 -right-24 w-[400px] h-[400px] rounded-full blur-3xl"
            style={{ background: hexToRgba(tokens.accentTertiary, tokens.isDark ? 0.15 : 0.08) }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage: `linear-gradient(to right, ${tokens.gridLine} 1px, transparent 1px), linear-gradient(to bottom, ${tokens.gridLine} 1px, transparent 1px)`,
              backgroundSize: '36px 36px',
              opacity: tokens.patternOpacity * 4.5,
            }}
          />

          {/* Inner Editorial Frame */}
          <div className="relative z-10 p-5 sm:p-8 space-y-5">
            {/* ============================================================= */}
            {/* 1. Editorial Masthead                                         */}
            {/* ============================================================= */}
            <header
              className="pb-4 space-y-3"
              style={{ borderBottom: `1px solid ${tokens.border}` }}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div
                    className={`${headingClass} text-[24px] sm:text-[28px] font-extrabold tracking-[0.06em] leading-none`}
                    style={{ color: tokens.textPrimary }}
                  >
                    VIBE WRAPPED{' '}
                    <span style={{ color: tokens.accent }}>{meta.year}</span>
                  </div>
                  <div
                    className="mt-1.5 font-mono-tech text-[11px] sm:text-xs"
                    style={{ color: tokens.textMuted }}
                  >
                    {formatDateRange(meta.dateRangeStart, meta.dateRangeEnd)} · {meta.timezone}
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {privacyMask && (
                    <span
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-mono-tech text-[10.5px] font-bold tracking-[0.08em]"
                      style={{
                        background: tokens.accentSoft,
                        border: `1px solid ${hexToRgba(tokens.accent, 0.45)}`,
                        color: tokens.accentText,
                      }}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: tokens.accent }}
                      />
                      PRIVACY MASKED
                    </span>
                  )}
                  {meta.llmEnriched && (
                    <span
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-mono-tech text-[10.5px] font-semibold"
                      style={{
                        background: tokens.surfaceStrong,
                        border: `1px solid ${tokens.borderStrong}`,
                        color: tokens.accentSecondary,
                      }}
                    >
                      <Sparkles className="w-3 h-3" />
                      LLM NARRATIVE
                    </span>
                  )}
                </div>
              </div>

              {/* Detected Agent Badges */}
              <div className="flex flex-wrap items-center gap-1.5">
                {meta.detectedAgents.map((agent) => (
                  <span
                    key={agent}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold"
                    style={{
                      background: tokens.surfaceStrong,
                      border: `1px solid ${tokens.border}`,
                      color: tokens.textSecondary,
                    }}
                  >
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: AGENT_COLORS[agent] ?? tokens.accent }}
                    />
                    {AGENT_LABELS[agent] ?? agent}
                  </span>
                ))}
              </div>
            </header>

            {/* ============================================================= */}
            {/* 2. Hero Spotlight: Annual Coding Persona + 3 Evidence Traits  */}
            {/* ============================================================= */}
            <section
              className="relative rounded-3xl p-5 sm:p-6 overflow-hidden"
              style={{
                background: tokens.surface,
                border: `1px solid ${tokens.borderStrong}`,
              }}
            >
              <div
                aria-hidden="true"
                className="absolute left-0 top-6 bottom-6 w-1.5 rounded-r-full"
                style={{
                  background: `linear-gradient(180deg, ${tokens.accent}, ${tokens.accentSecondary}, ${tokens.accentTertiary})`,
                }}
              />

              <div className="pl-2 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold"
                    style={{
                      background: tokens.accentSoft,
                      color: tokens.accentText,
                      border: `1px solid ${hexToRgba(tokens.accent, 0.35)}`,
                    }}
                  >
                    <Award className="w-3.5 h-3.5" />
                    <span>{meta.year} 年度编程人格</span>
                  </div>

                  <span
                    className="font-mono-tech text-[11px] px-2.5 py-1 rounded-full"
                    style={{
                      background: tokens.surfaceStrong,
                      border: `1px solid ${tokens.border}`,
                      color: tokens.textSecondary,
                    }}
                  >
                    PEAK {String(activityDistribution.chronotype.peakHour).padStart(2, '0')}:00 ·
                    静默 {activityDistribution.quietWindow.label}
                  </span>
                </div>

                <div>
                  <h1
                    className={`${headingClass} text-[34px] sm:text-[46px] font-extrabold leading-[1.08] tracking-tight`}
                    style={{ color: tokens.textPrimary }}
                  >
                    {maskText(persona.title)}
                  </h1>
                  <p
                    className="mt-2 text-sm sm:text-[16px] font-medium leading-snug"
                    style={{ color: tokens.textSecondary }}
                  >
                    {maskText(persona.subtitle)}
                  </p>
                </div>

                {/* Year One-Liner Quote */}
                <div
                  className="rounded-2xl px-4 py-3 text-[13.5px] sm:text-[15px] font-medium leading-relaxed"
                  style={{
                    background: tokens.surfaceStrong,
                    borderLeft: `3.5px solid ${tokens.accent}`,
                    color: tokens.textPrimary,
                  }}
                >
                  {maskText(persona.yearOneLiner)}
                </div>

                {/* 3 Evidence-Backed Trait Cards */}
                {traits.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {traits.map((trait, idx) => {
                      const numColor =
                        idx === 0
                          ? tokens.accent
                          : idx === 1
                            ? tokens.accentSecondary
                            : tokens.accentTertiary;
                      return (
                        <div
                          key={trait.label}
                          className="rounded-2xl p-3.5 space-y-1.5"
                          style={{
                            background: tokens.surfaceStrong,
                            border: `1px solid ${tokens.border}`,
                          }}
                        >
                          <div className="flex items-center gap-1.5">
                            <span
                              className="font-mono-tech text-[10.5px] font-bold"
                              style={{ color: numColor }}
                            >
                              0{idx + 1}
                            </span>
                            <span
                              className="text-[13.5px] font-bold"
                              style={{ color: tokens.textPrimary }}
                            >
                              {maskText(trait.label)}
                            </span>
                          </div>
                          <p
                            className="text-[11.5px] leading-relaxed"
                            style={{ color: tokens.textSecondary }}
                          >
                            {maskText(trait.evidence)}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* 4 Core KPIs + Meta Strip */}
                <div className="pt-1 space-y-2.5">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {heroKpis.map((kpi) => (
                      <div
                        key={kpi.label}
                        className="relative rounded-2xl px-3.5 py-3 overflow-hidden"
                        style={{
                          background: tokens.surfaceStrong,
                          border: `1px solid ${tokens.border}`,
                        }}
                      >
                        <div
                          className="absolute top-0 left-3.5 w-8 h-[3px] rounded-b-full"
                          style={{ backgroundColor: kpi.color }}
                        />
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold" style={{ color: tokens.textSecondary }}>
                            {kpi.label}
                          </span>
                          <span
                            className="font-mono-tech text-[9px]"
                            style={{ color: tokens.textMuted }}
                          >
                            {kpi.tag}
                          </span>
                        </div>
                        <div
                          className={`${tokens.useMonoHeadings ? 'font-mono-tech tabular-nums text-[22px]' : 'font-num text-[26px]'} font-extrabold leading-tight mt-1.5`}
                          style={{ color: kpi.color }}
                        >
                          {kpi.value}
                        </div>
                        <div
                          className="text-[10.5px] mt-1 truncate"
                          style={{ color: tokens.textMuted }}
                        >
                          {kpi.sub}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div
                    className="rounded-xl px-3.5 py-2 text-center font-mono-tech text-[11px] sm:text-[11.5px]"
                    style={{
                      background: tokens.surfaceStrong,
                      border: `1px solid ${tokens.border}`,
                      color: tokens.textSecondary,
                    }}
                  >
                    专注 ≈ {overview.estimatedActiveHours.toFixed(1)} 小时 · {tokenSummaryText} ·
                    主力 {AGENT_LABELS[overview.primaryAgent] ?? overview.primaryAgent}
                  </div>
                </div>
              </div>
            </section>

            {/* ============================================================= */}
            {/* 3. Core Spotlight: Annual High-Frequency Vocabulary           */}
            {/* ============================================================= */}
            <section
              className="rounded-3xl p-5 sm:p-6 space-y-4"
              style={{
                background: tokens.surface,
                border: `1px solid ${tokens.borderStrong}`,
              }}
            >
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <div
                    className="font-mono-tech text-[10.5px] font-bold tracking-[0.14em]"
                    style={{ color: tokens.accentSecondary }}
                  >
                    SIGNATURE VOCABULARY // TOP {allShownTerms.length}
                  </div>
                  <h2
                    className={`${headingClass} text-[22px] sm:text-[26px] font-extrabold leading-tight mt-0.5`}
                    style={{ color: tokens.textPrimary }}
                  >
                    年度高频词星图
                  </h2>
                </div>

                <div className="flex items-center gap-3 text-[11px]">
                  {(['stack', 'action', 'domain'] as const).map((cat) => (
                    <span
                      key={cat}
                      className="inline-flex items-center gap-1.5"
                      style={{ color: tokens.textMuted }}
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: tokens.categoryColors[cat].dot }}
                      />
                      {CATEGORY_LABELS[cat]}
                    </span>
                  ))}
                </div>
              </div>

              {allShownTerms.length === 0 ? (
                <p className="text-xs py-4" style={{ color: tokens.textMuted }}>
                  暂无足够语料统计年度高频技术词
                </p>
              ) : (
                <>
                  {/* Top 4 Hero Word Cards */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {featuredTerms.map((item, idx) => {
                      const catStyle = tokens.categoryColors[item.category];
                      return (
                        <button
                          key={item.term}
                          type="button"
                          onClick={() => setSelectedTerm(item.term)}
                          className="text-left rounded-2xl px-3.5 py-3 transition-transform hover:-translate-y-0.5 cursor-pointer"
                          style={{
                            background: catStyle.bg,
                            border: `1px solid ${selectedTerm === item.term ? catStyle.dot : catStyle.border}`,
                          }}
                        >
                          <div className="flex items-center justify-between text-[10.5px] font-mono-tech">
                            <span className="font-bold" style={{ color: catStyle.dot }}>
                              #{idx + 1}
                            </span>
                            <span
                              className="font-bold tabular-nums"
                              style={{ color: tokens.textSecondary }}
                            >
                              ×{formatNumber(item.count)}
                            </span>
                          </div>
                          <div
                            className="mt-1.5 text-[19px] font-extrabold leading-tight truncate"
                            style={{ color: catStyle.text }}
                          >
                            {item.term}
                          </div>
                          <div
                            className="mt-1 font-mono-tech text-[10px] tabular-nums"
                            style={{ color: tokens.textMuted }}
                          >
                            跨 {formatNumber(item.sessionDf)} 场对话
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Secondary Word Constellation (Top 5..18) */}
                  {secondaryTerms.length > 0 && (
                    <div
                      className="rounded-2xl px-4 py-3.5 flex flex-wrap items-center justify-center gap-2"
                      style={{
                        background: tokens.surfaceStrong,
                        border: `1px solid ${tokens.border}`,
                      }}
                    >
                      {secondaryTerms.map((item) => {
                        const catStyle = tokens.categoryColors[item.category];
                        const fontSize = getSecondaryFontSize(item.score);
                        const isSelected = !isExportingPng && selectedTerm === item.term;
                        return (
                          <button
                            key={item.term}
                            type="button"
                            onClick={() => setSelectedTerm(item.term)}
                            className="inline-flex items-baseline gap-1.5 px-3 py-1.5 rounded-xl font-semibold leading-none transition-transform cursor-pointer"
                            style={{
                              fontSize: `${fontSize}px`,
                              background: catStyle.bg,
                              border: `1px solid ${isSelected ? catStyle.dot : catStyle.border}`,
                              color: catStyle.text,
                              transform: isSelected ? 'scale(1.05)' : undefined,
                            }}
                          >
                            <span>{item.term}</span>
                            <span
                              className="font-mono-tech text-[10px] tabular-nums opacity-80"
                              style={{ color: tokens.textMuted }}
                            >
                              ×{formatNumber(item.count)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Active Term Readout (hidden during PNG export if user didn't interact? Keep subtle stat line!) */}
                  {!isExportingPng && activeTerm && (
                    <div
                      className="flex items-center justify-between text-[11px] px-1"
                      style={{ color: tokens.textMuted }}
                    >
                      <div className="inline-flex items-center gap-1.5">
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{
                            backgroundColor: tokens.categoryColors[activeTerm.category].dot,
                          }}
                        />
                        <span className="font-semibold" style={{ color: tokens.textPrimary }}>
                          {activeTerm.term}
                        </span>
                        <span>({CATEGORY_LABELS[activeTerm.category]})</span>
                      </div>
                      <span
                        className="font-mono-tech tabular-nums"
                        style={{ color: tokens.accentText }}
                      >
                        出现 {formatNumber(activeTerm.count)} 次 · 跨{' '}
                        {formatNumber(activeTerm.sessionDf)} 场对话
                      </span>
                    </div>
                  )}
                </>
              )}

              {/* Programming Languages Bar */}
              {topLanguages.length > 0 && (
                <div
                  className="pt-3.5 space-y-2"
                  style={{ borderTop: `1px solid ${tokens.border}` }}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold" style={{ color: tokens.textSecondary }}>
                      高频编程语言分布
                    </span>
                    <span className="font-mono-tech text-[10px]" style={{ color: tokens.textMuted }}>
                      TOP {topLanguages.length}
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full overflow-hidden flex gap-[3px]">
                    {topLanguages.map((lang, idx) => (
                      <div
                        key={lang.lang}
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(4, lang.sharePct)}%`,
                          backgroundColor: LANG_PALETTE[idx % LANG_PALETTE.length],
                        }}
                      />
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
                    {topLanguages.map((lang, idx) => (
                      <span key={lang.lang} className="inline-flex items-center gap-1.5">
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: LANG_PALETTE[idx % LANG_PALETTE.length] }}
                        />
                        <span style={{ color: tokens.textSecondary }}>{lang.lang}</span>
                        <span
                          className="font-mono-tech tabular-nums"
                          style={{ color: tokens.textMuted }}
                        >
                          {lang.sharePct.toFixed(0)}%
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* ============================================================= */}
            {/* 4. Core Spotlight: AI Catchphrases + Prompt Style             */}
            {/* ============================================================= */}
            <section
              className="rounded-3xl p-5 sm:p-6 space-y-4"
              style={{
                background: tokens.surface,
                border: `1px solid ${tokens.borderStrong}`,
              }}
            >
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <div
                    className="font-mono-tech text-[10.5px] font-bold tracking-[0.14em]"
                    style={{ color: tokens.accent }}
                  >
                    SIGNATURE CATCHPHRASES // PROMPT HABITS
                  </div>
                  <h2
                    className={`${headingClass} text-[22px] sm:text-[26px] font-extrabold leading-tight mt-0.5 flex items-center gap-2`}
                    style={{ color: tokens.textPrimary }}
                  >
                    <Quote className="w-5 h-5" style={{ color: tokens.accent }} />
                    <span>你的 AI 口头禅</span>
                  </h2>
                </div>

                <span
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-mono-tech text-[10.5px] font-semibold"
                  style={{
                    background: tokens.surfaceStrong,
                    border: `1px solid ${tokens.border}`,
                    color: tokens.textSecondary,
                  }}
                >
                  {toneStyleLabel} · 均长 {Math.round(vocabulary.toneProfile.avgPromptChars)} 字
                </span>
              </div>

              {!topCatchphrase ? (
                <div
                  className="rounded-2xl px-4 py-4 text-xs"
                  style={{
                    background: tokens.surfaceStrong,
                    border: `1px solid ${tokens.border}`,
                    color: tokens.textMuted,
                  }}
                >
                  暂无明显重复口头禅，你的提问方式非常多变
                </div>
              ) : (
                <div className="space-y-3">
                  {/* #1 Signature Catchphrase Hero Banner */}
                  <div
                    className="rounded-2xl px-5 py-4 flex flex-wrap items-center justify-between gap-3"
                    style={{
                      background: tokens.accentSoft,
                      border: `1.5px solid ${hexToRgba(tokens.accent, 0.5)}`,
                    }}
                  >
                    <div className="min-w-0 flex-1">
                      <div
                        className="font-mono-tech text-[10px] font-bold tracking-[0.12em]"
                        style={{ color: tokens.accent }}
                      >
                        NO.1 MOST REPEATED PHRASE
                      </div>
                      <div
                        className={`${tokens.useSerifAccents ? 'font-serif-editorial' : headingClass} text-[24px] sm:text-[30px] font-extrabold leading-snug mt-1`}
                        style={{ color: tokens.textPrimary }}
                      >
                        “{maskText(topCatchphrase.phrase)}”
                      </div>
                    </div>

                    <div
                      className="shrink-0 px-4 py-2 rounded-full font-num text-[22px] font-extrabold tabular-nums"
                      style={{
                        background: tokens.accent,
                        color: tokens.isDark ? '#05110b' : '#ffffff',
                      }}
                    >
                      ×{formatNumber(topCatchphrase.count)}
                    </div>
                  </div>

                  {/* #2..#6 Sticker Catchphrase Wall */}
                  {restCatchphrases.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {restCatchphrases.map((cp, idx) => {
                        const tilt = STICKER_TILTS[idx % STICKER_TILTS.length];
                        return (
                          <div
                            key={cp.phrase}
                            className="rounded-2xl px-4 py-3 flex items-center justify-between gap-3 shadow-sm"
                            style={{
                              background: tokens.surfaceStrong,
                              border: `1px solid ${tokens.borderStrong}`,
                              transform: `rotate(${tilt * 0.45}deg)`,
                            }}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="font-mono-tech text-[11px] font-bold shrink-0"
                                style={{ color: tokens.accent }}
                              >
                                #{idx + 2}
                              </span>
                              <span
                                className="text-[14px] font-bold truncate"
                                style={{ color: tokens.textPrimary }}
                              >
                                “{maskText(cp.phrase)}”
                              </span>
                            </div>
                            <span
                              className="shrink-0 font-mono-tech text-[12px] font-bold px-2.5 py-0.5 rounded-full tabular-nums"
                              style={{
                                background: tokens.isDark
                                  ? 'rgba(0,0,0,0.32)'
                                  : 'rgba(20,20,19,0.08)',
                                color: tokens.accentSecondary,
                              }}
                            >
                              ×{formatNumber(cp.count)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Prompt Habit Mini Strip */}
              <div
                className="pt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tech"
                style={{
                  borderTop: `1px solid ${tokens.border}`,
                  color: tokens.textMuted,
                }}
              >
                <span>
                  礼貌度 {Math.round(vocabulary.toneProfile.politenessScore)}/100 · 代码粘贴率{' '}
                  {vocabulary.toneProfile.codePasteRatio.toFixed(0)}%
                </span>
                {overview.topProjects.length > 0 && (
                  <span className="truncate">
                    高频项目：
                    {overview.topProjects
                      .slice(0, 3)
                      .map((p) => resolveProjectName(p.projectName, p.projectAlias, privacyMask))
                      .join(' · ')}
                  </span>
                )}
              </div>
            </section>

            {/* ============================================================= */}
            {/* 5. Rhythm & Pulse: 365d Heatmap + 24h Clock & Late Night      */}
            {/* ============================================================= */}
            <section className="space-y-4">
              {/* 365-Day Heatmap */}
              <div
                className="rounded-3xl p-5 space-y-3"
                style={{
                  background: tokens.surface,
                  border: `1px solid ${tokens.border}`,
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Flame className="w-4 h-4" style={{ color: tokens.accent }} />
                    <h3
                      className={`${headingClass} text-[17px] font-bold`}
                      style={{ color: tokens.textPrimary }}
                    >
                      365 天编程热力图
                    </h3>
                    <span
                      className="font-mono-tech text-[10.5px]"
                      style={{ color: tokens.textMuted }}
                    >
                      {overview.activeDays} / 365 DAYS
                    </span>
                  </div>

                  {!isExportingPng && (
                    <div
                      className="inline-flex items-center p-0.5 rounded-lg text-[10.5px]"
                      style={{
                        background: tokens.surfaceStrong,
                        border: `1px solid ${tokens.border}`,
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setHeatmapColorMode('classic')}
                        className="px-2 py-0.5 rounded-md font-medium cursor-pointer transition-colors"
                        style={{
                          background: heatmapColorMode === 'classic' ? tokens.accent : 'transparent',
                          color:
                            heatmapColorMode === 'classic'
                              ? tokens.isDark
                                ? '#05110b'
                                : '#ffffff'
                              : tokens.textMuted,
                        }}
                      >
                        经典色阶
                      </button>
                      <button
                        type="button"
                        onClick={() => setHeatmapColorMode('agent')}
                        className="px-2 py-0.5 rounded-md font-medium cursor-pointer transition-colors"
                        style={{
                          background: heatmapColorMode === 'agent' ? tokens.accent : 'transparent',
                          color:
                            heatmapColorMode === 'agent'
                              ? tokens.isDark
                                ? '#05110b'
                                : '#ffffff'
                              : tokens.textMuted,
                        }}
                      >
                        按主力 Agent
                      </button>
                    </div>
                  )}
                </div>

                <svg
                  viewBox={`0 0 ${heatmapGrid.cols * 12} ${7 * 12 + 16}`}
                  className="w-full h-auto block"
                  aria-label="365 天编程热力图"
                >
                  {heatmapGrid.monthCols.map((mc) => (
                    <text
                      key={mc.month}
                      x={mc.col * 12}
                      y={10}
                      fontSize="8.5"
                      fill={tokens.textMuted}
                      fontFamily="JetBrains Mono, ui-monospace, monospace"
                    >
                      {mc.month}月
                    </text>
                  ))}
                  {heatmapGrid.cells.map((c) => {
                    let fill = tokens.heatmapLevels[c.level];
                    let fillOpacity = 1;
                    if (heatmapColorMode === 'agent' && c.level > 0 && c.dominantAgent) {
                      fill = AGENT_COLORS[c.dominantAgent] ?? tokens.accent;
                      fillOpacity = [0.15, 0.38, 0.62, 0.82, 1][c.level];
                    }
                    return (
                      <rect
                        key={c.date}
                        x={c.col * 12}
                        y={16 + c.row * 12}
                        width={9.4}
                        height={9.4}
                        rx={2.2}
                        fill={fill}
                        fillOpacity={fillOpacity}
                      />
                    );
                  })}
                </svg>

                <div
                  className="flex flex-wrap items-center justify-between gap-2 text-[11px]"
                  style={{ color: tokens.textMuted }}
                >
                  <span>
                    最忙月份{' '}
                    <strong style={{ color: tokens.textSecondary }}>
                      {activityDistribution.busiestMonth.month || `${meta.year}`}
                    </strong>
                    （{formatNumber(activityDistribution.busiestMonth.messages)} 条）
                  </span>
                  <span className="font-mono-tech">
                    工作日均 {activityDistribution.weekdayVsWeekend.weekdayAvgMessages.toFixed(1)} ·
                    周末均 {activityDistribution.weekdayVsWeekend.weekendAvgMessages.toFixed(1)}
                  </span>
                </div>
              </div>

              {/* Split: 24h Polar Clock + Late Night Moment */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* 24h Polar Clock */}
                <div
                  className="rounded-3xl p-5 flex flex-col justify-between gap-2"
                  style={{
                    background: tokens.surface,
                    border: `1px solid ${tokens.border}`,
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`${headingClass} text-[16px] font-bold inline-flex items-center gap-1.5`}
                      style={{ color: tokens.textPrimary }}
                    >
                      <Clock className="w-4 h-4" style={{ color: tokens.accentSecondary }} />
                      24 小时生物钟
                    </span>
                    <span
                      className="font-mono-tech text-[10.5px] font-semibold"
                      style={{ color: tokens.accent }}
                    >
                      PEAK {String(activityDistribution.chronotype.peakHour).padStart(2, '0')}:00
                    </span>
                  </div>

                  <div className="flex items-center justify-center py-1">
                    <svg viewBox="0 0 220 220" className="w-[188px] h-[188px]" aria-hidden="true">
                      <circle
                        cx={110}
                        cy={110}
                        r={82}
                        fill="none"
                        stroke={tokens.border}
                        strokeDasharray="3 4"
                      />
                      <circle
                        cx={110}
                        cy={110}
                        r={59}
                        fill="none"
                        stroke={tokens.border}
                        strokeDasharray="2 4"
                      />
                      <circle
                        cx={110}
                        cy={110}
                        r={33}
                        fill={tokens.surfaceStrong}
                        stroke={tokens.borderStrong}
                      />
                      {polarBars.map((bar) => (
                        <line
                          key={bar.hour}
                          x1={bar.x1}
                          y1={bar.y1}
                          x2={bar.x2}
                          y2={bar.y2}
                          stroke={bar.color}
                          strokeOpacity={bar.opacity}
                          strokeWidth={bar.isPeak ? 6.5 : 5}
                          strokeLinecap="round"
                        />
                      ))}
                      <text
                        x={110}
                        y={18}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="600"
                        fill={tokens.textMuted}
                        fontFamily="JetBrains Mono, monospace"
                      >
                        00
                      </text>
                      <text
                        x={204}
                        y={114}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="600"
                        fill={tokens.textMuted}
                        fontFamily="JetBrains Mono, monospace"
                      >
                        06
                      </text>
                      <text
                        x={110}
                        y={210}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="600"
                        fill={tokens.textMuted}
                        fontFamily="JetBrains Mono, monospace"
                      >
                        12
                      </text>
                      <text
                        x={16}
                        y={114}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="600"
                        fill={tokens.textMuted}
                        fontFamily="JetBrains Mono, monospace"
                      >
                        18
                      </text>
                      <text
                        x={110}
                        y={109}
                        textAnchor="middle"
                        fontSize="17"
                        fontWeight="800"
                        fill={tokens.textPrimary}
                        fontFamily="Barlow Semi Condensed, Plus Jakarta Sans, sans-serif"
                      >
                        {String(activityDistribution.chronotype.peakHour).padStart(2, '0')}:00
                      </text>
                      <text
                        x={110}
                        y={123}
                        textAnchor="middle"
                        fontSize="9"
                        fill={tokens.textMuted}
                      >
                        峰值时段
                      </text>
                    </svg>
                  </div>

                  <div
                    className="text-center font-mono-tech text-[10.5px]"
                    style={{ color: tokens.textMuted }}
                  >
                    静默窗口 {activityDistribution.quietWindow.label} ·{' '}
                    {activityDistribution.chronotype.label}
                  </div>
                </div>

                {/* Late Night Record Card */}
                <div
                  className="rounded-3xl p-5 flex flex-col justify-between gap-3"
                  style={{
                    background: tokens.isDark
                      ? 'linear-gradient(155deg, rgba(24,28,64,0.85) 0%, rgba(10,13,30,0.92) 100%)'
                      : tokens.surfaceStrong,
                    border: `1px solid ${tokens.borderStrong}`,
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`${headingClass} text-[16px] font-bold inline-flex items-center gap-1.5`}
                      style={{ color: tokens.textPrimary }}
                    >
                      <Moon className="w-4 h-4" style={{ color: tokens.accentTertiary }} />
                      深夜最晚时刻
                    </span>
                    <span
                      className="font-mono-tech text-[10px] px-2 py-0.5 rounded-full"
                      style={{
                        background: tokens.surface,
                        border: `1px solid ${tokens.border}`,
                        color: tokens.textSecondary,
                      }}
                    >
                      {lateNightRecord.logicalDate || String(meta.year)}
                    </span>
                  </div>

                  <div className="py-1">
                    <div
                      className="font-num text-[52px] font-extrabold leading-none tracking-tight"
                      style={{ color: tokens.accentTertiary }}
                    >
                      {lateNightRecord.displayTime || '--:--'}
                    </div>
                    <div
                      className="mt-2 font-mono-tech text-[11px]"
                      style={{ color: tokens.textMuted }}
                    >
                      {lateNightRecord.hasRecord
                        ? `全年 ${lateNightRecord.lateNightTotalNights} 个凌晨 · 当晚 ${lateNightRecord.sessionTurnCount} 轮 · ${resolveProjectName(lateNightRecord.projectName, lateNightRecord.projectAlias, privacyMask)}`
                        : '全年作息规律，暂无跨午夜记录'}
                    </div>
                  </div>

                  <p
                    className="text-[12px] leading-relaxed"
                    style={{ color: tokens.textSecondary }}
                  >
                    {maskText(lateNightRecord.storyCaption || persona.yearOneLiner)}
                  </p>
                </div>
              </div>
            </section>

            {/* ============================================================= */}
            {/* 6. Condensed Themes, Debug Spotlight & Human Highlights       */}
            {/* ============================================================= */}
            {(topThemes.length > 0 || narrative?.debugStory.hasStory || topHighlights.length > 0) && (
              <section
                className="rounded-3xl p-5 sm:p-6 space-y-5"
                style={{
                  background: tokens.surface,
                  border: `1px solid ${tokens.border}`,
                }}
              >
                {/* Top 4 Themes */}
                {topThemes.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div
                          className="font-mono-tech text-[10px] font-bold tracking-[0.14em]"
                          style={{ color: tokens.textMuted }}
                        >
                          ANNUAL THEMES & QUARTERLY SHIFT
                        </div>
                        <h3
                          className={`${headingClass} text-[19px] font-extrabold mt-0.5`}
                          style={{ color: tokens.textPrimary }}
                        >
                          年度探索方向
                        </h3>
                      </div>
                      {narrative?.filterSummary && (
                        <span
                          className="font-mono-tech text-[10.5px]"
                          style={{ color: tokens.textMuted }}
                        >
                          提炼 {formatNumber(narrative.filterSummary.meaningfulSessions)} 场有效对话
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {topThemes.map((th, idx) => {
                        const barColor =
                          th.colorToken ||
                          [
                            tokens.accent,
                            tokens.accentSecondary,
                            tokens.accentTertiary,
                            '#f59e0b',
                          ][idx % 4];
                        const widthPct = Math.max(8, (th.sharePct / maxThemeShare) * 100);
                        return (
                          <div
                            key={th.id}
                            className="rounded-2xl p-3.5 space-y-2"
                            style={{
                              background: tokens.surfaceStrong,
                              border: `1px solid ${tokens.border}`,
                            }}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className="text-[13.5px] font-bold truncate"
                                style={{ color: tokens.textPrimary }}
                              >
                                {maskText(th.title)}
                              </span>
                              <span
                                className="font-num text-[16px] font-extrabold shrink-0"
                                style={{ color: barColor }}
                              >
                                {th.sharePct.toFixed(1)}%
                              </span>
                            </div>
                            <p
                              className="text-[11px] leading-snug line-clamp-2"
                              style={{ color: tokens.textMuted }}
                            >
                              {maskText(th.tagline)}
                            </p>
                            <div
                              className="h-1.5 rounded-full overflow-hidden"
                              style={{ background: tokens.surface }}
                            >
                              <div
                                className="h-full rounded-full"
                                style={{ width: `${widthPct}%`, backgroundColor: barColor }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {narrative?.quarterlyShift.headline && (
                      <div
                        className="rounded-xl px-3.5 py-2 text-[11.5px]"
                        style={{
                          background: tokens.surfaceStrong,
                          border: `1px solid ${tokens.border}`,
                          color: tokens.textSecondary,
                        }}
                      >
                        <span
                          className="font-mono-tech font-bold mr-2"
                          style={{ color: tokens.accent }}
                        >
                          Q1 → Q4
                        </span>
                        {maskText(narrative.quarterlyShift.headline)}
                      </div>
                    )}
                  </div>
                )}

                {/* Debug Spotlight */}
                {narrative?.debugStory.hasStory && (
                  <div
                    className="rounded-2xl p-4 space-y-1.5"
                    style={{
                      background: tokens.surfaceStrong,
                      border: `1px solid ${tokens.borderStrong}`,
                      borderLeft: '4px solid #f59e0b',
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-mono-tech">
                      <span
                        className="inline-flex items-center gap-1 font-bold"
                        style={{ color: tokens.isDark ? '#fbbf24' : '#b45309' }}
                      >
                        <Wrench className="w-3 h-3" />
                        硬核排障名场面 · {narrative.debugStory.logicalDate} ·{' '}
                        {narrative.debugStory.turnCount} 轮
                      </span>
                      <span style={{ color: tokens.textMuted }}>
                        {resolveProjectName(
                          narrative.debugStory.projectName,
                          narrative.debugStory.projectAlias,
                          privacyMask
                        )}{' '}
                        · {AGENT_LABELS[narrative.debugStory.agent] ?? narrative.debugStory.agent}
                      </span>
                    </div>
                    <div
                      className="text-[15px] font-bold"
                      style={{ color: tokens.textPrimary }}
                    >
                      {maskText(narrative.debugStory.title)}
                    </div>
                    <p
                      className="text-[12px] leading-relaxed"
                      style={{ color: tokens.textSecondary }}
                    >
                      {maskText(
                        narrative.debugStory.punchline || narrative.debugStory.acts.breakthrough
                      )}
                    </p>
                  </div>
                )}

                {/* Selected Human Moments */}
                {topHighlights.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span
                        className="font-mono-tech text-[10.5px] font-bold tracking-[0.12em]"
                        style={{ color: tokens.accentSecondary }}
                      >
                        HUMAN HIGHLIGHTS // 有趣人类发言精选
                      </span>
                    </div>
                    <div className="space-y-2">
                      {topHighlights.map((hl) => (
                        <div
                          key={hl.id}
                          className="rounded-2xl px-4 py-3 space-y-1"
                          style={{
                            background: tokens.surfaceStrong,
                            border: `1px solid ${tokens.border}`,
                          }}
                        >
                          <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono-tech">
                            <span
                              className="px-2 py-0.5 rounded-md font-bold"
                              style={{
                                background: tokens.accentSoft,
                                color: tokens.accentText,
                              }}
                            >
                              {hl.tag}
                            </span>
                            <span style={{ color: tokens.textMuted }}>
                              {hl.date} {hl.time}
                            </span>
                          </div>
                          <div
                            className="text-[13px] font-semibold leading-snug"
                            style={{ color: tokens.textPrimary }}
                          >
                            “{maskText(hl.quote)}”
                          </div>
                          <div className="text-[11px]" style={{ color: tokens.textMuted }}>
                            {maskText(hl.commentary)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* ============================================================= */}
            {/* 7. Poster Colophon Footer                                     */}
            {/* ============================================================= */}
            <footer
              className="pt-4 flex flex-wrap items-center justify-between gap-2"
              style={{ borderTop: `1px solid ${tokens.borderStrong}` }}
            >
              <div className="flex items-center gap-2">
                <div className="flex items-center -space-x-1">
                  {meta.detectedAgents.slice(0, 5).map((ag) => (
                    <span
                      key={ag}
                      className="w-2.5 h-2.5 rounded-full ring-1"
                      style={{
                        backgroundColor: AGENT_COLORS[ag],
                        borderColor: tokens.exportBg,
                      }}
                    />
                  ))}
                </div>
                <span
                  className="font-mono-tech text-[11px] font-bold tracking-[0.16em]"
                  style={{ color: tokens.textPrimary }}
                >
                  VIBE WRAPPED {meta.year}
                </span>
              </div>
              <span
                className="font-mono-tech text-[10.5px]"
                style={{ color: tokens.textMuted }}
              >
                LOCAL-FIRST AI CODING ANNUAL LANDING · {formatNumber(overview.totalSessions)}{' '}
                SESSIONS
              </span>
            </footer>
          </div>
        </div>
      </div>
    </div>
  );
}
