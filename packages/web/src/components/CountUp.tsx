import { useEffect, useState } from 'react';
import { formatNumber } from '../lib/format';

interface CountUpProps {
  value: number;
  mode: 'story' | 'export';
  durationMs?: number;
  decimals?: number;
  formatter?: (val: number) => string;
  className?: string;
}

export function CountUp({
  value,
  mode,
  durationMs = 880,
  decimals = 0,
  formatter,
  className,
}: CountUpProps) {
  const [displayValue, setDisplayValue] = useState<number>(mode === 'export' ? value : 0);

  useEffect(() => {
    if (mode === 'export') {
      setDisplayValue(value);
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setDisplayValue(value);
      return;
    }

    let rafId = 0;
    const start = performance.now();

    const step = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(value * eased);
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        setDisplayValue(value);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [value, mode, durationMs]);

  const rendered = formatter
    ? formatter(displayValue)
    : decimals > 0
      ? displayValue.toFixed(decimals)
      : formatNumber(displayValue);

  return <span className={`tabular-nums ${className ?? ''}`}>{rendered}</span>;
}
