import {
  AGENT_COLORS,
  AGENT_LABELS,
  type AgentSource,
  type CardTheme,
  type WrappedReportData,
} from './schema.js';

export interface SvgPosterOptions {
  theme?: CardTheme;
  privacyMask?: boolean;
  aspect?: '9:16' | '16:9' | 'long';
}

const FONT_POSTER =
  "'Barlow Semi Condensed', 'DIN Condensed', 'Plus Jakarta Sans', 'PingFang SC', 'Noto Sans SC', sans-serif";
const FONT_SANS =
  "'Plus Jakarta Sans', 'PingFang SC', 'Noto Sans SC', -apple-system, BlinkMacSystemFont, sans-serif";
const FONT_MONO =
  "'JetBrains Mono', 'SF Mono', ui-monospace, SFMono-Regular, Menlo, monospace";
const FONT_SERIF = "'Instrument Serif', 'Songti SC', 'Noto Serif SC', Georgia, serif";

interface PillTone {
  fill: string;
  fillOpacity: number;
  stroke: string;
  strokeOpacity: number;
  text: string;
  dot: string;
}

interface SvgThemePalette {
  id: CardTheme;
  isDark: boolean;
  bgStops: [string, string, string];
  glow1: { color: string; opacity: number };
  glow2: { color: string; opacity: number };
  glow3: { color: string; opacity: number };
  gridStroke: string;
  gridOpacity: number;
  panelFill: string;
  panelOpacity: number;
  panelStrongFill: string;
  panelStrongOpacity: number;
  border: string;
  borderOpacity: number;
  borderStrong: string;
  borderStrongOpacity: number;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentSecondary: string;
  accentTertiary: string;
  accentWarm: string;
  heatmapLevels: [string, string, string, string, string];
  categories: {
    stack: PillTone;
    action: PillTone;
    domain: PillTone;
  };
  useMonoTitles: boolean;
  useSerifQuotes: boolean;
}

const SVG_THEMES: Record<CardTheme, SvgThemePalette> = {
  midnight: {
    id: 'midnight',
    isDark: true,
    bgStops: ['#070a16', '#0d132b', '#060913'],
    glow1: { color: '#34d399', opacity: 0.24 },
    glow2: { color: '#38bdf8', opacity: 0.18 },
    glow3: { color: '#a78bfa', opacity: 0.22 },
    gridStroke: '#94a3b8',
    gridOpacity: 0.055,
    panelFill: '#ffffff',
    panelOpacity: 0.048,
    panelStrongFill: '#ffffff',
    panelStrongOpacity: 0.088,
    border: '#ffffff',
    borderOpacity: 0.11,
    borderStrong: '#ffffff',
    borderStrongOpacity: 0.2,
    textPrimary: '#f8fafc',
    textSecondary: '#cbd5e1',
    textMuted: '#8190aa',
    accent: '#34d399',
    accentSecondary: '#38bdf8',
    accentTertiary: '#a78bfa',
    accentWarm: '#fbbf24',
    heatmapLevels: ['#151a30', '#0d4a36', '#0f7a53', '#22b573', '#4ade80'],
    categories: {
      stack: {
        fill: '#38bdf8',
        fillOpacity: 0.14,
        stroke: '#38bdf8',
        strokeOpacity: 0.36,
        text: '#7dd3fc',
        dot: '#38bdf8',
      },
      action: {
        fill: '#34d399',
        fillOpacity: 0.14,
        stroke: '#34d399',
        strokeOpacity: 0.36,
        text: '#6ee7b7',
        dot: '#34d399',
      },
      domain: {
        fill: '#a78bfa',
        fillOpacity: 0.15,
        stroke: '#a78bfa',
        strokeOpacity: 0.36,
        text: '#c4b5fd',
        dot: '#a78bfa',
      },
    },
    useMonoTitles: false,
    useSerifQuotes: false,
  },
  editorial: {
    id: 'editorial',
    isDark: false,
    bgStops: ['#fbf8f1', '#f3ede0', '#eae1ce'],
    glow1: { color: '#d9480f', opacity: 0.13 },
    glow2: { color: '#1d4ed8', opacity: 0.09 },
    glow3: { color: '#0f766e', opacity: 0.1 },
    gridStroke: '#141413',
    gridOpacity: 0.045,
    panelFill: '#ffffff',
    panelOpacity: 0.72,
    panelStrongFill: '#ffffff',
    panelStrongOpacity: 0.9,
    border: '#141413',
    borderOpacity: 0.13,
    borderStrong: '#141413',
    borderStrongOpacity: 0.24,
    textPrimary: '#141413',
    textSecondary: '#3f3d38',
    textMuted: '#6e695f',
    accent: '#d9480f',
    accentSecondary: '#1d4ed8',
    accentTertiary: '#0f766e',
    accentWarm: '#b45309',
    heatmapLevels: ['#e3dcd0', '#fdba74', '#f97316', '#dc4c0f', '#9a3412'],
    categories: {
      stack: {
        fill: '#1d4ed8',
        fillOpacity: 0.08,
        stroke: '#1d4ed8',
        strokeOpacity: 0.28,
        text: '#1e40af',
        dot: '#2563eb',
      },
      action: {
        fill: '#d9480f',
        fillOpacity: 0.09,
        stroke: '#d9480f',
        strokeOpacity: 0.3,
        text: '#b83b0a',
        dot: '#d9480f',
      },
      domain: {
        fill: '#0f766e',
        fillOpacity: 0.09,
        stroke: '#0f766e',
        strokeOpacity: 0.28,
        text: '#115e59',
        dot: '#0f766e',
      },
    },
    useMonoTitles: false,
    useSerifQuotes: true,
  },
  terminal: {
    id: 'terminal',
    isDark: true,
    bgStops: ['#030805', '#07140d', '#020604'],
    glow1: { color: '#34f57a', opacity: 0.2 },
    glow2: { color: '#22d3ee', opacity: 0.14 },
    glow3: { color: '#facc15', opacity: 0.12 },
    gridStroke: '#34f57a',
    gridOpacity: 0.07,
    panelFill: '#34f57a',
    panelOpacity: 0.045,
    panelStrongFill: '#34f57a',
    panelStrongOpacity: 0.09,
    border: '#34f57a',
    borderOpacity: 0.24,
    borderStrong: '#34f57a',
    borderStrongOpacity: 0.45,
    textPrimary: '#e2ffe9',
    textSecondary: '#a3e4b8',
    textMuted: '#5c9c72',
    accent: '#34f57a',
    accentSecondary: '#22d3ee',
    accentTertiary: '#facc15',
    accentWarm: '#fb923c',
    heatmapLevels: ['#0b1c12', '#104424', '#16753a', '#22b859', '#4dff8e'],
    categories: {
      stack: {
        fill: '#22d3ee',
        fillOpacity: 0.11,
        stroke: '#22d3ee',
        strokeOpacity: 0.36,
        text: '#67e8f9',
        dot: '#22d3ee',
      },
      action: {
        fill: '#34f57a',
        fillOpacity: 0.12,
        stroke: '#34f57a',
        strokeOpacity: 0.38,
        text: '#4ade80',
        dot: '#34f57a',
      },
      domain: {
        fill: '#facc15',
        fillOpacity: 0.11,
        stroke: '#facc15',
        strokeOpacity: 0.36,
        text: '#fde047',
        dot: '#facc15',
      },
    },
    useMonoTitles: true,
    useSerifQuotes: false,
  },
};

function escapeXml(raw: string): string {
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function safeHexColor(color: string | undefined, fallback: string): string {
  if (!color) return fallback;
  const trimmed = color.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed) || /^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

function charVisualUnits(ch: string): number {
  const code = ch.codePointAt(0) ?? 0;
  if (code >= 0x2e80) return 1.0;
  if (code >= 0x41 && code <= 0x5a) return 0.64;
  if (ch === ' ' || ch === '.' || ch === ',' || ch === ':' || ch === 'i' || ch === 'l') {
    return 0.34;
  }
  return 0.54;
}

function measureVisualUnits(text: string): number {
  let total = 0;
  for (const ch of text) {
    total += charVisualUnits(ch);
  }
  return total;
}

function truncateText(text: string, maxUnits: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (measureVisualUnits(clean) <= maxUnits) return clean;
  let acc = 0;
  let out = '';
  const limit = Math.max(2, maxUnits - 1.1);
  for (const ch of clean) {
    const w = charVisualUnits(ch);
    if (acc + w > limit) break;
    out += ch;
    acc += w;
  }
  return `${out.trimEnd()}…`;
}

function wrapText(text: string, maxUnitsPerLine: number, maxLines: number): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const lines: string[] = [];
  let current = '';
  let currentUnits = 0;

  const chars = Array.from(clean);
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const w = charVisualUnits(ch);

    if (currentUnits + w > maxUnitsPerLine && current.length > 0) {
      if (lines.length === maxLines - 1) {
        lines.push(truncateText(current + chars.slice(i).join(''), maxUnitsPerLine));
        return lines;
      }
      // Prefer breaking on an ASCII space near the end of the line
      const lastSpace = current.lastIndexOf(' ');
      if (lastSpace > Math.floor(current.length * 0.55) && ch !== ' ') {
        lines.push(current.slice(0, lastSpace).trimEnd());
        const carry = current.slice(lastSpace + 1) + ch;
        current = carry.trimStart();
        currentUnits = measureVisualUnits(current);
      } else {
        lines.push(current.trimEnd());
        current = ch === ' ' ? '' : ch;
        currentUnits = current ? w : 0;
      }
    } else {
      if (current.length === 0 && ch === ' ') continue;
      current += ch;
      currentUnits += w;
    }
  }

  if (current.trim().length > 0 && lines.length < maxLines) {
    lines.push(current.trim());
  }
  return lines;
}

function formatNum(value: number): string {
  return Math.round(value).toLocaleString('en-US');
}

function formatTokensZh(tokens: number): string {
  if (tokens >= 100_000_000) return `${(tokens / 100_000_000).toFixed(2)} 亿`;
  if (tokens >= 10_000) return `${(tokens / 10_000).toFixed(1)} 万`;
  return formatNum(tokens);
}

function formatCharsZh(chars: number): string {
  if (chars >= 10_000) return `${(chars / 10_000).toFixed(1)} 万字`;
  return `${formatNum(chars)} 字`;
}

function formatDateRange(start: string, end: string): string {
  return `${start.replace(/-/g, '.')} — ${end.replace(/-/g, '.')}`;
}

function formatShortDate(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${Number(parts[1])}月${Number(parts[2])}日`;
}

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildProjectAliasReplacer(
  data: WrappedReportData,
  privacyMask: boolean
): (input: string) => string {
  if (!privacyMask) return (input) => input;

  const pairs = new Map<string, string>();
  for (const p of data.overview.topProjects) {
    if (p.projectName && p.projectName.length >= 2 && p.projectAlias) {
      pairs.set(p.projectName, p.projectAlias);
    }
  }
  if (data.lateNightRecord.projectName && data.lateNightRecord.projectAlias) {
    pairs.set(data.lateNightRecord.projectName, data.lateNightRecord.projectAlias);
  }
  if (data.narrative?.debugStory.projectName && data.narrative.debugStory.projectAlias) {
    pairs.set(data.narrative.debugStory.projectName, data.narrative.debugStory.projectAlias);
  }

  const ordered = Array.from(pairs.entries()).sort((a, b) => b[0].length - a[0].length);
  if (ordered.length === 0) return (input) => input;

  return (input: string) => {
    let result = input;
    for (const [realName, alias] of ordered) {
      if (realName === alias) continue;
      result = result.replace(new RegExp(escapeRegExp(realName), 'gi'), alias);
    }
    return result;
  };
}

interface ThemeDisplayRow {
  title: string;
  subtitle: string;
  sharePct: number;
  metaRight: string;
  color: string;
}

function resolveThemeRows(
  data: WrappedReportData,
  theme: SvgThemePalette,
  maskText: (s: string) => string
): { heading: string; eyebrow: string; rows: ThemeDisplayRow[] } {
  const fallbackColors = [
    theme.accent,
    theme.accentSecondary,
    theme.accentTertiary,
    theme.accentWarm,
  ];

  if (data.narrative && data.narrative.themes.length > 0) {
    return {
      heading: '年度探索方向',
      eyebrow: 'TOP THEMES',
      rows: data.narrative.themes.slice(0, 4).map((item, idx) => ({
        title: maskText(item.title),
        subtitle: maskText(item.tagline),
        sharePct: item.sharePct,
        metaRight: `${item.sessionCount} 场`,
        color: safeHexColor(item.colorToken, fallbackColors[idx % fallbackColors.length]),
      })),
    };
  }

  const breakdown = data.overview.agentBreakdown.slice(0, 4);
  return {
    heading: '多 Agent 协作分布',
    eyebrow: 'AGENT MIX',
    rows: breakdown.map((item, idx) => ({
      title: AGENT_LABELS[item.agent] ?? item.agent,
      subtitle: `${formatNum(item.messages)} 条提问 · ${formatNum(item.sessions)} 场对话`,
      sharePct: item.sharePct,
      metaRight: `${formatNum(item.sessions)} 场`,
      color: safeHexColor(AGENT_COLORS[item.agent], fallbackColors[idx % fallbackColors.length]),
    })),
  };
}

interface KeywordPillItem {
  term: string;
  countLabel: string;
  category: 'stack' | 'action' | 'domain';
}

function resolveKeywordPills(data: WrappedReportData): KeywordPillItem[] {
  if (data.vocabulary.topTechTerms.length > 0) {
    return data.vocabulary.topTechTerms.slice(0, 8).map((item) => ({
      term: item.term,
      countLabel: `×${formatNum(item.count)}`,
      category: item.category,
    }));
  }
  if (data.vocabulary.topLanguages.length > 0) {
    return data.vocabulary.topLanguages.slice(0, 8).map((item) => ({
      term: item.lang,
      countLabel: `${item.sharePct.toFixed(0)}%`,
      category: 'stack',
    }));
  }
  return data.overview.modelBreakdown.slice(0, 8).map((item) => ({
    term: item.model,
    countLabel: `${item.sharePct.toFixed(0)}%`,
    category: 'domain',
  }));
}

interface SpotlightContent {
  eyebrow: string;
  badgeLeft: string;
  badgeRight: string;
  title: string;
  quote: string;
}

function resolveSpotlight(
  data: WrappedReportData,
  privacyMask: boolean,
  maskText: (s: string) => string
): SpotlightContent {
  const story = data.narrative?.debugStory;
  if (story && story.hasStory) {
    const projectLabel = privacyMask ? story.projectAlias : story.projectName;
    const agentLabel = AGENT_LABELS[story.agent] ?? story.agent;
    return {
      eyebrow: `DEBUG SPOTLIGHT // ${story.logicalDate} · ${story.timeRange} · ${story.turnCount} 轮`,
      badgeLeft: projectLabel,
      badgeRight: agentLabel,
      title: maskText(story.title),
      quote: maskText(story.punchline || story.acts.breakthrough || story.title),
    };
  }

  const topPhrase = data.vocabulary.catchphrases[0];
  if (topPhrase) {
    return {
      eyebrow: `SIGNATURE CATCHPHRASE // ANNUAL VOICE · 出现 ${formatNum(topPhrase.count)} 次`,
      badgeLeft: data.activityDistribution.chronotype.label,
      badgeRight: AGENT_LABELS[data.overview.primaryAgent] ?? data.overview.primaryAgent,
      title: '今年你对 AI 说得最多的一句话',
      quote: maskText(topPhrase.phrase),
    };
  }

  const lateProject = privacyMask
    ? data.lateNightRecord.projectAlias
    : data.lateNightRecord.projectName;
  return {
    eyebrow: `LATE NIGHT LOG // ${data.lateNightRecord.logicalDate || String(data.meta.year)}`,
    badgeLeft: lateProject || 'LOCAL-FIRST',
    badgeRight: AGENT_LABELS[data.lateNightRecord.agent] ?? data.lateNightRecord.agent,
    title: data.persona.title,
    quote: maskText(data.lateNightRecord.storyCaption || data.persona.yearOneLiner),
  };
}

interface HeatmapCellNode {
  col: number;
  row: number;
  level: 0 | 1 | 2 | 3 | 4;
  month: number;
  dayOfMonth: number;
}

function buildHeatmapCells(data: WrappedReportData): {
  cells: HeatmapCellNode[];
  totalCols: number;
  monthCols: Array<{ month: number; col: number }>;
} {
  const year = data.meta.year;
  const levelByDate = new Map<string, 0 | 1 | 2 | 3 | 4>();
  for (const item of data.activityDistribution.dailyHeatmap) {
    const clamped = Math.max(0, Math.min(4, item.level)) as 0 | 1 | 2 | 3 | 4;
    levelByDate.set(item.date, clamped);
  }

  const start = new Date(Date.UTC(year, 0, 1));
  const end = new Date(Date.UTC(year, 11, 31));
  const startDow = start.getUTCDay(); // 0 = Sun .. 6 = Sat

  const cells: HeatmapCellNode[] = [];
  const monthCols: Array<{ month: number; col: number }> = [];
  const seenMonths = new Set<number>();

  let dayIndex = 0;
  let maxCol = 52;

  for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const iso = d.toISOString().slice(0, 10);
    const month = d.getUTCMonth() + 1;
    const dayOfMonth = d.getUTCDate();
    const offset = startDow + dayIndex;
    const col = Math.floor(offset / 7);
    const row = offset % 7;
    if (col > maxCol) maxCol = col;

    if (!seenMonths.has(month)) {
      seenMonths.add(month);
      monthCols.push({ month, col });
    }

    cells.push({
      col,
      row,
      level: levelByDate.get(iso) ?? 0,
      month,
      dayOfMonth,
    });
    dayIndex += 1;
  }

  return {
    cells,
    totalCols: Math.max(53, maxCol + 1),
    monthCols,
  };
}

function renderAgentBadges(
  agents: AgentSource[],
  startX: number,
  y: number,
  align: 'left' | 'right',
  maxVisible: number,
  theme: SvgThemePalette
): string {
  const unique: AgentSource[] = agents.length > 0 ? Array.from(new Set(agents)) : ['codex'];
  const visible = unique.slice(0, maxVisible);
  const overflow = unique.length - visible.length;

  interface BadgeSpec {
    label: string;
    dotColor?: string;
    width: number;
  }

  const specs: BadgeSpec[] = visible.map((agent) => {
    const label = AGENT_LABELS[agent] ?? agent;
    const width = Math.round(Math.max(76, measureVisualUnits(label) * 12.5 + 34));
    return { label, dotColor: AGENT_COLORS[agent] ?? theme.accent, width };
  });

  if (overflow > 0) {
    const label = `+${overflow}`;
    specs.push({ label, width: 46 });
  }

  const gap = 8;
  const totalWidth =
    specs.reduce((sum, item) => sum + item.width, 0) + Math.max(0, specs.length - 1) * gap;
  let cursorX = align === 'left' ? startX : startX - totalWidth;

  const out: string[] = [];
  for (const spec of specs) {
    out.push(
      `<rect x="${cursorX}" y="${y}" width="${spec.width}" height="28" rx="14" fill="${theme.panelStrongFill}" fill-opacity="${theme.panelStrongOpacity}" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}" stroke-width="1"/>`
    );
    if (spec.dotColor) {
      out.push(
        `<circle cx="${cursorX + 14}" cy="${y + 14}" r="4.5" fill="${safeHexColor(spec.dotColor, theme.accent)}"/>`
      );
      out.push(
        `<text x="${cursorX + 25}" y="${y + 18.5}" font-family="${FONT_SANS}" font-size="12.5" font-weight="600" fill="${theme.textSecondary}">${escapeXml(spec.label)}</text>`
      );
    } else {
      out.push(
        `<text x="${cursorX + spec.width / 2}" y="${y + 18.5}" text-anchor="middle" font-family="${FONT_MONO}" font-size="12" font-weight="600" fill="${theme.textMuted}">${escapeXml(spec.label)}</text>`
      );
    }
    cursorX += spec.width + gap;
  }

  return out.join('\n');
}

function renderHeatmapGrid(
  data: WrappedReportData,
  theme: SvgThemePalette,
  opts: {
    gridX: number;
    gridY: number;
    availableWidth: number;
    cellSize: number;
    gap: number;
    monthLabelY: number;
    fontSize: number;
  }
): string {
  const { cells, totalCols, monthCols } = buildHeatmapCells(data);
  const naturalPitch = opts.cellSize + opts.gap;
  const pitch = Math.min(naturalPitch, (opts.availableWidth + opts.gap) / totalCols);
  const actualCell = Math.max(4, pitch - opts.gap);
  const radius = Math.min(3, Math.max(1.5, actualCell * 0.22));

  const out: string[] = [];

  // Month labels along top
  let lastLabelX = -100;
  for (const mc of monthCols) {
    const x = opts.gridX + mc.col * pitch;
    if (x - lastLabelX < 28) continue;
    out.push(
      `<text x="${x.toFixed(1)}" y="${opts.monthLabelY}" font-family="${FONT_MONO}" font-size="${opts.fontSize}" fill="${theme.textMuted}">${mc.month}月</text>`
    );
    lastLabelX = x;
  }

  // Weekday labels on left (Mon=1, Wed=3, Fri=5)
  const dayLabels: Array<{ row: number; label: string }> = [
    { row: 1, label: '一' },
    { row: 3, label: '三' },
    { row: 5, label: '五' },
  ];
  for (const dl of dayLabels) {
    const y = opts.gridY + dl.row * pitch + actualCell * 0.8;
    out.push(
      `<text x="${(opts.gridX - 10).toFixed(1)}" y="${y.toFixed(1)}" text-anchor="end" font-family="${FONT_SANS}" font-size="${opts.fontSize}" fill="${theme.textMuted}">${dl.label}</text>`
    );
  }

  // Day cells
  for (const cell of cells) {
    const x = opts.gridX + cell.col * pitch;
    const y = opts.gridY + cell.row * pitch;
    const fill = theme.heatmapLevels[cell.level];
    out.push(
      `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${actualCell.toFixed(1)}" height="${actualCell.toFixed(1)}" rx="${radius.toFixed(1)}" fill="${fill}"/>`
    );
  }

  return out.join('\n');
}

function renderHeatmapLegend(
  rightX: number,
  y: number,
  theme: SvgThemePalette,
  boxSize = 11
): string {
  const gap = 4;
  const totalBoxesW = 5 * boxSize + 4 * gap;
  const startBoxesX = rightX - 18 - totalBoxesW;
  const out: string[] = [];

  out.push(
    `<text x="${startBoxesX - 8}" y="${y + boxSize - 1}" text-anchor="end" font-family="${FONT_SANS}" font-size="11.5" fill="${theme.textMuted}">少</text>`
  );
  for (let i = 0; i < 5; i++) {
    const bx = startBoxesX + i * (boxSize + gap);
    out.push(
      `<rect x="${bx}" y="${y}" width="${boxSize}" height="${boxSize}" rx="2.5" fill="${theme.heatmapLevels[i]}"/>`
    );
  }
  out.push(
    `<text x="${rightX}" y="${y + boxSize - 1}" text-anchor="end" font-family="${FONT_SANS}" font-size="11.5" fill="${theme.textMuted}">多</text>`
  );

  return out.join('\n');
}

function renderPolarClock(
  data: WrappedReportData,
  theme: SvgThemePalette,
  opts: {
    cx: number;
    cy: number;
    innerR: number;
    maxBarLen: number;
    strokeWidth: number;
    labelR: number;
    peakFontSize: number;
  }
): string {
  const hourlyMap = new Map<number, number>();
  for (const h of data.activityDistribution.hourlyCircadian) {
    hourlyMap.set(h.hour, h.messages);
  }
  const counts = Array.from({ length: 24 }, (_, hour) => hourlyMap.get(hour) ?? 0);
  const maxVal = Math.max(1, ...counts);
  const peakHour = data.activityDistribution.chronotype.peakHour;
  const outerR = opts.innerR + opts.maxBarLen;
  const midR = opts.innerR + opts.maxBarLen * 0.5;

  const out: string[] = [];

  // Concentric guide rings
  out.push(
    `<circle cx="${opts.cx}" cy="${opts.cy}" r="${outerR.toFixed(1)}" fill="none" stroke="${theme.border}" stroke-opacity="${(theme.borderOpacity * 0.85).toFixed(3)}" stroke-width="1" stroke-dasharray="3 4"/>`
  );
  out.push(
    `<circle cx="${opts.cx}" cy="${opts.cy}" r="${midR.toFixed(1)}" fill="none" stroke="${theme.border}" stroke-opacity="${(theme.borderOpacity * 0.7).toFixed(3)}" stroke-width="1" stroke-dasharray="2 4"/>`
  );
  out.push(
    `<circle cx="${opts.cx}" cy="${opts.cy}" r="${(opts.innerR - 4).toFixed(1)}" fill="${theme.panelStrongFill}" fill-opacity="${theme.panelStrongOpacity}" stroke="${theme.borderStrong}" stroke-opacity="${theme.borderStrongOpacity}" stroke-width="1"/>`
  );

  // Axis crosshairs (00/06/12/18)
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 - Math.PI / 2;
    const x1 = opts.cx + Math.cos(angle) * (opts.innerR - 4);
    const y1 = opts.cy + Math.sin(angle) * (opts.innerR - 4);
    const x2 = opts.cx + Math.cos(angle) * (outerR + 4);
    const y2 = opts.cy + Math.sin(angle) * (outerR + 4);
    out.push(
      `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${theme.border}" stroke-opacity="${(theme.borderOpacity * 0.7).toFixed(3)}" stroke-width="1"/>`
    );
  }

  // 24 radial bars
  for (let h = 0; h < 24; h++) {
    const val = counts[h];
    const ratio = val / maxVal;
    const len = val === 0 ? 5 : Math.max(8, ratio * opts.maxBarLen);
    const angle = (h / 24) * Math.PI * 2 - Math.PI / 2;
    const x1 = opts.cx + Math.cos(angle) * opts.innerR;
    const y1 = opts.cy + Math.sin(angle) * opts.innerR;
    const x2 = opts.cx + Math.cos(angle) * (opts.innerR + len);
    const y2 = opts.cy + Math.sin(angle) * (opts.innerR + len);

    const isPeak = h === peakHour;
    const isLateNight = h <= 4 || h >= 22;
    const strokeColor = isPeak
      ? theme.accent
      : isLateNight
        ? theme.accentTertiary
        : theme.accentSecondary;
    const opacity = isPeak ? 1 : val === 0 ? 0.16 : Number((0.35 + ratio * 0.65).toFixed(2));

    out.push(
      `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${strokeColor}" stroke-opacity="${opacity}" stroke-width="${isPeak ? opts.strokeWidth + 1.5 : opts.strokeWidth}" stroke-linecap="round"/>`
    );
  }

  // Cardinal hour markers
  const markers: Array<{ hour: number; text: string; dy: number }> = [
    { hour: 0, text: '00', dy: 4 },
    { hour: 6, text: '06', dy: 4 },
    { hour: 12, text: '12', dy: 4 },
    { hour: 18, text: '18', dy: 4 },
  ];
  for (const m of markers) {
    const angle = (m.hour / 24) * Math.PI * 2 - Math.PI / 2;
    const lx = opts.cx + Math.cos(angle) * opts.labelR;
    const ly = opts.cy + Math.sin(angle) * opts.labelR + m.dy;
    out.push(
      `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" font-family="${FONT_MONO}" font-size="11.5" font-weight="600" fill="${theme.textMuted}">${m.text}</text>`
    );
  }

  // Center peak readout
  out.push(
    `<text x="${opts.cx}" y="${opts.cy - 2}" text-anchor="middle" font-family="${FONT_POSTER}" font-size="${opts.peakFontSize}" font-weight="700" fill="${theme.textPrimary}">${pad2(peakHour)}:00</text>`
  );
  out.push(
    `<text x="${opts.cx}" y="${opts.cy + 17}" text-anchor="middle" font-family="${FONT_SANS}" font-size="11.5" fill="${theme.textMuted}">峰值时段</text>`
  );

  return out.join('\n');
}

function renderSharedDefs(width: number, height: number, theme: SvgThemePalette): string {
  return `<defs>
  <linearGradient id="bg-grad" x1="0%" y1="0%" x2="100%" y2="100%">
    <stop offset="0%" stop-color="${theme.bgStops[0]}"/>
    <stop offset="54%" stop-color="${theme.bgStops[1]}"/>
    <stop offset="100%" stop-color="${theme.bgStops[2]}"/>
  </linearGradient>
  <radialGradient id="glow-1" cx="84%" cy="10%" r="52%">
    <stop offset="0%" stop-color="${theme.glow1.color}" stop-opacity="${theme.glow1.opacity}"/>
    <stop offset="100%" stop-color="${theme.glow1.color}" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="glow-2" cx="12%" cy="48%" r="48%">
    <stop offset="0%" stop-color="${theme.glow2.color}" stop-opacity="${theme.glow2.opacity}"/>
    <stop offset="100%" stop-color="${theme.glow2.color}" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="glow-3" cx="82%" cy="90%" r="50%">
    <stop offset="0%" stop-color="${theme.glow3.color}" stop-opacity="${theme.glow3.opacity}"/>
    <stop offset="100%" stop-color="${theme.glow3.color}" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="accent-bar" x1="0%" y1="0%" x2="0%" y2="100%">
    <stop offset="0%" stop-color="${theme.accent}"/>
    <stop offset="55%" stop-color="${theme.accentSecondary}"/>
    <stop offset="100%" stop-color="${theme.accentTertiary}"/>
  </linearGradient>
  <pattern id="bg-grid" width="36" height="36" patternUnits="userSpaceOnUse">
    <path d="M 36 0 L 0 0 0 36" fill="none" stroke="${theme.gridStroke}" stroke-opacity="${theme.gridOpacity}" stroke-width="1"/>
  </pattern>
  <clipPath id="canvas-clip">
    <rect x="0" y="0" width="${width}" height="${height}" rx="0"/>
  </clipPath>
</defs>`;
}

function buildMetaSubtitle(data: WrappedReportData): string {
  const hours = `${data.overview.estimatedActiveHours.toFixed(1)} 小时专注`;
  const tokensPart =
    data.overview.totalTokens && data.overview.totalTokens.total > 0
      ? `累计 Token ${formatTokensZh(data.overview.totalTokens.total)}（输入 ${formatTokensZh(data.overview.totalTokens.input)} / 输出 ${formatTokensZh(data.overview.totalTokens.output)}）`
      : `累计输入 ${formatCharsZh(data.overview.totalUserChars)}`;
  const primaryLabel = AGENT_LABELS[data.overview.primaryAgent] ?? data.overview.primaryAgent;
  return `${hours}  ·  ${tokensPart}  ·  主力 ${primaryLabel}`;
}

function buildCompactMetaSubtitle(data: WrappedReportData): string {
  const hours = `专注 ≈ ${data.overview.estimatedActiveHours.toFixed(1)}h`;
  const tokensPart =
    data.overview.totalTokens && data.overview.totalTokens.total > 0
      ? `Token ${formatTokensZh(data.overview.totalTokens.total)}`
      : `输入 ${formatCharsZh(data.overview.totalUserChars)}`;
  const primaryLabel = AGENT_LABELS[data.overview.primaryAgent] ?? data.overview.primaryAgent;
  return `${hours}  ·  ${tokensPart}  ·  主力 ${primaryLabel}`;
}

function buildTopProjectsSummary(
  data: WrappedReportData,
  privacyMask: boolean,
  maxItems: number
): string {
  const items = data.overview.topProjects.slice(0, maxItems);
  if (items.length === 0) return '本地多项目协作';
  return items
    .map((p) => `${privacyMask ? p.projectAlias : p.projectName} (${p.sharePct.toFixed(0)}%)`)
    .join(' · ');
}

function renderVerticalPoster(
  data: WrappedReportData,
  theme: SvgThemePalette,
  privacyMask: boolean
): string {
  const W = 1080;
  const H = 1920;
  const maskText = buildProjectAliasReplacer(data, privacyMask);
  const titleFont = theme.useMonoTitles ? FONT_MONO : FONT_POSTER;
  const quoteFont = theme.useSerifQuotes ? FONT_SERIF : FONT_POSTER;

  const year = data.meta.year;
  const dateRange = formatDateRange(data.meta.dateRangeStart, data.meta.dateRangeEnd);
  const personaTitle = maskText(data.persona.title);
  const personaTitleSize = measureVisualUnits(personaTitle) > 12 ? 46 : 56;
  const personaSubtitle = truncateText(maskText(data.persona.subtitle), 40);
  const oneLinerLines = wrapText(maskText(data.persona.yearOneLiner), 44, 2);

  const kpiStreakRange =
    data.overview.longestStreakDays > 0 && data.overview.longestStreakRange.start
      ? `${data.overview.longestStreakRange.start.slice(5)} ~ ${data.overview.longestStreakRange.end.slice(5)}`
      : '持续探索中';
  const kpiLateSub = data.lateNightRecord.hasRecord
    ? `全年 ${data.lateNightRecord.lateNightTotalNights} 个凌晨`
    : '保持健康作息';
  const kpiBusiestSub = data.activityDistribution.busiestDay.date
    ? `最忙 ${formatShortDate(data.activityDistribution.busiestDay.date)} (${formatNum(data.activityDistribution.busiestDay.count)})`
    : `共 ${formatNum(data.overview.totalSessions)} 场对话`;

  const themeSection = resolveThemeRows(data, theme, maskText);
  const maxThemeShare = Math.max(1, ...themeSection.rows.map((r) => r.sharePct));
  const keywordPills = resolveKeywordPills(data);
  const spotlight = resolveSpotlight(data, privacyMask, maskText);
  const spotlightQuoteLines = wrapText(`“${spotlight.quote}”`, 30, 2);

  const parts: string[] = [];

  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeXml(`Vibe Wrapped ${year} Annual Summary Poster`)}">`
  );
  parts.push(`<title>${escapeXml(`Vibe Wrapped ${year} — ${personaTitle}`)}</title>`);
  parts.push(
    `<desc>${escapeXml(`Local-first AI coding annual recap for ${year}. ${formatNum(data.overview.totalUserMessages)} prompts across ${data.overview.activeDays} active days.`)}</desc>`
  );
  parts.push(renderSharedDefs(W, H, theme));

  // Canvas backdrop + glows + subtle architectural grid + outer editorial frame
  parts.push(`<g clip-path="url(#canvas-clip)">`);
  parts.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="url(#bg-grad)"/>`);
  parts.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="url(#glow-1)"/>`);
  parts.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="url(#glow-2)"/>`);
  parts.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="url(#glow-3)"/>`);
  parts.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="url(#bg-grid)"/>`);
  parts.push(
    `<rect x="24" y="24" width="${W - 48}" height="${H - 48}" rx="28" fill="none" stroke="${theme.borderStrong}" stroke-opacity="${theme.borderStrongOpacity}" stroke-width="1.2"/>`
  );

  // =========================================================================
  // 1. Editorial Header (y = 56..162)
  // =========================================================================
  parts.push(`<g id="header">`);
  parts.push(
    `<text x="56" y="88" font-family="${titleFont}" font-size="32" font-weight="800" letter-spacing="2.5" fill="${theme.textPrimary}">VIBE WRAPPED <tspan fill="${theme.accent}">${year}</tspan></text>`
  );
  parts.push(
    `<text x="56" y="114" font-family="${FONT_MONO}" font-size="14" fill="${theme.textMuted}">${escapeXml(`${dateRange}  ·  ${data.meta.timezone}`)}</text>`
  );

  if (privacyMask) {
    parts.push(
      `<rect x="858" y="60" width="166" height="28" rx="14" fill="${theme.accent}" fill-opacity="0.14" stroke="${theme.accent}" stroke-opacity="0.45" stroke-width="1"/>`
    );
    parts.push(`<circle cx="876" cy="74" r="4" fill="${theme.accent}"/>`);
    parts.push(
      `<text x="888" y="78.5" font-family="${FONT_MONO}" font-size="11.5" font-weight="700" letter-spacing="1" fill="${theme.accent}">PRIVACY MASKED</text>`
    );
  }

  parts.push(
    `<text x="1024" y="114" text-anchor="end" font-family="${FONT_MONO}" font-size="13" fill="${theme.textMuted}">${escapeXml(`LOCAL-FIRST RECAP · ${data.meta.isDemo ? 'DEMO' : 'VERIFIED'}`)}</text>`
  );

  parts.push(renderAgentBadges(data.meta.detectedAgents, 56, 128, 'left', 6, theme));
  parts.push(
    `<line x1="56" y1="172" x2="1024" y2="172" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}" stroke-width="1"/>`
  );
  parts.push(`</g>`);

  // =========================================================================
  // 2. Persona Hero Banner (y = 192..422)
  // =========================================================================
  parts.push(`<g id="persona-hero">`);
  parts.push(
    `<rect x="56" y="192" width="968" height="230" rx="24" fill="${theme.panelFill}" fill-opacity="${theme.panelOpacity}" stroke="${theme.borderStrong}" stroke-opacity="${theme.borderStrongOpacity}" stroke-width="1.2"/>`
  );
  parts.push(
    `<rect x="56" y="216" width="6" height="182" rx="3" fill="url(#accent-bar)"/>`
  );

  parts.push(
    `<text x="88" y="228" font-family="${FONT_MONO}" font-size="12.5" font-weight="700" letter-spacing="1.6" fill="${theme.accent}">${escapeXml(`ANNUAL CODING PERSONA // ${data.persona.archetypeId.toUpperCase()}`)}</text>`
  );

  const chronoLabel = `PEAK ${pad2(data.activityDistribution.chronotype.peakHour)}:00 · 静默 ${data.activityDistribution.quietWindow.label}`;
  const chronoW = Math.round(measureVisualUnits(chronoLabel) * 12 + 28);
  parts.push(
    `<rect x="${998 - chronoW}" y="210" width="${chronoW}" height="26" rx="13" fill="${theme.panelStrongFill}" fill-opacity="${theme.panelStrongOpacity}" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}" stroke-width="1"/>`
  );
  parts.push(
    `<text x="${998 - chronoW / 2}" y="227.5" text-anchor="middle" font-family="${FONT_MONO}" font-size="11.5" font-weight="600" fill="${theme.textSecondary}">${escapeXml(chronoLabel)}</text>`
  );

  parts.push(
    `<text x="88" y="294" font-family="${titleFont}" font-size="${personaTitleSize}" font-weight="800" fill="${theme.textPrimary}">${escapeXml(truncateText(personaTitle, 18))}</text>`
  );
  parts.push(
    `<text x="88" y="332" font-family="${FONT_SANS}" font-size="20" font-weight="500" fill="${theme.textSecondary}">${escapeXml(personaSubtitle)}</text>`
  );

  oneLinerLines.forEach((line, idx) => {
    parts.push(
      `<text x="88" y="${370 + idx * 26}" font-family="${FONT_SANS}" font-size="16" fill="${theme.textMuted}">${escapeXml(line)}</text>`
    );
  });
  parts.push(`</g>`);

  // =========================================================================
  // 3. 4-Box KPI Strip (y = 446..638)
  // =========================================================================
  parts.push(`<g id="kpi-strip">`);
  const kpis = [
    {
      label: '总提问数',
      tag: 'PROMPTS',
      value: formatNum(data.overview.totalUserMessages),
      unit: '',
      sub: `${formatNum(data.overview.totalSessions)} 场对话`,
      color: theme.accent,
    },
    {
      label: '活跃天数',
      tag: 'ACTIVE DAYS',
      value: formatNum(data.overview.activeDays),
      unit: '天',
      sub: kpiBusiestSub,
      color: theme.accentSecondary,
    },
    {
      label: '最晚时刻',
      tag: 'LATE NIGHT',
      value: data.lateNightRecord.displayTime || '--:--',
      unit: '',
      sub: kpiLateSub,
      color: theme.accentTertiary,
    },
    {
      label: '最长连击',
      tag: 'STREAK',
      value: formatNum(data.overview.longestStreakDays),
      unit: '天',
      sub: kpiStreakRange,
      color: theme.accentWarm,
    },
  ];

  kpis.forEach((kpi, idx) => {
    const x = 56 + idx * 246;
    const y = 446;
    const w = 230;
    const h = 144;
    parts.push(
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="18" fill="${theme.panelFill}" fill-opacity="${theme.panelOpacity}" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}" stroke-width="1"/>`
    );
    parts.push(
      `<rect x="${x + 18}" y="${y}" width="44" height="3" rx="1.5" fill="${kpi.color}"/>`
    );
    parts.push(
      `<text x="${x + 18}" y="${y + 32}" font-family="${FONT_SANS}" font-size="14" font-weight="600" fill="${theme.textSecondary}">${escapeXml(kpi.label)}</text>`
    );
    parts.push(
      `<text x="${x + w - 18}" y="${y + 32}" text-anchor="end" font-family="${FONT_MONO}" font-size="10.5" fill="${theme.textMuted}">${escapeXml(kpi.tag)}</text>`
    );
    const valSize = kpi.value.length >= 7 ? 38 : 44;
    parts.push(
      `<text x="${x + 18}" y="${y + 92}" font-family="${FONT_POSTER}" font-size="${valSize}" font-weight="800" fill="${kpi.color}">${escapeXml(kpi.value)}${
        kpi.unit
          ? `<tspan dx="4" font-family="${FONT_SANS}" font-size="18" font-weight="600" fill="${theme.textSecondary}">${escapeXml(kpi.unit)}</tspan>`
          : ''
      }</text>`
    );
    parts.push(
      `<text x="${x + 18}" y="${y + 124}" font-family="${FONT_SANS}" font-size="12.5" fill="${theme.textMuted}">${escapeXml(truncateText(kpi.sub, 16))}</text>`
    );
  });

  // KPI Subtitle bar (Token + Active Hours + Primary Agent)
  parts.push(
    `<rect x="56" y="602" width="968" height="36" rx="10" fill="${theme.panelStrongFill}" fill-opacity="${theme.panelStrongOpacity}" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}" stroke-width="1"/>`
  );
  parts.push(
    `<text x="540" y="625" text-anchor="middle" font-family="${FONT_MONO}" font-size="13.5" font-weight="500" fill="${theme.textSecondary}">${escapeXml(truncateText(buildMetaSubtitle(data), 76))}</text>`
  );
  parts.push(`</g>`);

  // =========================================================================
  // 4. Full 53x7 365-Day Contribution Heatmap (y = 660..910)
  // =========================================================================
  parts.push(`<g id="heatmap">`);
  parts.push(
    `<rect x="56" y="660" width="968" height="250" rx="22" fill="${theme.panelFill}" fill-opacity="${theme.panelOpacity}" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}" stroke-width="1"/>`
  );
  parts.push(
    `<text x="84" y="698" font-family="${titleFont}" font-size="20" font-weight="700" fill="${theme.textPrimary}">365 天活跃热力图</text>`
  );
  parts.push(
    `<text x="252" y="697" font-family="${FONT_MONO}" font-size="12" fill="${theme.textMuted}">${escapeXml(`CONTRIBUTION MATRIX · ${year}`)}</text>`
  );
  parts.push(renderHeatmapLegend(994, 686, theme, 12));

  parts.push(
    renderHeatmapGrid(data, theme, {
      gridX: 108,
      gridY: 740,
      availableWidth: 884,
      cellSize: 13,
      gap: 3.4,
      monthLabelY: 728,
      fontSize: 11.5,
    })
  );

  const busiestMonthText = data.activityDistribution.busiestMonth.month
    ? `最忙月份 ${data.activityDistribution.busiestMonth.month} (${formatNum(data.activityDistribution.busiestMonth.messages)} 条)`
    : `${year} 年度记录`;
  const wvw = data.activityDistribution.weekdayVsWeekend;
  parts.push(
    `<text x="84" y="886" font-family="${FONT_SANS}" font-size="13" fill="${theme.textMuted}">${escapeXml(`全年活跃 ${data.overview.activeDays} 天  ·  ${busiestMonthText}`)}</text>`
  );
  parts.push(
    `<text x="994" y="886" text-anchor="end" font-family="${FONT_MONO}" font-size="12.5" fill="${theme.textMuted}">${escapeXml(`工作日均 ${wvw.weekdayAvgMessages.toFixed(1)} · 周末均 ${wvw.weekendAvgMessages.toFixed(1)}`)}</text>`
  );
  parts.push(`</g>`);

  // =========================================================================
  // 5. Middle Split: 24-Hour Polar Clock (left) + Top 4 Themes (right) (y = 934..1366)
  // =========================================================================
  parts.push(`<g id="clock-and-themes">`);
  // Left: 24-Hour Polar Radial Clock
  parts.push(
    `<rect x="56" y="934" width="428" height="432" rx="22" fill="${theme.panelFill}" fill-opacity="${theme.panelOpacity}" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}" stroke-width="1"/>`
  );
  parts.push(
    `<text x="84" y="972" font-family="${titleFont}" font-size="20" font-weight="700" fill="${theme.textPrimary}">24 小时生物钟</text>`
  );
  parts.push(
    `<text x="456" y="971" text-anchor="end" font-family="${FONT_MONO}" font-size="12" font-weight="600" fill="${theme.accent}">${escapeXml(`PEAK ${pad2(data.activityDistribution.chronotype.peakHour)}:00`)}</text>`
  );

  parts.push(
    renderPolarClock(data, theme, {
      cx: 270,
      cy: 1152,
      innerR: 54,
      maxBarLen: 72,
      strokeWidth: 8.5,
      labelR: 144,
      peakFontSize: 28,
    })
  );

  parts.push(
    `<text x="270" y="1338" text-anchor="middle" font-family="${FONT_MONO}" font-size="12.5" fill="${theme.textMuted}">${escapeXml(`静默窗口 ${data.activityDistribution.quietWindow.label}  ·  ${data.activityDistribution.chronotype.label}`)}</text>`
  );

  // Right: Top 4 Thematic Directions (or Agent breakdown fallback)
  parts.push(
    `<rect x="504" y="934" width="520" height="432" rx="22" fill="${theme.panelFill}" fill-opacity="${theme.panelOpacity}" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}" stroke-width="1"/>`
  );
  parts.push(
    `<text x="532" y="972" font-family="${titleFont}" font-size="20" font-weight="700" fill="${theme.textPrimary}">${escapeXml(themeSection.heading)}</text>`
  );
  parts.push(
    `<text x="996" y="971" text-anchor="end" font-family="${FONT_MONO}" font-size="12" fill="${theme.textMuted}">${escapeXml(themeSection.eyebrow)}</text>`
  );

  const barMaxW = 464;
  themeSection.rows.forEach((row, idx) => {
    const ry = 1004 + idx * 86;
    const fillW = Math.max(8, (row.sharePct / maxThemeShare) * barMaxW);
    parts.push(`<circle cx="539" cy="${ry + 12}" r="5" fill="${row.color}"/>`);
    parts.push(
      `<text x="554" y="${ry + 17}" font-family="${FONT_SANS}" font-size="16.5" font-weight="700" fill="${theme.textPrimary}">${escapeXml(truncateText(row.title, 18))}</text>`
    );
    parts.push(
      `<text x="996" y="${ry + 18}" text-anchor="end" font-family="${FONT_POSTER}" font-size="22" font-weight="800" fill="${row.color}">${row.sharePct.toFixed(1)}%</text>`
    );
    parts.push(
      `<text x="554" y="${ry + 40}" font-family="${FONT_SANS}" font-size="13" fill="${theme.textMuted}">${escapeXml(truncateText(row.subtitle, 24))}</text>`
    );
    parts.push(
      `<text x="996" y="${ry + 40}" text-anchor="end" font-family="${FONT_MONO}" font-size="12" fill="${theme.textMuted}">${escapeXml(row.metaRight)}</text>`
    );
    parts.push(
      `<rect x="532" y="${ry + 54}" width="${barMaxW}" height="9" rx="4.5" fill="${theme.panelStrongFill}" fill-opacity="${theme.panelStrongOpacity}"/>`
    );
    parts.push(
      `<rect x="532" y="${ry + 54}" width="${fillW.toFixed(1)}" height="9" rx="4.5" fill="${row.color}"/>`
    );
  });
  parts.push(`</g>`);

  // =========================================================================
  // 6. Top 8 Tech Keywords + Top Projects (y = 1390..1582)
  // =========================================================================
  parts.push(`<g id="keywords">`);
  parts.push(
    `<rect x="56" y="1390" width="968" height="192" rx="22" fill="${theme.panelFill}" fill-opacity="${theme.panelOpacity}" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}" stroke-width="1"/>`
  );
  parts.push(
    `<text x="84" y="1426" font-family="${titleFont}" font-size="20" font-weight="700" fill="${theme.textPrimary}">年度技术热词 TOP 8</text>`
  );

  // Category legend dots on top right
  const legendEntries: Array<{ key: 'stack' | 'action' | 'domain'; label: string; x: number }> = [
    { key: 'stack', label: '技术栈', x: 778 },
    { key: 'action', label: '动作', x: 866 },
    { key: 'domain', label: '领域', x: 942 },
  ];
  for (const le of legendEntries) {
    const tone = theme.categories[le.key];
    parts.push(`<circle cx="${le.x}" cy="1421" r="4" fill="${tone.dot}"/>`);
    parts.push(
      `<text x="${le.x + 10}" y="1425" font-family="${FONT_SANS}" font-size="12" fill="${theme.textMuted}">${le.label}</text>`
    );
  }

  // 4x2 pill grid (pill width 217, height 44, gap 12)
  keywordPills.slice(0, 8).forEach((item, idx) => {
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    const px = 84 + col * 229;
    const py = 1446 + row * 56;
    const pw = 217;
    const ph = 44;
    const tone = theme.categories[item.category];
    parts.push(
      `<rect x="${px}" y="${py}" width="${pw}" height="${ph}" rx="22" fill="${tone.fill}" fill-opacity="${tone.fillOpacity}" stroke="${tone.stroke}" stroke-opacity="${tone.strokeOpacity}" stroke-width="1"/>`
    );
    parts.push(`<circle cx="${px + 18}" cy="${py + 22}" r="4" fill="${tone.dot}"/>`);
    parts.push(
      `<text x="${px + 30}" y="${py + 27}" font-family="${FONT_SANS}" font-size="15" font-weight="700" fill="${tone.text}">${escapeXml(truncateText(item.term, 9))}</text>`
    );
    parts.push(
      `<text x="${px + pw - 16}" y="${py + 26.5}" text-anchor="end" font-family="${FONT_MONO}" font-size="12.5" fill="${theme.textMuted}">${escapeXml(item.countLabel)}</text>`
    );
  });

  // Top Projects line inside keywords panel
  const projectsSummary = buildTopProjectsSummary(data, privacyMask, 3);
  parts.push(
    `<text x="84" y="1568" font-family="${FONT_SANS}" font-size="12.5" fill="${theme.textMuted}">${escapeXml(`高频项目：${truncateText(projectsSummary, 46)}`)}</text>`
  );
  parts.push(
    `<text x="996" y="1568" text-anchor="end" font-family="${FONT_MONO}" font-size="12" fill="${theme.textMuted}">${escapeXml(`平均提问 ${Math.round(data.vocabulary.toneProfile.avgPromptChars)} 字 · 代码率 ${data.vocabulary.toneProfile.codePasteRatio.toFixed(0)}%`)}</text>`
  );
  parts.push(`</g>`);

  // =========================================================================
  // 7. Spotlight Footer & Brand Colophon (y = 1606..1860)
  // =========================================================================
  parts.push(`<g id="spotlight-footer">`);
  parts.push(
    `<rect x="56" y="1606" width="968" height="178" rx="22" fill="${theme.panelStrongFill}" fill-opacity="${theme.panelStrongOpacity}" stroke="${theme.borderStrong}" stroke-opacity="${theme.borderStrongOpacity}" stroke-width="1.2"/>`
  );
  parts.push(
    `<rect x="56" y="1628" width="5" height="134" rx="2.5" fill="${theme.accent}"/>`
  );

  parts.push(
    `<text x="84" y="1640" font-family="${FONT_MONO}" font-size="12" font-weight="700" letter-spacing="1.2" fill="${theme.accent}">${escapeXml(truncateText(spotlight.eyebrow, 48))}</text>`
  );

  const badgeText = `${spotlight.badgeLeft} · ${spotlight.badgeRight}`;
  const badgeW = Math.round(Math.min(280, measureVisualUnits(badgeText) * 11.5 + 26));
  parts.push(
    `<rect x="${998 - badgeW}" y="1622" width="${badgeW}" height="24" rx="12" fill="${theme.panelFill}" fill-opacity="${theme.panelOpacity}" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}" stroke-width="1"/>`
  );
  parts.push(
    `<text x="${998 - badgeW / 2}" y="1638" text-anchor="middle" font-family="${FONT_MONO}" font-size="11" fill="${theme.textSecondary}">${escapeXml(truncateText(badgeText, 22))}</text>`
  );

  parts.push(
    `<text x="84" y="1674" font-family="${FONT_SANS}" font-size="16" font-weight="600" fill="${theme.textSecondary}">${escapeXml(truncateText(spotlight.title, 40))}</text>`
  );

  spotlightQuoteLines.forEach((line, idx) => {
    parts.push(
      `<text x="84" y="${1718 + idx * 34}" font-family="${quoteFont}" font-size="26" font-weight="700" fill="${theme.textPrimary}">${escapeXml(line)}</text>`
    );
  });

  // Brand colophon
  parts.push(
    `<line x1="56" y1="1810" x2="1024" y2="1810" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}" stroke-width="1"/>`
  );
  parts.push(
    `<text x="56" y="1846" font-family="${FONT_MONO}" font-size="13.5" font-weight="700" letter-spacing="1.8" fill="${theme.textMuted}">${escapeXml(`VIBE WRAPPED // ${year} · LOCAL-FIRST AI CODING RECAP`)}</text>`
  );
  parts.push(
    `<text x="1024" y="1846" text-anchor="end" font-family="${FONT_MONO}" font-size="13" fill="${theme.textMuted}">${escapeXml(`${formatNum(data.overview.totalSessions)} SESSIONS · ${data.overview.activeDays} DAYS`)}</text>`
  );
  parts.push(`</g>`);

  parts.push(`</g>`);
  parts.push(`</svg>`);

  return parts.join('\n');
}

function renderWidescreenPoster(
  data: WrappedReportData,
  theme: SvgThemePalette,
  privacyMask: boolean
): string {
  const W = 1600;
  const H = 900;
  const maskText = buildProjectAliasReplacer(data, privacyMask);
  const titleFont = theme.useMonoTitles ? FONT_MONO : FONT_POSTER;
  const quoteFont = theme.useSerifQuotes ? FONT_SERIF : FONT_POSTER;

  const year = data.meta.year;
  const dateRange = formatDateRange(data.meta.dateRangeStart, data.meta.dateRangeEnd);
  const personaTitle = maskText(data.persona.title);
  const personaTitleSize = measureVisualUnits(personaTitle) > 12 ? 38 : 46;
  const personaSubtitle = truncateText(maskText(data.persona.subtitle), 34);
  const oneLinerLines = wrapText(maskText(data.persona.yearOneLiner), 38, 2);

  const kpiStreakRange =
    data.overview.longestStreakDays > 0 && data.overview.longestStreakRange.start
      ? `${data.overview.longestStreakRange.start.slice(5)} ~ ${data.overview.longestStreakRange.end.slice(5)}`
      : '持续探索中';
  const kpiLateSub = data.lateNightRecord.hasRecord
    ? `${data.lateNightRecord.lateNightTotalNights} 个凌晨`
    : '作息规律';
  const kpiBusiestSub = data.activityDistribution.busiestDay.date
    ? `最忙 ${formatShortDate(data.activityDistribution.busiestDay.date)}`
    : `${formatNum(data.overview.totalSessions)} 场`;

  const themeSection = resolveThemeRows(data, theme, maskText);
  const maxThemeShare = Math.max(1, ...themeSection.rows.map((r) => r.sharePct));
  const keywordPills = resolveKeywordPills(data);
  const spotlight = resolveSpotlight(data, privacyMask, maskText);

  const parts: string[] = [];

  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeXml(`Vibe Wrapped ${year} Widescreen Summary Banner`)}">`
  );
  parts.push(`<title>${escapeXml(`Vibe Wrapped ${year} — ${personaTitle}`)}</title>`);
  parts.push(
    `<desc>${escapeXml(`Local-first AI coding annual recap banner for ${year}. ${formatNum(data.overview.totalUserMessages)} prompts across ${data.overview.activeDays} active days.`)}</desc>`
  );
  parts.push(renderSharedDefs(W, H, theme));

  parts.push(`<g clip-path="url(#canvas-clip)">`);
  parts.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="url(#bg-grad)"/>`);
  parts.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="url(#glow-1)"/>`);
  parts.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="url(#glow-2)"/>`);
  parts.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="url(#glow-3)"/>`);
  parts.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="url(#bg-grid)"/>`);
  parts.push(
    `<rect x="16" y="16" width="${W - 32}" height="${H - 32}" rx="22" fill="none" stroke="${theme.borderStrong}" stroke-opacity="${theme.borderStrongOpacity}" stroke-width="1.2"/>`
  );

  // =========================================================================
  // 1. Editorial Header (y = 32..94)
  // =========================================================================
  parts.push(`<g id="header">`);
  parts.push(
    `<text x="40" y="68" font-family="${titleFont}" font-size="28" font-weight="800" letter-spacing="2" fill="${theme.textPrimary}">VIBE WRAPPED <tspan fill="${theme.accent}">${year}</tspan></text>`
  );
  parts.push(
    `<line x1="334" y1="46" x2="334" y2="72" stroke="${theme.borderStrong}" stroke-opacity="${theme.borderStrongOpacity}" stroke-width="1"/>`
  );
  parts.push(
    `<text x="350" y="64" font-family="${FONT_MONO}" font-size="13.5" fill="${theme.textMuted}">${escapeXml(`${dateRange} · ${data.meta.timezone}`)}</text>`
  );

  if (privacyMask) {
    parts.push(
      `<rect x="708" y="45" width="152" height="26" rx="13" fill="${theme.accent}" fill-opacity="0.14" stroke="${theme.accent}" stroke-opacity="0.45" stroke-width="1"/>`
    );
    parts.push(`<circle cx="724" cy="58" r="3.5" fill="${theme.accent}"/>`);
    parts.push(
      `<text x="735" y="62.5" font-family="${FONT_MONO}" font-size="11" font-weight="700" letter-spacing="0.8" fill="${theme.accent}">PRIVACY MASKED</text>`
    );
  }

  parts.push(renderAgentBadges(data.meta.detectedAgents, 1560, 44, 'right', 5, theme));
  parts.push(
    `<line x1="40" y1="94" x2="1560" y2="94" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}" stroke-width="1"/>`
  );
  parts.push(`</g>`);

  // =========================================================================
  // 2. Upper Row: Persona Hero (left 748px) + 4-Box KPI 2x2 (right 748px) (y = 110..336)
  // =========================================================================
  parts.push(`<g id="upper-row">`);
  // Persona Hero
  parts.push(
    `<rect x="40" y="110" width="748" height="226" rx="20" fill="${theme.panelFill}" fill-opacity="${theme.panelOpacity}" stroke="${theme.borderStrong}" stroke-opacity="${theme.borderStrongOpacity}" stroke-width="1.2"/>`
  );
  parts.push(
    `<rect x="40" y="132" width="5" height="182" rx="2.5" fill="url(#accent-bar)"/>`
  );
  parts.push(
    `<text x="68" y="144" font-family="${FONT_MONO}" font-size="12" font-weight="700" letter-spacing="1.4" fill="${theme.accent}">${escapeXml(`ANNUAL CODING PERSONA // ${data.persona.archetypeId.toUpperCase()}`)}</text>`
  );
  parts.push(
    `<text x="764" y="144" text-anchor="end" font-family="${FONT_MONO}" font-size="12" fill="${theme.textMuted}">${escapeXml(`PEAK ${pad2(data.activityDistribution.chronotype.peakHour)}:00 · 静默 ${data.activityDistribution.quietWindow.label}`)}</text>`
  );
  parts.push(
    `<text x="68" y="202" font-family="${titleFont}" font-size="${personaTitleSize}" font-weight="800" fill="${theme.textPrimary}">${escapeXml(truncateText(personaTitle, 17))}</text>`
  );
  parts.push(
    `<text x="68" y="236" font-family="${FONT_SANS}" font-size="18" font-weight="500" fill="${theme.textSecondary}">${escapeXml(personaSubtitle)}</text>`
  );
  oneLinerLines.forEach((line, idx) => {
    parts.push(
      `<text x="68" y="${274 + idx * 24}" font-family="${FONT_SANS}" font-size="14.5" fill="${theme.textMuted}">${escapeXml(line)}</text>`
    );
  });

  // 4-Box KPI 2x2 Grid + Meta Strip
  const kpis = [
    {
      label: '总提问数',
      tag: 'PROMPTS',
      value: formatNum(data.overview.totalUserMessages),
      unit: '',
      sub: `${formatNum(data.overview.totalSessions)} 场对话`,
      color: theme.accent,
    },
    {
      label: '活跃天数',
      tag: 'ACTIVE DAYS',
      value: formatNum(data.overview.activeDays),
      unit: '天',
      sub: kpiBusiestSub,
      color: theme.accentSecondary,
    },
    {
      label: '最晚时刻',
      tag: 'LATE NIGHT',
      value: data.lateNightRecord.displayTime || '--:--',
      unit: '',
      sub: kpiLateSub,
      color: theme.accentTertiary,
    },
    {
      label: '最长连击',
      tag: 'STREAK',
      value: formatNum(data.overview.longestStreakDays),
      unit: '天',
      sub: kpiStreakRange,
      color: theme.accentWarm,
    },
  ];

  kpis.forEach((kpi, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = 812 + col * 382;
    const y = 110 + row * 100;
    const w = 366;
    const h = 88;
    parts.push(
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="16" fill="${theme.panelFill}" fill-opacity="${theme.panelOpacity}" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}" stroke-width="1"/>`
    );
    parts.push(
      `<rect x="${x + 16}" y="${y}" width="36" height="3" rx="1.5" fill="${kpi.color}"/>`
    );
    parts.push(
      `<text x="${x + 16}" y="${y + 26}" font-family="${FONT_SANS}" font-size="13" font-weight="600" fill="${theme.textSecondary}">${escapeXml(kpi.label)}</text>`
    );
    parts.push(
      `<text x="${x + w - 16}" y="${y + 26}" text-anchor="end" font-family="${FONT_MONO}" font-size="10.5" fill="${theme.textMuted}">${escapeXml(kpi.tag)}</text>`
    );
    parts.push(
      `<text x="${x + 16}" y="${y + 70}" font-family="${FONT_POSTER}" font-size="38" font-weight="800" fill="${kpi.color}">${escapeXml(kpi.value)}${
        kpi.unit
          ? `<tspan dx="4" font-family="${FONT_SANS}" font-size="16" font-weight="600" fill="${theme.textSecondary}">${escapeXml(kpi.unit)}</tspan>`
          : ''
      }</text>`
    );
    parts.push(
      `<text x="${x + w - 16}" y="${y + 68}" text-anchor="end" font-family="${FONT_SANS}" font-size="12.5" fill="${theme.textMuted}">${escapeXml(truncateText(kpi.sub, 14))}</text>`
    );
  });

  // Meta bar under KPI grid
  parts.push(
    `<rect x="812" y="308" width="748" height="28" rx="8" fill="${theme.panelStrongFill}" fill-opacity="${theme.panelStrongOpacity}" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}" stroke-width="1"/>`
  );
  parts.push(
    `<text x="1186" y="326.5" text-anchor="middle" font-family="${FONT_MONO}" font-size="12" fill="${theme.textSecondary}">${escapeXml(truncateText(buildCompactMetaSubtitle(data), 64))}</text>`
  );
  parts.push(`</g>`);

  // =========================================================================
  // 3. Middle Row (y = 354..736): Heatmap+Keywords (left) | Clock (mid) | Themes (right)
  // =========================================================================
  parts.push(`<g id="middle-row">`);
  // 3A. Left-Top: 365-Day Heatmap (x = 40..900, y = 354..570)
  parts.push(
    `<rect x="40" y="354" width="860" height="216" rx="20" fill="${theme.panelFill}" fill-opacity="${theme.panelOpacity}" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}" stroke-width="1"/>`
  );
  parts.push(
    `<text x="64" y="384" font-family="${titleFont}" font-size="17.5" font-weight="700" fill="${theme.textPrimary}">365 天活跃热力图</text>`
  );
  parts.push(
    `<text x="212" y="383" font-family="${FONT_MONO}" font-size="11.5" fill="${theme.textMuted}">${escapeXml(`53×7 MATRIX · ${year}`)}</text>`
  );
  parts.push(renderHeatmapLegend(876, 373, theme, 10));

  parts.push(
    renderHeatmapGrid(data, theme, {
      gridX: 86,
      gridY: 420,
      availableWidth: 790,
      cellSize: 11.5,
      gap: 3.2,
      monthLabelY: 410,
      fontSize: 10.5,
    })
  );

  const busiestMonthText = data.activityDistribution.busiestMonth.month
    ? `最忙月份 ${data.activityDistribution.busiestMonth.month} (${formatNum(data.activityDistribution.busiestMonth.messages)} 条)`
    : `${year} 年度记录`;
  const wvw = data.activityDistribution.weekdayVsWeekend;
  parts.push(
    `<text x="64" y="553" font-family="${FONT_SANS}" font-size="12" fill="${theme.textMuted}">${escapeXml(`${busiestMonthText}  ·  高频项目：${truncateText(buildTopProjectsSummary(data, privacyMask, 2), 26)}`)}</text>`
  );
  parts.push(
    `<text x="876" y="553" text-anchor="end" font-family="${FONT_MONO}" font-size="11.5" fill="${theme.textMuted}">${escapeXml(`工作日均 ${wvw.weekdayAvgMessages.toFixed(1)} · 周末均 ${wvw.weekendAvgMessages.toFixed(1)}`)}</text>`
  );

  // 3B. Left-Bottom: Top 8 Tech Keywords (x = 40..900, y = 584..736)
  parts.push(
    `<rect x="40" y="584" width="860" height="152" rx="20" fill="${theme.panelFill}" fill-opacity="${theme.panelOpacity}" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}" stroke-width="1"/>`
  );
  parts.push(
    `<text x="64" y="613" font-family="${titleFont}" font-size="16.5" font-weight="700" fill="${theme.textPrimary}">年度技术热词 TOP 8</text>`
  );
  parts.push(
    `<text x="876" y="612" text-anchor="end" font-family="${FONT_MONO}" font-size="11" fill="${theme.textMuted}">${escapeXml(`平均提问 ${Math.round(data.vocabulary.toneProfile.avgPromptChars)} 字 · 代码率 ${data.vocabulary.toneProfile.codePasteRatio.toFixed(0)}%`)}</text>`
  );

  keywordPills.slice(0, 8).forEach((item, idx) => {
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    const px = 64 + col * 206;
    const py = 630 + row * 48;
    const pw = 194;
    const ph = 38;
    const tone = theme.categories[item.category];
    parts.push(
      `<rect x="${px}" y="${py}" width="${pw}" height="${ph}" rx="19" fill="${tone.fill}" fill-opacity="${tone.fillOpacity}" stroke="${tone.stroke}" stroke-opacity="${tone.strokeOpacity}" stroke-width="1"/>`
    );
    parts.push(`<circle cx="${px + 15}" cy="${py + 19}" r="3.5" fill="${tone.dot}"/>`);
    parts.push(
      `<text x="${px + 26}" y="${py + 23.5}" font-family="${FONT_SANS}" font-size="13.5" font-weight="700" fill="${tone.text}">${escapeXml(truncateText(item.term, 8))}</text>`
    );
    parts.push(
      `<text x="${px + pw - 14}" y="${py + 23}" text-anchor="end" font-family="${FONT_MONO}" font-size="11.5" fill="${theme.textMuted}">${escapeXml(item.countLabel)}</text>`
    );
  });

  // 3C. Middle Column: 24-Hour Polar Radial Clock (x = 920..1210, y = 354..736)
  parts.push(
    `<rect x="920" y="354" width="290" height="382" rx="20" fill="${theme.panelFill}" fill-opacity="${theme.panelOpacity}" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}" stroke-width="1"/>`
  );
  parts.push(
    `<text x="942" y="384" font-family="${titleFont}" font-size="17.5" font-weight="700" fill="${theme.textPrimary}">24H 生物钟</text>`
  );
  parts.push(
    `<text x="1188" y="383" text-anchor="end" font-family="${FONT_MONO}" font-size="11.5" font-weight="600" fill="${theme.accent}">${escapeXml(`PEAK ${pad2(data.activityDistribution.chronotype.peakHour)}:00`)}</text>`
  );

  parts.push(
    renderPolarClock(data, theme, {
      cx: 1065,
      cy: 548,
      innerR: 42,
      maxBarLen: 56,
      strokeWidth: 7,
      labelR: 113,
      peakFontSize: 22,
    })
  );

  parts.push(
    `<text x="1065" y="704" text-anchor="middle" font-family="${FONT_MONO}" font-size="11.5" fill="${theme.textMuted}">${escapeXml(`静默 ${data.activityDistribution.quietWindow.label}`)}</text>`
  );
  parts.push(
    `<text x="1065" y="722" text-anchor="middle" font-family="${FONT_SANS}" font-size="12" fill="${theme.textSecondary}">${escapeXml(data.activityDistribution.chronotype.label)}</text>`
  );

  // 3D. Right Column: Top 4 Thematic Directions (x = 1230..1560, y = 354..736)
  parts.push(
    `<rect x="1230" y="354" width="330" height="382" rx="20" fill="${theme.panelFill}" fill-opacity="${theme.panelOpacity}" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}" stroke-width="1"/>`
  );
  parts.push(
    `<text x="1252" y="384" font-family="${titleFont}" font-size="17.5" font-weight="700" fill="${theme.textPrimary}">${escapeXml(themeSection.heading)}</text>`
  );
  parts.push(
    `<text x="1538" y="383" text-anchor="end" font-family="${FONT_MONO}" font-size="11" fill="${theme.textMuted}">${escapeXml(themeSection.eyebrow)}</text>`
  );

  const wBarMax = 286;
  themeSection.rows.forEach((row, idx) => {
    const ry = 414 + idx * 78;
    const fillW = Math.max(8, (row.sharePct / maxThemeShare) * wBarMax);
    parts.push(`<circle cx="1258" cy="${ry + 10}" r="4.5" fill="${row.color}"/>`);
    parts.push(
      `<text x="1270" y="${ry + 15}" font-family="${FONT_SANS}" font-size="14" font-weight="700" fill="${theme.textPrimary}">${escapeXml(truncateText(row.title, 12))}</text>`
    );
    parts.push(
      `<text x="1538" y="${ry + 15}" text-anchor="end" font-family="${FONT_POSTER}" font-size="18" font-weight="800" fill="${row.color}">${row.sharePct.toFixed(1)}%</text>`
    );
    parts.push(
      `<text x="1270" y="${ry + 35}" font-family="${FONT_SANS}" font-size="11.5" fill="${theme.textMuted}">${escapeXml(truncateText(row.subtitle, 16))}</text>`
    );
    parts.push(
      `<text x="1538" y="${ry + 35}" text-anchor="end" font-family="${FONT_MONO}" font-size="11" fill="${theme.textMuted}">${escapeXml(row.metaRight)}</text>`
    );
    parts.push(
      `<rect x="1252" y="${ry + 46}" width="${wBarMax}" height="7.5" rx="3.75" fill="${theme.panelStrongFill}" fill-opacity="${theme.panelStrongOpacity}"/>`
    );
    parts.push(
      `<rect x="1252" y="${ry + 46}" width="${fillW.toFixed(1)}" height="7.5" rx="3.75" fill="${row.color}"/>`
    );
  });
  parts.push(`</g>`);

  // =========================================================================
  // 4. Spotlight Footer Strip & Colophon (y = 754..866)
  // =========================================================================
  parts.push(`<g id="spotlight-footer">`);
  parts.push(
    `<rect x="40" y="754" width="1520" height="74" rx="16" fill="${theme.panelStrongFill}" fill-opacity="${theme.panelStrongOpacity}" stroke="${theme.borderStrong}" stroke-opacity="${theme.borderStrongOpacity}" stroke-width="1.2"/>`
  );
  parts.push(
    `<rect x="40" y="766" width="5" height="50" rx="2.5" fill="${theme.accent}"/>`
  );
  parts.push(
    `<text x="64" y="781" font-family="${FONT_MONO}" font-size="11.5" font-weight="700" letter-spacing="1.2" fill="${theme.accent}">${escapeXml(truncateText(spotlight.eyebrow, 58))}</text>`
  );
  parts.push(
    `<text x="64" y="812" font-family="${quoteFont}" font-size="21" font-weight="700" fill="${theme.textPrimary}">${escapeXml(truncateText(`“${spotlight.quote}”`, 48))}</text>`
  );

  const badgeText = `${spotlight.badgeLeft} · ${spotlight.badgeRight}`;
  const badgeW = Math.round(Math.min(300, measureVisualUnits(badgeText) * 11.5 + 28));
  parts.push(
    `<rect x="${1538 - badgeW}" y="778" width="${badgeW}" height="28" rx="14" fill="${theme.panelFill}" fill-opacity="${theme.panelOpacity}" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}" stroke-width="1"/>`
  );
  parts.push(
    `<text x="${1538 - badgeW / 2}" y="796.5" text-anchor="middle" font-family="${FONT_MONO}" font-size="11.5" fill="${theme.textSecondary}">${escapeXml(truncateText(badgeText, 24))}</text>`
  );

  // Colophon
  parts.push(
    `<text x="40" y="858" font-family="${FONT_MONO}" font-size="12.5" font-weight="700" letter-spacing="1.8" fill="${theme.textMuted}">${escapeXml(`VIBE WRAPPED // ${year} · LOCAL-FIRST AI CODING RECAP`)}</text>`
  );
  parts.push(
    `<text x="1560" y="858" text-anchor="end" font-family="${FONT_MONO}" font-size="12" fill="${theme.textMuted}">${escapeXml(`${data.meta.isDemo ? 'DEMO MODE' : 'LOCAL VERIFIED'} · ${formatNum(data.overview.totalSessions)} SESSIONS · ${data.overview.activeDays} ACTIVE DAYS`)}</text>`
  );
  parts.push(`</g>`);

  parts.push(`</g>`);
  parts.push(`</svg>`);

  return parts.join('\n');
}

function renderLongLandingPoster(
  data: WrappedReportData,
  theme: SvgThemePalette,
  privacyMask: boolean
): string {
  const W = 1080;
  const PAD_X = 56;
  const CONTENT_W = W - PAD_X * 2; // 968
  const maskText = buildProjectAliasReplacer(data, privacyMask);
  const titleFont = theme.useMonoTitles ? FONT_MONO : FONT_POSTER;
  const quoteFont = theme.useSerifQuotes ? FONT_SERIF : FONT_POSTER;

  const year = data.meta.year;
  const dateRange = formatDateRange(data.meta.dateRangeStart, data.meta.dateRangeEnd);
  const personaTitle = maskText(data.persona.title);
  const personaTitleSize = measureVisualUnits(personaTitle) > 12 ? 50 : 62;
  const personaSubtitle = truncateText(maskText(data.persona.subtitle), 40);
  const oneLinerLines = wrapText(maskText(data.persona.yearOneLiner), 42, 2);
  const traits = data.persona.traits.slice(0, 3);

  const kpiStreakRange =
    data.overview.longestStreakDays > 0 && data.overview.longestStreakRange.start
      ? `${data.overview.longestStreakRange.start.slice(5)} ~ ${data.overview.longestStreakRange.end.slice(5)}`
      : '持续探索中';
  const kpiLateSub = data.lateNightRecord.hasRecord
    ? `全年 ${data.lateNightRecord.lateNightTotalNights} 个凌晨`
    : '作息规律';
  const kpiBusiestSub = data.activityDistribution.busiestDay.date
    ? `最忙 ${formatShortDate(data.activityDistribution.busiestDay.date)} (${formatNum(data.activityDistribution.busiestDay.count)})`
    : `共 ${formatNum(data.overview.totalSessions)} 场对话`;

  const techTerms = data.vocabulary.topTechTerms.slice(0, 16);
  const topLanguages = data.vocabulary.topLanguages.slice(0, 5);
  const catchphrases = data.vocabulary.catchphrases.slice(0, 6);
  const tone = data.vocabulary.toneProfile;
  const themeSection = resolveThemeRows(data, theme, maskText);
  const maxThemeShare = Math.max(1, ...themeSection.rows.map((r) => r.sharePct));
  const narrative = data.narrative;

  const bodyParts: string[] = [];
  let cursorY = 56;

  // =========================================================================
  // 1. Editorial Header
  // =========================================================================
  bodyParts.push(`<g id="header">`);
  bodyParts.push(
    `<text x="${PAD_X}" y="${cursorY + 34}" font-family="${titleFont}" font-size="34" font-weight="800" letter-spacing="2.5" fill="${theme.textPrimary}">VIBE WRAPPED <tspan fill="${theme.accent}">${year}</tspan></text>`
  );
  bodyParts.push(
    `<text x="${PAD_X}" y="${cursorY + 62}" font-family="${FONT_MONO}" font-size="14" fill="${theme.textMuted}">${escapeXml(`${dateRange}  ·  ${data.meta.timezone}  ·  ANNUAL LANDING RECAP`)}</text>`
  );

  if (privacyMask) {
    bodyParts.push(
      `<rect x="858" y="${cursorY + 6}" width="166" height="28" rx="14" fill="${theme.accent}" fill-opacity="0.14" stroke="${theme.accent}" stroke-opacity="0.45" stroke-width="1"/>`
    );
    bodyParts.push(`<circle cx="876" cy="${cursorY + 20}" r="4" fill="${theme.accent}"/>`);
    bodyParts.push(
      `<text x="888" y="${cursorY + 24.5}" font-family="${FONT_MONO}" font-size="11.5" font-weight="700" letter-spacing="1" fill="${theme.accent}">PRIVACY MASKED</text>`
    );
  } else {
    bodyParts.push(
      `<text x="1024" y="${cursorY + 24}" text-anchor="end" font-family="${FONT_MONO}" font-size="12.5" fill="${theme.textMuted}">${escapeXml(data.meta.llmEnriched ? `LLM NARRATIVE · ${data.meta.llmProvider?.toUpperCase() ?? 'ENRICHED'}` : 'LOCAL-FIRST RECAP')}</text>`
    );
  }

  bodyParts.push(renderAgentBadges(data.meta.detectedAgents, PAD_X, cursorY + 78, 'left', 7, theme));
  cursorY += 126;
  bodyParts.push(
    `<line x1="${PAD_X}" y1="${cursorY}" x2="${W - PAD_X}" y2="${cursorY}" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}" stroke-width="1"/>`
  );
  bodyParts.push(`</g>`);
  cursorY += 24;

  // =========================================================================
  // 2. Hero Spotlight: Annual Coding Persona + 3 Evidence Traits
  // =========================================================================
  const heroStartY = cursorY;
  const traitCardH = traits.length > 0 ? 116 : 0;
  const heroBoxH = 248 + (traits.length > 0 ? traitCardH + 22 : 0);

  bodyParts.push(`<g id="persona-hero">`);
  bodyParts.push(
    `<rect x="${PAD_X}" y="${heroStartY}" width="${CONTENT_W}" height="${heroBoxH}" rx="26" fill="${theme.panelFill}" fill-opacity="${theme.panelOpacity}" stroke="${theme.borderStrong}" stroke-opacity="${theme.borderStrongOpacity}" stroke-width="1.3"/>`
  );
  bodyParts.push(
    `<rect x="${PAD_X}" y="${heroStartY + 26}" width="7" height="${heroBoxH - 52}" rx="3.5" fill="url(#accent-bar)"/>`
  );

  // Eyebrow + Chronotype pill
  bodyParts.push(
    `<text x="88" y="${heroStartY + 42}" font-family="${FONT_MONO}" font-size="13" font-weight="700" letter-spacing="1.8" fill="${theme.accent}">${escapeXml(`ANNUAL CODING PERSONA // ${data.persona.archetypeId.toUpperCase()}`)}</text>`
  );
  const chronoLabel = `PEAK ${pad2(data.activityDistribution.chronotype.peakHour)}:00 · 静默 ${data.activityDistribution.quietWindow.label}`;
  const chronoW = Math.round(measureVisualUnits(chronoLabel) * 12 + 30);
  bodyParts.push(
    `<rect x="${998 - chronoW}" y="${heroStartY + 22}" width="${chronoW}" height="28" rx="14" fill="${theme.panelStrongFill}" fill-opacity="${theme.panelStrongOpacity}" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}" stroke-width="1"/>`
  );
  bodyParts.push(
    `<text x="${998 - chronoW / 2}" y="${heroStartY + 40.5}" text-anchor="middle" font-family="${FONT_MONO}" font-size="11.5" font-weight="600" fill="${theme.textSecondary}">${escapeXml(chronoLabel)}</text>`
  );

  // Oversized Persona Title & Subtitle
  bodyParts.push(
    `<text x="88" y="${heroStartY + 114}" font-family="${titleFont}" font-size="${personaTitleSize}" font-weight="800" fill="${theme.textPrimary}">${escapeXml(truncateText(personaTitle, 18))}</text>`
  );
  bodyParts.push(
    `<text x="88" y="${heroStartY + 152}" font-family="${FONT_SANS}" font-size="21" font-weight="500" fill="${theme.textSecondary}">${escapeXml(personaSubtitle)}</text>`
  );

  // Year One-Liner Quote Banner
  bodyParts.push(
    `<rect x="88" y="${heroStartY + 174}" width="908" height="60" rx="14" fill="${theme.panelStrongFill}" fill-opacity="${theme.panelStrongOpacity}" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}" stroke-width="1"/>`
  );
  bodyParts.push(
    `<rect x="88" y="${heroStartY + 184}" width="4" height="40" rx="2" fill="${theme.accent}"/>`
  );
  if (oneLinerLines.length === 1) {
    bodyParts.push(
      `<text x="108" y="${heroStartY + 210}" font-family="${quoteFont}" font-size="18.5" font-weight="600" fill="${theme.textPrimary}">${escapeXml(oneLinerLines[0])}</text>`
    );
  } else {
    oneLinerLines.forEach((line, idx) => {
      bodyParts.push(
        `<text x="108" y="${heroStartY + 199 + idx * 23}" font-family="${quoteFont}" font-size="16.5" font-weight="600" fill="${theme.textPrimary}">${escapeXml(line)}</text>`
      );
    });
  }

  // 3 Evidence-Backed Trait Cards
  if (traits.length > 0) {
    const traitY = heroStartY + 250;
    const traitGap = 14;
    const traitW = (908 - traitGap * (traits.length - 1)) / traits.length;
    const traitColors = [theme.accent, theme.accentSecondary, theme.accentTertiary];

    traits.forEach((tr, idx) => {
      const tx = 88 + idx * (traitW + traitGap);
      const tColor = traitColors[idx % traitColors.length];
      bodyParts.push(
        `<rect x="${tx.toFixed(1)}" y="${traitY}" width="${traitW.toFixed(1)}" height="${traitCardH}" rx="16" fill="${theme.panelStrongFill}" fill-opacity="${theme.panelStrongOpacity}" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}" stroke-width="1"/>`
      );
      bodyParts.push(
        `<text x="${(tx + 16).toFixed(1)}" y="${traitY + 26}" font-family="${FONT_MONO}" font-size="11.5" font-weight="700" fill="${tColor}">0${idx + 1}</text>`
      );
      bodyParts.push(
        `<text x="${(tx + 40).toFixed(1)}" y="${traitY + 27}" font-family="${FONT_SANS}" font-size="16" font-weight="700" fill="${theme.textPrimary}">${escapeXml(truncateText(maskText(tr.label), 12))}</text>`
      );
      const evLines = wrapText(maskText(tr.evidence), 16, 3);
      evLines.forEach((line, lIdx) => {
        bodyParts.push(
          `<text x="${(tx + 16).toFixed(1)}" y="${traitY + 54 + lIdx * 20}" font-family="${FONT_SANS}" font-size="13.5" fill="${theme.textSecondary}">${escapeXml(line)}</text>`
        );
      });
    });
  }
  bodyParts.push(`</g>`);
  cursorY = heroStartY + heroBoxH + 22;

  // =========================================================================
  // 3. 4-Box KPI Strip + Meta Subtitle Bar
  // =========================================================================
  bodyParts.push(`<g id="kpi-strip">`);
  const kpis = [
    {
      label: '总提问数',
      tag: 'PROMPTS',
      value: formatNum(data.overview.totalUserMessages),
      unit: '',
      sub: `${formatNum(data.overview.totalSessions)} 场对话`,
      color: theme.accent,
    },
    {
      label: '活跃天数',
      tag: 'ACTIVE DAYS',
      value: formatNum(data.overview.activeDays),
      unit: '天',
      sub: kpiBusiestSub,
      color: theme.accentSecondary,
    },
    {
      label: '最晚时刻',
      tag: 'LATE NIGHT',
      value: data.lateNightRecord.displayTime || '--:--',
      unit: '',
      sub: kpiLateSub,
      color: theme.accentTertiary,
    },
    {
      label: '最长连击',
      tag: 'STREAK',
      value: formatNum(data.overview.longestStreakDays),
      unit: '天',
      sub: kpiStreakRange,
      color: theme.accentWarm,
    },
  ];

  kpis.forEach((kpi, idx) => {
    const x = PAD_X + idx * 246;
    const y = cursorY;
    const w = 230;
    const h = 136;
    bodyParts.push(
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="18" fill="${theme.panelFill}" fill-opacity="${theme.panelOpacity}" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}" stroke-width="1"/>`
    );
    bodyParts.push(`<rect x="${x + 18}" y="${y}" width="44" height="3" rx="1.5" fill="${kpi.color}"/>`);
    bodyParts.push(
      `<text x="${x + 18}" y="${y + 30}" font-family="${FONT_SANS}" font-size="14" font-weight="600" fill="${theme.textSecondary}">${escapeXml(kpi.label)}</text>`
    );
    bodyParts.push(
      `<text x="${x + w - 18}" y="${y + 30}" text-anchor="end" font-family="${FONT_MONO}" font-size="10.5" fill="${theme.textMuted}">${escapeXml(kpi.tag)}</text>`
    );
    const valSize = kpi.value.length >= 7 ? 36 : 42;
    bodyParts.push(
      `<text x="${x + 18}" y="${y + 88}" font-family="${FONT_POSTER}" font-size="${valSize}" font-weight="800" fill="${kpi.color}">${escapeXml(kpi.value)}${
        kpi.unit
          ? `<tspan dx="4" font-family="${FONT_SANS}" font-size="18" font-weight="600" fill="${theme.textSecondary}">${escapeXml(kpi.unit)}</tspan>`
          : ''
      }</text>`
    );
    bodyParts.push(
      `<text x="${x + 18}" y="${y + 118}" font-family="${FONT_SANS}" font-size="12.5" fill="${theme.textMuted}">${escapeXml(truncateText(kpi.sub, 16))}</text>`
    );
  });

  bodyParts.push(
    `<rect x="${PAD_X}" y="${cursorY + 148}" width="${CONTENT_W}" height="38" rx="11" fill="${theme.panelStrongFill}" fill-opacity="${theme.panelStrongOpacity}" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}" stroke-width="1"/>`
  );
  bodyParts.push(
    `<text x="540" y="${cursorY + 172}" text-anchor="middle" font-family="${FONT_MONO}" font-size="13.5" font-weight="500" fill="${theme.textSecondary}">${escapeXml(truncateText(buildMetaSubtitle(data), 76))}</text>`
  );
  bodyParts.push(`</g>`);
  cursorY += 208;

  // =========================================================================
  // 4. Core Spotlight: Annual High-Frequency Vocabulary Constellation + Languages
  // =========================================================================
  const vocabStartY = cursorY;
  const featuredTerms = techTerms.slice(0, 4);
  const secondaryTerms = techTerms.slice(4, 16);
  const secondaryRows = Math.ceil(secondaryTerms.length / 4);
  const hasLangBar = topLanguages.length > 0;
  const vocabBoxH =
    78 +
    (featuredTerms.length > 0 ? 84 : 44) +
    (secondaryRows > 0 ? secondaryRows * 52 + 12 : 0) +
    (hasLangBar ? 74 : 18);

  bodyParts.push(`<g id="annual-vocabulary">`);
  bodyParts.push(
    `<rect x="${PAD_X}" y="${vocabStartY}" width="${CONTENT_W}" height="${vocabBoxH}" rx="24" fill="${theme.panelFill}" fill-opacity="${theme.panelOpacity}" stroke="${theme.borderStrong}" stroke-opacity="${theme.borderStrongOpacity}" stroke-width="1.2"/>`
  );
  bodyParts.push(
    `<text x="84" y="${vocabStartY + 38}" font-family="${FONT_MONO}" font-size="11.5" font-weight="700" letter-spacing="1.6" fill="${theme.accentSecondary}">SIGNATURE VOCABULARY // TOP ${Math.max(1, techTerms.length)}</text>`
  );
  bodyParts.push(
    `<text x="84" y="${vocabStartY + 68}" font-family="${titleFont}" font-size="28" font-weight="800" fill="${theme.textPrimary}">年度高频词星图</text>`
  );

  // Category legend dots
  const legendEntries: Array<{ key: 'stack' | 'action' | 'domain'; label: string; x: number }> = [
    { key: 'stack', label: '技术栈', x: 774 },
    { key: 'action', label: '工程动作', x: 856 },
    { key: 'domain', label: '领域词', x: 944 },
  ];
  for (const le of legendEntries) {
    const toneStyle = theme.categories[le.key];
    bodyParts.push(`<circle cx="${le.x}" cy="${vocabStartY + 60}" r="4.5" fill="${toneStyle.dot}"/>`);
    bodyParts.push(
      `<text x="${le.x + 11}" y="${vocabStartY + 64.5}" font-family="${FONT_SANS}" font-size="12.5" fill="${theme.textMuted}">${le.label}</text>`
    );
  }

  let vInnerY = vocabStartY + 86;

  if (featuredTerms.length === 0) {
    bodyParts.push(
      `<text x="84" y="${vInnerY + 26}" font-family="${FONT_SANS}" font-size="15" fill="${theme.textMuted}">暂无足够语料统计高频技术词</text>`
    );
    vInnerY += 44;
  } else {
    // Top 4 Hero Word Cards
    const heroGap = 12;
    const heroW = (912 - heroGap * 3) / 4;
    featuredTerms.forEach((item, idx) => {
      const fx = 84 + idx * (heroW + heroGap);
      const toneStyle = theme.categories[item.category];
      bodyParts.push(
        `<rect x="${fx.toFixed(1)}" y="${vInnerY}" width="${heroW.toFixed(1)}" height="70" rx="16" fill="${toneStyle.fill}" fill-opacity="${Math.min(0.24, toneStyle.fillOpacity + 0.06)}" stroke="${toneStyle.stroke}" stroke-opacity="${Math.min(0.6, toneStyle.strokeOpacity + 0.12)}" stroke-width="1.2"/>`
      );
      bodyParts.push(
        `<text x="${(fx + 16).toFixed(1)}" y="${vInnerY + 26}" font-family="${FONT_MONO}" font-size="11" font-weight="700" fill="${toneStyle.dot}">#${idx + 1}</text>`
      );
      bodyParts.push(
        `<text x="${(fx + heroW - 14).toFixed(1)}" y="${vInnerY + 26}" text-anchor="end" font-family="${FONT_MONO}" font-size="12" font-weight="700" fill="${theme.textSecondary}">×${formatNum(item.count)}</text>`
      );
      bodyParts.push(
        `<text x="${(fx + 16).toFixed(1)}" y="${vInnerY + 55}" font-family="${FONT_SANS}" font-size="21" font-weight="800" fill="${toneStyle.text}">${escapeXml(truncateText(item.term, 9))}</text>`
      );
    });
    vInnerY += 84;

    // Remaining Top 5..16 Pill Grid (4 cols)
    secondaryTerms.forEach((item, idx) => {
      const col = idx % 4;
      const row = Math.floor(idx / 4);
      const px = 84 + col * 231;
      const py = vInnerY + row * 52;
      const pw = 219;
      const ph = 40;
      const toneStyle = theme.categories[item.category];
      bodyParts.push(
        `<rect x="${px}" y="${py}" width="${pw}" height="${ph}" rx="20" fill="${toneStyle.fill}" fill-opacity="${toneStyle.fillOpacity}" stroke="${toneStyle.stroke}" stroke-opacity="${toneStyle.strokeOpacity}" stroke-width="1"/>`
      );
      bodyParts.push(`<circle cx="${px + 16}" cy="${py + 20}" r="4" fill="${toneStyle.dot}"/>`);
      bodyParts.push(
        `<text x="${px + 28}" y="${py + 25}" font-family="${FONT_SANS}" font-size="14.5" font-weight="700" fill="${toneStyle.text}">${escapeXml(truncateText(item.term, 9))}</text>`
      );
      bodyParts.push(
        `<text x="${px + pw - 14}" y="${py + 24.5}" text-anchor="end" font-family="${FONT_MONO}" font-size="12" fill="${theme.textMuted}">×${formatNum(item.count)}</text>`
      );
    });
    if (secondaryRows > 0) {
      vInnerY += secondaryRows * 52 + 10;
    }
  }

  // Programming Languages Strip
  if (hasLangBar) {
    const langColors = [
      theme.accentSecondary,
      theme.accent,
      theme.accentTertiary,
      theme.accentWarm,
      '#f472b6',
    ];
    const barTotalW = 912;
    bodyParts.push(
      `<line x1="84" y1="${vInnerY}" x2="996" y2="${vInnerY}" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}" stroke-width="1"/>`
    );
    bodyParts.push(
      `<text x="84" y="${vInnerY + 24}" font-family="${FONT_SANS}" font-size="13" font-weight="600" fill="${theme.textSecondary}">高频编程语言分布</text>`
    );

    let barX = 84;
    const shareSum = Math.max(1, topLanguages.reduce((acc, l) => acc + Math.max(1, l.sharePct), 0));
    topLanguages.forEach((lang, idx) => {
      const segW = Math.max(24, (Math.max(1, lang.sharePct) / shareSum) * (barTotalW - (topLanguages.length - 1) * 4));
      const drawW = idx === topLanguages.length - 1 ? Math.max(12, 84 + barTotalW - barX) : segW;
      bodyParts.push(
        `<rect x="${barX.toFixed(1)}" y="${vInnerY + 34}" width="${drawW.toFixed(1)}" height="10" rx="5" fill="${langColors[idx % langColors.length]}"/>`
      );
      barX += drawW + 4;
    });

    let legX = 84;
    topLanguages.forEach((lang, idx) => {
      const label = `${lang.lang} ${lang.sharePct.toFixed(0)}%`;
      if (legX > 920) return;
      bodyParts.push(
        `<circle cx="${legX + 5}" cy="${vInnerY + 59}" r="4" fill="${langColors[idx % langColors.length]}"/>`
      );
      bodyParts.push(
        `<text x="${legX + 15}" y="${vInnerY + 63}" font-family="${FONT_MONO}" font-size="12.5" fill="${theme.textSecondary}">${escapeXml(label)}</text>`
      );
      legX += Math.round(label.length * 8.2 + 42);
    });
  }
  bodyParts.push(`</g>`);
  cursorY = vocabStartY + vocabBoxH + 22;

  // =========================================================================
  // 5. Core Spotlight: AI Catchphrases Showcase + Prompt Style Profile
  // =========================================================================
  const cpStartY = cursorY;
  const topCatchphrase = catchphrases[0];
  const restCatchphrases = catchphrases.slice(1, 6);
  const restRows = restCatchphrases.length > 0 ? Math.ceil(restCatchphrases.length / 2) : 0;
  const cpBoxH =
    82 +
    (topCatchphrase ? 106 : 56) +
    (restRows > 0 ? restRows * 56 + 12 : 0) +
    52;

  bodyParts.push(`<g id="ai-catchphrases">`);
  bodyParts.push(
    `<rect x="${PAD_X}" y="${cpStartY}" width="${CONTENT_W}" height="${cpBoxH}" rx="24" fill="${theme.panelFill}" fill-opacity="${theme.panelOpacity}" stroke="${theme.borderStrong}" stroke-opacity="${theme.borderStrongOpacity}" stroke-width="1.2"/>`
  );
  bodyParts.push(
    `<text x="84" y="${cpStartY + 38}" font-family="${FONT_MONO}" font-size="11.5" font-weight="700" letter-spacing="1.6" fill="${theme.accent}">SIGNATURE CATCHPHRASES // PROMPT HABITS</text>`
  );
  bodyParts.push(
    `<text x="84" y="${cpStartY + 68}" font-family="${titleFont}" font-size="28" font-weight="800" fill="${theme.textPrimary}">你的 AI 口头禅</text>`
  );
  bodyParts.push(
    `<text x="996" y="${cpStartY + 66}" text-anchor="end" font-family="${FONT_MONO}" font-size="12" fill="${theme.textMuted}">${escapeXml(`平均提问 ${Math.round(tone.avgPromptChars)} 字 · 礼貌度 ${Math.round(tone.politenessScore)} · 代码率 ${tone.codePasteRatio.toFixed(0)}%`)}</text>`
  );

  let cpY = cpStartY + 86;
  if (!topCatchphrase) {
    bodyParts.push(
      `<text x="84" y="${cpY + 30}" font-family="${FONT_SANS}" font-size="15" fill="${theme.textMuted}">暂无明显重复口头禅，提问方式高度多样化</text>`
    );
    cpY += 56;
  } else {
    // Featured #1 Catchphrase Banner
    bodyParts.push(
      `<rect x="84" y="${cpY}" width="912" height="92" rx="18" fill="${theme.accent}" fill-opacity="0.12" stroke="${theme.accent}" stroke-opacity="0.45" stroke-width="1.4"/>`
    );
    bodyParts.push(
      `<text x="108" y="${cpY + 28}" font-family="${FONT_MONO}" font-size="11.5" font-weight="700" letter-spacing="1.2" fill="${theme.accent}">NO.1 MOST REPEATED PHRASE</text>`
    );
    bodyParts.push(
      `<text x="108" y="${cpY + 68}" font-family="${quoteFont}" font-size="30" font-weight="800" fill="${theme.textPrimary}">${escapeXml(`“${truncateText(maskText(topCatchphrase.phrase), 24)}”`)}</text>`
    );
    // Count badge on right
    const countText = `×${formatNum(topCatchphrase.count)}`;
    const countW = Math.max(88, Math.round(measureVisualUnits(countText) * 18 + 32));
    bodyParts.push(
      `<rect x="${974 - countW}" y="${cpY + 24}" width="${countW}" height="44" rx="22" fill="${theme.accent}"/>`
    );
    bodyParts.push(
      `<text x="${974 - countW / 2}" y="${cpY + 53}" text-anchor="middle" font-family="${FONT_POSTER}" font-size="24" font-weight="800" fill="${theme.isDark ? '#06120c' : '#ffffff'}">${escapeXml(countText)}</text>`
    );
    cpY += 106;

    // #2 ~ #6 Catchphrase Sticker Chips (2 cols)
    restCatchphrases.forEach((cp, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = 84 + col * 462;
      const cy = cpY + row * 56;
      const cw = 450;
      const ch = 44;
      bodyParts.push(
        `<rect x="${cx}" y="${cy}" width="${cw}" height="${ch}" rx="14" fill="${theme.panelStrongFill}" fill-opacity="${theme.panelStrongOpacity}" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}" stroke-width="1"/>`
      );
      bodyParts.push(
        `<text x="${cx + 16}" y="${cy + 27}" font-family="${FONT_MONO}" font-size="12" font-weight="700" fill="${theme.accent}">#${idx + 2}</text>`
      );
      bodyParts.push(
        `<text x="${cx + 46}" y="${cy + 28}" font-family="${FONT_SANS}" font-size="16" font-weight="700" fill="${theme.textPrimary}">${escapeXml(`“${truncateText(maskText(cp.phrase), 19)}”`)}</text>`
      );
      bodyParts.push(
        `<text x="${cx + cw - 16}" y="${cy + 27}" text-anchor="end" font-family="${FONT_MONO}" font-size="13.5" font-weight="700" fill="${theme.accentSecondary}">×${formatNum(cp.count)}</text>`
      );
    });
    if (restRows > 0) {
      cpY += restRows * 56 + 10;
    }
  }

  // Prompt Tone Bar
  const toneLabel =
    tone.politenessScore >= 55
      ? '礼貌协作派'
      : tone.avgPromptChars >= 120
        ? '上下文详述派'
        : '精炼直球派';
  bodyParts.push(
    `<text x="84" y="${cpStartY + cpBoxH - 20}" font-family="${FONT_SANS}" font-size="13" fill="${theme.textMuted}">${escapeXml(`沟通风格：${toneLabel}  ·  高频项目：${truncateText(buildTopProjectsSummary(data, privacyMask, 3), 38)}`)}</text>`
  );
  bodyParts.push(`</g>`);
  cursorY = cpStartY + cpBoxH + 22;

  // =========================================================================
  // 6. Full 365-Day Contribution Heatmap
  // =========================================================================
  const hmStartY = cursorY;
  const hmBoxH = 246;
  bodyParts.push(`<g id="heatmap">`);
  bodyParts.push(
    `<rect x="${PAD_X}" y="${hmStartY}" width="${CONTENT_W}" height="${hmBoxH}" rx="22" fill="${theme.panelFill}" fill-opacity="${theme.panelOpacity}" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}" stroke-width="1"/>`
  );
  bodyParts.push(
    `<text x="84" y="${hmStartY + 38}" font-family="${titleFont}" font-size="21" font-weight="700" fill="${theme.textPrimary}">365 天编程热力图</text>`
  );
  bodyParts.push(
    `<text x="262" y="${hmStartY + 37}" font-family="${FONT_MONO}" font-size="12" fill="${theme.textMuted}">${escapeXml(`CONTRIBUTION MATRIX · ${year}`)}</text>`
  );
  bodyParts.push(renderHeatmapLegend(994, hmStartY + 26, theme, 12));
  bodyParts.push(
    renderHeatmapGrid(data, theme, {
      gridX: 108,
      gridY: hmStartY + 80,
      availableWidth: 884,
      cellSize: 13,
      gap: 3.4,
      monthLabelY: hmStartY + 68,
      fontSize: 11.5,
    })
  );
  const busiestMonthText = data.activityDistribution.busiestMonth.month
    ? `最忙月份 ${data.activityDistribution.busiestMonth.month} (${formatNum(data.activityDistribution.busiestMonth.messages)} 条)`
    : `${year} 年度记录`;
  const wvw = data.activityDistribution.weekdayVsWeekend;
  bodyParts.push(
    `<text x="84" y="${hmStartY + 224}" font-family="${FONT_SANS}" font-size="13" fill="${theme.textMuted}">${escapeXml(`全年活跃 ${data.overview.activeDays} 天  ·  ${busiestMonthText}`)}</text>`
  );
  bodyParts.push(
    `<text x="994" y="${hmStartY + 224}" text-anchor="end" font-family="${FONT_MONO}" font-size="12.5" fill="${theme.textMuted}">${escapeXml(`工作日均 ${wvw.weekdayAvgMessages.toFixed(1)} · 周末均 ${wvw.weekendAvgMessages.toFixed(1)}`)}</text>`
  );
  bodyParts.push(`</g>`);
  cursorY = hmStartY + hmBoxH + 22;

  // =========================================================================
  // 7. Split Row: 24h Polar Clock (Left) + Top Themes / Agent Mix (Right)
  // =========================================================================
  const splitStartY = cursorY;
  const splitH = 426;
  bodyParts.push(`<g id="clock-and-themes">`);
  bodyParts.push(
    `<rect x="${PAD_X}" y="${splitStartY}" width="428" height="${splitH}" rx="22" fill="${theme.panelFill}" fill-opacity="${theme.panelOpacity}" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}" stroke-width="1"/>`
  );
  bodyParts.push(
    `<text x="84" y="${splitStartY + 38}" font-family="${titleFont}" font-size="20" font-weight="700" fill="${theme.textPrimary}">24 小时生物钟</text>`
  );
  bodyParts.push(
    `<text x="456" y="${splitStartY + 37}" text-anchor="end" font-family="${FONT_MONO}" font-size="12" font-weight="600" fill="${theme.accent}">${escapeXml(`PEAK ${pad2(data.activityDistribution.chronotype.peakHour)}:00`)}</text>`
  );
  bodyParts.push(
    renderPolarClock(data, theme, {
      cx: 270,
      cy: splitStartY + 216,
      innerR: 54,
      maxBarLen: 70,
      strokeWidth: 8.5,
      labelR: 142,
      peakFontSize: 28,
    })
  );
  bodyParts.push(
    `<text x="270" y="${splitStartY + 400}" text-anchor="middle" font-family="${FONT_MONO}" font-size="12.5" fill="${theme.textMuted}">${escapeXml(`静默窗口 ${data.activityDistribution.quietWindow.label}  ·  ${data.activityDistribution.chronotype.label}`)}</text>`
  );

  // Right: Top 4 Themes
  bodyParts.push(
    `<rect x="504" y="${splitStartY}" width="520" height="${splitH}" rx="22" fill="${theme.panelFill}" fill-opacity="${theme.panelOpacity}" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}" stroke-width="1"/>`
  );
  bodyParts.push(
    `<text x="532" y="${splitStartY + 38}" font-family="${titleFont}" font-size="20" font-weight="700" fill="${theme.textPrimary}">${escapeXml(themeSection.heading)}</text>`
  );
  bodyParts.push(
    `<text x="996" y="${splitStartY + 37}" text-anchor="end" font-family="${FONT_MONO}" font-size="12" fill="${theme.textMuted}">${escapeXml(themeSection.eyebrow)}</text>`
  );

  const barMaxW = 464;
  themeSection.rows.forEach((row, idx) => {
    const ry = splitStartY + 68 + idx * 85;
    const fillW = Math.max(8, (row.sharePct / maxThemeShare) * barMaxW);
    bodyParts.push(`<circle cx="539" cy="${ry + 12}" r="5" fill="${row.color}"/>`);
    bodyParts.push(
      `<text x="554" y="${ry + 17}" font-family="${FONT_SANS}" font-size="16.5" font-weight="700" fill="${theme.textPrimary}">${escapeXml(truncateText(row.title, 18))}</text>`
    );
    bodyParts.push(
      `<text x="996" y="${ry + 18}" text-anchor="end" font-family="${FONT_POSTER}" font-size="22" font-weight="800" fill="${row.color}">${row.sharePct.toFixed(1)}%</text>`
    );
    bodyParts.push(
      `<text x="554" y="${ry + 40}" font-family="${FONT_SANS}" font-size="13" fill="${theme.textMuted}">${escapeXml(truncateText(row.subtitle, 24))}</text>`
    );
    bodyParts.push(
      `<text x="996" y="${ry + 40}" text-anchor="end" font-family="${FONT_MONO}" font-size="12" fill="${theme.textMuted}">${escapeXml(row.metaRight)}</text>`
    );
    bodyParts.push(
      `<rect x="532" y="${ry + 54}" width="${barMaxW}" height="9" rx="4.5" fill="${theme.panelStrongFill}" fill-opacity="${theme.panelStrongOpacity}"/>`
    );
    bodyParts.push(
      `<rect x="532" y="${ry + 54}" width="${fillW.toFixed(1)}" height="9" rx="4.5" fill="${row.color}"/>`
    );
  });
  bodyParts.push(`</g>`);
  cursorY = splitStartY + splitH + 22;

  // =========================================================================
  // 8. Condensed Narrative Highlights (Debug Spotlight + Human Quotes)
  // =========================================================================
  const hasDebug = Boolean(narrative?.debugStory.hasStory);
  const topHighlights = (narrative?.humanHighlights ?? []).slice(0, 2);

  if (hasDebug || topHighlights.length > 0) {
    const hlStartY = cursorY;
    const debugH = hasDebug ? 132 : 0;
    const quotesH = topHighlights.length > 0 ? topHighlights.length * 98 + 30 : 0;
    const hlBoxH = 68 + debugH + (hasDebug && topHighlights.length > 0 ? 16 : 0) + quotesH;

    bodyParts.push(`<g id="narrative-highlights">`);
    bodyParts.push(
      `<rect x="${PAD_X}" y="${hlStartY}" width="${CONTENT_W}" height="${hlBoxH}" rx="22" fill="${theme.panelFill}" fill-opacity="${theme.panelOpacity}" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}" stroke-width="1"/>`
    );
    bodyParts.push(
      `<text x="84" y="${hlStartY + 38}" font-family="${titleFont}" font-size="20" font-weight="700" fill="${theme.textPrimary}">年度名场面与人类高光</text>`
    );
    bodyParts.push(
      `<text x="996" y="${hlStartY + 37}" text-anchor="end" font-family="${FONT_MONO}" font-size="12" fill="${theme.textMuted}">STORY HIGHLIGHTS</text>`
    );

    let innerY = hlStartY + 56;
    if (hasDebug && narrative) {
      const story = narrative.debugStory;
      const projLabel = privacyMask ? story.projectAlias : story.projectName;
      bodyParts.push(
        `<rect x="84" y="${innerY}" width="912" height="${debugH}" rx="16" fill="${theme.panelStrongFill}" fill-opacity="${theme.panelStrongOpacity}" stroke="${theme.borderStrong}" stroke-opacity="${theme.borderStrongOpacity}" stroke-width="1"/>`
      );
      bodyParts.push(
        `<rect x="84" y="${innerY + 18}" width="5" height="${debugH - 36}" rx="2.5" fill="${theme.accentWarm}"/>`
      );
      bodyParts.push(
        `<text x="106" y="${innerY + 30}" font-family="${FONT_MONO}" font-size="11.5" font-weight="700" fill="${theme.accentWarm}">${escapeXml(`DEBUG STORY // ${story.logicalDate} · ${story.turnCount} 轮 · ${projLabel}`)}</text>`
      );
      bodyParts.push(
        `<text x="106" y="${innerY + 60}" font-family="${FONT_SANS}" font-size="18.5" font-weight="700" fill="${theme.textPrimary}">${escapeXml(truncateText(maskText(story.title), 36))}</text>`
      );
      const punchLines = wrapText(maskText(story.punchline || story.acts.breakthrough), 42, 2);
      punchLines.forEach((line, idx) => {
        bodyParts.push(
          `<text x="106" y="${innerY + 88 + idx * 22}" font-family="${FONT_SANS}" font-size="14" fill="${theme.textSecondary}">${escapeXml(line)}</text>`
        );
      });
      innerY += debugH + 16;
    }

    if (topHighlights.length > 0) {
      topHighlights.forEach((hl, idx) => {
        const qy = innerY + idx * 98;
        bodyParts.push(
          `<rect x="84" y="${qy}" width="912" height="86" rx="14" fill="${theme.panelStrongFill}" fill-opacity="${theme.panelStrongOpacity}" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}" stroke-width="1"/>`
        );
        bodyParts.push(
          `<text x="104" y="${qy + 26}" font-family="${FONT_MONO}" font-size="11.5" font-weight="700" fill="${theme.accentSecondary}">${escapeXml(`[${hl.tag}]  ${hl.date} ${hl.time}`)}</text>`
        );
        bodyParts.push(
          `<text x="104" y="${qy + 52}" font-family="${quoteFont}" font-size="15.5" font-weight="700" fill="${theme.textPrimary}">${escapeXml(`“${truncateText(maskText(hl.quote), 40)}”`)}</text>`
        );
        bodyParts.push(
          `<text x="104" y="${qy + 74}" font-family="${FONT_SANS}" font-size="12.5" fill="${theme.textMuted}">${escapeXml(truncateText(maskText(hl.commentary), 46))}</text>`
        );
      });
    }

    bodyParts.push(`</g>`);
    cursorY = hlStartY + hlBoxH + 22;
  }

  // =========================================================================
  // 9. Colophon Footer
  // =========================================================================
  bodyParts.push(`<g id="colophon">`);
  bodyParts.push(
    `<line x1="${PAD_X}" y1="${cursorY}" x2="${W - PAD_X}" y2="${cursorY}" stroke="${theme.border}" stroke-opacity="${theme.borderOpacity}" stroke-width="1"/>`
  );
  bodyParts.push(
    `<text x="${PAD_X}" y="${cursorY + 34}" font-family="${FONT_MONO}" font-size="13.5" font-weight="700" letter-spacing="1.8" fill="${theme.textMuted}">${escapeXml(`VIBE WRAPPED // ${year} · LOCAL-FIRST AI CODING ANNUAL LANDING`)}</text>`
  );
  bodyParts.push(
    `<text x="${W - PAD_X}" y="${cursorY + 34}" text-anchor="end" font-family="${FONT_MONO}" font-size="13" fill="${theme.textMuted}">${escapeXml(`${formatNum(data.overview.totalSessions)} SESSIONS · ${data.overview.activeDays} DAYS`)}</text>`
  );
  bodyParts.push(`</g>`);

  const H = cursorY + 68;

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeXml(`Vibe Wrapped ${year} Annual Long Landing Poster`)}">`
  );
  parts.push(`<title>${escapeXml(`Vibe Wrapped ${year} — ${personaTitle}`)}</title>`);
  parts.push(
    `<desc>${escapeXml(`Long-form AI coding annual landing poster for ${year}. Persona, top vocabulary, AI catchphrases, heatmap, and highlights.`)}</desc>`
  );
  parts.push(renderSharedDefs(W, H, theme));
  parts.push(`<g clip-path="url(#canvas-clip)">`);
  parts.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="url(#bg-grad)"/>`);
  parts.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="url(#glow-1)"/>`);
  parts.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="url(#glow-2)"/>`);
  parts.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="url(#glow-3)"/>`);
  parts.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="url(#bg-grid)"/>`);
  parts.push(
    `<rect x="24" y="24" width="${W - 48}" height="${H - 48}" rx="28" fill="none" stroke="${theme.borderStrong}" stroke-opacity="${theme.borderStrongOpacity}" stroke-width="1.2"/>`
  );
  parts.push(bodyParts.join('\n'));
  parts.push(`</g>`);
  parts.push(`</svg>`);

  return parts.join('\n');
}

export function renderSummaryPosterSvg(
  data: WrappedReportData,
  options?: SvgPosterOptions
): string {
  const themeKey: CardTheme = options?.theme ?? 'midnight';
  const theme = SVG_THEMES[themeKey] ?? SVG_THEMES.midnight;
  const aspect = options?.aspect ?? '9:16';
  const privacyMask = options?.privacyMask ?? Boolean(data.meta.privacyMaskedByDefault);

  if (aspect === '16:9') {
    return renderWidescreenPoster(data, theme, privacyMask);
  }
  if (aspect === 'long') {
    return renderLongLandingPoster(data, theme, privacyMask);
  }
  return renderVerticalPoster(data, theme, privacyMask);
}
