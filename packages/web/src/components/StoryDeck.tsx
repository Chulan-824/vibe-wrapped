import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, type PanInfo } from 'motion/react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import type { CardTheme, SlideType, WrappedReportData } from '@vibe-wrapped/shared';
import type { SlideDefinition } from '../lib/slides';
import { SLIDE_GLOWS } from '../lib/themes';
import { CardStage } from './CardStage';

interface StoryDeckProps {
  data: WrappedReportData;
  slides: SlideDefinition[];
  activeIndex: number;
  onChangeIndex: (nextIndex: number) => void;
  theme: CardTheme;
  privacyMask: boolean;
}

const AUTO_ADVANCE_MS = 7000;

const slideVariants = {
  enter: (dir: number) => ({
    x: dir > 0 ? 52 : -52,
    opacity: 0,
    scale: 0.97,
  }),
  center: {
    x: 0,
    opacity: 1,
    scale: 1,
  },
  exit: (dir: number) => ({
    x: dir > 0 ? -52 : 52,
    opacity: 0,
    scale: 0.97,
  }),
};

export function StoryDeck({
  data,
  slides,
  activeIndex,
  onChangeIndex,
  theme,
  privacyMask,
}: StoryDeckProps) {
  const [direction, setDirection] = useState(1);
  const [autoPlay, setAutoPlay] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const wasDraggingRef = useRef(false);

  const total = slides.length;
  const currentSlide = slides[activeIndex] ?? slides[0];
  const CardComponent = currentSlide.Component;
  const glow = SLIDE_GLOWS[currentSlide.type as SlideType][theme];

  const goTo = useCallback(
    (target: number) => {
      const clamped = Math.max(0, Math.min(total - 1, target));
      if (clamped === activeIndex) return;
      setDirection(clamped > activeIndex ? 1 : -1);
      setProgress(0);
      onChangeIndex(clamped);
    },
    [activeIndex, onChangeIndex, total]
  );

  const goNext = useCallback(() => {
    if (activeIndex < total - 1) {
      goTo(activeIndex + 1);
    }
  }, [activeIndex, goTo, total]);

  const goPrev = useCallback(() => {
    if (activeIndex > 0) {
      goTo(activeIndex - 1);
    }
  }, [activeIndex, goTo]);

  // Reset segment progress on slide change or autoPlay toggle
  useEffect(() => {
    setProgress(0);
  }, [activeIndex, autoPlay]);

  // Auto-advance timer (pauses on hover / pointer-down)
  useEffect(() => {
    if (!autoPlay || isPaused) return;

    const tickMs = 50;
    const step = (tickMs / AUTO_ADVANCE_MS) * 100;

    const id = window.setInterval(() => {
      setProgress((prev) => {
        const next = prev + step;
        if (next >= 100) {
          if (activeIndex < total - 1) {
            setDirection(1);
            onChangeIndex(activeIndex + 1);
          } else {
            setAutoPlay(false);
          }
          return 0;
        }
        return next;
      });
    }, tickMs);

    return () => window.clearInterval(id);
  }, [autoPlay, isPaused, activeIndex, total, onChangeIndex]);

  // Keyboard shortcuts: ArrowLeft / ArrowRight / Space / 1-9 & 0 (slide 10)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === ' ') {
        if (target?.tagName === 'BUTTON') return;
        e.preventDefault();
        goNext();
      } else if (e.key >= '1' && e.key <= '9') {
        const idx = Number(e.key) - 1;
        if (idx >= 0 && idx < total) {
          e.preventDefault();
          goTo(idx);
        }
      } else if (e.key === '0') {
        const idx = 9;
        if (idx < total) {
          e.preventDefault();
          goTo(idx);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goNext, goPrev, goTo, total]);

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const movedEnough = Math.abs(info.offset.x) > 52 || Math.abs(info.velocity.x) > 320;
    if (movedEnough) {
      wasDraggingRef.current = true;
      window.setTimeout(() => {
        wasDraggingRef.current = false;
      }, 140);

      if (info.offset.x < 0 || info.velocity.x < -320) {
        goNext();
      } else if (info.offset.x > 0 || info.velocity.x > 320) {
        goPrev();
      }
    }
  };

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (wasDraggingRef.current) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, [data-interactive="true"]')) {
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    if (relX < 0.3) {
      goPrev();
    } else if (relX > 0.7) {
      goNext();
    }
  };

  const toggleAutoPlay = () => {
    setAutoPlay((prev) => {
      if (!prev && activeIndex === total - 1) {
        setDirection(-1);
        onChangeIndex(0);
      }
      return !prev;
    });
  };

  return (
    <div className="relative flex-1 flex flex-col items-center justify-center w-full min-h-0 overflow-hidden px-2 sm:px-6 py-2 sm:py-3">
      {/* Dynamic Ambient Backdrop Glow shifting per slide */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 transition-all duration-700"
        style={{
          background: `radial-gradient(ellipse 65% 55% at 50% 48%, ${glow.backdrop} 0%, transparent 72%)`,
        }}
      />

      {/* Centered Stage Column */}
      <div className="relative flex flex-col items-center justify-center w-full h-full max-w-[540px] min-h-0">
        {/* Top segmented progress bar + slide label & auto-play toggle */}
        <div className="w-full max-w-[420px] shrink-0 mb-2 sm:mb-2.5 px-1">
          <div className="flex items-center gap-1">
            {slides.map((s, idx) => {
              const isPast = idx < activeIndex;
              const isCurrent = idx === activeIndex;
              const fillPct = isPast ? 100 : isCurrent ? (autoPlay ? progress : 100) : 0;
              return (
                <button
                  key={s.type}
                  type="button"
                  onClick={() => goTo(idx)}
                  aria-label={`跳转到第 ${idx + 1} 页：${s.title}`}
                  className="group relative flex-1 h-2.5 flex items-center cursor-pointer focus:outline-none"
                >
                  <span className="w-full h-[3px] rounded-full bg-white/15 overflow-hidden block transition-all group-hover:h-[4px]">
                    <span
                      className="block h-full rounded-full transition-all duration-100"
                      style={{
                        width: `${fillPct}%`,
                        backgroundColor: isCurrent
                          ? '#34d399'
                          : isPast
                            ? 'rgba(255,255,255,0.72)'
                            : 'transparent',
                      }}
                    />
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-1.5 flex items-center justify-between text-[11px] text-zinc-400">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-mono-tech tabular-nums text-zinc-300">
                {activeIndex + 1}/{total}
              </span>
              <span className="truncate text-zinc-300 font-medium">{currentSlide.title}</span>
            </div>

            <button
              type="button"
              onClick={toggleAutoPlay}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                autoPlay
                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                  : 'bg-white/5 border-white/10 text-zinc-400 hover:text-zinc-200 hover:bg-white/10'
              }`}
            >
              {autoPlay ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              <span>{autoPlay ? (isPaused ? '已暂停' : '自动播放中') : '自动播放'}</span>
            </button>
          </div>
        </div>

        {/* Interactive 9:16 Card Stage + Desktop Prev/Next Buttons */}
        <div className="relative flex-1 w-full flex items-center justify-center min-h-0">
          {/* Desktop Prev Button */}
          <button
            type="button"
            onClick={goPrev}
            disabled={activeIndex === 0}
            aria-label="上一页"
            className="hidden sm:flex absolute left-0 -translate-x-2 md:-translate-x-4 z-20 w-10 h-10 rounded-full items-center justify-center bg-zinc-900/80 border border-white/12 text-zinc-200 backdrop-blur-md shadow-lg transition-all cursor-pointer hover:bg-zinc-800 hover:border-white/25 disabled:opacity-25 disabled:cursor-not-allowed"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          {/* Draggable / Clickable 9:16 Stage */}
          <div
            className="relative w-full h-full max-w-[432px] max-h-[768px] flex items-center justify-center min-h-0"
            onMouseEnter={() => setIsPaused(true)}
            onMouseLeave={() => setIsPaused(false)}
            onPointerDown={() => setIsPaused(true)}
            onPointerUp={() => setIsPaused(false)}
            onClick={handleStageClick}
          >
            <AnimatePresence mode="popLayout" custom={direction} initial={false}>
              <motion.div
                key={currentSlide.type}
                custom={direction}
                variants={slideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{
                  type: 'spring',
                  stiffness: 320,
                  damping: 30,
                  mass: 0.85,
                }}
                drag="x"
                dragDirectionLock
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.18}
                onDragEnd={handleDragEnd}
                className="w-full h-full flex items-center justify-center cursor-grab active:cursor-grabbing"
              >
                <CardStage
                  aspect="9:16"
                  fit="contain"
                  className="drop-shadow-[0_24px_60px_rgba(0,0,0,0.65)]"
                >
                  <div className="w-full h-full rounded-[24px] overflow-hidden ring-1 ring-white/12">
                    <CardComponent
                      data={data}
                      mode="story"
                      aspect="9:16"
                      theme={theme}
                      privacyMask={privacyMask}
                    />
                  </div>
                </CardStage>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Desktop Next Button */}
          <button
            type="button"
            onClick={goNext}
            disabled={activeIndex === total - 1}
            aria-label="下一页"
            className="hidden sm:flex absolute right-0 translate-x-2 md:translate-x-4 z-20 w-10 h-10 rounded-full items-center justify-center bg-zinc-900/80 border border-white/12 text-zinc-200 backdrop-blur-md shadow-lg transition-all cursor-pointer hover:bg-zinc-800 hover:border-white/25 disabled:opacity-25 disabled:cursor-not-allowed"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* Mobile Bottom Prev/Next Pill */}
        <div className="flex sm:hidden items-center justify-between w-full max-w-[360px] pt-2 shrink-0">
          <button
            type="button"
            onClick={goPrev}
            disabled={activeIndex === 0}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs bg-white/8 border border-white/10 text-zinc-200 disabled:opacity-30"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            上一页
          </button>
          <span className="text-[11px] text-zinc-500">左右滑动或点击边缘翻页</span>
          <button
            type="button"
            onClick={goNext}
            disabled={activeIndex === total - 1}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs bg-white/8 border border-white/10 text-zinc-200 disabled:opacity-30"
          >
            下一页
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
