import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { ScanStats, TokenUsage, UnifiedMessage } from '@vibe-wrapped/shared';
import {
  inferProjectNameFromClaudeDir,
  isPureNoiseProse,
  resolveProjectIdentity,
  sanitizeAndStripNoise,
} from '../sanitizer.js';
import {
  getYearWindowMs,
  isTimestampInWindow,
  makeMessageId,
  normalizeDedupPrefix,
  normalizeModelName,
  readLinesStreamOrZst,
  toIsoUtc,
  walkFiles,
  withSqliteSnapshot,
  type YearWindowMs,
} from '../utils.js';
import type { AdapterScanResult } from './codex.js';

interface AssistantAccumulator {
  messageId: string;
  sessionId: string;
  timestampUtc: string;
  model?: string;
  cwd: string | null;
  textParts: string[];
  toolCalls: Set<string>;
  usage?: TokenUsage;
}

function extractClaudeUserText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  const texts: string[] = [];
  for (const block of content) {
    if (!block || typeof block !== 'object') continue;
    const rec = block as Record<string, unknown>;
    // Strictly keep ONLY type === 'text' blocks, skipping tool_result / image / thinking
    if (rec.type === 'text' && typeof rec.text === 'string') {
      texts.push(rec.text);
    }
  }
  return texts.join('\n');
}

function extractClaudeAssistantBlocks(content: unknown): {
  texts: string[];
  toolNames: string[];
} {
  const texts: string[] = [];
  const toolNames: string[] = [];
  if (typeof content === 'string') {
    texts.push(content);
    return { texts, toolNames };
  }
  if (!Array.isArray(content)) return { texts, toolNames };
  for (const block of content) {
    if (!block || typeof block !== 'object') continue;
    const rec = block as Record<string, unknown>;
    if (rec.type === 'text' && typeof rec.text === 'string') {
      texts.push(rec.text);
    } else if (rec.type === 'tool_use' && typeof rec.name === 'string' && rec.name.trim()) {
      toolNames.push(rec.name.trim());
    }
  }
  return { texts, toolNames };
}

function extractClaudeUsage(rawUsage: unknown): TokenUsage | undefined {
  if (!rawUsage || typeof rawUsage !== 'object') return undefined;
  const u = rawUsage as Record<string, unknown>;
  const input = Number(u.input_tokens ?? 0) || 0;
  const output = Number(u.output_tokens ?? 0) || 0;
  const cacheWrite = Number(u.cache_creation_input_tokens ?? 0) || 0;
  const cacheRead = Number(u.cache_read_input_tokens ?? 0) || 0;
  if (input === 0 && output === 0 && cacheWrite === 0 && cacheRead === 0) {
    return undefined;
  }
  return {
    input,
    output,
    ...(cacheRead > 0 ? { cacheRead } : {}),
    ...(cacheWrite > 0 ? { cacheWrite } : {}),
  };
}

function mergeUsage(prev: TokenUsage | undefined, next: TokenUsage | undefined): TokenUsage | undefined {
  if (!next) return prev;
  if (!prev) return next;
  return {
    input: Math.max(prev.input, next.input),
    output: Math.max(prev.output, next.output),
    ...(Math.max(prev.cacheRead ?? 0, next.cacheRead ?? 0) > 0
      ? { cacheRead: Math.max(prev.cacheRead ?? 0, next.cacheRead ?? 0) }
      : {}),
    ...(Math.max(prev.cacheWrite ?? 0, next.cacheWrite ?? 0) > 0
      ? { cacheWrite: Math.max(prev.cacheWrite ?? 0, next.cacheWrite ?? 0) }
      : {}),
  };
}

function makeUserDedupKey(sessionId: string, timestampUtc: string, prose: string): string {
  return `${sessionId}|${timestampUtc.slice(0, 16)}|${normalizeDedupPrefix(prose)}`;
}

function makeFuzzyUserDedupKey(timestampUtc: string, prose: string): string {
  return `${timestampUtc.slice(0, 16)}|${normalizeDedupPrefix(prose)}`;
}

async function scanClaudeProjects(
  projectsDir: string,
  yearWindow: YearWindowMs | null,
  seenUserKeys: Set<string>,
  seenFuzzyKeys: Set<string>,
  messages: UnifiedMessage[],
  stats: ScanStats
): Promise<void> {
  if (!fs.existsSync(projectsDir)) return;

  const files = walkFiles(
    projectsDir,
    (fullPath) =>
      fullPath.endsWith('.jsonl') &&
      !fullPath.includes('/subagents/') &&
      !fullPath.includes('\\subagents\\') &&
      !fullPath.includes('claude-mem-observer-sessions'),
    (_fullPath, name) => name === 'subagents' || name.includes('claude-mem-observer-sessions')
  );

  for (const filePath of files) {
    if (yearWindow) {
      try {
        const st = fs.statSync(filePath);
        if (st.mtimeMs < yearWindow.startMs) continue;
      } catch {
        continue;
      }
    }

    stats.filesScanned++;
    const fileSessionFallback = path.basename(filePath, '.jsonl');
    const relDir = path.relative(projectsDir, path.dirname(filePath)).split(path.sep)[0] ?? '';
    const fallbackProjectName = inferProjectNameFromClaudeDir(relDir);

    const assistantById = new Map<string, AssistantAccumulator>();
    let fileCwd: string | null = null;

    try {
      for await (const line of readLinesStreamOrZst(filePath)) {
        // Quick pre-check before JSON.parse to skip huge api-request-blob/shape/attachment lines
        if (
          !line.includes('"type":"user"') &&
          !line.includes('"type": "user"') &&
          !line.includes('"type":"assistant"') &&
          !line.includes('"type": "assistant"')
        ) {
          continue;
        }

        let obj: Record<string, unknown>;
        try {
          obj = JSON.parse(line) as Record<string, unknown>;
        } catch {
          continue;
        }

        const lineType = obj.type;
        if (lineType !== 'user' && lineType !== 'assistant') continue;

        if (obj.isSidechain === true) {
          stats.skippedNonUserOrNoise++;
          continue;
        }

        const cwd: string | null =
          typeof obj.cwd === 'string' && obj.cwd.trim() ? obj.cwd.trim() : fileCwd;
        if (cwd) fileCwd = cwd;

        const sessionId =
          typeof obj.sessionId === 'string' && obj.sessionId.trim()
            ? obj.sessionId.trim()
            : fileSessionFallback;

        const timestampUtc = toIsoUtc(obj.timestamp as string | number | undefined);
        if (!timestampUtc || !isTimestampInWindow(timestampUtc, yearWindow)) {
          continue;
        }

        const msgObj =
          obj.message && typeof obj.message === 'object'
            ? (obj.message as Record<string, unknown>)
            : null;
        if (!msgObj) continue;

        if (lineType === 'user') {
          if (obj.isMeta === true) {
            stats.skippedNonUserOrNoise++;
            continue;
          }

          const rawText = extractClaudeUserText(msgObj.content);
          if (!rawText) {
            stats.skippedNonUserOrNoise++;
            continue;
          }

          const sanitized = sanitizeAndStripNoise(rawText);
          if (isPureNoiseProse(sanitized.userProse)) {
            stats.skippedNonUserOrNoise++;
            continue;
          }

          const dedupKey = makeUserDedupKey(sessionId, timestampUtc, sanitized.userProse);
          if (seenUserKeys.has(dedupKey)) continue;
          seenUserKeys.add(dedupKey);
          if (sanitized.userProse.length >= 16) {
            seenFuzzyKeys.add(makeFuzzyUserDedupKey(timestampUtc, sanitized.userProse));
          }

          const project = resolveProjectIdentity(cwd ?? fallbackProjectName);
          messages.push({
            id: makeMessageId('claude-code', sessionId, timestampUtc, 'user', sanitized.userProse),
            sourceAgent: 'claude-code',
            sessionId,
            nativeThreadId: sessionId,
            role: 'user',
            timestampUtc,
            projectId: project.projectId,
            projectName: project.projectName,
            projectAlias: project.projectAlias,
            userProse: sanitized.userProse,
            codeBlocks: sanitized.codeBlocks,
            toolCallNames: [],
            charCount: sanitized.charCount,
            sanitized: true,
          });
        } else if (lineType === 'assistant') {
          if (obj.isApiErrorMessage === true) {
            stats.skippedNonUserOrNoise++;
            continue;
          }

          const msgId =
            typeof msgObj.id === 'string' && msgObj.id.trim()
              ? msgObj.id.trim()
              : typeof obj.uuid === 'string' && obj.uuid.trim()
                ? obj.uuid.trim()
                : `${sessionId}:${timestampUtc}`;

          const model = normalizeModelName(msgObj.model as string | undefined);
          const { texts, toolNames } = extractClaudeAssistantBlocks(msgObj.content);
          const usage = extractClaudeUsage(msgObj.usage);

          const existing = assistantById.get(msgId);
          if (!existing) {
            assistantById.set(msgId, {
              messageId: msgId,
              sessionId,
              timestampUtc,
              ...(model ? { model } : {}),
              cwd,
              textParts: texts,
              toolCalls: new Set(toolNames),
              ...(usage ? { usage } : {}),
            });
          } else {
            existing.timestampUtc = timestampUtc;
            if (model) existing.model = model;
            if (cwd) existing.cwd = cwd;
            for (const t of texts) existing.textParts.push(t);
            for (const tn of toolNames) existing.toolCalls.add(tn);
            existing.usage = mergeUsage(existing.usage, usage);
          }
        }
      }
    } catch (err) {
      stats.warnings.push(
        `claude project read failed (${path.basename(filePath)}): ${
          err instanceof Error ? err.message : String(err)
        }`
      );
      continue;
    }

    for (const acc of assistantById.values()) {
      const sanitized = sanitizeAndStripNoise(acc.textParts.join('\n'));
      const toolCallNames = Array.from(acc.toolCalls);
      if (!sanitized.userProse && toolCallNames.length === 0 && !acc.usage) {
        continue;
      }

      const project = resolveProjectIdentity(acc.cwd ?? fallbackProjectName);
      messages.push({
        id: makeMessageId(
          'claude-code',
          acc.sessionId,
          acc.timestampUtc,
          'assistant',
          acc.messageId
        ),
        sourceAgent: 'claude-code',
        sessionId: acc.sessionId,
        nativeThreadId: acc.sessionId,
        role: 'assistant',
        timestampUtc: acc.timestampUtc,
        ...(acc.model ? { model: acc.model } : {}),
        projectId: project.projectId,
        projectName: project.projectName,
        projectAlias: project.projectAlias,
        userProse: sanitized.userProse,
        codeBlocks: sanitized.codeBlocks,
        toolCallNames,
        charCount: sanitized.charCount,
        ...(acc.usage ? { tokenUsage: acc.usage } : {}),
        sanitized: true,
      });
    }
  }
}

async function scanClaudeHistoryJsonl(
  historyPath: string,
  yearWindow: YearWindowMs | null,
  seenUserKeys: Set<string>,
  seenFuzzyKeys: Set<string>,
  messages: UnifiedMessage[],
  stats: ScanStats
): Promise<void> {
  if (!fs.existsSync(historyPath)) return;
  stats.filesScanned++;

  try {
    for await (const line of readLinesStreamOrZst(historyPath)) {
      if (!line.trim()) continue;
      let obj: Record<string, unknown>;
      try {
        obj = JSON.parse(line) as Record<string, unknown>;
      } catch {
        continue;
      }

      const timestampUtc = toIsoUtc(obj.timestamp as string | number | undefined);
      if (!timestampUtc || !isTimestampInWindow(timestampUtc, yearWindow)) {
        continue;
      }

      const rawText = typeof obj.display === 'string' ? obj.display : '';
      if (!rawText.trim() || rawText.trim().startsWith('/')) {
        stats.skippedNonUserOrNoise++;
        continue;
      }

      const sanitized = sanitizeAndStripNoise(rawText);
      if (isPureNoiseProse(sanitized.userProse)) {
        stats.skippedNonUserOrNoise++;
        continue;
      }

      const sessionId =
        typeof obj.sessionId === 'string' && obj.sessionId.trim()
          ? obj.sessionId.trim()
          : `history-${timestampUtc.slice(0, 10)}`;

      const dedupKey = makeUserDedupKey(sessionId, timestampUtc, sanitized.userProse);
      const fuzzyKey = makeFuzzyUserDedupKey(timestampUtc, sanitized.userProse);
      if (seenUserKeys.has(dedupKey) || (sanitized.userProse.length >= 16 && seenFuzzyKeys.has(fuzzyKey))) {
        continue;
      }
      seenUserKeys.add(dedupKey);
      if (sanitized.userProse.length >= 16) seenFuzzyKeys.add(fuzzyKey);

      const project = resolveProjectIdentity(
        typeof obj.project === 'string' ? obj.project : undefined
      );
      messages.push({
        id: makeMessageId('claude-code', sessionId, timestampUtc, 'user', sanitized.userProse),
        sourceAgent: 'claude-code',
        sessionId,
        nativeThreadId: sessionId,
        role: 'user',
        timestampUtc,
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
  } catch (err) {
    stats.warnings.push(
      `claude history.jsonl read failed: ${err instanceof Error ? err.message : String(err)}`
    );
  }
}

function scanClaudeMemBackfill(
  claudeMemDbPath: string,
  yearWindow: YearWindowMs | null,
  seenUserKeys: Set<string>,
  seenFuzzyKeys: Set<string>,
  messages: UnifiedMessage[],
  stats: ScanStats
): void {
  if (!fs.existsSync(claudeMemDbPath)) return;

  withSqliteSnapshot(claudeMemDbPath, (db) => {
    stats.filesScanned++;
    const hasPrompts = db
      .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'user_prompts'")
      .get();
    if (!hasPrompts) return;

    const sessionCols = db
      .prepare('PRAGMA table_info(sdk_sessions)')
      .all() as unknown as Array<{ name: string }>;
    const hasPlatformSource = sessionCols.some((c) => c.name === 'platform_source');
    const hasSessionsTable = sessionCols.length > 0;

    const query = hasSessionsTable
      ? `
        SELECT
          p.content_session_id AS session_id,
          p.prompt_text AS prompt_text,
          p.created_at AS created_at,
          p.created_at_epoch AS created_at_epoch,
          s.project AS project
          ${hasPlatformSource ? ', s.platform_source AS platform_source' : ''}
        FROM user_prompts p
        LEFT JOIN sdk_sessions s ON p.content_session_id = s.content_session_id
      `
      : `
        SELECT
          content_session_id AS session_id,
          prompt_text,
          created_at,
          created_at_epoch,
          NULL AS project
        FROM user_prompts
      `;

    const rows = db.prepare(query).all() as unknown as Array<Record<string, unknown>>;
    for (const row of rows) {
      if (
        hasPlatformSource &&
        typeof row.platform_source === 'string' &&
        row.platform_source.trim() &&
        row.platform_source.toLowerCase() !== 'claude'
      ) {
        continue;
      }

      const sessionId =
        typeof row.session_id === 'string' && row.session_id.trim()
          ? row.session_id.trim()
          : 'claude-mem';
      const promptText = typeof row.prompt_text === 'string' ? row.prompt_text : '';
      if (!promptText) continue;

      const timestampUtc =
        toIsoUtc(row.created_at_epoch as number | undefined) ??
        toIsoUtc(row.created_at as string | undefined);
      if (!timestampUtc || !isTimestampInWindow(timestampUtc, yearWindow)) {
        continue;
      }

      const sanitized = sanitizeAndStripNoise(promptText);
      if (isPureNoiseProse(sanitized.userProse)) {
        stats.skippedNonUserOrNoise++;
        continue;
      }

      const dedupKey = makeUserDedupKey(sessionId, timestampUtc, sanitized.userProse);
      const fuzzyKey = makeFuzzyUserDedupKey(timestampUtc, sanitized.userProse);
      if (seenUserKeys.has(dedupKey) || (sanitized.userProse.length >= 16 && seenFuzzyKeys.has(fuzzyKey))) {
        continue;
      }
      seenUserKeys.add(dedupKey);
      if (sanitized.userProse.length >= 16) seenFuzzyKeys.add(fuzzyKey);

      const project = resolveProjectIdentity(
        typeof row.project === 'string' ? row.project : undefined
      );
      messages.push({
        id: makeMessageId('claude-code', sessionId, timestampUtc, 'user', sanitized.userProse),
        sourceAgent: 'claude-code',
        sessionId,
        nativeThreadId: sessionId,
        role: 'user',
        timestampUtc,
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
  });
}

export async function collectClaudeCodeMessages(options?: {
  year?: number;
  onProgress?: (msg: string) => void;
}): Promise<AdapterScanResult> {
  const home = os.homedir();
  const projectsDir = path.join(home, '.claude', 'projects');
  const historyPath = path.join(home, '.claude', 'history.jsonl');
  const claudeMemDb = path.join(home, '.claude-mem', 'claude-mem.db');

  const stats: ScanStats = {
    agent: 'claude-code',
    filesScanned: 0,
    messagesImported: 0,
    userMessages: 0,
    skippedNonUserOrNoise: 0,
    warnings: [],
  };

  const yearWindow = getYearWindowMs(options?.year, 2);
  const messages: UnifiedMessage[] = [];
  const seenUserKeys = new Set<string>();
  const seenFuzzyKeys = new Set<string>();

  options?.onProgress?.('Scanning Claude Code project sessions...');
  await scanClaudeProjects(projectsDir, yearWindow, seenUserKeys, seenFuzzyKeys, messages, stats);

  options?.onProgress?.('Scanning Claude Code history.jsonl...');
  await scanClaudeHistoryJsonl(
    historyPath,
    yearWindow,
    seenUserKeys,
    seenFuzzyKeys,
    messages,
    stats
  );

  try {
    options?.onProgress?.('Backfilling Claude Code history from claude-mem...');
    scanClaudeMemBackfill(claudeMemDb, yearWindow, seenUserKeys, seenFuzzyKeys, messages, stats);
  } catch (err) {
    stats.warnings.push(
      `claude-mem backfill failed: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  // Final dedup by deterministic id
  const deduped = new Map<string, UnifiedMessage>();
  for (const msg of messages) {
    deduped.set(msg.id, msg);
  }
  const finalMessages = Array.from(deduped.values());
  stats.messagesImported = finalMessages.length;
  stats.userMessages = finalMessages.filter((m) => m.role === 'user').length;

  return { messages: finalMessages, stats };
}
