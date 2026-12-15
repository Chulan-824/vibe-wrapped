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
  toIsoUtc,
  withSqliteSnapshot,
} from '../utils.js';
import type { AdapterScanResult } from './codex.js';

interface HermesSessionMeta {
  id: string;
  model?: string;
  startedAtMs: number | null;
  endedAtMs: number | null;
  title?: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}

function epochSecToIsoUtc(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    const ms = value < 1e11 ? Math.round(value * 1000) : Math.round(value);
    return toIsoUtc(ms);
  }
  if (typeof value === 'string' && value.trim()) {
    const num = Number(value);
    if (Number.isFinite(num) && num > 0) {
      return epochSecToIsoUtc(num);
    }
    return toIsoUtc(value);
  }
  return null;
}

function extractHermesToolNames(toolCallsJson: unknown, toolName: unknown): string[] {
  const names = new Set<string>();
  if (typeof toolName === 'string' && toolName.trim()) {
    names.add(toolName.trim());
  }
  if (typeof toolCallsJson === 'string' && toolCallsJson.trim()) {
    try {
      const parsed = JSON.parse(toolCallsJson) as unknown;
      if (Array.isArray(parsed)) {
        for (const tc of parsed) {
          if (!tc || typeof tc !== 'object') continue;
          const rec = tc as Record<string, unknown>;
          if (typeof rec.name === 'string' && rec.name.trim()) {
            names.add(rec.name.trim());
          } else if (rec.function && typeof rec.function === 'object') {
            const fn = rec.function as Record<string, unknown>;
            if (typeof fn.name === 'string' && fn.name.trim()) {
              names.add(fn.name.trim());
            }
          }
        }
      }
    } catch {
      // Ignore malformed tool_calls JSON
    }
  }
  return Array.from(names);
}

function distributeSessionTokens(
  assistantMessages: UnifiedMessage[],
  session: HermesSessionMeta
): void {
  if (assistantMessages.length === 0) return;
  const hasExplicitUsage = assistantMessages.some((m) => m.tokenUsage !== undefined);
  if (hasExplicitUsage) return;

  const totalInput = Math.max(0, session.inputTokens);
  const totalOutput = Math.max(0, session.outputTokens);
  const totalCacheRead = Math.max(0, session.cacheReadTokens);
  const totalCacheWrite = Math.max(0, session.cacheWriteTokens);
  if (totalInput === 0 && totalOutput === 0 && totalCacheRead === 0 && totalCacheWrite === 0) {
    return;
  }

  const n = assistantMessages.length;
  const splitShare = (total: number, idx: number): number => {
    if (total <= 0) return 0;
    const base = Math.floor(total / n);
    return idx === n - 1 ? total - base * (n - 1) : base;
  };

  for (let i = 0; i < n; i++) {
    const input = splitShare(totalInput, i);
    const output = splitShare(totalOutput, i);
    const cacheRead = splitShare(totalCacheRead, i);
    const cacheWrite = splitShare(totalCacheWrite, i);
    if (input > 0 || output > 0 || cacheRead > 0 || cacheWrite > 0) {
      assistantMessages[i].tokenUsage = {
        input,
        output,
        ...(cacheRead > 0 ? { cacheRead } : {}),
        ...(cacheWrite > 0 ? { cacheWrite } : {}),
      };
    }
  }
}

export async function collectHermesMessages(options?: {
  year?: number;
  onProgress?: (msg: string) => void;
}): Promise<AdapterScanResult> {
  // Read strictly from ~/.hermes/state.db (skip duplicate sessions/session_*.json and sessions.json)
  const dbPath = path.join(os.homedir(), '.hermes', 'state.db');
  const stats: ScanStats = {
    agent: 'hermes',
    filesScanned: 0,
    messagesImported: 0,
    userMessages: 0,
    skippedNonUserOrNoise: 0,
    warnings: [],
  };

  if (!fs.existsSync(dbPath)) {
    return { messages: [], stats };
  }

  const yearWindow = getYearWindowMs(options?.year, 2);
  options?.onProgress?.('Scanning Hermes state.db...');

  const messages: UnifiedMessage[] = [];
  const project = resolveProjectIdentity(null);

  try {
    withSqliteSnapshot(dbPath, (db) => {
      stats.filesScanned++;

      const hasSessions = db
        .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'sessions'")
        .get();
      const hasMessages = db
        .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'messages'")
        .get();
      if (!hasMessages) return;

      const sessionsById = new Map<string, HermesSessionMeta>();
      if (hasSessions) {
        const sCols = new Set(
          (
            db.prepare('PRAGMA table_info(sessions)').all() as unknown as Array<{ name: string }>
          ).map((c) => c.name)
        );
        if (sCols.has('id')) {
          const selectCols = [
            'id',
            sCols.has('model') ? 'model' : 'NULL AS model',
            sCols.has('started_at') ? 'started_at' : 'NULL AS started_at',
            sCols.has('ended_at') ? 'ended_at' : 'NULL AS ended_at',
            sCols.has('title') ? 'title' : 'NULL AS title',
            sCols.has('input_tokens') ? 'input_tokens' : '0 AS input_tokens',
            sCols.has('output_tokens') ? 'output_tokens' : '0 AS output_tokens',
            sCols.has('cache_read_tokens') ? 'cache_read_tokens' : '0 AS cache_read_tokens',
            sCols.has('cache_write_tokens') ? 'cache_write_tokens' : '0 AS cache_write_tokens',
          ];
          const sRows = db
            .prepare(`SELECT ${selectCols.join(', ')} FROM sessions`)
            .all() as unknown as Array<Record<string, unknown>>;

          for (const r of sRows) {
            const id = typeof r.id === 'string' ? r.id.trim() : '';
            if (!id) continue;
            const startedAt = typeof r.started_at === 'number' ? Math.round(r.started_at * 1000) : null;
            const endedAt = typeof r.ended_at === 'number' ? Math.round(r.ended_at * 1000) : null;
            sessionsById.set(id, {
              id,
              model: normalizeModelName(r.model as string | undefined),
              startedAtMs: startedAt,
              endedAtMs: endedAt,
              title: typeof r.title === 'string' ? r.title : undefined,
              inputTokens: Number(r.input_tokens ?? 0) || 0,
              outputTokens: Number(r.output_tokens ?? 0) || 0,
              cacheReadTokens: Number(r.cache_read_tokens ?? 0) || 0,
              cacheWriteTokens: Number(r.cache_write_tokens ?? 0) || 0,
            });
          }
        }
      }

      const mCols = new Set(
        (
          db.prepare('PRAGMA table_info(messages)').all() as unknown as Array<{ name: string }>
        ).map((c) => c.name)
      );
      if (!mCols.has('session_id') || !mCols.has('role')) return;

      const msgSelect = [
        mCols.has('id') ? 'id' : 'rowid AS id',
        'session_id',
        'role',
        mCols.has('content') ? 'content' : "'' AS content",
        mCols.has('tool_name') ? 'tool_name' : 'NULL AS tool_name',
        mCols.has('tool_calls') ? 'tool_calls' : 'NULL AS tool_calls',
        mCols.has('timestamp') ? 'timestamp' : 'NULL AS timestamp',
        mCols.has('token_count') ? 'token_count' : 'NULL AS token_count',
      ];

      const rows = db
        .prepare(`SELECT ${msgSelect.join(', ')} FROM messages ORDER BY session_id ASC, id ASC`)
        .all() as unknown as Array<Record<string, unknown>>;

      const assistantBySession = new Map<string, UnifiedMessage[]>();

      for (const row of rows) {
        const sessionId =
          typeof row.session_id === 'string' && row.session_id.trim()
            ? row.session_id.trim()
            : '';
        if (!sessionId) continue;

        const role = typeof row.role === 'string' ? row.role.toLowerCase() : '';
        if (role !== 'user' && role !== 'assistant') {
          stats.skippedNonUserOrNoise++;
          continue;
        }

        const sessionMeta = sessionsById.get(sessionId);
        const timestampUtc =
          epochSecToIsoUtc(row.timestamp) ??
          (sessionMeta?.startedAtMs ? toIsoUtc(sessionMeta.startedAtMs) : null) ??
          (sessionMeta?.endedAtMs ? toIsoUtc(sessionMeta.endedAtMs) : null);
        if (!timestampUtc || !isTimestampInWindow(timestampUtc, yearWindow)) {
          continue;
        }

        const rowId = String(row.id ?? '');
        const rawContent = typeof row.content === 'string' ? row.content : '';
        const sanitized = sanitizeAndStripNoise(rawContent);
        const model = sessionMeta?.model;

        if (role === 'user') {
          if (isPureNoiseProse(sanitized.userProse)) {
            stats.skippedNonUserOrNoise++;
            continue;
          }

          messages.push({
            id: makeMessageId(
              'hermes',
              sessionId,
              timestampUtc,
              'user',
              `${rowId}:${sanitized.userProse}`
            ),
            sourceAgent: 'hermes',
            sessionId,
            nativeThreadId: sessionId,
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
        } else {
          const toolCallNames = extractHermesToolNames(row.tool_calls, row.tool_name);
          const tokenCount = Number(row.token_count ?? 0) || 0;
          const tokenUsage: TokenUsage | undefined =
            tokenCount > 0 ? { input: 0, output: tokenCount } : undefined;

          if (!sanitized.userProse && toolCallNames.length === 0 && !tokenUsage) {
            continue;
          }

          const msg: UnifiedMessage = {
            id: makeMessageId(
              'hermes',
              sessionId,
              timestampUtc,
              'assistant',
              `${rowId}:${model ?? ''}`
            ),
            sourceAgent: 'hermes',
            sessionId,
            nativeThreadId: sessionId,
            role: 'assistant',
            timestampUtc,
            ...(model ? { model } : {}),
            projectId: project.projectId,
            projectName: project.projectName,
            projectAlias: project.projectAlias,
            userProse: sanitized.userProse,
            codeBlocks: sanitized.codeBlocks,
            toolCallNames,
            charCount: sanitized.charCount,
            ...(tokenUsage ? { tokenUsage } : {}),
            sanitized: true,
          };

          messages.push(msg);
          const list = assistantBySession.get(sessionId);
          if (list) list.push(msg);
          else assistantBySession.set(sessionId, [msg]);
        }
      }

      for (const [sid, assistantMsgs] of assistantBySession.entries()) {
        const meta = sessionsById.get(sid);
        if (meta) {
          distributeSessionTokens(assistantMsgs, meta);
        }
      }
    });
  } catch (err) {
    stats.warnings.push(
      `hermes state.db read failed: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  const deduped = new Map<string, UnifiedMessage>();
  for (const msg of messages) {
    deduped.set(msg.id, msg);
  }

  const finalMessages = Array.from(deduped.values());
  stats.messagesImported = finalMessages.length;
  stats.userMessages = finalMessages.filter((m) => m.role === 'user').length;

  return { messages: finalMessages, stats };
}
