import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { ScanStats, TokenUsage, UnifiedMessage } from '@vibe-wrapped/shared';
import {
  isPureNoiseProse,
  resolveProjectIdentity,
  sanitizeAndStripNoise,
} from '../sanitizer.js';
import {
  getYearWindowMs,
  isTimestampInWindow,
  makeMessageId,
  normalizeModelName,
  readLinesStreamOrZst,
  toIsoUtc,
  walkFiles,
  withSqliteSnapshot,
  type YearWindowMs,
} from '../utils.js';

export interface AdapterScanResult {
  messages: UnifiedMessage[];
  stats: ScanStats;
}

interface CodexThreadMeta {
  id: string;
  cwd: string | null;
  model: string | null;
  originator: string | null;
  source: string | null;
  threadSource: string | null;
  tokensUsed: number;
  createdAtMs: number | null;
  updatedAtMs: number | null;
  firstUserMessage: string | null;
  agentRole: string | null;
}

interface CodexItemRow {
  turn_id: string;
  item_id: string;
  item_type: string;
  created_at_ms: number;
  item_json: string;
}

const AUTOMATED_MARKERS = [
  'subagent',
  'guardian_review',
  'guardian',
  'agent_created_thread',
  'codex_exec',
  'multica-agent-sdk',
  'automation',
  'memory_consolidation',
  'thread_spawn',
  'slock-daemon',
  'readloom-server',
  'observer-sessions',
  'claude-mem',
];

function containsAutomatedMarker(value?: string | null): boolean {
  if (!value) return false;
  const lower = value.toLowerCase();
  return AUTOMATED_MARKERS.some((marker) => lower.includes(marker));
}

function isNonHumanCodexThread(meta: {
  source?: string | null;
  originator?: string | null;
  threadSource?: string | null;
  agentRole?: string | null;
  cwd?: string | null;
}): boolean {
  if (meta.agentRole && meta.agentRole.trim().length > 0) {
    return true;
  }
  if (meta.cwd && containsAutomatedMarker(meta.cwd)) {
    return true;
  }
  if (meta.threadSource) {
    const ts = meta.threadSource.toLowerCase();
    if (ts !== 'user' && (containsAutomatedMarker(ts) || ts !== 'human')) {
      return true;
    }
  }
  if (containsAutomatedMarker(meta.source)) return true;
  if (containsAutomatedMarker(meta.originator)) return true;
  return false;
}

function extractTextFromContent(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  const parts: string[] = [];
  for (const part of content) {
    if (typeof part === 'string') {
      parts.push(part);
      continue;
    }
    if (!part || typeof part !== 'object') continue;
    const rec = part as Record<string, unknown>;
    const partType = typeof rec.type === 'string' ? rec.type : '';
    if (
      (partType === 'text' || partType === 'input_text' || partType === 'output_text' || !partType) &&
      typeof rec.text === 'string'
    ) {
      parts.push(rec.text);
    }
  }
  return parts.join('\n');
}

function extractCodexItemText(itemJson: string): string {
  try {
    const parsed = JSON.parse(itemJson) as Record<string, unknown>;
    if (typeof parsed.text === 'string') return parsed.text;
    if (parsed.content !== undefined) return extractTextFromContent(parsed.content);
    if (parsed.message && typeof parsed.message === 'object') {
      const msg = parsed.message as Record<string, unknown>;
      if (typeof msg.text === 'string') return msg.text;
      if (msg.content !== undefined) return extractTextFromContent(msg.content);
    }
  } catch {
    // Ignore malformed item_json
  }
  return '';
}

function toEpochMs(msVal: unknown, secVal: unknown): number | null {
  if (typeof msVal === 'number' && Number.isFinite(msVal) && msVal > 0) {
    return msVal < 1e11 ? msVal * 1000 : msVal;
  }
  if (typeof secVal === 'number' && Number.isFinite(secVal) && secVal > 0) {
    return secVal < 1e11 ? secVal * 1000 : secVal;
  }
  return null;
}

function distributeThreadTokens(assistantMessages: UnifiedMessage[], totalTokens: number): void {
  if (totalTokens <= 0 || assistantMessages.length === 0) return;
  const n = assistantMessages.length;
  const base = Math.floor(totalTokens / n);
  let remainder = totalTokens - base * n;
  for (let i = 0; i < n; i++) {
    const share = base + (i === n - 1 ? remainder : 0);
    if (i === n - 1) remainder = 0;
    if (share <= 0) continue;
    // Codex state_5 only stores aggregate tokens_used; preserve exact total in input+output
    const input = Math.round(share * 0.8);
    const output = share - input;
    assistantMessages[i].tokenUsage = { input, output };
  }
}

function scanCodexSqliteFastPath(
  codexDir: string,
  yearWindow: YearWindowMs | null,
  stats: ScanStats
): UnifiedMessage[] | null {
  const statePath = path.join(codexDir, 'state_5.sqlite');
  const historyPath = path.join(codexDir, 'thread_history_1.sqlite');

  if (!fs.existsSync(statePath) || !fs.existsSync(historyPath)) {
    return null;
  }

  const validThreads = new Map<string, CodexThreadMeta>();
  let skippedAutomatedThreads = 0;

  withSqliteSnapshot(statePath, (db) => {
    stats.filesScanned++;
    const colRows = db.prepare('PRAGMA table_info(threads)').all() as unknown as Array<{
      name: string;
    }>;
    const cols = new Set(colRows.map((c) => c.name));
    if (!cols.has('id')) return;

    const selectCols = [
      'id',
      cols.has('cwd') ? 'cwd' : 'NULL AS cwd',
      cols.has('model') ? 'model' : 'NULL AS model',
      cols.has('originator') ? 'originator' : 'NULL AS originator',
      cols.has('source') ? 'source' : 'NULL AS source',
      cols.has('thread_source') ? 'thread_source' : 'NULL AS thread_source',
      cols.has('tokens_used') ? 'tokens_used' : '0 AS tokens_used',
      cols.has('created_at') ? 'created_at' : 'NULL AS created_at',
      cols.has('created_at_ms') ? 'created_at_ms' : 'NULL AS created_at_ms',
      cols.has('updated_at') ? 'updated_at' : 'NULL AS updated_at',
      cols.has('updated_at_ms') ? 'updated_at_ms' : 'NULL AS updated_at_ms',
      cols.has('first_user_message') ? 'first_user_message' : 'NULL AS first_user_message',
      cols.has('agent_role') ? 'agent_role' : 'NULL AS agent_role',
    ];

    const rows = db.prepare(`SELECT ${selectCols.join(', ')} FROM threads`).all() as unknown as Array<
      Record<string, unknown>
    >;

    for (const row of rows) {
      const id = typeof row.id === 'string' ? row.id : '';
      if (!id) continue;

      const meta: CodexThreadMeta = {
        id,
        cwd: typeof row.cwd === 'string' ? row.cwd : null,
        model: typeof row.model === 'string' ? row.model : null,
        originator: typeof row.originator === 'string' ? row.originator : null,
        source: typeof row.source === 'string' ? row.source : null,
        threadSource: typeof row.thread_source === 'string' ? row.thread_source : null,
        tokensUsed: Number(row.tokens_used ?? 0) || 0,
        createdAtMs: toEpochMs(row.created_at_ms, row.created_at),
        updatedAtMs: toEpochMs(row.updated_at_ms, row.updated_at),
        firstUserMessage:
          typeof row.first_user_message === 'string' ? row.first_user_message : null,
        agentRole: typeof row.agent_role === 'string' ? row.agent_role : null,
      };

      if (isNonHumanCodexThread(meta)) {
        skippedAutomatedThreads++;
        continue;
      }

      if (yearWindow) {
        const start = meta.createdAtMs;
        const end = meta.updatedAtMs ?? start;
        if (start !== null && end !== null) {
          if (end < yearWindow.startMs || start > yearWindow.endMs) {
            continue;
          }
        }
      }

      validThreads.set(id, meta);
    }
  });

  stats.skippedNonUserOrNoise += skippedAutomatedThreads;

  if (validThreads.size === 0) {
    return [];
  }

  const messages: UnifiedMessage[] = [];
  let totalHistoryRows = 0;

  withSqliteSnapshot(historyPath, (db) => {
    stats.filesScanned++;
    const hasTable = db
      .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'thread_items'")
      .get();
    if (!hasTable) return;

    const countRow = db
      .prepare('SELECT COUNT(*) AS c FROM thread_items')
      .get() as unknown as { c?: number };
    totalHistoryRows = Number(countRow?.c ?? 0);
    if (totalHistoryRows === 0) return;

    const stmt = db.prepare(`
      SELECT turn_id, item_id, item_type, created_at_ms, item_json
      FROM thread_items
      WHERE thread_id = ? AND item_type IN ('userMessage', 'agentMessage')
      ORDER BY rollout_ordinal ASC
    `);

    for (const thread of validThreads.values()) {
      const rows = stmt.all(thread.id) as unknown as CodexItemRow[];
      const project = resolveProjectIdentity(thread.cwd);
      const model = normalizeModelName(thread.model);
      const threadAssistantMsgs: UnifiedMessage[] = [];
      let threadUserCount = 0;

      for (const row of rows) {
        const timestampUtc = toIsoUtc(row.created_at_ms);
        if (!timestampUtc || !isTimestampInWindow(timestampUtc, yearWindow)) {
          continue;
        }

        const rawText = extractCodexItemText(row.item_json);
        const sanitized = sanitizeAndStripNoise(rawText);

        if (row.item_type === 'userMessage') {
          if (isPureNoiseProse(sanitized.userProse)) {
            stats.skippedNonUserOrNoise++;
            continue;
          }
          threadUserCount++;
          messages.push({
            id: makeMessageId(
              'codex',
              thread.id,
              timestampUtc,
              'user',
              `${row.item_id}:${sanitized.userProse}`
            ),
            sourceAgent: 'codex',
            sessionId: thread.id,
            nativeThreadId: thread.id,
            role: 'user',
            timestampUtc,
            ...(model ? { model } : {}),
            projectId: project.projectId,
            projectName: project.projectName,
            projectAlias: project.projectAlias,
            userProse: sanitized.userProse,
            codeBlocks: sanitized.codeBlocks,
            toolCallNames: [],
            charCount: sanitized.charCount,
            sanitized: true,
          });
        } else if (row.item_type === 'agentMessage') {
          const msg: UnifiedMessage = {
            id: makeMessageId(
              'codex',
              thread.id,
              timestampUtc,
              'assistant',
              `${row.item_id}:${sanitized.userProse}`
            ),
            sourceAgent: 'codex',
            sessionId: thread.id,
            nativeThreadId: thread.id,
            role: 'assistant',
            timestampUtc,
            ...(model ? { model } : {}),
            projectId: project.projectId,
            projectName: project.projectName,
            projectAlias: project.projectAlias,
            userProse: sanitized.userProse,
            codeBlocks: sanitized.codeBlocks,
            toolCallNames: [],
            charCount: sanitized.charCount,
            sanitized: true,
          };
          threadAssistantMsgs.push(msg);
          messages.push(msg);
        }
      }

      // Fallback to first_user_message if thread has no projected items in thread_history_1
      if (threadUserCount === 0 && thread.firstUserMessage && thread.createdAtMs) {
        const timestampUtc = toIsoUtc(thread.createdAtMs);
        if (timestampUtc && isTimestampInWindow(timestampUtc, yearWindow)) {
          const sanitized = sanitizeAndStripNoise(thread.firstUserMessage);
          if (!isPureNoiseProse(sanitized.userProse)) {
            messages.push({
              id: makeMessageId('codex', thread.id, timestampUtc, 'user', sanitized.userProse),
              sourceAgent: 'codex',
              sessionId: thread.id,
              nativeThreadId: thread.id,
              role: 'user',
              timestampUtc,
              ...(model ? { model } : {}),
              projectId: project.projectId,
              projectName: project.projectName,
              projectAlias: project.projectAlias,
              userProse: sanitized.userProse,
              codeBlocks: sanitized.codeBlocks,
              toolCallNames: [],
              charCount: sanitized.charCount,
              sanitized: true,
            });
          }
        }
      }

      distributeThreadTokens(threadAssistantMsgs, thread.tokensUsed);
    }
  });

  // Trigger JSONL fallback if thread_history_1 had 0 rows
  if (totalHistoryRows === 0) {
    return null;
  }

  return messages;
}

function deduplicateRolloutFiles(files: string[]): string[] {
  const byStem = new Map<string, string>();
  for (const file of files) {
    const isZst = file.endsWith('.zst');
    const stem = isZst ? file.slice(0, -4) : file;
    const existing = byStem.get(stem);
    if (!existing) {
      byStem.set(stem, file);
    } else if (existing.endsWith('.zst') && !isZst) {
      // Prefer uncompressed .jsonl over .jsonl.zst
      byStem.set(stem, file);
    }
  }
  return Array.from(byStem.values()).sort();
}

async function scanCodexRolloutFallback(
  codexDir: string,
  year: number | undefined,
  yearWindow: YearWindowMs | null,
  stats: ScanStats
): Promise<UnifiedMessage[]> {
  const sessionsDir = path.join(codexDir, 'sessions');
  const archivedDir = path.join(codexDir, 'archived_sessions');

  const isRolloutFile = (fullPath: string): boolean => {
    const base = path.basename(fullPath);
    return base.startsWith('rollout-') && (base.endsWith('.jsonl') || base.endsWith('.jsonl.zst'));
  };

  const skipOtherYears = (fullPath: string, name: string): boolean => {
    if (!year) return false;
    // Skip top-level year folders under ~/.codex/sessions/<YYYY> outside [year-1, year+1]
    if (path.dirname(fullPath) === sessionsDir && /^\d{4}$/.test(name)) {
      const folderYear = Number(name);
      return folderYear < year - 1 || folderYear > year + 1;
    }
    return false;
  };

  const rawFiles = [
    ...walkFiles(sessionsDir, isRolloutFile, skipOtherYears),
    ...walkFiles(archivedDir, isRolloutFile),
  ];
  const files = deduplicateRolloutFiles(rawFiles);
  const messages: UnifiedMessage[] = [];

  for (const filePath of files) {
    stats.filesScanned++;
    const fileStem = path.basename(filePath).replace(/\.jsonl(?:\.zst)?$/, '');
    let threadId = fileStem;
    let cwd: string | null = null;
    let model: string | undefined;
    let fallbackTimestamp: string | null = null;
    let skipThread = false;
    let pendingUsage: TokenUsage | undefined;
    const fileMessages: UnifiedMessage[] = [];

    try {
      for await (const line of readLinesStreamOrZst(filePath)) {
        let obj: Record<string, unknown>;
        try {
          obj = JSON.parse(line) as Record<string, unknown>;
        } catch {
          continue;
        }

        const lineType = typeof obj.type === 'string' ? obj.type : '';
        const payload =
          obj.payload && typeof obj.payload === 'object'
            ? (obj.payload as Record<string, unknown>)
            : null;

        // 2025 header line: { id, timestamp, instructions }
        if (!lineType && typeof obj.id === 'string' && obj.timestamp) {
          threadId = obj.id;
          fallbackTimestamp = toIsoUtc(obj.timestamp as string | number);
          continue;
        }

        // 2026 session_meta
        if (lineType === 'session_meta' && payload) {
          if (typeof payload.id === 'string') threadId = payload.id;
          if (typeof payload.cwd === 'string') cwd = payload.cwd;
          if (payload.timestamp) {
            fallbackTimestamp = toIsoUtc(payload.timestamp as string | number);
          }
          const sourceStr =
            typeof payload.source === 'string'
              ? payload.source
              : payload.source
                ? JSON.stringify(payload.source)
                : null;
          const originator = typeof payload.originator === 'string' ? payload.originator : null;
          if (isNonHumanCodexThread({ source: sourceStr, originator })) {
            skipThread = true;
            stats.skippedNonUserOrNoise++;
            break;
          }
          continue;
        }

        if (lineType === 'turn_context' && payload) {
          if (typeof payload.cwd === 'string') cwd = payload.cwd;
          if (typeof payload.model === 'string') {
            model = normalizeModelName(payload.model) ?? model;
          }
          continue;
        }

        if (lineType === 'token_usage_record' && payload) {
          const usage =
            (payload.usage as Record<string, unknown> | undefined) ??
            (payload.turn_token_usage as Record<string, unknown> | undefined);
          if (usage) {
            const input = Number(usage.input_tokens ?? usage.input ?? 0) || 0;
            const output = Number(usage.output_tokens ?? usage.output ?? 0) || 0;
            const cacheRead = Number(usage.cached_input_tokens ?? usage.cache_read_tokens ?? 0) || 0;
            if (input > 0 || output > 0) {
              pendingUsage = { input, output, ...(cacheRead > 0 ? { cacheRead } : {}) };
            }
          }
          continue;
        }

        // 2025 flat message OR 2026 response_item message
        let role: 'user' | 'assistant' | null = null;
        let rawText = '';
        let msgTimestamp = toIsoUtc((obj.timestamp as string | number | undefined) ?? fallbackTimestamp);

        if (lineType === 'message' && (obj.role === 'user' || obj.role === 'assistant')) {
          role = obj.role;
          rawText = extractTextFromContent(obj.content);
        } else if (
          lineType === 'response_item' &&
          payload &&
          payload.type === 'message' &&
          (payload.role === 'user' || payload.role === 'assistant')
        ) {
          role = payload.role;
          rawText = extractTextFromContent(payload.content);
        }

        if (!role || !msgTimestamp || !isTimestampInWindow(msgTimestamp, yearWindow)) {
          continue;
        }

        const sanitized = sanitizeAndStripNoise(rawText);
        if (role === 'user' && isPureNoiseProse(sanitized.userProse)) {
          stats.skippedNonUserOrNoise++;
          continue;
        }

        const project = resolveProjectIdentity(cwd);
        const msg: UnifiedMessage = {
          id: makeMessageId('codex', threadId, msgTimestamp, role, sanitized.userProse),
          sourceAgent: 'codex',
          sessionId: threadId,
          nativeThreadId: threadId,
          role,
          timestampUtc: msgTimestamp,
          ...(model ? { model } : {}),
          projectId: project.projectId,
          projectName: project.projectName,
          projectAlias: project.projectAlias,
          userProse: sanitized.userProse,
          codeBlocks: sanitized.codeBlocks,
          toolCallNames: [],
          charCount: sanitized.charCount,
          ...(role === 'assistant' && pendingUsage ? { tokenUsage: pendingUsage } : {}),
          sanitized: true,
        };
        if (role === 'assistant') pendingUsage = undefined;
        fileMessages.push(msg);
      }
    } catch (err) {
      stats.warnings.push(
        `codex rollout read failed (${path.basename(filePath)}): ${
          err instanceof Error ? err.message : String(err)
        }`
      );
      continue;
    }

    if (!skipThread) {
      messages.push(...fileMessages);
    }
  }

  return messages;
}

export async function collectCodexMessages(options?: {
  year?: number;
  onProgress?: (msg: string) => void;
}): Promise<AdapterScanResult> {
  const codexDir = path.join(os.homedir(), '.codex');
  const stats: ScanStats = {
    agent: 'codex',
    filesScanned: 0,
    messagesImported: 0,
    userMessages: 0,
    skippedNonUserOrNoise: 0,
    warnings: [],
  };

  if (!fs.existsSync(codexDir)) {
    return { messages: [], stats };
  }

  const yearWindow = getYearWindowMs(options?.year, 2);
  options?.onProgress?.('Scanning Codex history...');

  let messages: UnifiedMessage[] | null = null;
  try {
    messages = scanCodexSqliteFastPath(codexDir, yearWindow, stats);
  } catch (err) {
    stats.warnings.push(
      `codex sqlite fast path failed, falling back to rollout JSONL: ${
        err instanceof Error ? err.message : String(err)
      }`
    );
    messages = null;
  }

  if (messages === null) {
    options?.onProgress?.('Scanning Codex rollout JSONL files...');
    messages = await scanCodexRolloutFallback(codexDir, options?.year, yearWindow, stats);
  }

  // Deduplicate by deterministic id just in case
  const deduped = new Map<string, UnifiedMessage>();
  for (const msg of messages) {
    deduped.set(msg.id, msg);
  }

  const finalMessages = Array.from(deduped.values());
  stats.messagesImported = finalMessages.length;
  stats.userMessages = finalMessages.filter((m) => m.role === 'user').length;

  return { messages: finalMessages, stats };
}
