import { motion } from 'motion/react';
import { MessageSquareQuote, Shield, Sparkles } from 'lucide-react';
import { AGENT_COLORS, AGENT_LABELS } from '@vibe-wrapped/shared';
import type { WrappedCardProps } from '../../lib/types';
import { CARD_THEMES } from '../../lib/themes';
import {
  formatNumber,
  formatShortDate,
  formatSlideIndex,
  resolveProjectName,
} from '../../lib/format';
import { CardChrome } from '../CardChrome';

const TAG_COLOR_SLOTS = ['action', 'stack', 'domain'] as const;

export function HumanMomentsCard({ data, mode, aspect, theme, privacyMask }: WrappedCardProps) {
  const tokens = CARD_THEMES[theme];
  const { meta, narrative } = data;
  const isWide = aspect === '16:9';
  const isSquare = aspect === '1:1';
  const animate = mode === 'story';

  const headingClass = tokens.useMonoHeadings ? 'font-mono-tech' : 'font-display';
  const slideIndex = formatSlideIndex(data, 'human_moments', 9);

  const allHighlights = narrative?.humanHighlights ?? [];
  const visibleCount = isSquare ? 2 : 3;
  const highlights = allHighlights.slice(0, visibleCount);

  const topFilteredSkills = narrative?.filterSummary.topFilteredSkills.slice(0, 3) ?? [];
  const filteredStripText =
    topFilteredSkills.length > 0
      ? `已自动略过 ${topFilteredSkills.map((s) => s.name).join('、')} 等常规 Skill 调用`
      : narrative && narrative.filterSummary.filteredRoutineOrSkillTurns > 0
        ? `已自动略过 ${formatNumber(narrative.filterSummary.filteredRoutineOrSkillTurns)} 条常规 Skill 与机械指令`
        : '已自动略过常规 Skill 与系统模板，保留真实人类表达';

  if (!narrative || highlights.length === 0) {
    return (
      <CardChrome
        slideType="human_moments"
        aspect={aspect}
        theme={theme}
        year={meta.year}
        slideIndex={slideIndex}
        eyebrow="HUMAN VOICES"
      >
        <div className="flex-1 flex flex-col items-center justify-center text-center px-6 gap-3">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center"
            style={{
              background: tokens.accentSoft,
              border: `1px solid ${tokens.borderStrong}`,
              color: tokens.accent,
            }}
          >
            <MessageSquareQuote className="w-6 h-6" />
          </div>
          <h2
            className={`${headingClass} text-[24px] font-extrabold`}
            style={{ color: tokens.textPrimary }}
          >
            年度有趣人类发言录
          </h2>
          <p className="text-[12.5px] leading-relaxed max-w-[300px]" style={{ color: tokens.textSecondary }}>
            暂未提炼到年度人类语录。开启语义分析后，这里将收藏剥离机械指令后的真实高光表达。
          </p>
        </div>
      </CardChrome>
    );
  }

  const MicroFooterStrip = (
    <div
      className="shrink-0 rounded-xl px-3 py-1.5 flex items-center justify-between gap-2 text-[9.5px] font-mono-tech"
      style={{
        background: tokens.isDark ? 'rgba(255,255,255,0.035)' : 'rgba(20,20,19,0.04)',
        border: `1px solid ${tokens.border}`,
        color: tokens.textMuted,
      }}
    >
      <div className="flex items-center gap-1.5 min-w-0">
        <Sparkles className="w-3 h-3 shrink-0" style={{ color: tokens.accent }} />
        <span className="truncate">{filteredStripText}</span>
      </div>
      <span className="shrink-0 uppercase tracking-[0.08em]" style={{ color: tokens.accentText }}>
        SIGNAL ONLY
      </span>
    </div>
  );

  const renderQuoteCard = (item: (typeof highlights)[number], idx: number) => {
    const slotKey = TAG_COLOR_SLOTS[idx % TAG_COLOR_SLOTS.length];
    const tagStyle = tokens.categoryColors[slotKey];
    const agentColor = AGENT_COLORS[item.agent];
    const projectLabel = resolveProjectName(item.projectName, item.projectAlias, privacyMask);

    return (
      <motion.article
        key={item.id}
        initial={animate ? { opacity: 0, y: 14 } : false}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, delay: 0.08 + idx * 0.1 }}
        className={`relative rounded-2xl flex flex-col justify-between overflow-hidden min-h-0 ${
          isWide ? 'p-3.5 h-full' : isSquare ? 'px-4 py-3.5 flex-1' : 'px-3.5 py-2.5 flex-1'
        }`}
        style={{
          background: tokens.surface,
          border: `1px solid ${tokens.borderStrong}`,
        }}
      >
        {/* Subtle decorative opening quote watermark */}
        <span
          aria-hidden="true"
          className="pointer-events-none select-none absolute -top-2 right-3 font-serif-editorial text-[64px] leading-none"
          style={{
            color: tagStyle.dot,
            opacity: tokens.isDark ? 0.12 : 0.14,
          }}
        >
          “
        </span>

        {/* Top: Colored Category Tag Pill + Number */}
        <div className="relative z-10 flex items-center justify-between gap-2">
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold"
            style={{
              background: tagStyle.bg,
              border: `1px solid ${tagStyle.border}`,
              color: tagStyle.text,
            }}
          >
            <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: tagStyle.dot }} />
            {item.tag}
          </span>
          <span className="font-mono-tech text-[9.5px] tabular-nums" style={{ color: tokens.textMuted }}>
            #0{idx + 1}
          </span>
        </div>

        {/* Middle: Crisp Human Quote + Witty Commentary */}
        <div className={`relative z-10 my-auto ${isWide ? 'py-2 space-y-2' : 'py-1.5 space-y-1.5'}`}>
          <blockquote
            className={`font-semibold leading-[1.46] ${
              isWide
                ? 'text-[12px] line-clamp-4'
                : isSquare
                  ? 'text-[13.5px] line-clamp-3'
                  : 'text-[12.5px] line-clamp-3'
            }`}
            style={{ color: tokens.textPrimary }}
          >
            “{item.quote}”
          </blockquote>

          <div
            className="pl-2.5 flex items-start"
            style={{ borderLeft: `2px solid ${tagStyle.dot}` }}
          >
            <p
              className={`leading-snug ${
                isWide ? 'text-[10.5px] line-clamp-2' : 'text-[11px] line-clamp-1'
              }`}
              style={{ color: tokens.isDark ? tagStyle.text : tokens.textSecondary }}
            >
              {item.commentary}
            </p>
          </div>
        </div>

        {/* Micro Footer: date · time · Agent · project */}
        <div
          className={`relative z-10 pt-2 flex items-center justify-between gap-2 font-mono-tech text-[9.5px] ${
            isWide ? 'flex-wrap gap-y-1' : ''
          }`}
          style={{
            borderTop: `1px solid ${tokens.border}`,
            color: tokens.textMuted,
          }}
        >
          <span className="tabular-nums shrink-0">
            {formatShortDate(item.date)} · {item.time}
          </span>

          <div className="flex items-center gap-1.5 min-w-0">
            <span className="inline-flex items-center gap-1 shrink-0" style={{ color: tokens.textSecondary }}>
              <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: agentColor }} />
              <span>{AGENT_LABELS[item.agent]}</span>
            </span>
            <span className="opacity-40">·</span>
            <span className="inline-flex items-center gap-1 min-w-0">
              {privacyMask && <Shield className="w-2.5 h-2.5 shrink-0" style={{ color: tokens.accent }} />}
              <span className="truncate max-w-[105px]">{projectLabel}</span>
            </span>
          </div>
        </div>
      </motion.article>
    );
  };

  return (
    <CardChrome
      slideType="human_moments"
      aspect={aspect}
      theme={theme}
      year={meta.year}
      slideIndex={slideIndex}
      eyebrow="HUMAN VOICES"
    >
      <div className="flex-1 flex flex-col gap-2.5 min-h-0">
        {/* Header */}
        <div
          className={
            isWide ? 'flex items-baseline justify-between gap-3 shrink-0' : 'shrink-0'
          }
        >
          <h2
            className={`${headingClass} font-extrabold leading-tight ${
              isWide ? 'text-[23px]' : isSquare ? 'text-[24px]' : 'text-[26px]'
            }`}
            style={{ color: tokens.textPrimary }}
          >
            年度有趣人类发言录
          </h2>
          <p
            className={`${isWide ? 'text-[11.5px]' : 'text-[11.5px] mt-0.5'}`}
            style={{ color: tokens.textSecondary }}
          >
            剥离机械指令后，属于你的真实声音
          </p>
        </div>

        {/* Curated Quote Cards */}
        {isWide ? (
          <div className="flex-1 grid grid-cols-3 gap-3 min-h-0">
            {highlights.map((item, idx) => renderQuoteCard(item, idx))}
          </div>
        ) : (
          <div className={`flex-1 flex flex-col min-h-0 ${isSquare ? 'gap-3' : 'gap-2.5'}`}>
            {highlights.map((item, idx) => renderQuoteCard(item, idx))}
          </div>
        )}

        {/* Bottom Skill-Filtered Micro-Footer */}
        {MicroFooterStrip}
      </div>
    </CardChrome>
  );
}
