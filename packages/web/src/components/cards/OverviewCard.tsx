import { useState } from 'react';
import { motion } from 'motion/react';
import { Shield, Flame, Clock, MessageSquare, CalendarDays } from 'lucide-react';
import { AGENT_COLORS, AGENT_LABELS, type AgentSource } from '@vibe-wrapped/shared';
import type { WrappedCardProps } from '../../lib/types';
import { CARD_THEMES } from '../../lib/themes';
import {
  formatCharsZh,
  formatNumber,
  formatShortDate,
  formatSlideIndex,
  formatTokensZh,
  hexToRgba,
  resolveProjectName,
} from '../../lib/format';
import { CardChrome } from '../CardChrome';
import { CountUp } from '../CountUp';

export function OverviewCard({ data, mode, aspect, theme, privacyMask }: WrappedCardProps) {
  const tokens = CARD_THEMES[theme];
  const { meta, overview } = data;
  const animate = mode === 'story';
  const slideIndex = formatSlideIndex(data, 'overview', 2);
  const isWide = aspect === '16:9';
  const isSquare = aspect === '1:1';

  const [selectedAgent, setSelectedAgent] = useState<AgentSource | null>(null);
  const activeAgent = selectedAgent ?? overview.primaryAgent;
  const activeAgentInfo =
    overview.agentBreakdown.find((a) => a.agent === activeAgent) ?? overview.agentBreakdown[0];

  const topModels = overview.modelBreakdown.slice(0, isWide ? 3 : 3);
  const topProjects = overview.topProjects.slice(0, isWide ? 3 : isSquare ? 3 : 4);

  const headingClass = tokens.useMonoHeadings ? 'font-mono-tech' : 'font-display';
  const numClass = tokens.useMonoHeadings ? 'font-mono-tech tabular-nums' : 'font-num';

  const kpiItems = [
    {
      label: '总提问次数',
      value: overview.totalUserMessages,
      unit: '次',
      sub: `${formatNumber(overview.totalSessions)} 次会话`,
      icon: MessageSquare,
      color: tokens.accent,
      decimals: 0,
    },
    {
      label: '活跃天数',
      value: overview.activeDays,
      unit: '天',
      sub: `占全年 ${Math.min(100, Math.round((overview.activeDays / 365) * 100))}%`,
      icon: CalendarDays,
      color: tokens.accentSecondary,
      decimals: 0,
    },
    {
      label: '最长连续打卡',
      value: overview.longestStreakDays,
      unit: '天',
      sub: `${formatShortDate(overview.longestStreakRange.start)} - ${formatShortDate(overview.longestStreakRange.end)}`,
      icon: Flame,
      color: '#f97316',
      decimals: 0,
    },
    {
      label: overview.totalTokens ? '专注时长 / Token' : '估算专注时长',
      value: overview.estimatedActiveHours,
      unit: 'h',
      sub: overview.totalTokens
        ? `吞吐 ${formatTokensZh(overview.totalTokens.total)} Tokens`
        : `累计输入 ${formatCharsZh(overview.totalUserChars)}`,
      icon: Clock,
      color: tokens.accentTertiary,
      decimals: 1,
    },
  ];

  const KpiGrid = (
    <div className="grid grid-cols-2 gap-2.5">
      {kpiItems.map((item, idx) => {
        const Icon = item.icon;
        return (
          <motion.div
            key={item.label}
            initial={animate ? { opacity: 0, y: 12 } : false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.06 * idx }}
            className="rounded-xl px-3.5 py-2.5 flex flex-col justify-between"
            style={{
              background: tokens.surface,
              border: `1px solid ${tokens.border}`,
            }}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-medium" style={{ color: tokens.textMuted }}>
                {item.label}
              </span>
              <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: item.color }} />
            </div>
            <div className="mt-1 flex items-baseline gap-1">
              <span
                className={`${numClass} font-bold leading-none ${
                  isWide ? 'text-[28px]' : isSquare ? 'text-[28px]' : 'text-[30px]'
                }`}
                style={{ color: tokens.textPrimary }}
              >
                <CountUp value={item.value} mode={mode} decimals={item.decimals} />
              </span>
              <span className="text-[11px] font-medium" style={{ color: tokens.textSecondary }}>
                {item.unit}
              </span>
            </div>
            <div
              className="mt-1 text-[10px] font-mono-tech truncate"
              style={{ color: tokens.textMuted }}
            >
              {item.sub}
            </div>
          </motion.div>
        );
      })}
    </div>
  );

  const barAgentsRaw = overview.agentBreakdown.filter((item) => item.sharePct >= 0.5);
  const barAgents = barAgentsRaw.length > 0 ? barAgentsRaw : overview.agentBreakdown;
  const visibleLegendAgents = overview.agentBreakdown.slice(0, 4);
  const overflowLegendAgents = overview.agentBreakdown.slice(4);
  const overflowSharePct = overflowLegendAgents.reduce((sum, item) => sum + item.sharePct, 0);
  const activeOverflowIdx = overflowLegendAgents.findIndex((item) => item.agent === selectedAgent);
  const isOverflowHighlighted = activeOverflowIdx !== -1;

  const handleCycleOverflowAgent = () => {
    if (overflowLegendAgents.length === 0) return;
    const nextIdx =
      activeOverflowIdx === -1 ? 0 : (activeOverflowIdx + 1) % overflowLegendAgents.length;
    setSelectedAgent(overflowLegendAgents[nextIdx].agent);
  };

  const AgentSection = (
    <div
      className="rounded-xl px-3.5 py-3"
      style={{
        background: tokens.surface,
        border: `1px solid ${tokens.border}`,
      }}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-[12px] font-semibold" style={{ color: tokens.textPrimary }}>
          AI 搭档分布
        </span>
        {activeAgentInfo && (
          <span
            className="font-mono-tech text-[10px] tabular-nums truncate"
            style={{ color: AGENT_COLORS[activeAgentInfo.agent] ?? tokens.accent }}
          >
            {AGENT_LABELS[activeAgentInfo.agent] ?? activeAgentInfo.agent} ·{' '}
            {formatNumber(activeAgentInfo.messages)} 条 · {activeAgentInfo.sessions} 会话 (
            {activeAgentInfo.sharePct.toFixed(1)}%)
          </span>
        )}
      </div>

      {/* Stacked proportion bar (all agents with sharePct >= 0.5%) */}
      <div
        className="w-full h-3 rounded-full overflow-hidden flex gap-[2px]"
        style={{ background: tokens.isDark ? 'rgba(255,255,255,0.06)' : 'rgba(20,20,19,0.08)' }}
      >
        {barAgents.map((item) => {
          const isHighlighted = activeAgent === item.agent;
          const color = AGENT_COLORS[item.agent] ?? '#94a3b8';
          return (
            <motion.button
              key={item.agent}
              type="button"
              data-interactive="true"
              onClick={() => setSelectedAgent(item.agent)}
              onMouseEnter={() => mode === 'story' && setSelectedAgent(item.agent)}
              initial={animate ? { scaleX: 0 } : false}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.6, ease: 'easeOut' }}
              style={{
                flexGrow: Math.max(item.sharePct, 2),
                flexBasis: 0,
                minWidth: '4px',
                backgroundColor: color,
                opacity: selectedAgent && !isHighlighted ? 0.35 : 1,
                transformOrigin: 'left center',
              }}
              className="h-full transition-opacity cursor-pointer focus:outline-none"
              aria-label={`${AGENT_LABELS[item.agent] ?? item.agent} ${item.sharePct}%`}
            />
          );
        })}
      </div>

      {/* Interactive Agent pills (top 4 + compact overflow pill) */}
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {visibleLegendAgents.map((item) => {
          const color = AGENT_COLORS[item.agent] ?? '#94a3b8';
          const isHighlighted = activeAgent === item.agent;
          return (
            <button
              key={item.agent}
              type="button"
              data-interactive="true"
              onClick={() => setSelectedAgent(item.agent)}
              onMouseEnter={() => mode === 'story' && setSelectedAgent(item.agent)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] transition-all cursor-pointer"
              style={{
                background: isHighlighted ? hexToRgba(color, tokens.isDark ? 0.2 : 0.14) : 'transparent',
                border: `1px solid ${isHighlighted ? hexToRgba(color, 0.55) : tokens.border}`,
                color: isHighlighted ? tokens.textPrimary : tokens.textSecondary,
              }}
            >
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
              <span className="font-medium">{AGENT_LABELS[item.agent] ?? item.agent}</span>
              <span className="font-mono-tech text-[10px] tabular-nums" style={{ color: tokens.textMuted }}>
                {item.sharePct.toFixed(0)}%
              </span>
            </button>
          );
        })}

        {overflowLegendAgents.length > 0 && (
          <button
            type="button"
            data-interactive="true"
            onClick={handleCycleOverflowAgent}
            onMouseEnter={() =>
              mode === 'story' && !isOverflowHighlighted && setSelectedAgent(overflowLegendAgents[0].agent)
            }
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] transition-all cursor-pointer"
            style={{
              background: isOverflowHighlighted
                ? hexToRgba(tokens.accent, tokens.isDark ? 0.18 : 0.12)
                : 'transparent',
              border: `1px solid ${isOverflowHighlighted ? hexToRgba(tokens.accent, 0.5) : tokens.border}`,
              color: isOverflowHighlighted ? tokens.textPrimary : tokens.textSecondary,
            }}
          >
            <span className="font-medium">其余 {overflowLegendAgents.length} 个</span>
            <span className="font-mono-tech text-[10px] tabular-nums" style={{ color: tokens.textMuted }}>
              {overflowSharePct >= 1 ? `${overflowSharePct.toFixed(0)}%` : '<1%'}
            </span>
          </button>
        )}
      </div>
    </div>
  );

  const ListsSection = (
    <div className="grid grid-cols-2 gap-2.5 flex-1 min-h-0">
      {/* Top Models */}
      <div
        className="rounded-xl px-3 py-2.5 flex flex-col justify-between min-h-0"
        style={{
          background: tokens.surface,
          border: `1px solid ${tokens.border}`,
        }}
      >
        <div
          className="text-[11px] font-semibold mb-1.5 flex items-center justify-between"
          style={{ color: tokens.textPrimary }}
        >
          <span>常用模型</span>
          <span className="font-mono-tech text-[9px] uppercase" style={{ color: tokens.textMuted }}>
            TOP {topModels.length}
          </span>
        </div>
        <div className="space-y-2 flex-1 flex flex-col justify-center">
          {topModels.length === 0 ? (
            <span className="text-[11px]" style={{ color: tokens.textMuted }}>
              暂无模型统计
            </span>
          ) : (
            topModels.map((m, idx) => (
              <div key={m.model} className="space-y-1">
                <div className="flex items-center justify-between gap-1 text-[11px]">
                  <span
                    className="font-mono-tech truncate font-medium"
                    style={{ color: idx === 0 ? tokens.textPrimary : tokens.textSecondary }}
                  >
                    {m.model}
                  </span>
                  <span
                    className="font-mono-tech text-[10px] tabular-nums shrink-0"
                    style={{ color: tokens.textMuted }}
                  >
                    {m.sharePct.toFixed(0)}%
                  </span>
                </div>
                <div
                  className="h-1.5 rounded-full overflow-hidden"
                  style={{ background: tokens.isDark ? 'rgba(255,255,255,0.06)' : 'rgba(20,20,19,0.08)' }}
                >
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.max(8, Math.min(100, m.sharePct))}%`,
                      backgroundColor: idx === 0 ? tokens.accent : tokens.accentSecondary,
                      opacity: idx === 0 ? 1 : 0.72,
                    }}
                  />
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Top Projects */}
      <div
        className="rounded-xl px-3 py-2.5 flex flex-col justify-between min-h-0"
        style={{
          background: tokens.surface,
          border: `1px solid ${tokens.border}`,
        }}
      >
        <div
          className="text-[11px] font-semibold mb-1.5 flex items-center justify-between gap-1"
          style={{ color: tokens.textPrimary }}
        >
          <span>高频项目</span>
          {privacyMask ? (
            <span
              className="inline-flex items-center gap-0.5 text-[9px] font-mono-tech px-1.5 py-0.5 rounded"
              style={{ background: tokens.accentSoft, color: tokens.accentText }}
            >
              <Shield className="w-2.5 h-2.5" />
              已打码
            </span>
          ) : (
            <span className="font-mono-tech text-[9px] uppercase" style={{ color: tokens.textMuted }}>
              TOP {topProjects.length}
            </span>
          )}
        </div>
        <div className="space-y-1.5 flex-1 flex flex-col justify-center">
          {topProjects.length === 0 ? (
            <span className="text-[11px]" style={{ color: tokens.textMuted }}>
              暂无项目统计
            </span>
          ) : (
            topProjects.map((p, idx) => {
              const displayName = resolveProjectName(p.projectName, p.projectAlias, privacyMask);
              return (
                <div
                  key={`${p.projectAlias}-${idx}`}
                  className="flex items-center justify-between gap-1.5 text-[11px]"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="font-mono-tech text-[9px] w-3.5 text-center shrink-0"
                      style={{ color: idx === 0 ? tokens.accent : tokens.textMuted }}
                    >
                      {idx + 1}
                    </span>
                    <span
                      className="truncate font-medium"
                      style={{ color: idx === 0 ? tokens.textPrimary : tokens.textSecondary }}
                    >
                      {displayName}
                    </span>
                  </div>
                  <span
                    className="font-mono-tech text-[10px] tabular-nums shrink-0"
                    style={{ color: tokens.textMuted }}
                  >
                    {formatNumber(p.messages)}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );

  if (isWide) {
    return (
      <CardChrome
        slideType="overview"
        aspect={aspect}
        theme={theme}
        year={meta.year}
        slideIndex={slideIndex}
        eyebrow="YEAR IN NUMBERS"
      >
        <div className="flex-1 grid grid-cols-12 gap-5 min-h-0 items-stretch">
          <div className="col-span-6 flex flex-col justify-between min-h-0">
            <div className="mb-2">
              <h2
                className={`${headingClass} text-[28px] font-extrabold leading-tight`}
                style={{ color: tokens.textPrimary }}
              >
                年度总览与 AI 搭档
              </h2>
              <p className="text-[12px] mt-0.5" style={{ color: tokens.textSecondary }}>
                主力搭档 <strong style={{ color: AGENT_COLORS[overview.primaryAgent] }}>{AGENT_LABELS[overview.primaryAgent]}</strong> 陪你走过最高密度的交付周期
              </p>
            </div>
            {KpiGrid}
          </div>
          <div className="col-span-6 flex flex-col gap-2.5 min-h-0">
            {AgentSection}
            {ListsSection}
          </div>
        </div>
      </CardChrome>
    );
  }

  return (
    <CardChrome
      slideType="overview"
      aspect={aspect}
      theme={theme}
      year={meta.year}
      slideIndex={slideIndex}
      eyebrow="YEAR IN NUMBERS"
    >
      <div className="flex-1 flex flex-col gap-3 min-h-0">
        <div>
          <h2
            className={`${headingClass} font-extrabold leading-tight ${
              isSquare ? 'text-[26px]' : 'text-[28px]'
            }`}
            style={{ color: tokens.textPrimary }}
          >
            年度总览与 AI 搭档
          </h2>
          <p className="text-[12px] mt-1" style={{ color: tokens.textSecondary }}>
            主力搭档{' '}
            <span className="font-semibold" style={{ color: AGENT_COLORS[overview.primaryAgent] }}>
              {AGENT_LABELS[overview.primaryAgent]}
            </span>{' '}
            · 累计输出 {formatNumber(overview.totalAssistantMessages)} 条 AI 回复
          </p>
        </div>

        {KpiGrid}
        {AgentSection}
        {ListsSection}
      </div>
    </CardChrome>
  );
}
