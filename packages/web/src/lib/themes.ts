import type { CardTheme, SlideType } from '@vibe-wrapped/shared';

export interface ThemeTokens {
  id: CardTheme;
  label: string;
  swatch: string;
  swatchRing: string;
  isDark: boolean;
  /** Card canvas background CSS */
  cardBg: string;
  /** Solid fallback color for PNG export */
  exportBg: string;
  /** Inner panel surface */
  surface: string;
  surfaceStrong: string;
  /** Border hairlines */
  border: string;
  borderStrong: string;
  /** Typography colors */
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  /** Accent triad */
  accent: string;
  accentSecondary: string;
  accentTertiary: string;
  accentSoft: string;
  accentText: string;
  /** 5-level heatmap scale (0..4) */
  heatmapLevels: [string, string, string, string, string];
  /** Vocabulary category colors */
  categoryColors: {
    stack: { bg: string; border: string; text: string; dot: string };
    action: { bg: string; border: string; text: string; dot: string };
    domain: { bg: string; border: string; text: string; dot: string };
  };
  /** Chart stroke/grid */
  gridLine: string;
  /** Optional subtle grid pattern */
  patternOpacity: number;
  /** Font style bias */
  useMonoHeadings: boolean;
  useSerifAccents: boolean;
}

export const CARD_THEMES: Record<CardTheme, ThemeTokens> = {
  midnight: {
    id: 'midnight',
    label: '午夜流光',
    swatch: 'linear-gradient(135deg, #0b1026 0%, #34d399 55%, #818cf8 100%)',
    swatchRing: '#34d399',
    isDark: true,
    cardBg: 'linear-gradient(160deg, #090b18 0%, #0d1229 52%, #080a14 100%)',
    exportBg: '#090b18',
    surface: 'rgba(255, 255, 255, 0.048)',
    surfaceStrong: 'rgba(255, 255, 255, 0.088)',
    border: 'rgba(255, 255, 255, 0.10)',
    borderStrong: 'rgba(255, 255, 255, 0.18)',
    textPrimary: '#f8fafc',
    textSecondary: '#cbd5e1',
    textMuted: '#7c8aa5',
    accent: '#34d399',
    accentSecondary: '#38bdf8',
    accentTertiary: '#a78bfa',
    accentSoft: 'rgba(52, 211, 153, 0.14)',
    accentText: '#6ee7b7',
    heatmapLevels: ['#15192e', '#0d4a36', '#0f7a53', '#22b573', '#4ade80'],
    categoryColors: {
      stack: {
        bg: 'rgba(56, 189, 248, 0.13)',
        border: 'rgba(56, 189, 248, 0.34)',
        text: '#7dd3fc',
        dot: '#38bdf8',
      },
      action: {
        bg: 'rgba(52, 211, 153, 0.13)',
        border: 'rgba(52, 211, 153, 0.34)',
        text: '#6ee7b7',
        dot: '#34d399',
      },
      domain: {
        bg: 'rgba(167, 139, 250, 0.14)',
        border: 'rgba(167, 139, 250, 0.34)',
        text: '#c4b5fd',
        dot: '#a78bfa',
      },
    },
    gridLine: 'rgba(148, 163, 184, 0.14)',
    patternOpacity: 0.08,
    useMonoHeadings: false,
    useSerifAccents: false,
  },
  editorial: {
    id: 'editorial',
    label: '画报白纸',
    swatch: 'linear-gradient(135deg, #f6f1e7 0%, #f6f1e7 55%, #d9480f 100%)',
    swatchRing: '#d9480f',
    isDark: false,
    cardBg: 'linear-gradient(165deg, #faf7f0 0%, #f3ede0 58%, #ece4d3 100%)',
    exportBg: '#f6f1e7',
    surface: 'rgba(255, 255, 255, 0.72)',
    surfaceStrong: 'rgba(255, 255, 255, 0.92)',
    border: 'rgba(20, 20, 19, 0.12)',
    borderStrong: 'rgba(20, 20, 19, 0.24)',
    textPrimary: '#141413',
    textSecondary: '#3f3d38',
    textMuted: '#726d63',
    accent: '#d9480f',
    accentSecondary: '#1d4ed8',
    accentTertiary: '#0f766e',
    accentSoft: 'rgba(217, 72, 15, 0.10)',
    accentText: '#b83b0a',
    heatmapLevels: ['#e4ddd0', '#fdba74', '#f97316', '#dc4c0f', '#9a3412'],
    categoryColors: {
      stack: {
        bg: 'rgba(29, 78, 216, 0.08)',
        border: 'rgba(29, 78, 216, 0.28)',
        text: '#1e40af',
        dot: '#2563eb',
      },
      action: {
        bg: 'rgba(217, 72, 15, 0.09)',
        border: 'rgba(217, 72, 15, 0.30)',
        text: '#b83b0a',
        dot: '#d9480f',
      },
      domain: {
        bg: 'rgba(15, 118, 110, 0.09)',
        border: 'rgba(15, 118, 110, 0.28)',
        text: '#115e59',
        dot: '#0f766e',
      },
    },
    gridLine: 'rgba(20, 20, 19, 0.10)',
    patternOpacity: 0.04,
    useMonoHeadings: false,
    useSerifAccents: true,
  },
  terminal: {
    id: 'terminal',
    label: '终端绿',
    swatch: 'linear-gradient(135deg, #050d08 0%, #0a2414 50%, #34f57a 100%)',
    swatchRing: '#34f57a',
    isDark: true,
    cardBg: 'linear-gradient(160deg, #040906 0%, #07130c 55%, #030705 100%)',
    exportBg: '#040906',
    surface: 'rgba(52, 245, 122, 0.045)',
    surfaceStrong: 'rgba(52, 245, 122, 0.095)',
    border: 'rgba(52, 245, 122, 0.20)',
    borderStrong: 'rgba(52, 245, 122, 0.38)',
    textPrimary: '#e2ffe9',
    textSecondary: '#a3e4b8',
    textMuted: '#58946d',
    accent: '#34f57a',
    accentSecondary: '#22d3ee',
    accentTertiary: '#facc15',
    accentSoft: 'rgba(52, 245, 122, 0.14)',
    accentText: '#4ade80',
    heatmapLevels: ['#0b1c12', '#104424', '#16753a', '#22b859', '#4dff8e'],
    categoryColors: {
      stack: {
        bg: 'rgba(34, 211, 238, 0.10)',
        border: 'rgba(34, 211, 238, 0.34)',
        text: '#67e8f9',
        dot: '#22d3ee',
      },
      action: {
        bg: 'rgba(52, 245, 122, 0.11)',
        border: 'rgba(52, 245, 122, 0.36)',
        text: '#4ade80',
        dot: '#34f57a',
      },
      domain: {
        bg: 'rgba(250, 204, 21, 0.10)',
        border: 'rgba(250, 204, 21, 0.34)',
        text: '#fde047',
        dot: '#facc15',
      },
    },
    gridLine: 'rgba(52, 245, 122, 0.14)',
    patternOpacity: 0.12,
    useMonoHeadings: true,
    useSerifAccents: false,
  },
};

export const THEME_ORDER: CardTheme[] = ['midnight', 'editorial', 'terminal'];

export interface SlideGlowPalette {
  primary: string;
  secondary: string;
  backdrop: string;
}

export const SLIDE_GLOWS: Record<SlideType, Record<CardTheme, SlideGlowPalette>> = {
  cover: {
    midnight: { primary: 'rgba(52, 211, 153, 0.26)', secondary: 'rgba(56, 189, 248, 0.22)', backdrop: 'rgba(16, 185, 129, 0.22)' },
    editorial: { primary: 'rgba(217, 72, 15, 0.14)', secondary: 'rgba(29, 78, 216, 0.10)', backdrop: 'rgba(217, 72, 15, 0.14)' },
    terminal: { primary: 'rgba(52, 245, 122, 0.22)', secondary: 'rgba(34, 211, 238, 0.14)', backdrop: 'rgba(34, 197, 94, 0.20)' },
  },
  overview: {
    midnight: { primary: 'rgba(56, 189, 248, 0.24)', secondary: 'rgba(167, 139, 250, 0.22)', backdrop: 'rgba(56, 189, 248, 0.20)' },
    editorial: { primary: 'rgba(29, 78, 216, 0.12)', secondary: 'rgba(217, 72, 15, 0.10)', backdrop: 'rgba(37, 99, 235, 0.12)' },
    terminal: { primary: 'rgba(34, 211, 238, 0.18)', secondary: 'rgba(52, 245, 122, 0.16)', backdrop: 'rgba(34, 211, 238, 0.18)' },
  },
  heatmap: {
    midnight: { primary: 'rgba(34, 197, 94, 0.24)', secondary: 'rgba(20, 184, 166, 0.18)', backdrop: 'rgba(34, 197, 94, 0.20)' },
    editorial: { primary: 'rgba(234, 88, 12, 0.13)', secondary: 'rgba(245, 158, 11, 0.10)', backdrop: 'rgba(234, 88, 12, 0.13)' },
    terminal: { primary: 'rgba(52, 245, 122, 0.24)', secondary: 'rgba(22, 163, 74, 0.18)', backdrop: 'rgba(52, 245, 122, 0.22)' },
  },
  circadian: {
    midnight: { primary: 'rgba(129, 140, 248, 0.26)', secondary: 'rgba(245, 158, 11, 0.18)', backdrop: 'rgba(99, 102, 241, 0.22)' },
    editorial: { primary: 'rgba(15, 118, 110, 0.13)', secondary: 'rgba(217, 72, 15, 0.10)', backdrop: 'rgba(15, 118, 110, 0.13)' },
    terminal: { primary: 'rgba(250, 204, 21, 0.16)', secondary: 'rgba(52, 245, 122, 0.18)', backdrop: 'rgba(234, 179, 8, 0.16)' },
  },
  late_night: {
    midnight: { primary: 'rgba(99, 102, 241, 0.30)', secondary: 'rgba(251, 191, 36, 0.16)', backdrop: 'rgba(79, 70, 229, 0.28)' },
    editorial: { primary: 'rgba(99, 102, 241, 0.22)', secondary: 'rgba(251, 191, 36, 0.16)', backdrop: 'rgba(49, 46, 129, 0.20)' },
    terminal: { primary: 'rgba(34, 211, 238, 0.20)', secondary: 'rgba(52, 245, 122, 0.16)', backdrop: 'rgba(14, 116, 144, 0.22)' },
  },
  vocabulary: {
    midnight: { primary: 'rgba(232, 121, 249, 0.22)', secondary: 'rgba(56, 189, 248, 0.22)', backdrop: 'rgba(192, 132, 252, 0.20)' },
    editorial: { primary: 'rgba(217, 72, 15, 0.12)', secondary: 'rgba(15, 118, 110, 0.11)', backdrop: 'rgba(217, 72, 15, 0.12)' },
    terminal: { primary: 'rgba(52, 245, 122, 0.20)', secondary: 'rgba(250, 204, 21, 0.14)', backdrop: 'rgba(52, 245, 122, 0.18)' },
  },
  themes: {
    midnight: { primary: 'rgba(52, 211, 153, 0.24)', secondary: 'rgba(56, 189, 248, 0.24)', backdrop: 'rgba(20, 184, 166, 0.22)' },
    editorial: { primary: 'rgba(15, 118, 110, 0.13)', secondary: 'rgba(29, 78, 216, 0.11)', backdrop: 'rgba(15, 118, 110, 0.13)' },
    terminal: { primary: 'rgba(52, 245, 122, 0.22)', secondary: 'rgba(34, 211, 238, 0.18)', backdrop: 'rgba(34, 211, 238, 0.18)' },
  },
  debug_story: {
    midnight: { primary: 'rgba(244, 63, 94, 0.24)', secondary: 'rgba(245, 158, 11, 0.20)', backdrop: 'rgba(225, 29, 72, 0.20)' },
    editorial: { primary: 'rgba(217, 72, 15, 0.14)', secondary: 'rgba(180, 83, 9, 0.11)', backdrop: 'rgba(217, 72, 15, 0.14)' },
    terminal: { primary: 'rgba(250, 204, 21, 0.18)', secondary: 'rgba(52, 245, 122, 0.18)', backdrop: 'rgba(234, 179, 8, 0.18)' },
  },
  human_moments: {
    midnight: { primary: 'rgba(251, 191, 36, 0.22)', secondary: 'rgba(244, 114, 182, 0.22)', backdrop: 'rgba(245, 158, 11, 0.18)' },
    editorial: { primary: 'rgba(217, 72, 15, 0.12)', secondary: 'rgba(29, 78, 216, 0.10)', backdrop: 'rgba(217, 72, 15, 0.12)' },
    terminal: { primary: 'rgba(34, 211, 238, 0.18)', secondary: 'rgba(52, 245, 122, 0.20)', backdrop: 'rgba(52, 245, 122, 0.18)' },
  },
  summary_poster: {
    midnight: { primary: 'rgba(52, 211, 153, 0.28)', secondary: 'rgba(167, 139, 250, 0.26)', backdrop: 'rgba(52, 211, 153, 0.24)' },
    editorial: { primary: 'rgba(217, 72, 15, 0.15)', secondary: 'rgba(29, 78, 216, 0.11)', backdrop: 'rgba(217, 72, 15, 0.15)' },
    terminal: { primary: 'rgba(52, 245, 122, 0.26)', secondary: 'rgba(34, 211, 238, 0.18)', backdrop: 'rgba(52, 245, 122, 0.24)' },
  },
};
