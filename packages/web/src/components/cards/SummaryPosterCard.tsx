import { useMemo } from 'react';
import { motion } from 'motion/react';
import { Award } from 'lucide-react';
import { AGENT_COLORS } from '@vibe-wrapped/shared';
import type { WrappedCardProps } from '../../lib/types';
import { CARD_THEMES } from '../../lib/themes';
import { formatNumber, formatSlideIndex, hexToRgba } from '../../lib/format';
import { CardChrome } from '../CardChrome';

export function SummaryPosterCard({ data, mode, aspect, theme }: WrappedCardProps) {
  const tokens = CARD_THEMES[theme];
  const { meta, overview, lateNightRecord, vocabulary, activityDistribution, persona } = data;
  const isWide = aspect === '16:9';
  const isSquare = aspect === '1:1';
  const animate = mode === 'story';
  const slideIndex = formatSlideIndex(data, 'summary_poster', 10);

  const headingClass = tokens.useMonoHeadings
    ? 'font-mono-tech'
    : tokens.useSerifAccents
      ? 'font-serif-editorial'
      : 'font-display';

  const topKeywords = vocabulary.topTechTerms.slice(0, 3);
  const traits = persona.traits.slice(0, 3);

  const miniCells = useMemo(() => {
    const heatmap = activityDistribution.dailyHeatmap;
    if (heatmap.length === 0) return { items: [], cols: 53 };
    const firstDow = new Date(`${heatmap[0].date}T00:00:00Z`).getUTCDay();
    const items = heatmap.map((d, idx) => {
      const offset = firstDow + idx;
      return {
        date: d.date,
        level: d.level,
        col: Math.floor(offset / 7),
        row: offset % 7,
      };
    });
    const cols = Math.max(53, items[items.length - 1].col + 1);
    return { items, cols };
  }, [activityDistribution.dailyHeatmap]);

  const heroStats = [
    { label: '总提问', value: formatNumber(overview.totalUserMessages) },
    { label: '活跃天数', value: `${overview.activeDays} 天` },
    {
      label: lateNightRecord.hasRecord ? '最晚时刻' : '灵感峰值',
      value: lateNightRecord.hasRecord
        ? lateNightRecord.displayTime
        : `${String(activityDistribution.chronotype.peakHour).padStart(2, '0')}:00`,
    },
    { label: '最长连续', value: `${overview.longestStreakDays} 天` },
  ];

  const MiniSparkstrip = (
    <div
      className="rounded-xl px-3 py-2"
      style={{
        background: tokens.surface,
        border: `1px solid ${tokens.border}`,
      }}
    >
      <div className="flex items-center justify-between text-[9.5px] font-mono-tech mb-1.5">
        <span style={{ color: tokens.textMuted }}>52-WEEK ACTIVITY PULSE</span>
        <span style={{ color: tokens.accentText }}>{overview.activeDays} / 365 DAYS</span>
      </div>
      <svg
        viewBox={`0 0 ${miniCells.cols * 6} ${7 * 6}`}
        className="w-full h-auto block"
        aria-hidden="true"
      >
        {miniCells.items.map((c) => (
          <rect
            key={c.date}
            x={c.col * 6}
            y={c.row * 6}
            width={4.6}
            height={4.6}
            rx={1.1}
            fill={tokens.heatmapLevels[c.level]}
          />
        ))}
      </svg>
    </div>
  );

  const StampFooter = (
    <div
      className="pt-2.5 flex items-center justify-between gap-2 shrink-0"
      style={{ borderTop: `1px solid ${tokens.borderStrong}` }}
    >
      <div className="flex items-center gap-1.5 flex-wrap">
        {topKeywords.map((kw) => (
          <span
            key={kw.term}
            className="font-mono-tech text-[10px] font-medium px-2 py-0.5 rounded-md"
            style={{
              background: tokens.accentSoft,
              color: tokens.accentText,
            }}
          >
            #{kw.term}
          </span>
        ))}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <div className="flex items-center -space-x-1">
          {meta.detectedAgents.slice(0, 4).map((ag) => (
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
          className="font-mono-tech text-[10.5px] font-bold tracking-[0.16em]"
          style={{ color: tokens.textPrimary }}
        >
          VIBE WRAPPED {meta.year}
        </span>
      </div>
    </div>
  );

  if (isWide) {
    return (
      <CardChrome
        slideType="summary_poster"
        aspect={aspect}
        theme={theme}
        year={meta.year}
        slideIndex={slideIndex}
        eyebrow="ANNUAL PERSONA"
        hideChromeFooter
      >
        <div className="flex-1 flex flex-col justify-between gap-3 min-h-0">
          <div className="flex-1 grid grid-cols-12 gap-5 items-stretch min-h-0">
            {/* Left: Persona identity & one-liner */}
            <div className="col-span-6 flex flex-col justify-between min-h-0">
              <div>
                <div
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10.5px] font-semibold mb-2.5"
                  style={{
                    background: tokens.accentSoft,
                    color: tokens.accentText,
                    border: `1px solid ${hexToRgba(tokens.accent, 0.35)}`,
                  }}
                >
                  <Award className="w-3.5 h-3.5" />
                  <span>{meta.year} 年度编程人格</span>
                </div>

                <h2
                  className={`${headingClass} text-[36px] font-extrabold leading-[1.08]`}
                  style={{ color: tokens.textPrimary }}
                >
                  {persona.title}
                </h2>
                <p className="mt-1.5 text-[12.5px] leading-snug" style={{ color: tokens.textSecondary }}>
                  {persona.subtitle}
                </p>
              </div>

              <div
                className="rounded-xl px-3.5 py-2.5 text-[12px] leading-relaxed"
                style={{
                  background: tokens.surfaceStrong,
                  borderLeft: `3px solid ${tokens.accent}`,
                  color: tokens.textPrimary,
                }}
              >
                {persona.yearOneLiner}
              </div>

              {/* 4 Hero Stats */}
              <div className="grid grid-cols-4 gap-2">
                {heroStats.map((st) => (
                  <div
                    key={st.label}
                    className="rounded-xl px-2.5 py-2 text-center"
                    style={{
                      background: tokens.surface,
                      border: `1px solid ${tokens.border}`,
                    }}
                  >
                    <div
                      className={`${tokens.useMonoHeadings ? 'font-mono-tech tabular-nums text-[15px]' : 'font-num text-[18px]'} font-bold leading-tight`}
                      style={{ color: tokens.accent }}
                    >
                      {st.value}
                    </div>
                    <div className="text-[9.5px] mt-0.5" style={{ color: tokens.textMuted }}>
                      {st.label}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right: 3 Traits + 52w Sparkstrip */}
            <div className="col-span-6 flex flex-col justify-between gap-2.5 min-h-0">
              <div className="space-y-2 flex-1 flex flex-col justify-center">
                {traits.map((trait, idx) => (
                  <div
                    key={trait.label}
                    className="rounded-xl px-3.5 py-2.5 flex flex-col gap-0.5"
                    style={{
                      background: tokens.surface,
                      border: `1px solid ${tokens.border}`,
                    }}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="font-mono-tech text-[10px] font-bold"
                        style={{ color: tokens.accent }}
                      >
                        0{idx + 1}
                      </span>
                      <span className="text-[12.5px] font-bold" style={{ color: tokens.textPrimary }}>
                        {trait.label}
                      </span>
                    </div>
                    <span className="text-[11px] leading-snug" style={{ color: tokens.textSecondary }}>
                      {trait.evidence}
                    </span>
                  </div>
                ))}
              </div>

              {MiniSparkstrip}
            </div>
          </div>

          {StampFooter}
        </div>
      </CardChrome>
    );
  }

  return (
    <CardChrome
      slideType="summary_poster"
      aspect={aspect}
      theme={theme}
      year={meta.year}
      slideIndex={slideIndex}
      eyebrow="ANNUAL PERSONA"
      hideChromeFooter
    >
      <div className="flex-1 flex flex-col justify-between gap-2.5 min-h-0">
        {/* Persona Hero */}
        <motion.div
          initial={animate ? { opacity: 0, y: 12 } : false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
        >
          <div
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10.5px] font-semibold mb-2"
            style={{
              background: tokens.accentSoft,
              color: tokens.accentText,
              border: `1px solid ${hexToRgba(tokens.accent, 0.35)}`,
            }}
          >
            <Award className="w-3.5 h-3.5" />
            <span>{meta.year} 年度编程人格</span>
          </div>

          <h2
            className={`${headingClass} font-extrabold leading-[1.08] ${
              isSquare ? 'text-[34px]' : 'text-[36px]'
            }`}
            style={{ color: tokens.textPrimary }}
          >
            {persona.title}
          </h2>
          <p className="mt-1 text-[12.5px] leading-snug" style={{ color: tokens.textSecondary }}>
            {persona.subtitle}
          </p>
        </motion.div>

        {/* One-liner Quote */}
        <motion.div
          initial={animate ? { opacity: 0, y: 10 } : false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.08 }}
          className="rounded-xl px-3.5 py-2.5 text-[12px] leading-relaxed"
          style={{
            background: tokens.surfaceStrong,
            borderLeft: `3px solid ${tokens.accent}`,
            color: tokens.textPrimary,
          }}
        >
          {persona.yearOneLiner}
        </motion.div>

        {/* 3 Evidence-backed Trait Pills */}
        <div className={isSquare ? 'grid grid-cols-3 gap-2' : 'space-y-2'}>
          {traits.map((trait, idx) => (
            <motion.div
              key={trait.label}
              initial={animate ? { opacity: 0, x: -10 } : false}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.4, delay: 0.14 + idx * 0.06 }}
              className="rounded-xl px-3 py-2"
              style={{
                background: tokens.surface,
                border: `1px solid ${tokens.border}`,
              }}
            >
              <div className="flex items-center gap-1.5">
                <span
                  className="font-mono-tech text-[10px] font-bold"
                  style={{ color: tokens.accent }}
                >
                  0{idx + 1}
                </span>
                <span className="text-[12px] font-bold truncate" style={{ color: tokens.textPrimary }}>
                  {trait.label}
                </span>
              </div>
              <p
                className={`text-[10.5px] mt-0.5 leading-snug ${isSquare ? 'line-clamp-2' : ''}`}
                style={{ color: tokens.textSecondary }}
              >
                {trait.evidence}
              </p>
            </motion.div>
          ))}
        </div>

        {/* 4 Hero Stats */}
        <div className="grid grid-cols-4 gap-2">
          {heroStats.map((st) => (
            <div
              key={st.label}
              className="rounded-xl px-2 py-2 text-center"
              style={{
                background: tokens.surfaceStrong,
                border: `1px solid ${tokens.border}`,
              }}
            >
              <div
                className={`${tokens.useMonoHeadings ? 'font-mono-tech tabular-nums text-[15px]' : 'font-num text-[18px]'} font-bold leading-tight`}
                style={{ color: tokens.accent }}
              >
                {st.value}
              </div>
              <div className="text-[9.5px] mt-0.5" style={{ color: tokens.textMuted }}>
                {st.label}
              </div>
            </div>
          ))}
        </div>

        {/* Mini 52-week Heatmap Sparkstrip */}
        {MiniSparkstrip}

        {/* Editorial Poster Stamp Footer */}
        {StampFooter}
      </div>
    </CardChrome>
  );
}
