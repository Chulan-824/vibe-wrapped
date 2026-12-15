import { useState } from 'react';
import { motion } from 'motion/react';
import { Compass, Filter, Sparkles, ArrowRight } from 'lucide-react';
import type { WrappedCardProps } from '../../lib/types';
import { CARD_THEMES } from '../../lib/themes';
import { formatNumber, formatSlideIndex, hexToRgba } from '../../lib/format';
import { CardChrome } from '../CardChrome';

function formatPeakMonths(months: string[]): string {
  if (!months || months.length === 0) return '全年分布';
  const labels = months.slice(0, 2).map((ym) => {
    const parts = ym.split('-');
    return parts.length >= 2 ? `${Number(parts[1])}月` : ym;
  });
  return labels.join(' / ');
}

export function ThemesCard({ data, mode, aspect, theme }: WrappedCardProps) {
  const tokens = CARD_THEMES[theme];
  const { meta, narrative } = data;
  const isWide = aspect === '16:9';
  const isSquare = aspect === '1:1';
  const animate = mode === 'story';

  const headingClass = tokens.useMonoHeadings ? 'font-mono-tech' : 'font-display';
  const numClass = tokens.useMonoHeadings ? 'font-mono-tech tabular-nums' : 'font-num';
  const slideIndex = formatSlideIndex(data, 'themes', 7);

  const themes = narrative?.themes.slice(0, 5) ?? [];
  const quarterlyShift = narrative?.quarterlyShift;
  const filterSummary = narrative?.filterSummary;

  const [activeThemeId, setActiveThemeId] = useState<string | null>(null);
  const focusedTheme =
    mode !== 'export' && activeThemeId
      ? themes.find((t) => t.id === activeThemeId) ?? null
      : null;

  if (!narrative || themes.length === 0) {
    return (
      <CardChrome
        slideType="themes"
        aspect={aspect}
        theme={theme}
        year={meta.year}
        slideIndex={slideIndex}
        eyebrow="THEMATIC COMPASS"
      >
        <div className="flex-1 flex flex-col items-center justify-center text-center px-6 gap-3">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center"
            style={{
              background: tokens.accentSoft,
              border: `1px solid ${hexToRgba(tokens.accent, 0.35)}`,
              color: tokens.accent,
            }}
          >
            <Compass className="w-6 h-6" />
          </div>
          <h2
            className={`${headingClass} text-[24px] font-extrabold`}
            style={{ color: tokens.textPrimary }}
          >
            年度探索方向
          </h2>
          <p className="text-[12.5px] leading-relaxed max-w-[300px]" style={{ color: tokens.textSecondary }}>
            暂未检测到深度语义主题数据。运行本地扫描或开启叙事分析后，这里将呈现你的年度探索版图与季度重心迁徙。
          </p>
        </div>
      </CardChrome>
    );
  }

  const maxShare = Math.max(1, ...themes.map((t) => t.sharePct));
  const quarters = quarterlyShift?.quarters.slice(0, 4) ?? [];
  const maxQuarterSessions = Math.max(1, ...quarters.map((q) => q.sessionCount));

  const FilterChip = filterSummary ? (
    <div
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[9.5px] font-mono-tech max-w-full"
      style={{
        background: tokens.isDark ? 'rgba(255,255,255,0.05)' : 'rgba(20,20,19,0.05)',
        border: `1px solid ${tokens.border}`,
        color: tokens.textSecondary,
      }}
    >
      <Filter className="w-2.5 h-2.5 shrink-0" style={{ color: tokens.accent }} />
      <span className="truncate">
        过滤 {formatNumber(filterSummary.filteredRoutineOrSkillTurns)} 条常规 Skill · 提炼{' '}
        {formatNumber(filterSummary.meaningfulSessions)} 场深度对话
      </span>
    </div>
  ) : null;

  const ThemeRows = (
    <div className={`flex flex-col ${isWide ? 'gap-1.5' : isSquare ? 'gap-1.5' : 'gap-1.5'} flex-1 min-h-0 justify-start`}>
      {themes.map((item, idx) => {
        const isSelected = mode !== 'export' && activeThemeId === item.id;
        const barWidth = Math.max(10, Math.round((item.sharePct / maxShare) * 100));
        const kwLimit = isWide ? 2 : isSquare ? 2 : 3;
        const keywords = item.keywords.slice(0, kwLimit);

        return (
          <motion.button
            key={item.id}
            type="button"
            data-interactive="true"
            onClick={(e) => {
              if (mode === 'export') return;
              e.stopPropagation();
              setActiveThemeId((prev) => (prev === item.id ? null : item.id));
            }}
            onMouseEnter={() => mode === 'story' && setActiveThemeId(item.id)}
            onMouseLeave={() => mode === 'story' && setActiveThemeId(null)}
            initial={animate ? { opacity: 0, x: -12 } : false}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.4, delay: 0.06 * idx }}
            className={`w-full text-left rounded-xl transition-all focus:outline-none ${
              mode === 'story' ? 'cursor-pointer' : 'cursor-default'
            } ${isWide ? 'px-3 py-1.5' : isSquare ? 'px-3 py-1.5' : 'px-3 py-1.5'}`}
            style={{
              background: isSelected ? tokens.surfaceStrong : tokens.surface,
              border: `1px solid ${
                isSelected ? hexToRgba(item.colorToken, 0.58) : tokens.border
              }`,
              boxShadow: isSelected
                ? `0 0 0 1px ${hexToRgba(item.colorToken, 0.18)}`
                : undefined,
            }}
          >
            {/* Row 1: Dot + Title + Share % */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{
                    backgroundColor: item.colorToken,
                    boxShadow: tokens.isDark ? `0 0 8px ${hexToRgba(item.colorToken, 0.55)}` : undefined,
                  }}
                />
                <span
                  className={`font-bold truncate ${
                    isWide ? 'text-[12px]' : isSquare ? 'text-[12.5px]' : 'text-[12.5px]'
                  }`}
                  style={{ color: tokens.textPrimary }}
                >
                  {item.title}
                </span>
              </div>

              <div className="flex items-baseline gap-1.5 shrink-0">
                {isWide && keywords.length > 0 && (
                  <div className="flex items-center gap-1 mr-1">
                    {keywords.map((kw) => (
                      <span
                        key={kw}
                        className="px-1.5 py-0.5 rounded font-mono-tech text-[8.5px]"
                        style={{
                          background: hexToRgba(item.colorToken, tokens.isDark ? 0.14 : 0.1),
                          color: tokens.isDark ? tokens.textSecondary : tokens.textPrimary,
                        }}
                      >
                        {kw}
                      </span>
                    ))}
                  </div>
                )}
                <span
                  className={`${numClass} font-bold leading-none ${
                    isWide ? 'text-[17px]' : isSquare ? 'text-[18px]' : 'text-[19px]'
                  }`}
                  style={{ color: tokens.isDark ? item.colorToken : tokens.textPrimary }}
                >
                  {item.sharePct.toFixed(1)}%
                </span>
              </div>
            </div>

            {/* Row 2: One-line Tagline */}
            <div className="mt-0.5 flex items-center justify-between gap-2">
              <p
                className={`truncate ${isWide ? 'text-[10px]' : 'text-[10.5px]'}`}
                style={{ color: tokens.textSecondary }}
              >
                {item.tagline}
              </p>
              {(isSquare || isWide) && (
                <span
                  className="font-mono-tech text-[9px] tabular-nums shrink-0 transition-colors"
                  style={{
                    color: isSelected ? tokens.accentText : tokens.textMuted,
                    fontWeight: isSelected ? 600 : 400,
                  }}
                >
                  {item.sessionCount} 场 · {formatPeakMonths(item.peakMonths)}
                </span>
              )}
            </div>

            {/* Row 3: Animated Proportion Bar */}
            <div
              className="mt-1 w-full h-[4px] rounded-full overflow-hidden"
              style={{
                background: tokens.isDark ? 'rgba(255,255,255,0.06)' : 'rgba(20,20,19,0.08)',
              }}
            >
              <motion.div
                initial={animate ? { scaleX: 0 } : false}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.65, delay: 0.1 + idx * 0.06, ease: 'easeOut' }}
                className="h-full rounded-full"
                style={{
                  width: `${barWidth}%`,
                  backgroundColor: item.colorToken,
                  transformOrigin: 'left center',
                }}
              />
            </div>

            {/* Row 4 (9:16 only): Keywords + Peak Month / Session Count Highlight */}
            {!isWide && !isSquare && (
              <div className="mt-1 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1 min-w-0 overflow-hidden">
                  {keywords.map((kw) => (
                    <span
                      key={kw}
                      className="px-1.5 py-[1px] rounded font-mono-tech text-[8.5px] shrink-0"
                      style={{
                        background: hexToRgba(item.colorToken, tokens.isDark ? 0.14 : 0.1),
                        border: `1px solid ${hexToRgba(item.colorToken, tokens.isDark ? 0.28 : 0.22)}`,
                        color: tokens.isDark ? tokens.textSecondary : tokens.textPrimary,
                      }}
                    >
                      #{kw}
                    </span>
                  ))}
                </div>
                <span
                  className="font-mono-tech text-[9.5px] tabular-nums shrink-0 px-1.5 py-0.5 rounded transition-colors"
                  style={{
                    background: isSelected ? tokens.accentSoft : 'transparent',
                    color: isSelected ? tokens.accentText : tokens.textMuted,
                    fontWeight: isSelected ? 600 : 400,
                  }}
                >
                  {isSelected
                    ? `高峰 ${formatPeakMonths(item.peakMonths)} · ${item.sessionCount} 场`
                    : `${item.sessionCount} 场`}
                </span>
              </div>
            )}
          </motion.button>
        );
      })}
    </div>
  );

  const QuarterlyHorizontalStrip = quarterlyShift ? (
    <div
      className="rounded-2xl px-3.5 py-2.5 shrink-0"
      style={{
        background: tokens.surfaceStrong,
        border: `1px solid ${tokens.borderStrong}`,
      }}
    >
      <div className="flex items-center justify-between gap-2 mb-1">
        <span
          className="inline-flex items-center gap-1.5 text-[11px] font-bold"
          style={{ color: tokens.textPrimary }}
        >
          <Sparkles className="w-3 h-3" style={{ color: tokens.accent }} />
          Q1 → Q4 关注重心迁徙
        </span>
        {mode === 'story' && focusedTheme && (
          <span
            className="font-mono-tech text-[9.5px] truncate"
            style={{ color: tokens.accentText }}
          >
            峰值 {formatPeakMonths(focusedTheme.peakMonths)} · {focusedTheme.sessionCount} 场
          </span>
        )}
      </div>

      <p
        className={`leading-snug line-clamp-2 ${isSquare ? 'text-[10.5px] mb-2' : 'text-[10.5px] mb-2.5'}`}
        style={{ color: tokens.textSecondary }}
      >
        {quarterlyShift.headline}
      </p>

      {/* 4 Connected Quarter Nodes */}
      <div className="relative grid grid-cols-4 gap-2">
        {/* Horizontal connecting rail */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-[10px] left-[12%] right-[12%] h-[1.5px]"
          style={{
            background: `linear-gradient(90deg, ${hexToRgba(tokens.accentSecondary, 0.45)}, ${hexToRgba(tokens.accent, 0.85)})`,
          }}
        />
        {quarters.map((q, idx) => {
          const isPeakQ = q.sessionCount === maxQuarterSessions;
          return (
            <div key={q.quarter} className="relative z-10 flex flex-col items-center text-center">
              <div
                className="px-2 py-0.5 rounded-full font-mono-tech text-[9.5px] font-bold"
                style={{
                  background: isPeakQ ? tokens.accent : tokens.exportBg,
                  color: isPeakQ
                    ? tokens.isDark
                      ? '#04120a'
                      : '#ffffff'
                    : tokens.textPrimary,
                  border: `1px solid ${isPeakQ ? tokens.accent : tokens.borderStrong}`,
                }}
              >
                {q.quarter}
              </div>
              <span
                className="mt-1.5 text-[9.5px] font-medium leading-tight line-clamp-2"
                style={{ color: idx === quarters.length - 1 ? tokens.textPrimary : tokens.textSecondary }}
              >
                {q.focus}
              </span>
              <span
                className="mt-0.5 font-mono-tech text-[8.5px] tabular-nums"
                style={{ color: isPeakQ ? tokens.accentText : tokens.textMuted }}
              >
                {q.sessionCount} 场
              </span>
            </div>
          );
        })}
      </div>
    </div>
  ) : null;

  if (isWide) {
    return (
      <CardChrome
        slideType="themes"
        aspect={aspect}
        theme={theme}
        year={meta.year}
        slideIndex={slideIndex}
        eyebrow="THEMATIC COMPASS"
      >
        <div className="flex-1 flex flex-col gap-2.5 min-h-0">
          {/* Top Header */}
          <div className="flex items-center justify-between gap-3 shrink-0">
            <h2
              className={`${headingClass} text-[23px] font-extrabold leading-tight shrink-0`}
              style={{ color: tokens.textPrimary }}
            >
              年度探索方向
            </h2>
            {FilterChip}
          </div>

          {/* 2-Column Content */}
          <div className="flex-1 grid grid-cols-12 gap-4 min-h-0">
            {/* Left: Top 5 Themes */}
            <div className="col-span-7 flex flex-col min-h-0">{ThemeRows}</div>

            {/* Right: Vertical Q1 -> Q4 Migration Panel */}
            <div
              className="col-span-5 rounded-2xl px-3.5 py-3 flex flex-col justify-between min-h-0"
              style={{
                background: tokens.surfaceStrong,
                border: `1px solid ${tokens.borderStrong}`,
              }}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span
                    className="inline-flex items-center gap-1.5 text-[11.5px] font-bold"
                    style={{ color: tokens.textPrimary }}
                  >
                    <Sparkles className="w-3.5 h-3.5" style={{ color: tokens.accent }} />
                    Q1 → Q4 关注重心迁徙
                  </span>
                  <ArrowRight className="w-3 h-3" style={{ color: tokens.textMuted }} />
                </div>
                {quarterlyShift && (
                  <p className="text-[10.5px] leading-snug line-clamp-2" style={{ color: tokens.textSecondary }}>
                    {quarterlyShift.headline}
                  </p>
                )}
              </div>

              {/* Vertical Quarter Nodes */}
              <div className="relative pl-4 space-y-2 my-1">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute left-[5px] top-2 bottom-2 w-[1.5px]"
                  style={{
                    background: `linear-gradient(180deg, ${hexToRgba(tokens.accentSecondary, 0.4)}, ${hexToRgba(tokens.accent, 0.85)})`,
                  }}
                />
                {quarters.map((q) => {
                  const isPeakQ = q.sessionCount === maxQuarterSessions;
                  return (
                    <div key={q.quarter} className="relative flex items-center justify-between gap-2">
                      <span
                        className="absolute -left-[15px] w-2.5 h-2.5 rounded-full"
                        style={{
                          backgroundColor: isPeakQ ? tokens.accent : tokens.exportBg,
                          border: `2px solid ${isPeakQ ? tokens.accent : tokens.accentSecondary}`,
                        }}
                      />
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="font-mono-tech text-[10px] font-bold shrink-0 w-6"
                          style={{ color: isPeakQ ? tokens.accentText : tokens.textPrimary }}
                        >
                          {q.quarter}
                        </span>
                        <span
                          className="text-[11px] font-medium truncate"
                          style={{ color: tokens.textSecondary }}
                        >
                          {q.focus}
                        </span>
                      </div>
                      <span
                        className="font-mono-tech text-[10px] tabular-nums shrink-0"
                        style={{ color: isPeakQ ? tokens.accentText : tokens.textMuted }}
                      >
                        {q.sessionCount} 场
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Active Theme Detail Footer */}
              <div
                className="pt-2 text-[9.5px] font-mono-tech flex items-center justify-between gap-2"
                style={{
                  borderTop: `1px solid ${tokens.border}`,
                  color: tokens.textMuted,
                }}
              >
                {focusedTheme ? (
                  <>
                    <span className="truncate font-semibold" style={{ color: tokens.textPrimary }}>
                      {focusedTheme.title}
                    </span>
                    <span className="shrink-0" style={{ color: tokens.accentText }}>
                      高峰 {formatPeakMonths(focusedTheme.peakMonths)} · {focusedTheme.sessionCount} 场
                    </span>
                  </>
                ) : (
                  <>
                    <span>{mode === 'story' ? '悬停左侧主题查看高峰月份' : 'TOP 5 THEMATIC CLUSTERS'}</span>
                    <span style={{ color: tokens.accentText }}>{themes.length} 大核心方向</span>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </CardChrome>
    );
  }

  return (
    <CardChrome
      slideType="themes"
      aspect={aspect}
      theme={theme}
      year={meta.year}
      slideIndex={slideIndex}
      eyebrow="THEMATIC COMPASS"
    >
      <div className="flex-1 flex flex-col gap-2.5 min-h-0">
        {/* Header */}
        <div className={isSquare ? 'flex items-center justify-between gap-2' : 'space-y-1.5'}>
          <h2
            className={`${headingClass} font-extrabold leading-tight shrink-0 ${
              isSquare ? 'text-[23px]' : 'text-[26px]'
            }`}
            style={{ color: tokens.textPrimary }}
          >
            年度探索方向
          </h2>
          {FilterChip}
        </div>

        {/* Top 5 Thematic Clusters */}
        {ThemeRows}

        {/* Bottom Q1 -> Q4 Timeline Strip */}
        {QuarterlyHorizontalStrip}
      </div>
    </CardChrome>
  );
}
