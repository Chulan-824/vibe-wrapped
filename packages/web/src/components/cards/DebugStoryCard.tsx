import { useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  GitBranch,
  Zap,
  Shield,
  ShieldCheck,
  Sparkles,
  Clock,
  MessageSquare,
  Eye,
  RotateCcw,
} from 'lucide-react';
import { AGENT_COLORS, AGENT_LABELS } from '@vibe-wrapped/shared';
import type { WrappedCardProps } from '../../lib/types';
import { CARD_THEMES } from '../../lib/themes';
import {
  formatShortDate,
  formatSlideIndex,
  hexToRgba,
  resolveProjectName,
} from '../../lib/format';
import { CardChrome } from '../CardChrome';

export function DebugStoryCard({ data, mode, aspect, theme, privacyMask }: WrappedCardProps) {
  const tokens = CARD_THEMES[theme];
  const { meta, narrative } = data;
  const debugStory = narrative?.debugStory;
  const isWide = aspect === '16:9';
  const isSquare = aspect === '1:1';
  const animate = mode === 'story';

  const headingClass = tokens.useMonoHeadings
    ? 'font-mono-tech'
    : tokens.useSerifAccents
      ? 'font-serif-editorial'
      : 'font-display';
  const numClass = tokens.useMonoHeadings ? 'font-mono-tech tabular-nums' : 'font-num';
  const slideIndex = formatSlideIndex(data, 'debug_story', 8);

  // Interactive step-by-step reveal in story mode; export mode always shows all 3 acts fully
  const [revealedActs, setRevealedActs] = useState<number>(3);
  const visibleCount = mode === 'export' ? 3 : revealedActs;

  if (!debugStory || !debugStory.hasStory) {
    return (
      <CardChrome
        slideType="debug_story"
        aspect={aspect}
        theme={theme}
        year={meta.year}
        slideIndex={slideIndex}
        eyebrow="DEBUGGING CHRONICLE"
      >
        <div className="flex-1 flex flex-col items-center justify-center text-center px-6 gap-3.5">
          <motion.div
            initial={animate ? { opacity: 0, scale: 0.85 } : false}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, type: 'spring', bounce: 0.25 }}
            className="w-14 h-14 rounded-2xl flex items-center justify-center"
            style={{
              background: tokens.accentSoft,
              border: `1px solid ${hexToRgba(tokens.accent, 0.4)}`,
              color: tokens.accent,
            }}
          >
            <ShieldCheck className="w-7 h-7" />
          </motion.div>
          <div
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-mono-tech font-semibold"
            style={{
              background: tokens.accentSoft,
              color: tokens.accentText,
              border: `1px solid ${hexToRgba(tokens.accent, 0.32)}`,
            }}
          >
            <Sparkles className="w-3 h-3" />
            <span>ZERO MELTDOWN RECORD</span>
          </div>
          <h2
            className={`${headingClass} text-[32px] font-extrabold leading-tight`}
            style={{ color: tokens.textPrimary }}
          >
            一路丝滑零崩溃
          </h2>
          <p className="text-[13px] leading-relaxed max-w-[320px]" style={{ color: tokens.textSecondary }}>
            这一年的构建之旅稳如磐石，没有留下漫长拉锯的惊险排障现场——把所有心力都精准花在了创造本身。
          </p>
        </div>
      </CardChrome>
    );
  }

  const agentColor = AGENT_COLORS[debugStory.agent];
  const projectLabel = resolveProjectName(
    debugStory.projectName,
    debugStory.projectAlias,
    privacyMask
  );

  const actColor1 = theme === 'terminal' ? '#facc15' : theme === 'editorial' ? '#dc2626' : '#fb7185';
  const actColor2 = theme === 'terminal' ? '#22d3ee' : theme === 'editorial' ? '#d97706' : '#f59e0b';
  const actColor3 = tokens.accent;

  const acts = [
    {
      index: 1,
      roman: 'I',
      label: '第一幕 · 起因',
      en: 'SYMPTOM',
      text: debugStory.acts.symptom,
      color: actColor1,
      Icon: AlertTriangle,
    },
    {
      index: 2,
      roman: 'II',
      label: '第二幕 · 转折',
      en: 'PLOT TWIST',
      text: debugStory.acts.plotTwist,
      color: actColor2,
      Icon: GitBranch,
    },
    {
      index: 3,
      roman: 'III',
      label: '第三幕 · 破局',
      en: 'BREAKTHROUGH',
      text: debugStory.acts.breakthrough,
      color: actColor3,
      Icon: Zap,
    },
  ];

  const handleToggleReveal = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (visibleCount >= 3) {
      setRevealedActs(1);
    } else {
      setRevealedActs((c) => Math.min(3, c + 1));
    }
  };

  const RevealControl =
    mode === 'story' ? (
      <button
        type="button"
        data-interactive="true"
        onClick={handleToggleReveal}
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-medium transition-all cursor-pointer shrink-0"
        style={{
          background: visibleCount < 3 ? tokens.accentSoft : tokens.surfaceStrong,
          border: `1px solid ${visibleCount < 3 ? hexToRgba(tokens.accent, 0.45) : tokens.borderStrong}`,
          color: visibleCount < 3 ? tokens.accentText : tokens.textSecondary,
        }}
      >
        {visibleCount < 3 ? (
          <>
            <Eye className="w-3 h-3" />
            <span>{visibleCount === 1 ? '揭晓第二幕' : '揭晓终局'} ({visibleCount}/3)</span>
          </>
        ) : (
          <>
            <RotateCcw className="w-2.5 h-2.5" />
            <span>点击逐幕揭晓</span>
          </>
        )}
      </button>
    ) : null;

  const MetadataPills = (
    <div className="flex flex-wrap items-center gap-1.5">
      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono-tech text-[9.5px]"
        style={{
          background: tokens.surfaceStrong,
          border: `1px solid ${tokens.border}`,
          color: tokens.textSecondary,
        }}
      >
        <Clock className="w-2.5 h-2.5 shrink-0" style={{ color: tokens.textMuted }} />
        <span>
          {formatShortDate(debugStory.logicalDate)} · {debugStory.timeRange}
        </span>
      </span>

      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9.5px] font-semibold"
        style={{
          background: hexToRgba(actColor1, tokens.isDark ? 0.14 : 0.1),
          border: `1px solid ${hexToRgba(actColor1, tokens.isDark ? 0.34 : 0.26)}`,
          color: tokens.isDark ? actColor1 : tokens.textPrimary,
        }}
      >
        <MessageSquare className="w-2.5 h-2.5 shrink-0" />
        <span className={`${numClass} text-[11px] font-bold`}>{debugStory.turnCount}</span>
        <span>轮拉锯</span>
      </span>

      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9.5px] font-medium"
        style={{
          background: hexToRgba(agentColor, tokens.isDark ? 0.14 : 0.1),
          border: `1px solid ${hexToRgba(agentColor, tokens.isDark ? 0.34 : 0.28)}`,
          color: tokens.textPrimary,
        }}
      >
        <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: agentColor }} />
        <span>{AGENT_LABELS[debugStory.agent]}</span>
      </span>

      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9.5px] font-medium"
        style={{
          background: tokens.surface,
          border: `1px solid ${tokens.border}`,
          color: tokens.textSecondary,
        }}
      >
        {privacyMask && <Shield className="w-2.5 h-2.5 shrink-0" style={{ color: tokens.accent }} />}
        <span className="truncate max-w-[120px]">{projectLabel}</span>
      </span>
    </div>
  );

  const SpotlightQuote = (
    <motion.div
      initial={animate ? { opacity: 0, y: 10 } : false}
      animate={{ opacity: visibleCount >= 3 ? 1 : 0.35, y: 0 }}
      transition={{ duration: 0.45, delay: 0.45 }}
      className={`rounded-xl shrink-0 ${isWide ? 'px-3.5 py-2 flex items-center justify-between gap-3' : 'px-3.5 py-2.5 space-y-2'}`}
      style={{
        background: tokens.surfaceStrong,
        border: `1px solid ${tokens.borderStrong}`,
        borderLeft: `3px solid ${tokens.accent}`,
      }}
    >
      <div className="min-w-0">
        {!isWide && (
          <div
            className="font-mono-tech text-[9px] tracking-[0.16em] uppercase mb-0.5"
            style={{ color: tokens.accentText }}
          >
            FINALE · 复盘金句
          </div>
        )}
        <p
          className={`font-bold leading-snug ${
            isWide ? 'text-[12.5px] truncate' : isSquare ? 'text-[13px] line-clamp-2' : 'text-[13.5px] line-clamp-2'
          }`}
          style={{ color: tokens.textPrimary }}
        >
          “{debugStory.punchline}”
        </p>
      </div>

      {debugStory.keywords.length > 0 && (
        <div className={`flex items-center gap-1.5 ${isWide ? 'shrink-0' : 'flex-wrap'}`}>
          {debugStory.keywords.slice(0, isWide ? 4 : 5).map((kw) => (
            <span
              key={kw}
              className="px-2 py-0.5 rounded font-mono-tech text-[9.5px] font-medium"
              style={{
                background: tokens.accentSoft,
                color: tokens.accentText,
              }}
            >
              #{kw}
            </span>
          ))}
        </div>
      )}
    </motion.div>
  );

  if (isWide) {
    return (
      <CardChrome
        slideType="debug_story"
        aspect={aspect}
        theme={theme}
        year={meta.year}
        slideIndex={slideIndex}
        eyebrow="DEBUGGING CHRONICLE"
      >
        <div className="flex-1 flex flex-col gap-2.5 min-h-0">
          {/* Header Row */}
          <div className="flex items-start justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className="font-mono-tech text-[10px] font-semibold tracking-[0.12em] uppercase"
                  style={{ color: tokens.accentText }}
                >
                  硬核排障三幕剧
                </span>
                {RevealControl}
              </div>
              <h2
                className={`${headingClass} text-[22px] font-extrabold leading-tight truncate mt-0.5`}
                style={{ color: tokens.textPrimary }}
              >
                {debugStory.title}
              </h2>
            </div>
            <div className="shrink-0 max-w-[360px] flex justify-end">{MetadataPills}</div>
          </div>

          {/* 3-Column Horizontal Act Storyboard */}
          <div className="flex-1 grid grid-cols-3 gap-3 min-h-0">
            {acts.map((act, idx) => {
              const Icon = act.Icon;
              const isRevealed = act.index <= visibleCount;
              return (
                <motion.div
                  key={act.index}
                  data-interactive={mode === 'story' ? 'true' : undefined}
                  onClick={(e) => {
                    if (mode === 'export') return;
                    if (!isRevealed) {
                      e.stopPropagation();
                      setRevealedActs(act.index);
                    }
                  }}
                  initial={animate ? { opacity: 0, y: 14 } : false}
                  animate={{
                    opacity: isRevealed ? 1 : 0.32,
                    y: 0,
                  }}
                  transition={{ duration: 0.45, delay: 0.12 + idx * 0.16 }}
                  className={`rounded-2xl px-3.5 py-3 flex flex-col justify-between min-h-0 relative overflow-hidden ${
                    mode === 'story' && !isRevealed ? 'cursor-pointer' : ''
                  }`}
                  style={{
                    background: tokens.surface,
                    border: `1px solid ${
                      isRevealed ? hexToRgba(act.color, tokens.isDark ? 0.36 : 0.3) : tokens.border
                    }`,
                  }}
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 left-0 right-0 h-[3px]"
                    style={{ backgroundColor: act.color, opacity: isRevealed ? 0.9 : 0.25 }}
                  />
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span
                        className="inline-flex items-center gap-1.5 text-[11px] font-bold"
                        style={{ color: tokens.isDark ? act.color : tokens.textPrimary }}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: act.color }} />
                        <span>{act.label}</span>
                      </span>
                      <span
                        className="font-serif-editorial text-[16px] font-bold leading-none opacity-45"
                        style={{ color: act.color }}
                      >
                        {act.roman}
                      </span>
                    </div>
                    <p
                      className="text-[11.5px] leading-[1.55] line-clamp-4"
                      style={{
                        color: tokens.textSecondary,
                        filter: isRevealed ? 'none' : 'blur(4px)',
                      }}
                    >
                      {act.text}
                    </p>
                  </div>

                  <div className="pt-2 flex items-center justify-between text-[9px] font-mono-tech">
                    <span style={{ color: tokens.textMuted }}>{act.en}</span>
                    {!isRevealed && mode === 'story' && (
                      <span style={{ color: tokens.accentText }}>点击揭晓</span>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>

          {/* Bottom Spotlight Quote */}
          {SpotlightQuote}
        </div>
      </CardChrome>
    );
  }

  return (
    <CardChrome
      slideType="debug_story"
      aspect={aspect}
      theme={theme}
      year={meta.year}
      slideIndex={slideIndex}
      eyebrow="DEBUGGING CHRONICLE"
    >
      <div className="flex-1 flex flex-col justify-between gap-2.5 min-h-0">
        {/* Editorial Title + Meta Pills */}
        <div className="space-y-2 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <span
              className="font-mono-tech text-[10.5px] font-semibold tracking-[0.1em]"
              style={{ color: tokens.accentText }}
            >
              硬核排障三幕剧
            </span>
            {RevealControl}
          </div>

          <h2
            className={`${headingClass} font-extrabold leading-[1.12] line-clamp-2 ${
              isSquare ? 'text-[23px]' : 'text-[25px]'
            }`}
            style={{ color: tokens.textPrimary }}
          >
            {debugStory.title}
          </h2>

          {MetadataPills}
        </div>

        {/* Core 3-Act Vertical Timeline */}
        <div className="relative flex-1 flex flex-col justify-center min-h-0">
          {/* Vertical Spine */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-[13px] top-4 bottom-4 w-[1.5px]"
            style={{
              background: `linear-gradient(180deg, ${hexToRgba(actColor1, 0.7)}, ${hexToRgba(actColor2, 0.7)}, ${hexToRgba(actColor3, 0.85)})`,
            }}
          />

          <div className={`flex flex-col ${isSquare ? 'gap-2' : 'gap-2.5'}`}>
            {acts.map((act, idx) => {
              const Icon = act.Icon;
              const isRevealed = act.index <= visibleCount;
              return (
                <motion.div
                  key={act.index}
                  data-interactive={mode === 'story' ? 'true' : undefined}
                  onClick={(e) => {
                    if (mode === 'export') return;
                    if (!isRevealed) {
                      e.stopPropagation();
                      setRevealedActs(act.index);
                    }
                  }}
                  initial={animate ? { opacity: 0, x: -12 } : false}
                  animate={{
                    opacity: isRevealed ? 1 : 0.36,
                    x: 0,
                  }}
                  transition={{ duration: 0.45, delay: 0.1 + idx * 0.2 }}
                  className={`relative pl-9 ${mode === 'story' && !isRevealed ? 'cursor-pointer' : ''}`}
                >
                  {/* Timeline Roman Node */}
                  <div
                    className="absolute left-0 top-2.5 w-[27px] h-[27px] rounded-full flex items-center justify-center font-serif-editorial text-[12px] font-bold"
                    style={{
                      background: isRevealed ? hexToRgba(act.color, tokens.isDark ? 0.2 : 0.14) : tokens.exportBg,
                      border: `1.5px solid ${act.color}`,
                      color: tokens.isDark ? act.color : tokens.textPrimary,
                    }}
                  >
                    {act.roman}
                  </div>

                  {/* Act Content Card */}
                  <div
                    className={`rounded-xl ${isSquare ? 'px-3 py-2' : 'px-3.5 py-2.5'}`}
                    style={{
                      background: tokens.surface,
                      border: `1px solid ${
                        isRevealed ? hexToRgba(act.color, tokens.isDark ? 0.34 : 0.28) : tokens.border
                      }`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span
                        className="inline-flex items-center gap-1.5 text-[11px] font-bold"
                        style={{ color: tokens.isDark ? act.color : tokens.textPrimary }}
                      >
                        <Icon className="w-3 h-3 shrink-0" style={{ color: act.color }} />
                        <span>{act.label}</span>
                      </span>
                      <span className="font-mono-tech text-[8.5px] tracking-[0.12em]" style={{ color: tokens.textMuted }}>
                        {!isRevealed && mode === 'story' ? '点击揭晓' : act.en}
                      </span>
                    </div>
                    <p
                      className={`leading-[1.5] ${
                        isSquare ? 'text-[11px] line-clamp-2' : 'text-[12px] line-clamp-3'
                      }`}
                      style={{
                        color: tokens.textSecondary,
                        filter: isRevealed ? 'none' : 'blur(4px)',
                      }}
                    >
                      {act.text}
                    </p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* Bottom Spotlight Quote Card */}
        {SpotlightQuote}
      </div>
    </CardChrome>
  );
}
