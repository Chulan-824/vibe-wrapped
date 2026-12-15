import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { CardAspect } from '@vibe-wrapped/shared';
import { ARTBOARD_DIMENSIONS } from '../lib/types';

interface CardStageProps {
  aspect: CardAspect;
  fit: 'contain' | 'width';
  className?: string;
  children: ReactNode;
}

/**
 * Scales a fixed logical artboard (432x768, 600x600, 800x450) crisply
 * into any responsive parent container with zero clipping or overflow.
 */
export function CardStage({ aspect, fit, className = '', children }: CardStageProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const dims = ARTBOARD_DIMENSIONS[aspect];
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return;
      if (fit === 'width') {
        setScale(rect.width / dims.width);
      } else {
        if (rect.height <= 0) return;
        setScale(Math.min(rect.width / dims.width, rect.height / dims.height));
      }
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [dims.width, dims.height, fit]);

  if (fit === 'width') {
    return (
      <div
        ref={containerRef}
        className={`relative w-full overflow-hidden ${className}`}
        style={{ aspectRatio: `${dims.width} / ${dims.height}` }}
      >
        <div
          style={{
            width: dims.width,
            height: dims.height,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
          }}
        >
          {children}
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className={`relative w-full h-full flex items-center justify-center ${className}`}>
      <div
        className="relative overflow-hidden"
        style={{
          width: dims.width * scale,
          height: dims.height * scale,
        }}
      >
        <div
          style={{
            width: dims.width,
            height: dims.height,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
