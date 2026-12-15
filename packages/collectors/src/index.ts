import type {
  AgentSource,
  ScanOptions,
  ScanResult,
  ScanStats,
  UnifiedMessage,
} from '@vibe-wrapped/shared';
import { collectAntigravityMessages } from './adapters/antigravity.js';
import { collectClaudeCodeMessages } from './adapters/claude.js';
import { collectCodexMessages, type AdapterScanResult } from './adapters/codex.js';
import { collectDevinMessages } from './adapters/devin.js';
import { collectDshMessages } from './adapters/dsh.js';
import { collectGrokMessages } from './adapters/grok.js';
import { collectHermesMessages } from './adapters/hermes.js';
import { collectPiMessages } from './adapters/pi.js';
import { collectVscodeChatMessages } from './adapters/vscode-chat.js';
import { getDefaultDbPath, openWrappedDb } from './db.js';

export { getDefaultDbPath, openWrappedDb } from './db.js';

const DEFAULT_AGENTS: AgentSource[] = [
  'codex',
  'claude-code',
  'antigravity',
  'pi',
  'vscode-chat',
  'grok',
  'hermes',
  'dsh',
  'devin',
];

type AdapterRunner = (options?: {
  year?: number;
  onProgress?: (msg: string) => void;
}) => Promise<AdapterScanResult>;

const ADAPTER_REGISTRY: Partial<Record<AgentSource, AdapterRunner>> = {
  codex: collectCodexMessages,
  'claude-code': collectClaudeCodeMessages,
  antigravity: collectAntigravityMessages,
  pi: collectPiMessages,
  'vscode-chat': collectVscodeChatMessages,
  grok: collectGrokMessages,
  hermes: collectHermesMessages,
  dsh: collectDshMessages,
  devin: collectDevinMessages,
};

function assignStableProjectAliases(messages: UnifiedMessage[]): void {
  const counts = new Map<
    string,
    { projectId: string; projectName: string; userCount: number; totalCount: number }
  >();

  for (const msg of messages) {
    const existing = counts.get(msg.projectId);
    if (!existing) {
      counts.set(msg.projectId, {
        projectId: msg.projectId,
        projectName: msg.projectName,
        userCount: msg.role === 'user' ? 1 : 0,
        totalCount: 1,
      });
    } else {
      existing.totalCount++;
      if (msg.role === 'user') existing.userCount++;
    }
  }

  const ranked = Array.from(counts.values()).sort((a, b) => {
    const aGeneral = a.projectName === 'General Chat' ? 1 : 0;
    const bGeneral = b.projectName === 'General Chat' ? 1 : 0;
    if (aGeneral !== bGeneral) return aGeneral - bGeneral;
    if (b.userCount !== a.userCount) return b.userCount - a.userCount;
    if (b.totalCount !== a.totalCount) return b.totalCount - a.totalCount;
    return a.projectId.localeCompare(b.projectId);
  });

  const aliasMap = new Map<string, string>();
  ranked.forEach((entry, idx) => {
    const num = String(idx + 1).padStart(2, '0');
    aliasMap.set(entry.projectId, `Project-${num}`);
  });

  for (const msg of messages) {
    msg.projectAlias = aliasMap.get(msg.projectId) ?? 'Project-01';
  }
}

export async function scanLocalAgents(options?: ScanOptions): Promise<ScanResult> {
  const startMs = Date.now();
  const requestedAgents =
    options?.agents && options.agents.length > 0 ? options.agents : DEFAULT_AGENTS;
  const uniqueAgents = Array.from(new Set(requestedAgents));

  const allMessages: UnifiedMessage[] = [];
  const allStats: ScanStats[] = [];

  for (const agent of uniqueAgents) {
    const runner = ADAPTER_REGISTRY[agent];
    if (!runner) {
      allStats.push({
        agent,
        filesScanned: 0,
        messagesImported: 0,
        userMessages: 0,
        skippedNonUserOrNoise: 0,
        warnings: [`No collector adapter registered for agent "${agent}"`],
      });
      continue;
    }

    try {
      const result = await runner({
        year: options?.year,
        onProgress: options?.onProgress,
      });
      allMessages.push(...result.messages);
      allStats.push(result.stats);
    } catch (err) {
      allStats.push({
        agent,
        filesScanned: 0,
        messagesImported: 0,
        userMessages: 0,
        skippedNonUserOrNoise: 0,
        warnings: [
          `Adapter "${agent}" failed: ${err instanceof Error ? err.message : String(err)}`,
        ],
      });
    }
  }

  assignStableProjectAliases(allMessages);

  const dbPath = options?.dbPath ?? getDefaultDbPath();
  options?.onProgress?.(`Writing ${allMessages.length} sanitized messages to SQLite...`);

  const store = openWrappedDb(dbPath);
  let totalImported = 0;
  try {
    totalImported = store.upsertMessages(allMessages);
  } finally {
    store.close();
  }

  const totalUserMessages = allMessages.filter((m) => m.role === 'user').length;
  const durationMs = Date.now() - startMs;

  return {
    dbPath: store.dbPath,
    stats: allStats,
    totalImported,
    totalUserMessages,
    durationMs,
  };
}
