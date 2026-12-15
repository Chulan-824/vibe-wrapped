import { useState } from 'react';
import { motion } from 'motion/react';
import { Moon, Sun, Sunrise, Zap, VolumeX } from 'lucide-react';
import type { WrappedCardProps } from '../../lib/types';
import { CARD_THEMES } from '../../lib/themes';
import { formatHourRange, formatNumber, formatSlideIndex, hexToRgba } from '../../lib/format';
import { CardChrome } from '../CardChrome';

const CHRONOTYPE_ICON = {
  early_bird: Sunrise,
  daylight_builder: Sun,
  night_owl: Moon,
  always_on: Zap,
} as const;

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number
) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const sweep = endAngle - startAngle;
  const largeArcFlag = sweep <= 180 ? '0' : '1';
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x} ${end.y}`;
}

export function CircadianCard({ data, mode, aspect, theme }: WrappedCardProps) {
  const tokens = CARD_THEMES[theme];
  const { meta, activityDistribution } = data;
  const { hourlyCircadian, quietWindow, chronotype, weekdayVsWeekend } = activityDistribution;
  const isWide = aspect === '16:9';
  const isSquare = aspect === '1:1';
  const animate = mode === 'story';
  const slideIndex = formatSlideIndex(data, 'circadian', 4);

  const [hoveredHour, setHoveredHour] = useState<number | null>(null);

  const hourlyMap = new Map(hourlyCircadian.map((h) => [h.hour, h]));
  const hours = Array.from({ length: 24 }, (_, hour) => {
    return (
      hourlyMap.get(hour) ?? {
        hour,
        messages: 0,
        sessionStarts: 0,
        sharePct: 0,
      }
    );
  });

  const maxMessages = Math.max(1, ...hours.map((h) => h.messages));
  const focusedHour =
    mode !== 'export' && hoveredHour !== null
      ? hours[hoveredHour]
      : hours[chronotype.peakHour] ?? hours[0];

  const cx = 140;
  const cy = 140;
  const innerR = 46;
  const maxPetalLen = 62;

  const getHourColor = (hour: number, isPeak: boolean) => {
    if (isPeak) return tokens.accent;
    if (hour >= 22 || hour < 5) return tokens.accentTertiary;
    if (hour >= 5 && hour < 12) return tokens.accentSecondary;
    if (hour >= 12 && hour < 18) return tokens.accent;
    return theme === 'terminal' ? '#facc15' : '#f59e0b';
  };

  // Quiet window arc angles (00h = -90 deg, each hour = 15 deg)
  const quietStartDeg = quietWindow.startHour * 15 - 90;
  const quietSpanHours =
    quietWindow.endHour > quietWindow.startHour
      ? quietWindow.endHour - quietWindow.startHour
      : 24 - quietWindow.startHour + quietWindow.endHour;
  const quietEndDeg = quietStartDeg + quietSpanHours * 15;

  const ChronoIcon = CHRONOTYPE_ICON[chronotype.id];
  const headingClass = tokens.useMonoHeadings ? 'font-mono-tech' : 'font-display';

  const maxAvg = Math.max(
    1,
    weekdayVsWeekend.weekdayAvgMessages,
    weekdayVsWeekend.weekendAvgMessages
  );
  const weekdayPct = Math.round((weekdayVsWeekend.weekdayAvgMessages / maxAvg) * 100);
  const weekendPct = Math.round((weekdayVsWeekend.weekendAvgMessages / maxAvg) * 100);

  const RadialClock = (
    <div className="relative flex items-center justify-center">
      <svg
        viewBox="0 0 280 280"
        className={isWide ? 'w-[272px] h-[272px]' : isSquare ? 'w-[258px] h-[258px]' : 'w-[286px] h-[286px]'}
        role="img"
        aria-label="24 小时 AI 编程生物钟极坐标图"
      >
        <defs>
          <radialGradient id={`peak-glow-${theme}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={tokens.accent} stopOpacity="0.32" />
            <stop offset="100%" stopColor={tokens.accent} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Subtle center ambient halo */}
        <circle cx={cx} cy={cy} r="118" fill={`url(#peak-glow-${theme})`} opacity="0.35" />

        {/* Concentric guide rings */}
        {[innerR, innerR + 28, innerR + 58].map((r, i) => (
          <circle
            key={r}
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke={tokens.gridLine}
            strokeWidth={i === 0 ? 1.2 : 0.9}
            strokeDasharray={i === 1 ? '3 4' : undefined}
          />
        ))}

        {/* Quiet 3h window arc indicator */}
        <path
          d={describeArc(cx, cy, innerR + maxPetalLen + 11, quietStartDeg, quietEndDeg)}
          fill="none"
          stroke={tokens.textMuted}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray="3 4"
          opacity="0.7"
        />

        {/* 24 radial petals */}
        {hours.map((entry) => {
          const angle = entry.hour * 15 - 90;
          const isPeak = entry.hour === chronotype.peakHour;
          const isHovered = mode !== 'export' && hoveredHour === entry.hour;
          const ratio = entry.messages / maxMessages;
          const len = Math.max(5, ratio * maxPetalLen);
          const p1 = polarToCartesian(cx, cy, innerR + 3, angle);
          const p2 = polarToCartesian(cx, cy, innerR + 3 + len, angle);
          const strokeColor = getHourColor(entry.hour, isPeak);

          return (
            <g key={entry.hour}>
              {isPeak && (
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={tokens.accent}
                  strokeWidth={12}
                  strokeLinecap="round"
                  opacity={0.22}
                />
              )}
              <motion.line
                data-interactive="true"
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={strokeColor}
                strokeWidth={isHovered ? 8.5 : isPeak ? 7.5 : 5.5}
                strokeLinecap="round"
                opacity={hoveredHour !== null && !isHovered ? 0.36 : isPeak ? 1 : 0.85}
                className={mode !== 'export' ? 'cursor-pointer transition-opacity' : ''}
                initial={animate ? { x2: p1.x, y2: p1.y, opacity: 0 } : false}
                animate={{ x2: p2.x, y2: p2.y, opacity: hoveredHour !== null && !isHovered ? 0.36 : isPeak ? 1 : 0.88 }}
                transition={{ duration: 0.55, delay: entry.hour * 0.022, ease: 'easeOut' }}
                onMouseEnter={() => mode !== 'export' && setHoveredHour(entry.hour)}
                onMouseLeave={() => mode !== 'export' && setHoveredHour(null)}
                onClick={(e) => {
                  if (mode === 'export') return;
                  e.stopPropagation();
                  setHoveredHour((prev) => (prev === entry.hour ? null : entry.hour));
                }}
              />
              {isPeak && (
                <circle
                  cx={polarToCartesian(cx, cy, innerR + 3 + len + 6, angle).x}
                  cy={polarToCartesian(cx, cy, innerR + 3 + len + 6, angle).y}
                  r="3.2"
                  fill={tokens.accent}
                />
              )}
            </g>
          );
        })}

        {/* Cardinal clock labels: 00 top, 06 right, 12 bottom, 18 left */}
        {[
          { label: '00', angle: -90 },
          { label: '06', angle: 0 },
          { label: '12', angle: 90 },
          { label: '18', angle: 180 },
        ].map((tick) => {
          const pt = polarToCartesian(cx, cy, innerR + maxPetalLen + 23, tick.angle);
          return (
            <text
              key={tick.label}
              x={pt.x}
              y={pt.y + 3.5}
              textAnchor="middle"
              fill={tokens.textSecondary}
              fontSize="10.5"
              fontWeight="600"
              fontFamily="var(--font-mono)"
            >
              {tick.label}
            </text>
          );
        })}

        {/* Center Dial Readout */}
        <circle
          cx={cx}
          cy={cy}
          r={innerR - 4}
          fill={tokens.isDark ? 'rgba(9,11,24,0.85)' : 'rgba(255,255,255,0.88)'}
          stroke={tokens.borderStrong}
          strokeWidth="1"
        />
        <text
          x={cx}
          y={cy - 11}
          textAnchor="middle"
          fill={tokens.textMuted}
          fontSize="8.5"
          fontFamily="var(--font-sans)"
        >
          {hoveredHour !== null && mode !== 'export' ? '所选时段' : '灵感峰值'}
        </text>
        <text
          x={cx}
          y={cy + 7}
          textAnchor="middle"
          fill={tokens.accent}
          fontSize="17"
          fontWeight="700"
          fontFamily="var(--font-mono)"
        >
          {String(focusedHour.hour).padStart(2, '0')}:00
        </text>
        <text
          x={cx}
          y={cy + 21}
          textAnchor="middle"
          fill={tokens.textSecondary}
          fontSize="9"
          fontFamily="var(--font-mono)"
        >
          {formatNumber(focusedHour.messages)} 条 · {focusedHour.sharePct.toFixed(1)}%
        </text>
      </svg>
    </div>
  );

  const ChronotypeCard = (
    <div
      className="rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3"
      style={{
        background: tokens.surfaceStrong,
        border: `1px solid ${tokens.borderStrong}`,
      }}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
          style={{
            background: tokens.accentSoft,
            color: tokens.accent,
          }}
        >
          <ChronoIcon className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-[14px] font-bold" style={{ color: tokens.textPrimary }}>
              {chronotype.label}
            </span>
            <span
              className="text-[9.5px] font-mono-tech px-1.5 py-0.5 rounded"
              style={{
                background: hexToRgba(tokens.accent, 0.14),
                color: tokens.accentText,
              }}
            >
              峰值 {formatHourRange(chronotype.peakHour).slice(0, 5)}
            </span>
          </div>
          <p className="text-[11px] truncate mt-0.5" style={{ color: tokens.textSecondary }}>
            {chronotype.tagline}
          </p>
        </div>
      </div>

      <div
        className="shrink-0 text-right pl-2.5"
        style={{ borderLeft: `1px solid ${tokens.border}` }}
      >
        <div
          className="inline-flex items-center gap-1 text-[9.5px]"
          style={{ color: tokens.textMuted }}
        >
          <VolumeX className="w-3 h-3" />
          <span>最安静 3h</span>
        </div>
        <div
          className="font-mono-tech text-[11px] font-semibold tabular-nums mt-0.5"
          style={{ color: tokens.textPrimary }}
        >
          {quietWindow.label}
        </div>
      </div>
    </div>
  );

  const WeekdayWeekendCard = (
    <div
      className="rounded-xl px-3.5 py-2.5 space-y-2"
      style={{
        background: tokens.surface,
        border: `1px solid ${tokens.border}`,
      }}
    >
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-semibold" style={{ color: tokens.textPrimary }}>
          工作日 vs 周末（日均提问）
        </span>
        <span className="font-mono-tech text-[10px]" style={{ color: tokens.accentText }}>
          周末比 {Math.round(weekdayVsWeekend.weekendRatio * 100)}%
        </span>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center gap-2.5 text-[11px]">
          <span className="w-11 shrink-0" style={{ color: tokens.textSecondary }}>
            工作日
          </span>
          <div
            className="flex-1 h-2.5 rounded-full overflow-hidden"
            style={{ background: tokens.isDark ? 'rgba(255,255,255,0.06)' : 'rgba(20,20,19,0.08)' }}
          >
            <div
              className="h-full rounded-full"
              style={{ width: `${weekdayPct}%`, backgroundColor: tokens.accentSecondary }}
            />
          </div>
          <span
            className="w-14 text-right font-mono-tech text-[11px] tabular-nums font-medium"
            style={{ color: tokens.textPrimary }}
          >
            {weekdayVsWeekend.weekdayAvgMessages.toFixed(1)} 条
          </span>
        </div>

        <div className="flex items-center gap-2.5 text-[11px]">
          <span className="w-11 shrink-0" style={{ color: tokens.textSecondary }}>
            周末
          </span>
          <div
            className="flex-1 h-2.5 rounded-full overflow-hidden"
            style={{ background: tokens.isDark ? 'rgba(255,255,255,0.06)' : 'rgba(20,20,19,0.08)' }}
          >
            <div
              className="h-full rounded-full"
              style={{ width: `${weekendPct}%`, backgroundColor: tokens.accentTertiary }}
            />
          </div>
          <span
            className="w-14 text-right font-mono-tech text-[11px] tabular-nums font-medium"
            style={{ color: tokens.textPrimary }}
          >
            {weekdayVsWeekend.weekendAvgMessages.toFixed(1)} 条
          </span>
        </div>
      </div>
    </div>
  );

  if (isWide) {
    return (
      <CardChrome
        slideType="circadian"
        aspect={aspect}
        theme={theme}
        year={meta.year}
        slideIndex={slideIndex}
        eyebrow="24H CIRCADIAN CLOCK"
      >
        <div className="flex-1 grid grid-cols-12 gap-5 items-center min-h-0">
          <div className="col-span-7 flex flex-col justify-between h-full py-1 gap-3">
            <div>
              <h2
                className={`${headingClass} text-[28px] font-extrabold leading-tight`}
                style={{ color: tokens.textPrimary }}
              >
                24 小时编程生物钟
              </h2>
              <p className="text-[12px] mt-1" style={{ color: tokens.textSecondary }}>
                你的创造力并非均匀分布——每根刻度线都在记录你最专注的昼夜节律。
              </p>
            </div>
            {ChronotypeCard}
            {WeekdayWeekendCard}
          </div>
          <div className="col-span-5 flex items-center justify-center">{RadialClock}</div>
        </div>
      </CardChrome>
    );
  }

  return (
    <CardChrome
      slideType="circadian"
      aspect={aspect}
      theme={theme}
      year={meta.year}
      slideIndex={slideIndex}
      eyebrow="24H CIRCADIAN CLOCK"
    >
      <div className="flex-1 flex flex-col justify-between gap-2.5 min-h-0">
        <div>
          <h2
            className={`${headingClass} font-extrabold leading-tight ${
              isSquare ? 'text-[25px]' : 'text-[27px]'
            }`}
            style={{ color: tokens.textPrimary }}
          >
            24 小时编程生物钟
          </h2>
          {!isSquare && (
            <p className="text-[12px] mt-0.5" style={{ color: tokens.textSecondary }}>
              全天 24 个时段的提问密度极坐标分布
            </p>
          )}
        </div>

        <div className="flex-1 flex items-center justify-center min-h-0">{RadialClock}</div>

        <div className="space-y-2.5 shrink-0">
          {ChronotypeCard}
          {WeekdayWeekendCard}
        </div>
      </div>
    </CardChrome>
  );
}
