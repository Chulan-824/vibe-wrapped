import type { ReactNode } from 'react';
import type { CardAspect, CardTheme, SlideType } from '@vibe-wrapped/shared';
import { ARTBOARD_DIMENSIONS } from '../lib/types';
import { CARD_THEMES, SLIDE_GLOWS } from '../lib/themes';

interface CardChromeProps {
  slideType: SlideType;
  aspect: CardAspect;
  theme: CardTheme;
  year: number;
  slideIndex: string;
  eyebrow: string;
  darkOverride?: boolean;
  hideChromeHeader?: boolean;
  hideChromeFooter?: boolean;
  children: ReactNode;
}

export function CardChrome({
  slideType,
  aspect,
  theme,
  year,
  slideIndex,
  eyebrow,
  darkOverride = false,
  hideChromeHeader = false,
  hideChromeFooter = false,
  children,
}: CardChromeProps) {
  const dims = ARTBOARD_DIMENSIONS[aspect];
  const tokens = CARD_THEMES[theme];
  const glow = SLIDE_GLOWS[slideType][theme];
  const isCompact = aspect === '16:9';
  const isSquare = aspect === '1:1';

  const bgStyle = darkOverride
    ? theme === 'terminal'
      ? 'linear-gradient(165deg, #020806 0%, #04120c 52%, #020604 100%)'
      : 'linear-gradient(165deg, #050713 0%, #0b1026 52%, #060916 100%)'
    : tokens.cardBg;

  const padX = isCompact ? 34 : isSquare ? 32 : 28;
  const padTop = isCompact ? 24 : isSquare ? 26 : 30;
  const padBottom = isCompact ? 20 : isSquare ? 22 : 24;

  return (
    <div
      style={{
        width: dims.width,
        height: dims.height,
        background: bgStyle,
        color: darkOverride ? '#f8fafc' : tokens.textPrimary,
      }}
      className="relative overflow-hidden select-none flex flex-col"
    >
      {/* Ambient radial light orbs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-20 rounded-full"
        style={{
          width: isCompact ? 360 : 320,
          height: isCompact ? 360 : 320,
          background: `radial-gradient(circle, ${glow.primary} 0%, transparent 70%)`,
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 -right-24 rounded-full"
        style={{
          width: isCompact ? 380 : 340,
          height: isCompact ? 380 : 340,
          background: `radial-gradient(circle, ${glow.secondary} 0%, transparent 72%)`,
        }}
      />

      {/* Subtle architectural grid for terminal / midnight, crisp print inset frame for editorial */}
      {theme === 'terminal' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'linear-gradient(rgba(52,245,122,0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(52,245,122,0.045) 1px, transparent 1px)',
            backgroundSize: '28px 28px',
          }}
        />
      )}

      {theme === 'editorial' && !darkOverride && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-3 rounded-[10px]"
          style={{
            border: '1px solid rgba(20, 20, 19, 0.11)',
          }}
        />
      )}

      {theme === 'editorial' && darkOverride && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-3 rounded-[10px]"
          style={{
            border: '1px solid rgba(250, 247, 240, 0.18)',
          }}
        />
      )}

      {/* Main Content Container */}
      <div
        className="relative z-10 flex-1 flex flex-col min-h-0"
        style={{
          paddingLeft: padX,
          paddingRight: padX,
          paddingTop: padTop,
          paddingBottom: padBottom,
        }}
      >
        {!hideChromeHeader && (
          <div className="flex items-center justify-between gap-2 shrink-0 mb-3">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="font-mono-tech text-[10px] font-semibold tracking-[0.12em] px-2 py-0.5 rounded-full shrink-0"
                style={{
                  background: darkOverride ? 'rgba(255,255,255,0.08)' : tokens.surfaceStrong,
                  border: `1px solid ${darkOverride ? 'rgba(255,255,255,0.14)' : tokens.border}`,
                  color: darkOverride ? '#cbd5e1' : tokens.textSecondary,
                }}
              >
                {slideIndex}
              </span>
              <span
                className="font-mono-tech text-[10px] uppercase tracking-[0.1em] font-medium truncate"
                style={{ color: darkOverride ? '#94a3b8' : tokens.textMuted }}
              >
                {eyebrow}
              </span>
            </div>
            <span
              className="font-mono-tech text-[10px] tracking-[0.12em] uppercase shrink-0"
              style={{ color: darkOverride ? 'rgba(148,163,184,0.75)' : tokens.textMuted }}
            >
              VIBE {year}
            </span>
          </div>
        )}

        <div className="flex-1 flex flex-col min-h-0">{children}</div>

        {!hideChromeFooter && (
          <div
            className="shrink-0 mt-3 pt-2.5 flex items-center justify-between text-[10px] font-mono-tech tracking-[0.14em]"
            style={{
              borderTop: `1px solid ${darkOverride ? 'rgba(255,255,255,0.10)' : tokens.border}`,
              color: darkOverride ? 'rgba(148,163,184,0.72)' : tokens.textMuted,
            }}
          >
            <span>VIBE WRAPPED // {year}</span>
            <span>LOCAL-FIRST AI CODING RECAP</span>
          </div>
        )}
      </div>
    </div>
  );
}
