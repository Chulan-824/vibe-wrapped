import { useState } from 'react';
import { motion } from 'motion/react';
import { Quote } from 'lucide-react';
import type { WrappedCardProps } from '../../lib/types';
import { CARD_THEMES } from '../../lib/themes';
import { formatNumber, formatSlideIndex } from '../../lib/format';
import { CardChrome } from '../CardChrome';

const CATEGORY_LABELS = {
  stack: '技术栈',
  action: '工程动作',
  domain: '领域词',
} as const;

const LANG_PALETTE = ['#38bdf8', '#34d399', '#a78bfa', '#f59e0b', '#f472b6'];
const STICKER_TILTS = [-2, 1.5, -1.2, 2, -1.5, 1.2];

export function VocabularyCard({ data, mode, aspect, theme }: WrappedCardProps) {
  const tokens = CARD_THEMES[theme];
  const { meta, vocabulary } = data;
  const isWide = aspect === '16:9';
  const isSquare = aspect === '1:1';
  const animate = mode === 'story';
  const slideIndex = formatSlideIndex(data, 'vocabulary', 6);

  const terms = vocabulary.topTechTerms.slice(0, isWide ? 14 : isSquare ? 14 : 15);
  const catchphrases = vocabulary.catchphrases.slice(0, isWide ? 6 : 6);
  const languages = vocabulary.topLanguages.slice(0, 5);

  const [selectedTerm, setSelectedTerm] = useState<string | null>(null);
  const activeTerm = terms.find((t) => t.term === selectedTerm) ?? terms[0] ?? null;

  const scores = terms.map((t) => t.score);
  const minScore = Math.min(...scores, 0);
  const maxScore = Math.max(...scores, 1);

  const getTermSize = (score: number) => {
    const ratio = maxScore === minScore ? 0.5 : (score - minScore) / (maxScore - minScore);
    const minPx = isWide ? 11 : 11.5;
    const maxPx = isWide ? 19 : isSquare ? 20 : 22;
    return Math.round(minPx + ratio * (maxPx - minPx));
  };

  const headingClass = tokens.useMonoHeadings ? 'font-mono-tech' : 'font-display';

  const WordConstellation = (
    <div
      className="rounded-2xl px-3.5 py-3 flex flex-col justify-between gap-2.5 flex-1 min-h-0"
      style={{
        background: tokens.surface,
        border: `1px solid ${tokens.border}`,
      }}
    >
      {/* Category Legend */}
      <div className="flex items-center justify-between gap-2 text-[10px]">
        <span className="font-semibold text-[11px]" style={{ color: tokens.textPrimary }}>
          年度技术关键词星图
        </span>
        <div className="flex items-center gap-2.5">
          {(['stack', 'action', 'domain'] as const).map((cat) => (
            <span
              key={cat}
              className="inline-flex items-center gap-1"
              style={{ color: tokens.textMuted }}
            >
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: tokens.categoryColors[cat].dot }}
              />
              {CATEGORY_LABELS[cat]}
            </span>
          ))}
        </div>
      </div>

      {/* Weighted badge cloud */}
      <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-2 py-1 content-center flex-1">
        {terms.map((item, idx) => {
          const catStyle = tokens.categoryColors[item.category];
          const fontSize = getTermSize(item.score);
          const isSelected = mode !== 'export' && selectedTerm === item.term;
          return (
            <motion.button
              key={item.term}
              type="button"
              data-interactive="true"
              onClick={(e) => {
                if (mode === 'export') return;
                e.stopPropagation();
                setSelectedTerm((prev) => (prev === item.term ? null : item.term));
              }}
              onMouseEnter={() => mode === 'story' && setSelectedTerm(item.term)}
              initial={animate ? { opacity: 0, scale: 0.85 } : false}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.38, delay: 0.03 * idx }}
              className="px-2.5 py-1 rounded-xl font-semibold leading-none transition-transform cursor-pointer"
              style={{
                fontSize: `${fontSize}px`,
                background: catStyle.bg,
                border: `1px solid ${isSelected ? catStyle.dot : catStyle.border}`,
                color: catStyle.text,
                transform: isSelected ? 'scale(1.06)' : undefined,
              }}
            >
              {item.term}
            </motion.button>
          );
        })}
      </div>

      {/* Inline inspection bar */}
      <div
        className="pt-2 flex items-center justify-between text-[10.5px] min-h-[24px]"
        style={{ borderTop: `1px solid ${tokens.border}` }}
      >
        {activeTerm ? (
          <>
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: tokens.categoryColors[activeTerm.category].dot }}
              />
              <span className="font-semibold truncate" style={{ color: tokens.textPrimary }}>
                {activeTerm.term}
              </span>
              <span className="text-[10px]" style={{ color: tokens.textMuted }}>
                ({CATEGORY_LABELS[activeTerm.category]})
              </span>
            </div>
            <span className="font-mono-tech tabular-nums shrink-0" style={{ color: tokens.accentText }}>
              出现 {formatNumber(activeTerm.count)} 次 · 跨 {formatNumber(activeTerm.sessionDf)} 个会话
            </span>
          </>
        ) : (
          <span style={{ color: tokens.textMuted }}>点击词语查看出现频次</span>
        )}
      </div>
    </div>
  );

  const CatchphrasesSection = (
    <div
      className="rounded-2xl px-3.5 py-3 space-y-2.5"
      style={{
        background: tokens.surfaceStrong,
        border: `1px solid ${tokens.borderStrong}`,
      }}
    >
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold" style={{ color: tokens.textPrimary }}>
          <Quote className="w-3.5 h-3.5" style={{ color: tokens.accent }} />
          你的 AI 口头禅
        </span>
        <span className="font-mono-tech text-[9.5px]" style={{ color: tokens.textMuted }}>
          PROMPT HABITS
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        {catchphrases.length === 0 ? (
          <span className="text-[11px]" style={{ color: tokens.textMuted }}>
            暂无明显重复口头禅，表达风格多变
          </span>
        ) : (
          catchphrases.map((cp, idx) => {
            const tilt = STICKER_TILTS[idx % STICKER_TILTS.length];
            return (
              <motion.div
                key={cp.phrase}
                initial={animate ? { opacity: 0, y: 10, rotate: tilt * 2 } : false}
                animate={{ opacity: 1, y: 0, rotate: tilt }}
                transition={{ duration: 0.4, delay: 0.16 + idx * 0.05 }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-semibold shadow-sm"
                style={{
                  background:
                    idx === 0
                      ? tokens.accentSoft
                      : tokens.isDark
                        ? 'rgba(255,255,255,0.07)'
                        : 'rgba(255,255,255,0.92)',
                  border: `1px solid ${idx === 0 ? tokens.accent : tokens.borderStrong}`,
                  color: idx === 0 ? tokens.accentText : tokens.textPrimary,
                }}
              >
                <span>“{cp.phrase}”</span>
                <span
                  className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded-full tabular-nums"
                  style={{
                    background: tokens.isDark ? 'rgba(0,0,0,0.35)' : 'rgba(20,20,19,0.08)',
                    color: idx === 0 ? tokens.accent : tokens.textMuted,
                  }}
                >
                  ×{cp.count}
                </span>
              </motion.div>
            );
          })
        )}
      </div>
    </div>
  );

  const LanguagesStrip = (
    <div
      className="rounded-xl px-3.5 py-2.5 space-y-2 shrink-0"
      style={{
        background: tokens.surface,
        border: `1px solid ${tokens.border}`,
      }}
    >
      <div className="flex items-center justify-between text-[10.5px]">
        <span className="font-semibold" style={{ color: tokens.textPrimary }}>
          高频编程语言分布
        </span>
        <span className="font-mono-tech text-[10px]" style={{ color: tokens.textMuted }}>
          TOP {languages.length}
        </span>
      </div>
      {languages.length === 0 ? (
        <div className="text-[10.5px]" style={{ color: tokens.textMuted }}>
          暂无语言分布数据
        </div>
      ) : (
        <>
          <div className="w-full h-2 rounded-full overflow-hidden flex gap-[2px]">
            {languages.map((lang, idx) => (
              <div
                key={lang.lang}
                style={{
                  width: `${Math.max(4, lang.sharePct)}%`,
                  backgroundColor: LANG_PALETTE[idx % LANG_PALETTE.length],
                }}
                className="h-full"
              />
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[10px]">
            {languages.map((lang, idx) => (
              <span key={lang.lang} className="inline-flex items-center gap-1">
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: LANG_PALETTE[idx % LANG_PALETTE.length] }}
                />
                <span style={{ color: tokens.textSecondary }}>{lang.lang}</span>
                <span className="font-mono-tech tabular-nums" style={{ color: tokens.textMuted }}>
                  {lang.sharePct.toFixed(0)}%
                </span>
              </span>
            ))}
          </div>
        </>
      )}
    </div>
  );

  if (isWide) {
    return (
      <CardChrome
        slideType="vocabulary"
        aspect={aspect}
        theme={theme}
        year={meta.year}
        slideIndex={slideIndex}
        eyebrow="SIGNATURE VOCABULARY"
      >
        <div className="flex-1 grid grid-cols-12 gap-5 min-h-0">
          <div className="col-span-7 flex flex-col gap-2.5 min-h-0">
            <div>
              <h2
                className={`${headingClass} text-[25px] font-extrabold leading-tight`}
                style={{ color: tokens.textPrimary }}
              >
                年度高频词与 AI 口头禅
              </h2>
            </div>
            {WordConstellation}
          </div>
          <div className="col-span-5 flex flex-col justify-between gap-2.5 min-h-0">
            {CatchphrasesSection}
            {LanguagesStrip}
          </div>
        </div>
      </CardChrome>
    );
  }

  return (
    <CardChrome
      slideType="vocabulary"
      aspect={aspect}
      theme={theme}
      year={meta.year}
      slideIndex={slideIndex}
      eyebrow="SIGNATURE VOCABULARY"
    >
      <div className="flex-1 flex flex-col gap-2.5 min-h-0">
        <div>
          <h2
            className={`${headingClass} font-extrabold leading-tight ${
              isSquare ? 'text-[24px]' : 'text-[27px]'
            }`}
            style={{ color: tokens.textPrimary }}
          >
            年度高频词与 AI 口头禅
          </h2>
          {!isSquare && (
            <p className="text-[12px] mt-0.5" style={{ color: tokens.textSecondary }}>
              从常用技术词到高频提问句式，藏着你独有的工程品味
            </p>
          )}
        </div>

        {WordConstellation}
        {CatchphrasesSection}
        {LanguagesStrip}
      </div>
    </CardChrome>
  );
}
