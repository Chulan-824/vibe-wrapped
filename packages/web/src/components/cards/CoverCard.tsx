import { motion } from 'motion/react';
import { Sparkles } from 'lucide-react';
import { AGENT_COLORS, AGENT_LABELS } from '@vibe-wrapped/shared';
import type { WrappedCardProps } from '../../lib/types';
import { CARD_THEMES } from '../../lib/themes';
import { formatDateRange, formatNumber, formatSlideIndex, hexToRgba } from '../../lib/format';
import { CardChrome } from '../CardChrome';
import { CountUp } from '../CountUp';

export function CoverCard({ data, mode, aspect, theme }: WrappedCardProps) {
  const tokens = CARD_THEMES[theme];
  const isWide = aspect === '16:9';
  const isSquare = aspect === '1:1';
  const { meta, overview } = data;
  const animate = mode === 'story';
  const slideIndex = formatSlideIndex(data, 'cover', 1);

  const headingClass = tokens.useMonoHeadings
    ? 'font-mono-tech tracking-tight'
    : 'font-poster';
  const numClass = tokens.useMonoHeadings ? 'font-mono-tech tabular-nums' : 'font-num';

  const OrbitalDecor = (
    <svg
      aria-hidden="true"
      viewBox="0 0 360 360"
      className="pointer-events-none absolute inset-0 w-full h-full opacity-90"
    >
      <defs>
        <linearGradient id={`cover-ring-${theme}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={tokens.accent} stopOpacity="0.65" />
          <stop offset="50%" stopColor={tokens.accentSecondary} stopOpacity="0.22" />
          <stop offset="100%" stopColor={tokens.accentTertiary} stopOpacity="0.55" />
        </linearGradient>
      </defs>
      <circle
        cx="180"
        cy="180"
        r="156"
        fill="none"
        stroke={`url(#cover-ring-${theme})`}
        strokeWidth="1.2"
        strokeDasharray="4 6"
      />
      <circle
        cx="180"
        cy="180"
        r="122"
        fill="none"
        stroke={tokens.borderStrong}
        strokeWidth="1"
      />
      <circle
        cx="180"
        cy="180"
        r="86"
        fill="none"
        stroke={`url(#cover-ring-${theme})`}
        strokeWidth="1.5"
        opacity="0.7"
      />
      {/* Orbital nodes */}
      <circle cx="180" cy="24" r="4" fill={tokens.accent} />
      <circle cx="302" cy="180" r="3.5" fill={tokens.accentSecondary} />
      <circle cx="114" cy="284" r="3" fill={tokens.accentTertiary} />
    </svg>
  );

  const breakdownOrder = new Map(
    overview.agentBreakdown.map((item, idx) => [item.agent, idx])
  );
  const orderedAgents = [...meta.detectedAgents].sort((a, b) => {
    const ra = breakdownOrder.get(a) ?? Number.MAX_SAFE_INTEGER;
    const rb = breakdownOrder.get(b) ?? Number.MAX_SAFE_INTEGER;
    return ra - rb;
  });
  const visibleAgents = orderedAgents.slice(0, 5);
  const overflowAgentCount = Math.max(0, orderedAgents.length - 5);

  const AgentBadges = (
    <div className="flex flex-wrap items-center gap-1.5">
      {visibleAgents.map((agent) => {
        const color = AGENT_COLORS[agent] ?? '#94a3b8';
        return (
          <span
            key={agent}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium"
            style={{
              background: hexToRgba(color, tokens.isDark ? 0.14 : 0.10),
              border: `1px solid ${hexToRgba(color, tokens.isDark ? 0.36 : 0.30)}`,
              color: tokens.isDark ? '#f1f5f9' : '#18181b',
            }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{ backgroundColor: color }}
            />
            {AGENT_LABELS[agent] ?? agent}
          </span>
        );
      })}
      {overflowAgentCount > 0 && (
        <span
          className="inline-flex items-center px-2 py-1 rounded-full font-mono-tech text-[11px] font-medium tabular-nums"
          style={{
            background: tokens.surface,
            border: `1px solid ${tokens.borderStrong}`,
            color: tokens.textSecondary,
          }}
        >
          +{overflowAgentCount}
        </span>
      )}
    </div>
  );

  if (isWide) {
    return (
      <CardChrome
        slideType="cover"
        aspect={aspect}
        theme={theme}
        year={meta.year}
        slideIndex={slideIndex}
        eyebrow="ANNUAL RECAP"
      >
        <div className="flex-1 grid grid-cols-12 gap-6 items-center min-h-0">
          {/* Left: Title & Badges */}
          <div className="col-span-7 flex flex-col justify-between h-full py-2">
            <div>
              <motion.div
                initial={animate ? { opacity: 0, y: 12 } : false}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45 }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium mb-3"
                style={{
                  background: tokens.accentSoft,
                  color: tokens.accentText,
                  border: `1px solid ${hexToRgba(tokens.accent, 0.3)}`,
                }}
              >
                <Sparkles className="w-3 h-3" />
                <span>年度 AI 编程记忆</span>
              </motion.div>

              <motion.h1
                initial={animate ? { opacity: 0, y: 18 } : false}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.08 }}
                className={`${headingClass} text-[48px] font-extrabold leading-[0.95]`}
                style={{ color: tokens.textPrimary }}
              >
                <span style={{ color: tokens.accent }}>{meta.year}</span>
                <br />
                VIBE WRAPPED
              </motion.h1>

              <motion.p
                initial={animate ? { opacity: 0 } : false}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.5, delay: 0.16 }}
                className="mt-3 text-[13px] leading-relaxed max-w-[360px]"
                style={{ color: tokens.textSecondary }}
              >
                把这一年里你和 AI 并肩敲下的代码、提问与深夜灵感，装进一份只属于你的年度胶片。
              </motion.p>
            </div>

            <motion.div
              initial={animate ? { opacity: 0, y: 10 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.24 }}
              className="space-y-2.5"
            >
              {AgentBadges}
              <div
                className="font-mono-tech text-[11px] tracking-[0.12em]"
                style={{ color: tokens.textMuted }}
              >
                {formatDateRange(meta.dateRangeStart, meta.dateRangeEnd)} · {meta.timezone}
              </div>
            </motion.div>
          </div>

          {/* Right: Orbital Hero Counter */}
          <motion.div
            initial={animate ? { opacity: 0, scale: 0.92 } : false}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.65, delay: 0.15, type: 'spring', bounce: 0.2 }}
            className="col-span-5 relative flex items-center justify-center h-[290px]"
          >
            {OrbitalDecor}
            <div
              className="relative z-10 text-center px-6 py-5 rounded-2xl backdrop-blur-sm"
              style={{
                background: tokens.surfaceStrong,
                border: `1px solid ${tokens.borderStrong}`,
              }}
            >
              <div
                className="text-[11px] font-medium tracking-[0.12em] uppercase mb-1"
                style={{ color: tokens.textMuted }}
              >
                年度总互动
              </div>
              <div
                className={`${headingClass} text-[52px] font-extrabold leading-none`}
                style={{ color: tokens.accent }}
              >
                <CountUp value={overview.totalUserMessages} mode={mode} />
              </div>
              <div className="mt-1.5 text-[12px]" style={{ color: tokens.textSecondary }}>
                次与 AI 并肩对话
              </div>
              <div
                className="mt-3 pt-2.5 flex items-center justify-center gap-3 font-mono-tech text-[11px]"
                style={{
                  borderTop: `1px solid ${tokens.border}`,
                  color: tokens.textMuted,
                }}
              >
                <span>{formatNumber(overview.activeDays)} 天活跃</span>
                <span>·</span>
                <span>{formatNumber(overview.totalSessions)} 次会话</span>
              </div>
            </div>
          </motion.div>
        </div>
      </CardChrome>
    );
  }

  return (
    <CardChrome
      slideType="cover"
      aspect={aspect}
      theme={theme}
      year={meta.year}
      slideIndex={slideIndex}
      eyebrow="ANNUAL RECAP"
    >
      <div className="relative flex-1 flex flex-col justify-between min-h-0">
        {/* Background geometric motif */}
        <div
          className={`pointer-events-none absolute ${
            isSquare ? 'right-[-40px] top-[72px] w-[280px] h-[280px]' : 'left-1/2 -translate-x-1/2 top-[156px] w-[340px] h-[340px]'
          } ${animate ? 'animate-subtle-float' : ''}`}
        >
          {OrbitalDecor}
        </div>

        {/* Top Display Title */}
        <div className="relative z-10 pt-2">
          <motion.div
            initial={animate ? { opacity: 0, y: 12 } : false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium mb-4"
            style={{
              background: tokens.accentSoft,
              color: tokens.accentText,
              border: `1px solid ${hexToRgba(tokens.accent, 0.32)}`,
            }}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>年度 AI 编程记忆</span>
          </motion.div>

          <motion.h1
            initial={animate ? { opacity: 0, y: 18 } : false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.08 }}
            className={`${headingClass} font-extrabold leading-[0.92] ${
              isSquare ? 'text-[56px]' : 'text-[62px]'
            }`}
            style={{ color: tokens.textPrimary }}
          >
            <span style={{ color: tokens.accent }}>{meta.year}</span>
            <br />
            VIBE
            <br />
            WRAPPED
          </motion.h1>

          {!isSquare && (
            <motion.p
              initial={animate ? { opacity: 0 } : false}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.5, delay: 0.16 }}
              className="mt-4 text-[14px] leading-relaxed max-w-[330px]"
              style={{ color: tokens.textSecondary }}
            >
              每一次提问、重构与深夜灵光，都在这里汇聚成你的年度编程轨迹。
            </motion.p>
          )}
        </div>

        {/* Hero Metric Centerpiece */}
        <motion.div
          initial={animate ? { opacity: 0, scale: 0.94, y: 14 } : false}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2, type: 'spring', bounce: 0.18 }}
          className="relative z-10 rounded-2xl p-5 backdrop-blur-md"
          style={{
            background: tokens.surfaceStrong,
            border: `1px solid ${tokens.borderStrong}`,
          }}
        >
          <div className="flex items-baseline justify-between gap-2">
            <span
              className="text-[11px] font-mono-tech uppercase tracking-[0.14em]"
              style={{ color: tokens.textMuted }}
            >
              TOTAL INTERACTIONS
            </span>
            <span
              className="text-[11px] font-mono-tech tabular-nums"
              style={{ color: tokens.accentText }}
            >
              {formatNumber(overview.activeDays)} 天活跃
            </span>
          </div>

          <div className="mt-2 flex items-baseline gap-2.5 flex-nowrap">
            <span
              className={`${numClass} font-bold leading-none ${
                isSquare ? 'text-[52px]' : 'text-[58px]'
              }`}
              style={{ color: tokens.accent }}
            >
              <CountUp value={overview.totalUserMessages} mode={mode} />
            </span>
            <span
              className="text-[14px] font-medium whitespace-nowrap shrink-0"
              style={{ color: tokens.textSecondary }}
            >
              次对话
            </span>
          </div>

          <div
            className="mt-3 pt-2.5 flex items-center justify-between text-[12px]"
            style={{
              borderTop: `1px solid ${tokens.border}`,
              color: tokens.textSecondary,
            }}
          >
            <span>共开启 {formatNumber(overview.totalSessions)} 段协作会话</span>
            <span className="font-mono-tech text-[11px]" style={{ color: tokens.textMuted }}>
              {overview.estimatedActiveHours.toFixed(0)}h+
            </span>
          </div>
        </motion.div>

        {/* Bottom Agents & Date Range */}
        <motion.div
          initial={animate ? { opacity: 0, y: 10 } : false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.3 }}
          className="relative z-10 space-y-2.5 pt-2"
        >
          <div className="flex items-center justify-between">
            <span
              className="text-[10px] font-mono-tech uppercase tracking-[0.14em]"
              style={{ color: tokens.textMuted }}
            >
              DETECTED AGENTS · {meta.detectedAgents.length}
            </span>
            <span
              className="text-[11px] font-mono-tech tabular-nums"
              style={{ color: tokens.textMuted }}
            >
              {formatDateRange(meta.dateRangeStart, meta.dateRangeEnd)}
            </span>
          </div>
          {AgentBadges}
        </motion.div>
      </div>
    </CardChrome>
  );
}
