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
import type { AdapterScanResult } from './codex.js';

interface ConvSummaryRecord {
  conversationId: string;
  workspacePath?: string;
  title: string;
  preview: string;
  lastModifiedUtc: string | null;
  lastUserInputUtc: string | null;
  stepCount: number;
  isSubagent: boolean;
}

interface FtsRecoveryRecord {
  userBodies: string[];
  title?: string;
  workspace?: string;
  project?: string;
  lastStepUtc: string | null;
}

function discoverAntigravityRoots(): string[] {
  const home = os.homedir();
  const roots: string[] = [];

  const staticRoots = [
    path.join(home, '.gemini', 'antigravity-cli'),
    path.join(home, '.gemini', 'antigravity'),
  ];
  for (const r of staticRoots) {
    if (fs.existsSync(r)) roots.push(r);
  }

  // 3. ~/Library/Application Support/orca/agy-sessions/<hash>
  const orcaDir = path.join(home, 'Library', 'Application Support', 'orca', 'agy-sessions');
  if (fs.existsSync(orcaDir)) {
    try {
      for (const entry of fs.readdirSync(orcaDir, { withFileTypes: true })) {
        if (entry.isDirectory()) {
          roots.push(path.join(orcaDir, entry.name));
        }
      }
    } catch {
      // Ignore unreadable directory
    }
  }

  // 4. ~/.t3/userdata/providers/antigravity/<hash>/antigravity-acp
  const t3Dir = path.join(home, '.t3', 'userdata', 'providers', 'antigravity');
  if (fs.existsSync(t3Dir)) {
    try {
      for (const entry of fs.readdirSync(t3Dir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const acpDir = path.join(t3Dir, entry.name, 'antigravity-acp');
        if (fs.existsSync(acpDir)) {
          roots.push(acpDir);
        }
      }
    } catch {
      // Ignore unreadable directory
    }
  }

  return roots;
}

function parseWorkspaceUris(raw?: string | null): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('[')) {
    try {
      const arr = JSON.parse(trimmed) as unknown;
      if (Array.isArray(arr)) {
        for (const item of arr) {
          if (typeof item === 'string' && item.trim()) {
            // Skip chat-scratch folders when a real workspace URI is also present
            if (!item.includes('chat-scratch')) return item.trim();
          }
        }
        const first = arr.find((x): x is string => typeof x === 'string' && x.trim().length > 0);
        if (first) return first.trim();
      }
    } catch {
      // Fall through to raw string
    }
  }
  return trimmed;
}

function loadConversationSummariesDb(
  dbPath: string,
  stats: ScanStats
): {
  summaries: Map<string, ConvSummaryRecord>;
  ftsByConv: Map<string, FtsRecoveryRecord>;
} {
  const summaries = new Map<string, ConvSummaryRecord>();
  const ftsByConv = new Map<string, FtsRecoveryRecord>();

  if (!fs.existsSync(dbPath)) {
    return { summaries, ftsByConv };
  }

  withSqliteSnapshot(dbPath, (db) => {
    stats.filesScanned++;

    const hasSummaries = db
      .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'conversation_summaries'")
      .get();

    if (hasSummaries) {
      const colRows = db
        .prepare('PRAGMA table_info(conversation_summaries)')
        .all() as unknown as Array<{ name: string }>;
      const cols = new Set(colRows.map((c) => c.name));
      const idCol = cols.has('conversation_id')
        ? 'conversation_id'
        : cols.has('cascade_id')
          ? 'cascade_id'
          : null;

      if (idCol) {
        const selectCols = [
          `${idCol} AS conv_id`,
          cols.has('workspace_uris') ? 'workspace_uris' : 'NULL AS workspace_uris',
          cols.has('title') ? 'title' : "'' AS title",
          cols.has('preview') ? 'preview' : "'' AS preview",
          cols.has('last_modified_time')
            ? 'CAST(last_modified_time AS TEXT) AS last_modified_time'
            : 'NULL AS last_modified_time',
          cols.has('last_user_input_time')
            ? 'CAST(last_user_input_time AS TEXT) AS last_user_input_time'
            : 'NULL AS last_user_input_time',
          cols.has('step_count') ? 'step_count' : '0 AS step_count',
          cols.has('parent_conversation_id')
            ? 'parent_conversation_id'
            : "'' AS parent_conversation_id",
          cols.has('nesting_depth') ? 'nesting_depth' : '0 AS nesting_depth',
        ];

        const rows = db
          .prepare(`SELECT ${selectCols.join(', ')} FROM conversation_summaries`)
          .all() as unknown as Array<Record<string, unknown>>;

        for (const row of rows) {
          const convId = typeof row.conv_id === 'string' ? row.conv_id.trim() : '';
          if (!convId) continue;
          const parentId =
            typeof row.parent_conversation_id === 'string'
              ? row.parent_conversation_id.trim()
              : '';
          const nestingDepth = Number(row.nesting_depth ?? 0) || 0;
          summaries.set(convId, {
            conversationId: convId,
            workspacePath: parseWorkspaceUris(row.workspace_uris as string | null),
            title: typeof row.title === 'string' ? row.title : '',
            preview: typeof row.preview === 'string' ? row.preview : '',
            lastModifiedUtc: toIsoUtc(row.last_modified_time as string | number | null),
            lastUserInputUtc: toIsoUtc(row.last_user_input_time as string | number | null),
            stepCount: Number(row.step_count ?? 0) || 0,
            isSubagent: nestingDepth > 0 || parentId.length > 0,
          });
        }
      }
    }

    const hasFts = db
      .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'conversations_fts'")
      .get();

    if (hasFts) {
      const ftsCols = new Set(
        (
          db.prepare('PRAGMA table_info(conversations_fts)').all() as unknown as Array<{
            name: string;
          }>
        ).map((c) => c.name)
      );

      if (ftsCols.has('conversation_id') && ftsCols.has('user_body')) {
        const selectCols = [
          'conversation_id',
          'user_body',
          ftsCols.has('title') ? 'title' : "'' AS title",
          ftsCols.has('workspace') ? 'workspace' : "'' AS workspace",
          ftsCols.has('project') ? 'project' : "'' AS project",
          ftsCols.has('last_step_created_at')
            ? 'CAST(last_step_created_at AS TEXT) AS last_step_created_at'
            : ftsCols.has('last_modified_time')
              ? 'CAST(last_modified_time AS TEXT) AS last_step_created_at'
              : 'NULL AS last_step_created_at',
        ];
        const rows = db
          .prepare(`SELECT ${selectCols.join(', ')} FROM conversations_fts`)
          .all() as unknown as Array<Record<string, unknown>>;

        for (const row of rows) {
          const convId =
            typeof row.conversation_id === 'string' ? row.conversation_id.trim() : '';
          if (!convId) continue;
          const userBody = typeof row.user_body === 'string' ? row.user_body.trim() : '';
          const existing = ftsByConv.get(convId);
          const stepUtc = toIsoUtc(row.last_step_created_at as string | number | null);
          if (!existing) {
            ftsByConv.set(convId, {
              userBodies: userBody ? [userBody] : [],
              title: typeof row.title === 'string' ? row.title : undefined,
              workspace: typeof row.workspace === 'string' ? row.workspace : undefined,
              project: typeof row.project === 'string' ? row.project : undefined,
              lastStepUtc: stepUtc,
            });
          } else {
            if (userBody) existing.userBodies.push(userBody);
            if (stepUtc && (!existing.lastStepUtc || stepUtc > existing.lastStepUtc)) {
              existing.lastStepUtc = stepUtc;
            }
          }
        }
      }
    }
  });

  return { summaries, ftsByConv };
}

function extractConvIdFromTranscriptPath(brainDir: string, transcriptPath: string): string {
  const rel = path.relative(brainDir, transcriptPath);
  const firstSegment = rel.split(path.sep)[0];
  return firstSegment || path.basename(path.dirname(transcriptPath));
}

function extractToolCallNames(rawToolCalls: unknown): string[] {
  if (!Array.isArray(rawToolCalls)) return [];
  const names = new Set<string>();
  for (const tc of rawToolCalls) {
    if (!tc || typeof tc !== 'object') continue;
    const rec = tc as Record<string, unknown>;
    const name = typeof rec.name === 'string' ? rec.name.trim() : '';
    if (name) names.add(name);
  }
  return Array.from(names);
}

export async function collectAntigravityMessages(options?: {
  year?: number;
  onProgress?: (msg: string) => void;
}): Promise<AdapterScanResult> {
  const stats: ScanStats = {
    agent: 'antigravity',
    filesScanned: 0,
    messagesImported: 0,
    userMessages: 0,
    skippedNonUserOrNoise: 0,
    warnings: [],
  };

  const roots = discoverAntigravityRoots();
  if (roots.length === 0) {
    return { messages: [], stats };
  }

  options?.onProgress?.(`Scanning Antigravity across ${roots.length} roots...`);

  const yearWindow = getYearWindowMs(options?.year, 2);
  const messages: UnifiedMessage[] = [];
  const seenConvIds = new Set<string>();

  for (const rootDir of roots) {
    const convDbPath = path.join(rootDir, 'conversation_summaries.db');
    let summaries = new Map<string, ConvSummaryRecord>();
    let ftsByConv = new Map<string, FtsRecoveryRecord>();

    if (fs.existsSync(convDbPath)) {
      try {
        const loaded = loadConversationSummariesDb(convDbPath, stats);
        summaries = loaded.summaries;
        ftsByConv = loaded.ftsByConv;
      } catch (err) {
        stats.warnings.push(
          `antigravity summaries db read failed (${path.basename(rootDir)}): ${
            err instanceof Error ? err.message : String(err)
          }`
        );
      }
    }

    // 1. Walk brain/<conv-uuid>/.system_generated/logs/transcript.jsonl (NEVER transcript_full.jsonl!)
    const brainDir = path.join(rootDir, 'brain');
    if (fs.existsSync(brainDir)) {
      const transcriptFiles = walkFiles(
        brainDir,
        (fullPath) =>
          path.basename(fullPath) === 'transcript.jsonl' &&
          fullPath.includes(`${path.sep}.system_generated${path.sep}logs${path.sep}`)
      );

      for (const filePath of transcriptFiles) {
        const convId = extractConvIdFromTranscriptPath(brainDir, filePath);
        if (seenConvIds.has(convId)) continue;
        seenConvIds.add(convId);

        const meta = summaries.get(convId);
        if (meta?.isSubagent) {
          stats.skippedNonUserOrNoise++;
          continue;
        }

        if (yearWindow) {
          try {
            const st = fs.statSync(filePath);
            if (st.mtimeMs < yearWindow.startMs) continue;
          } catch {
            continue;
          }
        }

        stats.filesScanned++;
        const project = resolveProjectIdentity(meta?.workspacePath);

        try {
          for await (const line of readLinesStreamOrZst(filePath)) {
            if (!line.includes('USER_INPUT') && !line.includes('PLANNER_RESPONSE')) {
              continue;
            }
            let obj: Record<string, unknown>;
            try {
              obj = JSON.parse(line) as Record<string, unknown>;
            } catch {
              continue;
            }

            const eventType = obj.type;
            if (eventType !== 'USER_INPUT' && eventType !== 'PLANNER_RESPONSE') {
              continue;
            }

            const timestampUtc = toIsoUtc(obj.created_at as string | number | undefined);
            if (!timestampUtc || !isTimestampInWindow(timestampUtc, yearWindow)) {
              continue;
            }

            if (eventType === 'USER_INPUT') {
              const rawContent = typeof obj.content === 'string' ? obj.content : '';
              const sanitized = sanitizeAndStripNoise(rawContent);
              if (isPureNoiseProse(sanitized.userProse)) {
                stats.skippedNonUserOrNoise++;
                continue;
              }

              messages.push({
                id: makeMessageId(
                  'antigravity',
                  convId,
                  timestampUtc,
                  'user',
                  `${obj.step_index ?? ''}:${sanitized.userProse}`
                ),
                sourceAgent: 'antigravity',
                sessionId: convId,
                nativeThreadId: convId,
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
            } else if (eventType === 'PLANNER_RESPONSE') {
              const model = normalizeModelName(obj.model as string | undefined);
              const inputTokens = Number(obj.input_tokens ?? 0) || 0;
              const outputTokens = Number(obj.output_tokens ?? 0) || 0;
              const cacheReadTokens = Number(obj.cache_read_tokens ?? 0) || 0;
              const tokenUsage: TokenUsage | undefined =
                inputTokens > 0 || outputTokens > 0 || cacheReadTokens > 0
                  ? {
                      input: inputTokens,
                      output: outputTokens,
                      ...(cacheReadTokens > 0 ? { cacheRead: cacheReadTokens } : {}),
                    }
                  : undefined;

              const toolCallNames = extractToolCallNames(obj.tool_calls);
              const rawContent =
                typeof obj.content === 'string'
                  ? obj.content
                  : typeof obj.response === 'string'
                    ? obj.response
                    : '';
              const sanitized = sanitizeAndStripNoise(rawContent);

              if (!sanitized.userProse && toolCallNames.length === 0 && !tokenUsage) {
                continue;
              }

              messages.push({
                id: makeMessageId(
                  'antigravity',
                  convId,
                  timestampUtc,
                  'assistant',
                  `${obj.step_index ?? ''}:${model ?? ''}`
                ),
                sourceAgent: 'antigravity',
                sessionId: convId,
                nativeThreadId: convId,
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
              });
            }
          }
        } catch (err) {
          stats.warnings.push(
            `antigravity transcript read failed (${convId}): ${
              err instanceof Error ? err.message : String(err)
            }`
          );
        }
      }
    }

    // 2. Recover older conversations from conversation_summaries + conversations_fts not in seenConvIds
    const allSummaryConvIds = new Set<string>([...summaries.keys(), ...ftsByConv.keys()]);
    for (const convId of allSummaryConvIds) {
      if (seenConvIds.has(convId)) continue;

      const summary = summaries.get(convId);
      if (summary?.isSubagent) {
        stats.skippedNonUserOrNoise++;
        continue;
      }

      const fts = ftsByConv.get(convId);
      const timestampUtc =
        summary?.lastUserInputUtc ?? summary?.lastModifiedUtc ?? fts?.lastStepUtc ?? null;
      if (!timestampUtc || !isTimestampInWindow(timestampUtc, yearWindow)) {
        continue;
      }

      const ftsUserBody = fts && fts.userBodies.length > 0 ? fts.userBodies.join('\n') : '';
      const rawRecovered =
        ftsUserBody ||
        (summary && summary.stepCount > 0 ? summary.preview || summary.title : '') ||
        fts?.title ||
        '';
      if (!rawRecovered) continue;

      const sanitized = sanitizeAndStripNoise(rawRecovered);
      if (isPureNoiseProse(sanitized.userProse)) {
        stats.skippedNonUserOrNoise++;
        continue;
      }

      seenConvIds.add(convId);
      const project = resolveProjectIdentity(
        summary?.workspacePath ?? fts?.workspace ?? fts?.project
      );

      messages.push({
        id: makeMessageId('antigravity', convId, timestampUtc, 'user', `fts:${sanitized.userProse}`),
        sourceAgent: 'antigravity',
        sessionId: convId,
        nativeThreadId: convId,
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
