import { useMemo, useState } from 'react';
import { Flame, TrendingUp } from 'lucide-react';
import { AGENT_COLORS, AGENT_LABELS, type AgentSource } from '@vibe-wrapped/shared';
import type { WrappedCardProps } from '../../lib/types';
import { CARD_THEMES } from '../../lib/themes';
import {
  formatMonthZh,
  formatNumber,
  formatShortDate,
  formatSlideIndex,
  hexToRgba,
} from '../../lib/format';
import { CardChrome } from '../CardChrome';

interface HeatmapCell {
  date: string;
  count: number;
  sessions: number;
  level: 0 | 1 | 2 | 3 | 4;
  dominantAgent?: AgentSource;
  col: number;
  row: number;
}

const LEVEL_AGENT_ALPHA: Record<0 | 1 | 2 | 3 | 4, number> = {
  0: 0,
  1: 0.36,
  2: 0.58,
  3: 0.80,
  4: 1.0,
};

export function HeatmapCard({ data, mode, aspect, theme }: WrappedCardProps) {
  const tokens = CARD_THEMES[theme];
  const { meta, activityDistribution, overview } = data;
  const { dailyHeatmap, busiestDay, busiestMonth, monthlyTrend } = activityDistribution;
  const isWide = aspect === '16:9';
  const isSquare = aspect === '1:1';
  const animate = mode === 'story';
  const slideIndex = formatSlideIndex(data, 'heatmap', 3);

  const [colorMode, setColorMode] = useState<'classic' | 'agent'>('classic');
  const [activeDay, setActiveDay] = useState<HeatmapCell | null>(null);

  const { cells, totalWeeks, monthMarkers } = useMemo(() => {
    const built: HeatmapCell[] = [];
    const months: { month: number; col: number }[] = [];
    if (dailyHeatmap.length === 0) {
      return { cells: built, totalWeeks: 53, monthMarkers: months };
    }

    const firstDate = new Date(`${dailyHeatmap[0].date}T00:00:00Z`);
    const firstDow = firstDate.getUTCDay(); // 0=Sun..6=Sat
    const seenMonths = new Set<number>();

    dailyHeatmap.forEach((entry, idx) => {
      const d = new Date(`${entry.date}T00:00:00Z`);
      const offsetDays = firstDow + idx;
      const col = Math.floor(offsetDays / 7);
      const row = offsetDays % 7;
      const m = d.getUTCMonth() + 1;

      if (!seenMonths.has(m)) {
        const lastCol = months.length > 0 ? months[months.length - 1].col : -10;
        if (col - lastCol >= 3 || months.length === 0) {
          months.push({ month: m, col });
        }
        seenMonths.add(m);
      }

      built.push({
        date: entry.date,
        count: entry.count,
        sessions: entry.sessions,
        level: entry.level,
        dominantAgent: entry.dominantAgent,
        col,
        row,
      });
    });

    const maxCol = built.reduce((acc, c) => Math.max(acc, c.col), 0);
    return { cells: built, totalWeeks: Math.max(53, maxCol + 1), monthMarkers: months };
  }, [dailyHeatmap]);

  const cellSize = 6.2;
  const cellGap = 1.5;
  const step = cellSize + cellGap;
  const labelLeft = 14;
  const labelTop = 14;
  const svgWidth = labelLeft + totalWeeks * step + 2;
  const svgHeight = labelTop + 7 * step + 2;

  const getCellFill = (cell: HeatmapCell): string => {
    if (cell.level === 0 || cell.count === 0) {
      return tokens.heatmapLevels[0];
    }
    if (colorMode === 'agent') {
      const agent = cell.dominantAgent ?? 'other';
      return hexToRgba(AGENT_COLORS[agent], LEVEL_AGENT_ALPHA[cell.level]);
    }
    return tokens.heatmapLevels[cell.level];
  };

  const maxMonthly = Math.max(1, ...monthlyTrend.map((m) => m.messages));
  const headingClass = tokens.useMonoHeadings ? 'font-mono-tech' : 'font-display';

  const ModeToggle = (
    <div
      data-interactive="true"
      className="inline-flex items-center p-0.5 rounded-full text-[10px] font-medium shrink-0"
      style={{
        background: tokens.surfaceStrong,
        border: `1px solid ${tokens.border}`,
      }}
    >
      <button
        type="button"
        data-interactive="true"
        onClick={() => setColorMode('classic')}
        className="px-2.5 py-1 rounded-full transition-all cursor-pointer"
        style={{
          background: colorMode === 'classic' ? tokens.accent : 'transparent',
          color: colorMode === 'classic' ? '#04120a' : tokens.textSecondary,
        }}
      >
        经典色阶
      </button>
      <button
        type="button"
        data-interactive="true"
        onClick={() => setColorMode('agent')}
        className="px-2.5 py-1 rounded-full transition-all cursor-pointer"
        style={{
          background: colorMode === 'agent' ? tokens.accent : 'transparent',
          color: colorMode === 'agent' ? '#04120a' : tokens.textSecondary,
        }}
      >
        按主力 Agent
      </button>
    </div>
  );

  const HeatmapSvgBlock = (
    <div
      className="rounded-2xl px-3.5 py-3 flex flex-col gap-2"
      style={{
        background: tokens.surface,
        border: `1px solid ${tokens.border}`,
      }}
    >
      <svg
        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        className="w-full h-auto block overflow-visible"
        role="img"
        aria-label={`${meta.year} 年 365 天 AI 编程热力图`}
      >
        {/* Month headers */}
        {monthMarkers.map((mk) => (
          <text
            key={mk.month}
            x={labelLeft + mk.col * step}
            y={9}
            fill={tokens.textMuted}
            fontSize="7.2"
            fontFamily="var(--font-mono)"
          >
            {mk.month}月
          </text>
        ))}

        {/* Weekday labels */}
        {[
          { row: 1, text: '一' },
          { row: 3, text: '三' },
          { row: 5, text: '五' },
        ].map((d) => (
          <text
            key={d.row}
            x={0}
            y={labelTop + d.row * step + 5.2}
            fill={tokens.textMuted}
            fontSize="6.6"
            fontFamily="var(--font-sans)"
          >
            {d.text}
          </text>
        ))}

        {/* 53x7 Cells */}
        {cells.map((cell) => {
          const isSelected = mode !== 'export' && activeDay?.date === cell.date;
          const x = labelLeft + cell.col * step;
          const y = labelTop + cell.row * step;
          return (
            <rect
              key={cell.date}
              data-interactive="true"
              x={x}
              y={y}
              width={cellSize}
              height={cellSize}
              rx={1.5}
              fill={getCellFill(cell)}
              stroke={isSelected ? tokens.textPrimary : 'none'}
              strokeWidth={isSelected ? 1.1 : 0}
              className={`${animate ? 'animate-heatmap-cell' : ''} ${
                mode !== 'export' ? 'cursor-pointer' : ''
              }`}
              style={
                animate
                  ? { animationDelay: `${Math.min(580, cell.col * 10 + cell.row * 8)}ms` }
                  : undefined
              }
              onMouseEnter={() => mode !== 'export' && setActiveDay(cell)}
              onMouseLeave={() => mode !== 'export' && setActiveDay(null)}
              onClick={(e) => {
                if (mode === 'export') return;
                e.stopPropagation();
                setActiveDay((prev) => (prev?.date === cell.date ? null : cell));
              }}
            />
          );
        })}
      </svg>

      {/* Bottom Legend or Active Day Tooltip Strip */}
      <div
        className="flex items-center justify-between gap-2 pt-1.5 min-h-[22px] text-[10px]"
        style={{ borderTop: `1px solid ${tokens.border}` }}
      >
        {mode !== 'export' && activeDay ? (
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono-tech font-semibold" style={{ color: tokens.textPrimary }}>
              {activeDay.date}
            </span>
            <span className="tabular-nums" style={{ color: tokens.accentText }}>
              {activeDay.count} 条对话
            </span>
            <span className="tabular-nums" style={{ color: tokens.textMuted }}>
              {activeDay.sessions} 次会话
            </span>
            {activeDay.dominantAgent && (
              <span
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-medium"
                style={{
                  background: hexToRgba(AGENT_COLORS[activeDay.dominantAgent], 0.16),
                  color: tokens.isDark ? '#f1f5f9' : '#18181b',
                }}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: AGENT_COLORS[activeDay.dominantAgent] }}
                />
                {AGENT_LABELS[activeDay.dominantAgent]}
              </span>
            )}
          </div>
        ) : colorMode === 'classic' ? (
          <>
            <span style={{ color: tokens.textMuted }}>
              {mode === 'story' ? '悬停或点击方格查看单日详情' : `${overview.activeDays} 个活跃编码日`}
            </span>
            <div className="flex items-center gap-1">
              <span style={{ color: tokens.textMuted }}>少</span>
              {tokens.heatmapLevels.map((lv, i) => (
                <span
                  key={i}
                  className="w-2.5 h-2.5 rounded-[2px]"
                  style={{ backgroundColor: lv }}
                />
              ))}
              <span style={{ color: tokens.textMuted }}>多</span>
            </div>
          </>
        ) : (
          <div className="flex items-center justify-between w-full gap-2">
            <span style={{ color: tokens.textMuted }}>按当日主力 Agent 着色</span>
            <div className="flex items-center gap-2 flex-wrap">
              {meta.detectedAgents.slice(0, 4).map((ag) => (
                <span key={ag} className="inline-flex items-center gap-1" style={{ color: tokens.textSecondary }}>
                  <span
                    className="w-2 h-2 rounded-[2px]"
                    style={{ backgroundColor: AGENT_COLORS[ag] }}
                  />
                  {AGENT_LABELS[ag]}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  const CalloutCards = (
    <div className="grid grid-cols-2 gap-2.5">
      {/* Busiest Day */}
      <div
        className="rounded-xl px-3.5 py-3 flex flex-col justify-between"
        style={{
          background: tokens.surfaceStrong,
          border: `1px solid ${tokens.borderStrong}`,
        }}
      >
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium" style={{ color: tokens.textMuted }}>
            年度最肝一天
          </span>
          <Flame className="w-3.5 h-3.5 text-orange-400" />
        </div>
        <div className="mt-1.5 flex items-baseline gap-1.5">
          <span
            className={`${tokens.useMonoHeadings ? 'font-mono-tech tabular-nums' : 'font-num'} text-[30px] font-bold leading-none`}
            style={{ color: tokens.accent }}
          >
            {formatNumber(busiestDay.count)}
          </span>
          <span className="text-[11px]" style={{ color: tokens.textSecondary }}>
            条对话
          </span>
        </div>
        <div className="mt-1.5 flex items-center justify-between gap-1 text-[10px] font-mono-tech">
          <span style={{ color: tokens.textSecondary }}>{formatShortDate(busiestDay.date)}</span>
          <span style={{ color: tokens.textMuted }}>
            {busiestDay.sessions} 会话
            {busiestDay.dominantAgent ? ` · ${AGENT_LABELS[busiestDay.dominantAgent]}` : ''}
          </span>
        </div>
      </div>

      {/* Busiest Month */}
      <div
        className="rounded-xl px-3.5 py-3 flex flex-col justify-between"
        style={{
          background: tokens.surfaceStrong,
          border: `1px solid ${tokens.borderStrong}`,
        }}
      >
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium" style={{ color: tokens.textMuted }}>
            最高产月份
          </span>
          <TrendingUp className="w-3.5 h-3.5" style={{ color: tokens.accentSecondary }} />
        </div>
        <div className="mt-1.5 flex items-baseline gap-1.5">
          <span
            className={`${tokens.useMonoHeadings ? 'font-mono-tech tabular-nums' : 'font-num'} text-[30px] font-bold leading-none`}
            style={{ color: tokens.textPrimary }}
          >
            {formatMonthZh(busiestMonth.month)}
          </span>
          <span className="text-[11px] font-mono-tech tabular-nums" style={{ color: tokens.accentSecondary }}>
            {formatNumber(busiestMonth.messages)} 条
          </span>
        </div>
        <div className="mt-1.5 text-[10px] font-mono-tech" style={{ color: tokens.textMuted }}>
          共 {formatNumber(busiestMonth.sessions)} 次深度协作会话
        </div>
      </div>
    </div>
  );

  const MonthlyTrendStrip = (
    <div
      className="rounded-xl px-3.5 py-3 flex-1 flex flex-col justify-between min-h-0"
      style={{
        background: tokens.surface,
        border: `1px solid ${tokens.border}`,
      }}
    >
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-semibold" style={{ color: tokens.textPrimary }}>
          月度节奏曲线
        </span>
        <span className="font-mono-tech text-[10px]" style={{ color: tokens.textMuted }}>
          1月 — 12月
        </span>
      </div>
      <div className="flex items-end gap-1.5 flex-1 pt-3 pb-1 min-h-[54px]">
        {monthlyTrend.map((m) => {
          const pct = Math.max(8, Math.round((m.messages / maxMonthly) * 100));
          const isPeak = m.month === busiestMonth.month;
          return (
            <div key={m.month} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
              <div className="w-full flex-1 flex items-end">
                <div
                  className="w-full rounded-t-[4px] transition-all"
                  style={{
                    height: `${pct}%`,
                    background: isPeak ? tokens.accent : tokens.accentSecondary,
                    opacity: isPeak ? 1 : 0.42,
                  }}
                />
              </div>
              <span
                className="font-mono-tech text-[8.5px]"
                style={{ color: isPeak ? tokens.accentText : tokens.textMuted }}
              >
                {Number(m.month.split('-')[1])}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <CardChrome
      slideType="heatmap"
      aspect={aspect}
      theme={theme}
      year={meta.year}
      slideIndex={slideIndex}
      eyebrow="365-DAY HEATMAP"
    >
      <div className="flex-1 flex flex-col gap-3 min-h-0">
        {/* Header row */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              className={`${headingClass} font-bold leading-tight whitespace-nowrap ${
                isWide ? 'text-[22px]' : 'text-[22px]'
              }`}
              style={{ color: tokens.textPrimary }}
            >
              365 天编程热力图
            </h2>
            <p className="text-[12px] mt-0.5" style={{ color: tokens.textSecondary }}>
              点亮全年 <strong style={{ color: tokens.accent }}>{overview.activeDays}</strong> 天，最长连击{' '}
              <strong style={{ color: tokens.textPrimary }}>{overview.longestStreakDays}</strong> 天
            </p>
          </div>
          {ModeToggle}
        </div>

        {/* Full 53x7 Heatmap */}
        {HeatmapSvgBlock}

        {/* Callouts & Monthly Sparkbars */}
        {isWide ? (
          <div className="grid grid-cols-12 gap-2.5 flex-1 min-h-0">
            <div className="col-span-7 flex flex-col justify-center">{CalloutCards}</div>
            <div className="col-span-5 flex flex-col min-h-0">{MonthlyTrendStrip}</div>
          </div>
        ) : isSquare ? (
          <div className="flex flex-col gap-2.5 flex-1 min-h-0">
            {CalloutCards}
            {MonthlyTrendStrip}
          </div>
        ) : (
          <div className="flex flex-col gap-3 flex-1 min-h-0">
            {CalloutCards}
            {MonthlyTrendStrip}
          </div>
        )}
      </div>
    </CardChrome>
  );
}
