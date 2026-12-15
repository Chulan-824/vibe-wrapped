import { motion } from 'motion/react';
import { Moon, Sparkles, Shield, Flame, MessageCircle } from 'lucide-react';
import { AGENT_COLORS, AGENT_LABELS } from '@vibe-wrapped/shared';
import type { WrappedCardProps } from '../../lib/types';
import { formatShortDate, formatSlideIndex, hexToRgba, resolveProjectName } from '../../lib/format';
import { CardChrome } from '../CardChrome';

const STARS = [
  { x: 12, y: 14, r: 1.2, o: 0.75, d: 0 },
  { x: 24, y: 8, r: 0.9, o: 0.55, d: 0.8 },
  { x: 38, y: 19, r: 1.5, o: 0.85, d: 1.5 },
  { x: 52, y: 11, r: 1.0, o: 0.6, d: 2.1 },
  { x: 67, y: 16, r: 1.4, o: 0.8, d: 0.4 },
  { x: 82, y: 9, r: 1.1, o: 0.65, d: 1.8 },
  { x: 91, y: 21, r: 1.6, o: 0.9, d: 2.7 },
  { x: 16, y: 31, r: 0.8, o: 0.45, d: 1.2 },
  { x: 76, y: 29, r: 1.0, o: 0.5, d: 0.6 },
  { x: 88, y: 38, r: 1.3, o: 0.7, d: 2.3 },
  { x: 9, y: 46, r: 1.1, o: 0.55, d: 1.9 },
  { x: 94, y: 54, r: 0.9, o: 0.45, d: 0.9 },
  { x: 21, y: 63, r: 1.2, o: 0.4, d: 2.5 },
  { x: 84, y: 67, r: 1.0, o: 0.5, d: 1.1 },
  { x: 45, y: 25, r: 0.8, o: 0.4, d: 0.3 },
  { x: 59, y: 22, r: 1.1, o: 0.55, d: 2.9 },
  { x: 31, y: 13, r: 0.9, o: 0.5, d: 1.4 },
  { x: 72, y: 7, r: 1.2, o: 0.7, d: 2.0 },
];

export function LateNightCard({ data, mode, aspect, theme, privacyMask }: WrappedCardProps) {
  const { meta, lateNightRecord, overview } = data;
  const isWide = aspect === '16:9';
  const isSquare = aspect === '1:1';
  const animate = mode === 'story';
  const slideIndex = formatSlideIndex(data, 'late_night', 5);

  const accentGold = theme === 'terminal' ? '#34f57a' : '#fbbf24';
  const accentGlow = theme === 'terminal' ? '#22d3ee' : '#818cf8';
  const agentColor = AGENT_COLORS[lateNightRecord.agent];
  const projectLabel = resolveProjectName(
    lateNightRecord.projectName,
    lateNightRecord.projectAlias,
    privacyMask
  );

  const classificationLabel =
    lateNightRecord.classification === 'deep_grind' ? '深夜连轴转' : '凌晨灵感闪现';

  const Starfield = (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 w-full h-full"
    >
      {STARS.map((s, i) => (
        <circle
          key={i}
          cx={s.x}
          cy={s.y}
          r={s.r * 0.35}
          fill={i % 4 === 0 ? accentGold : '#e2e8f0'}
          opacity={s.o}
          className={animate ? 'animate-star-twinkle' : ''}
          style={animate ? { animationDelay: `${s.d}s` } : undefined}
        />
      ))}
    </svg>
  );

  const timeChars = (lateNightRecord.displayTime || '00:00').split('');

  const ClockHero = lateNightRecord.hasRecord ? (
    <div className="relative flex flex-col items-center text-center">
      {/* Classification Pill */}
      <motion.div
        initial={animate ? { opacity: 0, y: 8 } : false}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium mb-3"
        style={{
          background: hexToRgba(accentGold, 0.14),
          border: `1px solid ${hexToRgba(accentGold, 0.38)}`,
          color: accentGold,
        }}
      >
        <Moon className="w-3.5 h-3.5" />
        <span>{classificationLabel}</span>
        <span className="opacity-50">·</span>
        <span className="font-mono-tech">{formatShortDate(lateNightRecord.logicalDate)} 深夜</span>
      </motion.div>

      {/* Giant Digital Clock */}
      <div
        className="relative px-6 py-4 rounded-2xl overflow-hidden"
        style={{
          background: 'rgba(15, 23, 42, 0.55)',
          border: `1px solid ${hexToRgba(accentGlow, 0.34)}`,
          boxShadow: `0 0 48px ${hexToRgba(accentGlow, 0.18)}`,
        }}
      >
        <div className="flex items-center justify-center font-num font-bold leading-none tracking-[0.04em]">
          {timeChars.map((ch, idx) => (
            <motion.span
              key={`${idx}-${ch}`}
              initial={animate ? { opacity: 0, y: ch === ':' ? 0 : 28 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.55,
                delay: 0.12 + idx * 0.08,
                type: 'spring',
                bounce: 0.25,
              }}
              className={`inline-block tabular-nums ${
                isWide ? 'text-[80px]' : isSquare ? 'text-[84px]' : 'text-[96px]'
              }`}
              style={{
                color: ch === ':' ? accentGold : '#f8fafc',
                textShadow:
                  ch === ':'
                    ? `0 0 22px ${hexToRgba(accentGold, 0.55)}`
                    : `0 0 28px ${hexToRgba(accentGlow, 0.45)}`,
              }}
            >
              {ch}
            </motion.span>
          ))}
        </div>
        <div className="mt-2 font-mono-tech text-[10px] tracking-[0.2em] uppercase text-slate-400">
          LATEST CODING TIMESTAMP · CUTOFF 0{lateNightRecord.cutoffHour}:00
        </div>
      </div>
    </div>
  ) : (
    <div className="relative flex flex-col items-center text-center py-4">
      <div
        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium mb-4"
        style={{
          background: 'rgba(52, 211, 153, 0.14)',
          border: '1px solid rgba(52, 211, 153, 0.35)',
          color: '#6ee7b7',
        }}
      >
        <Sparkles className="w-3.5 h-3.5" />
        <span>作息清流 · 零凌晨记录</span>
      </div>
      <div className="font-display text-[40px] font-extrabold text-slate-50 leading-tight">
        夜色归于好梦
      </div>
      <p className="mt-3 text-[13px] text-slate-300 max-w-[320px] leading-relaxed">
        {lateNightRecord.storyCaption ||
          `全年 ${overview.activeDays} 个编码日里，你从未在凌晨时分透支精力，把所有灵感都留给了清醒的白昼。`}
      </p>
    </div>
  );

  const StatsAndStory = lateNightRecord.hasRecord ? (
    <div className="space-y-2.5">
      {/* Stats Strip */}
      <div className="grid grid-cols-2 gap-2">
        <div
          className="rounded-xl px-3 py-2 flex items-center justify-between"
          style={{
            background: 'rgba(255,255,255,0.05)',
            border: '1px solid rgba(255,255,255,0.10)',
          }}
        >
          <span className="text-[11px] text-slate-400 inline-flex items-center gap-1">
            <Flame className="w-3 h-3 text-amber-400" />
            深夜出没
          </span>
          <span className="font-mono-tech text-[12px] font-semibold text-slate-100 tabular-nums">
            全年 {lateNightRecord.lateNightTotalNights} 个凌晨
          </span>
        </div>

        <div
          className="rounded-xl px-3 py-2 flex items-center justify-between"
          style={{
            background: 'rgba(255,255,255,0.05)',
            border: '1px solid rgba(255,255,255,0.10)',
          }}
        >
          <span className="text-[11px] text-slate-400 inline-flex items-center gap-1">
            <MessageCircle className="w-3 h-3 text-indigo-300" />
            当晚耐力
          </span>
          <span className="font-mono-tech text-[12px] font-semibold text-slate-100 tabular-nums">
            连续 {lateNightRecord.sessionTurnCount} 轮对话
          </span>
        </div>
      </div>

      {/* Agent + Project Badges */}
      <div className="flex flex-wrap items-center gap-2">
        <span
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium"
          style={{
            background: hexToRgba(agentColor, 0.16),
            border: `1px solid ${hexToRgba(agentColor, 0.4)}`,
            color: '#f8fafc',
          }}
        >
          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: agentColor }} />
          陪跑搭档 · {AGENT_LABELS[lateNightRecord.agent]}
        </span>

        <span
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium text-slate-200"
          style={{
            background: 'rgba(255,255,255,0.07)',
            border: '1px solid rgba(255,255,255,0.14)',
          }}
        >
          {privacyMask && <Shield className="w-3 h-3 text-emerald-400" />}
          项目 · {projectLabel}
        </span>
      </div>

      {/* Top Keywords */}
      {lateNightRecord.topKeywords.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {lateNightRecord.topKeywords.slice(0, 5).map((kw) => (
            <span
              key={kw}
              className="px-2 py-0.5 rounded-md font-mono-tech text-[10.5px] text-indigo-200"
              style={{
                background: hexToRgba(accentGlow, 0.16),
                border: `1px solid ${hexToRgba(accentGlow, 0.3)}`,
              }}
            >
              # {kw}
            </span>
          ))}
        </div>
      )}

      {/* Story Caption */}
      <div
        className="rounded-xl px-3.5 py-2.5 text-[12.5px] leading-relaxed text-slate-200"
        style={{
          background: 'rgba(255,255,255,0.045)',
          borderLeft: `3px solid ${accentGold}`,
        }}
      >
        “{lateNightRecord.storyCaption}”
      </div>
    </div>
  ) : null;

  return (
    <CardChrome
      slideType="late_night"
      aspect={aspect}
      theme={theme}
      year={meta.year}
      slideIndex={slideIndex}
      eyebrow="MIDNIGHT ARCHIVE"
      darkOverride
    >
      {Starfield}
      {isWide ? (
        <div className="relative z-10 flex-1 grid grid-cols-12 gap-6 items-center min-h-0">
          <div className="col-span-5 flex flex-col items-center justify-center gap-2">
            <h2 className="font-display text-[22px] font-extrabold text-slate-100 text-center">
              深夜最晚 Coding 时刻
            </h2>
            {ClockHero}
          </div>
          <div className="col-span-7 flex flex-col justify-center min-h-0">
            {StatsAndStory}
          </div>
        </div>
      ) : (
        <div className="relative z-10 flex-1 flex flex-col justify-between gap-3 min-h-0">
          <div>
            <h2
              className={`font-display font-extrabold leading-tight text-slate-50 ${
                isSquare ? 'text-[24px]' : 'text-[27px]'
              }`}
            >
              深夜最晚 Coding 时刻
            </h2>
            {!isSquare && (
              <p className="text-[12px] text-slate-400 mt-0.5">
                城市熄灯之后，光标依然在屏幕里闪烁
              </p>
            )}
          </div>

          <div className="flex-1 flex items-center justify-center min-h-0">{ClockHero}</div>

          {StatsAndStory}
        </div>
      )}
    </CardChrome>
  );
}
