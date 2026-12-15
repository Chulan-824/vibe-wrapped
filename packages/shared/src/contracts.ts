import type { AgentSource, ScanStats, UnifiedMessage } from './schema.js';

export interface ScanOptions {
  year?: number;
  agents?: AgentSource[];
  dbPath?: string;
  onProgress?: (message: string) => void;
}

export interface ScanResult {
  dbPath: string;
  stats: ScanStats[];
  totalImported: number;
  totalUserMessages: number;
  durationMs: number;
}

export interface WrappedDbStore {
  dbPath: string;
  upsertMessages(messages: UnifiedMessage[]): number;
  loadMessages(options?: { year?: number; timezone?: string }): UnifiedMessage[];
  getStats(): { totalMessages: number; userMessages: number; agents: AgentSource[] };
  close(): void;
}

export type LlmProviderKind =
  | 'auto'
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'ollama'
  | 'claude-cli'
  | 'codex-cli'
  | 'none';

export interface LlmOptions {
  provider?: LlmProviderKind;
  model?: string;
  baseUrl?: string;
  apiKey?: string;
  preferredAgents?: AgentSource[];
  dryRun?: boolean;
  dryRunOutPath?: string;
  maxInputTokens?: number;
  useLocalEmbedding?: boolean;
  onProgress?: (message: string) => void;
}

export interface AnalyzeOptions {
  year?: number;
  timezone?: string;
  cutoffHour?: number;
  privacyMaskedByDefault?: boolean;
  llm?: LlmOptions;
}

/** Phase 2 internal distillation contracts shared across analytics sub-modules */
export interface HumanFilterSummary {
  totalUserTurns: number;
  filteredRoutineOrSkillTurns: number;
  meaningfulHumanTurns: number;
  meaningfulSessions: number;
  topFilteredSkills: Array<{ name: string; count: number }>;
}

export interface SessionCard {
  sid: string;
  logicalDate: string;
  month: string; // YYYY-MM
  quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4';
  timeRange: string; // HH:mm - HH:mm
  agent: AgentSource;
  projectName: string;
  projectAlias: string;
  meaningfulTurns: number;
  totalTurns: number;
  keywords: string[];
  opening: string;
  pivot?: string;
  closing?: string;
  signals: Array<'late_night' | 'debug_loop' | 'resolved' | 'architecture' | 'creative' | 'frustration'>;
  dramaScore: number;
}

export interface HumanQuoteCandidate {
  id: string;
  quote: string;
  date: string;
  time: string;
  agent: AgentSource;
  projectName: string;
  projectAlias: string;
  suggestedTag: string;
  keywords: string[];
  interestingScore: number;
}

export interface TopicClusterDraft {
  id: string;
  sessionCount: number;
  sharePct: number;
  peakMonths: string[];
  keywords: string[];
  sampleProjects: string[];
  medoidCards: SessionCard[];
  colorToken: string;
}

export interface NarrativeDraftBundle {
  filterSummary: HumanFilterSummary;
  sessionCards: SessionCard[];
  clusters: TopicClusterDraft[];
  quarterlyCounts: Array<{
    quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4';
    sessionCount: number;
    topKeywords: string[];
  }>;
  debugCandidates: SessionCard[];
  humanQuoteCandidates: HumanQuoteCandidate[];
  clusteringMethod: 'tfidf-kmeans' | 'ollama-bge-m3-kmeans';
}
