import type { CardAspect, CardTheme, WrappedReportData } from '@vibe-wrapped/shared';

export interface WrappedCardProps {
  data: WrappedReportData;
  mode: 'story' | 'export';
  aspect: CardAspect;
  theme: CardTheme;
  privacyMask: boolean;
}

export interface ArtboardDimensions {
  width: number;
  height: number;
}

export const ARTBOARD_DIMENSIONS: Record<CardAspect, ArtboardDimensions> = {
  '9:16': { width: 432, height: 768 },
  '1:1': { width: 600, height: 600 },
  '16:9': { width: 800, height: 450 },
};

export const ASPECT_LABELS: Record<CardAspect, { label: string; short: string }> = {
  '9:16': { label: '9:16 竖版海报', short: '9:16' },
  '1:1': { label: '1:1 方图', short: '1:1' },
  '16:9': { label: '16:9 横版', short: '16:9' },
};
