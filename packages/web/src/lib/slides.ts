import type { ComponentType } from 'react';
import type { SlideType, WrappedReportData } from '@vibe-wrapped/shared';
import type { WrappedCardProps } from './types';
import { CoverCard } from '../components/cards/CoverCard';
import { OverviewCard } from '../components/cards/OverviewCard';
import { HeatmapCard } from '../components/cards/HeatmapCard';
import { CircadianCard } from '../components/cards/CircadianCard';
import { LateNightCard } from '../components/cards/LateNightCard';
import { VocabularyCard } from '../components/cards/VocabularyCard';
import { ThemesCard } from '../components/cards/ThemesCard';
import { DebugStoryCard } from '../components/cards/DebugStoryCard';
import { HumanMomentsCard } from '../components/cards/HumanMomentsCard';
import { SummaryPosterCard } from '../components/cards/SummaryPosterCard';

export interface SlideDefinition {
  type: SlideType;
  title: string;
  slug: string;
  Component: ComponentType<WrappedCardProps>;
}

export const SLIDE_REGISTRY: Record<SlideType, SlideDefinition> = {
  cover: {
    type: 'cover',
    title: '年度开篇',
    slug: '01-cover',
    Component: CoverCard,
  },
  overview: {
    type: 'overview',
    title: '年度总览与 AI 搭档',
    slug: '02-overview',
    Component: OverviewCard,
  },
  heatmap: {
    type: 'heatmap',
    title: '365 天编程热力图',
    slug: '03-heatmap',
    Component: HeatmapCard,
  },
  circadian: {
    type: 'circadian',
    title: '24 小时生物钟',
    slug: '04-circadian',
    Component: CircadianCard,
  },
  late_night: {
    type: 'late_night',
    title: '深夜最晚 Coding 时刻',
    slug: '05-late-night',
    Component: LateNightCard,
  },
  vocabulary: {
    type: 'vocabulary',
    title: '年度高频词与 AI 口头禅',
    slug: '06-vocabulary',
    Component: VocabularyCard,
  },
  themes: {
    type: 'themes',
    title: '年度探索方向',
    slug: '07-themes',
    Component: ThemesCard,
  },
  debug_story: {
    type: 'debug_story',
    title: '硬核排障三幕剧',
    slug: '08-debug-story',
    Component: DebugStoryCard,
  },
  human_moments: {
    type: 'human_moments',
    title: '有趣人类发言录',
    slug: '09-human-moments',
    Component: HumanMomentsCard,
  },
  summary_poster: {
    type: 'summary_poster',
    title: '年度编程人格海报',
    slug: '10-summary-poster',
    Component: SummaryPosterCard,
  },
};

export const CANONICAL_SLIDE_ORDER: SlideType[] = [
  'cover',
  'overview',
  'heatmap',
  'circadian',
  'late_night',
  'vocabulary',
  'themes',
  'debug_story',
  'human_moments',
  'summary_poster',
];

export function resolveSlides(data: WrappedReportData): SlideDefinition[] {
  const manifest = data.cardsManifest?.filter((item) => item.enabled);
  if (!manifest || manifest.length === 0) {
    return CANONICAL_SLIDE_ORDER.map((t) => SLIDE_REGISTRY[t]);
  }
  const resolved: SlideDefinition[] = [];
  const seen = new Set<SlideType>();
  for (const entry of manifest) {
    const def = SLIDE_REGISTRY[entry.type];
    if (def && !seen.has(entry.type)) {
      resolved.push({
        ...def,
        title: entry.title || def.title,
      });
      seen.add(entry.type);
    }
  }
  return resolved.length > 0 ? resolved : CANONICAL_SLIDE_ORDER.map((t) => SLIDE_REGISTRY[t]);
}
