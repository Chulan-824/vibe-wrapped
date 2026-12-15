import type { SlideType, WrappedReportData } from '@vibe-wrapped/shared';

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('zh-CN').format(Math.round(value));
}

export function formatDecimal(value: number, digits = 1): string {
  return value.toFixed(digits);
}

export function formatTokensZh(tokens: number): string {
  if (tokens >= 100_000_000) {
    return `${(tokens / 100_000_000).toFixed(2)} 亿`;
  }
  if (tokens >= 10_000) {
    return `${(tokens / 10_000).toFixed(1)} 万`;
  }
  return formatNumber(tokens);
}

export function formatCharsZh(chars: number): string {
  if (chars >= 10_000) {
    return `${(chars / 10_000).toFixed(1)} 万字`;
  }
  return `${formatNumber(chars)} 字`;
}

export function formatDateRange(start: string, end: string): string {
  return `${start.replaceAll('-', '.')} — ${end.replaceAll('-', '.')}`;
}

export function formatShortDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${Number(parts[1])}月${Number(parts[2])}日`;
}

export function formatMonthZh(yearMonth: string): string {
  const parts = yearMonth.split('-');
  if (parts.length < 2) return yearMonth;
  return `${Number(parts[1])} 月`;
}

export function formatHourRange(hour: number): string {
  const start = String(hour).padStart(2, '0');
  const end = String((hour + 1) % 24).padStart(2, '0');
  return `${start}:00 - ${end}:00`;
}

export function resolveProjectName(
  projectName: string,
  projectAlias: string,
  privacyMask: boolean
): string {
  return privacyMask ? projectAlias : projectName;
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return `rgba(148, 163, 184, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function formatSlideIndex(
  data: WrappedReportData,
  slideType: SlideType,
  fallbackIndex: number,
  fallbackTotal = 10
): string {
  const enabled = data.cardsManifest?.filter((item) => item.enabled) ?? [];
  if (enabled.length > 0) {
    const idx = enabled.findIndex((item) => item.type === slideType);
    if (idx >= 0) {
      return `${String(idx + 1).padStart(2, '0')} / ${String(enabled.length).padStart(2, '0')}`;
    }
  }
  return `${String(fallbackIndex).padStart(2, '0')} / ${String(fallbackTotal).padStart(2, '0')}`;
}
