import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { ScanStats, UnifiedMessage } from '@vibe-wrapped/shared';
import {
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
  toIsoUtc,
  walkFiles,
  withSqliteSnapshot,
  type YearWindowMs,
} from '../utils.js';
import type { AdapterScanResult } from './codex.js';

interface T3ThreadInfo {
  threadId: string;
  workspaceRoot: string | null;
  model?: string;
}

interface PaseoDevinAgentInfo {
  agentId: string;
  sessionId: string;
  cwd: string | null;
  model?: string;
}

function makeCrossSourceDedupKey(role: string, timestampUtc: string, prose: string): string {
  return `${role}|${timestampUtc.slice(0, 16)}|${normalizeDedupPrefix(prose)}`;
}

function extractTextFromStructured(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  const parts: string[] = [];
  for (const item of content) {
    if (typeof item === 'string') {
      parts.push(item);
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    if (
      (rec.type === 'text' || rec.type === 'input_text' || rec.type === 'output_text' || !rec.type) &&
      typeof rec.text === 'string'
    ) {
      parts.push(rec.text);
    }
  }
  return parts.join('\n');
}

function extractT3MessageText(payloadJson: unknown, searchText: unknown): {
  text: string;
  model?: string;
  createdAt?: string;
} {
  let text = '';
  let model: string | undefined;
  let createdAt: string | undefined;

  if (typeof payloadJson === 'string' && payloadJson.trim()) {
    try {
      const parsed = JSON.parse(payloadJson) as Record<string, unknown>;
      if (typeof parsed.text === 'string') {
        text = parsed.text;
      } else if (parsed.content !== undefined) {
        text = extractTextFromStructured(parsed.content);
      }
      if (typeof parsed.model === 'string') {
        model = normalizeModelName(parsed.model);
      } else if (typeof parsed.modelId === 'string') {
        model = normalizeModelName(parsed.modelId);
      }
      if (typeof parsed.createdAt === 'string') {
        createdAt = parsed.createdAt;
      }
    } catch {
      // Fall back to search_text
    }
  }

  if (!text && typeof searchText === 'string') {
    text = searchText;
  }

  return { text, model, createdAt };
}

function scanT3DevinSessions(
  t3DbPath: string,
  yearWindow: YearWindowMs | null,
  seenCrossKeys: Set<string>,
  messages: UnifiedMessage[],
  stats: ScanStats
): void {
  if (!fs.existsSync(t3DbPath)) return;

  withSqliteSnapshot(t3DbPath, (db) => {
    stats.filesScanned++;

    const hasThreads = db
      .prepare(
        "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'orchestration_v2_projection_threads'"
      )
      .get();
    const hasMessages = db
      .prepare(
        "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'orchestration_v2_projection_messages'"
      )
      .get();
    if (!hasThreads || !hasMessages) return;

    const hasProjects = db
      .prepare(
        "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'projection_projects'"
      )
      .get();

    const threadCols = new Set(
      (
        db
          .prepare('PRAGMA table_info(orchestration_v2_projection_threads)')
          .all() as unknown as Array<{ name: string }>
      ).map((c) => c.name)
    );
    if (!threadCols.has('thread_id') || !threadCols.has('default_provider')) return;

    const threadQuery = hasProjects
      ? `
        SELECT
          t.thread_id AS thread_id,
          t.payload_json AS payload_json,
          p.workspace_root AS workspace_root
        FROM orchestration_v2_projection_threads t
        LEFT JOIN projection_projects p ON t.project_id = p.project_id
        WHERE LOWER(t.default_provider) LIKE '%devin%'
          ${threadCols.has('deleted_at') ? 'AND t.deleted_at IS NULL' : ''}
      `
      : `
        SELECT
          thread_id,
          payload_json,
          NULL AS workspace_root
        FROM orchestration_v2_projection_threads
        WHERE LOWER(default_provider) LIKE '%devin%'
          ${threadCols.has('deleted_at') ? 'AND deleted_at IS NULL' : ''}
      `;

    const threadRows = db.prepare(threadQuery).all() as unknown as Array<Record<string, unknown>>;
    const devinThreads = new Map<string, T3ThreadInfo>();

    for (const row of threadRows) {
      const threadId = typeof row.thread_id === 'string' ? row.thread_id.trim() : '';
      if (!threadId) continue;

      let workspaceRoot =
        typeof row.workspace_root === 'string' && row.workspace_root.trim()
          ? row.workspace_root.trim()
          : null;
      let model: string | undefined;

      if (typeof row.payload_json === 'string' && row.payload_json.trim()) {
        try {
          const payload = JSON.parse(row.payload_json) as Record<string, unknown>;
          if (!workspaceRoot && typeof payload.worktreePath === 'string' && payload.worktreePath.trim()) {
            workspaceRoot = payload.worktreePath.trim();
          }
          const ms =
            payload.modelSelection && typeof payload.modelSelection === 'object'
              ? (payload.modelSelection as Record<string, unknown>)
              : null;
          model = normalizeModelName((ms?.model ?? ms?.modelId) as string | undefined);
        } catch {
          // Ignore malformed thread payload_json
        }
      }

      devinThreads.set(threadId, { threadId, workspaceRoot, model });
    }

    if (devinThreads.size === 0) return;

    const msgCols = new Set(
      (
        db
          .prepare('PRAGMA table_info(orchestration_v2_projection_messages)')
          .all() as unknown as Array<{ name: string }>
      ).map((c) => c.name)
    );
    if (!msgCols.has('thread_id') || !msgCols.has('role')) return;

    const msgStmt = db.prepare(`
      SELECT
        ${msgCols.has('message_id') ? 'message_id' : 'rowid AS message_id'},
        role,
        ${msgCols.has('created_at') ? 'created_at' : 'NULL AS created_at'},
        ${msgCols.has('payload_json') ? 'payload_json' : 'NULL AS payload_json'},
        ${msgCols.has('search_text') ? 'search_text' : 'NULL AS search_text'}
      FROM orchestration_v2_projection_messages
      WHERE thread_id = ?
      ORDER BY created_at ASC
    `);

    for (const thread of devinThreads.values()) {
      const project = resolveProjectIdentity(thread.workspaceRoot);
      const rows = msgStmt.all(thread.threadId) as unknown as Array<Record<string, unknown>>;

      for (const row of rows) {
        const role = typeof row.role === 'string' ? row.role.toLowerCase() : '';
        if (role !== 'user' && role !== 'assistant') {
          stats.skippedNonUserOrNoise++;
          continue;
        }

        const extracted = extractT3MessageText(row.payload_json, row.search_text);
        const timestampUtc =
          toIsoUtc(row.created_at as string | number | undefined) ??
          toIsoUtc(extracted.createdAt);
        if (!timestampUtc || !isTimestampInWindow(timestampUtc, yearWindow)) {
          continue;
        }

        const sanitized = sanitizeAndStripNoise(extracted.text);
        if (role === 'user') {
          if (isPureNoiseProse(sanitized.userProse)) {
            stats.skippedNonUserOrNoise++;
            continue;
          }
        } else if (!sanitized.userProse) {
          continue;
        }

        if (sanitized.userProse) {
          seenCrossKeys.add(makeCrossSourceDedupKey(role, timestampUtc, sanitized.userProse));
        }

        const msgId = String(row.message_id ?? '');
        const model = extracted.model ?? thread.model;

        messages.push({
          id: makeMessageId(
            'devin',
            thread.threadId,
            timestampUtc,
            role,
            `t3:${msgId}:${sanitized.userProse}`
          ),
          sourceAgent: 'devin',
          sessionId: thread.threadId,
          nativeThreadId: thread.threadId,
          role,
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
  });
}

function discoverPaseoDevinAgents(agentsDir: string, stats: ScanStats): Map<string, PaseoDevinAgentInfo> {
  const result = new Map<string, PaseoDevinAgentInfo>();
  if (!fs.existsSync(agentsDir)) return result;

  const files = walkFiles(agentsDir, (fullPath) => fullPath.endsWith('.json'));
  for (const filePath of files) {
    try {
      const obj = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Record<string, unknown>;
      const runtimeInfo =
        obj.runtimeInfo && typeof obj.runtimeInfo === 'object'
          ? (obj.runtimeInfo as Record<string, unknown>)
          : null;
      const persistence =
        obj.persistence && typeof obj.persistence === 'object'
          ? (obj.persistence as Record<string, unknown>)
          : null;
      const persistMeta =
        persistence?.metadata && typeof persistence.metadata === 'object'
          ? (persistence.metadata as Record<string, unknown>)
          : null;
      const config =
        obj.config && typeof obj.config === 'object'
          ? (obj.config as Record<string, unknown>)
          : null;

      // Strictly require Devin provider (never include codex / claude / antigravity)
      const providerStr = String(
        obj.provider ?? runtimeInfo?.provider ?? persistence?.provider ?? ''
      ).toLowerCase();
      if (!providerStr.includes('devin')) {
        continue;
      }

      stats.filesScanned++;
      const agentId =
        typeof obj.id === 'string' && obj.id.trim()
          ? obj.id.trim()
          : path.basename(filePath, '.json');
      const sessionId =
        (typeof runtimeInfo?.sessionId === 'string' && runtimeInfo.sessionId.trim()) ||
        (typeof persistence?.sessionId === 'string' && persistence.sessionId.trim()) ||
        agentId;
      const cwd =
        (typeof obj.cwd === 'string' && obj.cwd.trim()) ||
        (typeof persistMeta?.cwd === 'string' && persistMeta.cwd.trim()) ||
        null;
      const model = normalizeModelName(
        (runtimeInfo?.model ?? config?.model ?? persistMeta?.model) as string | undefined
      );

      result.set(agentId, { agentId, sessionId, cwd, model });
    } catch {
      // Skip malformed agent JSON
    }
  }

  return result;
}

function scanPaseoDevinSessions(
  paseoDir: string,
  yearWindow: YearWindowMs | null,
  seenCrossKeys: Set<string>,
  messages: UnifiedMessage[],
  stats: ScanStats
): void {
  const agentsDir = path.join(paseoDir, 'agents');
  const paseoDbPath = path.join(paseoDir, 'paseo.db');
  if (!fs.existsSync(paseoDbPath)) return;

  const devinAgents = discoverPaseoDevinAgents(agentsDir, stats);
  if (devinAgents.size === 0) return;

  withSqliteSnapshot(paseoDbPath, (db) => {
    stats.filesScanned++;

    const hasRows = db
      .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'timeline_rows'")
      .get();
    if (!hasRows) return;

    const rowCols = new Set(
      (
        db.prepare('PRAGMA table_info(timeline_rows)').all() as unknown as Array<{ name: string }>
      ).map((c) => c.name)
    );
    const hasScopes = db
      .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'timeline_scopes'")
      .get();
    const hasTimelineText = db
      .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'timeline_text'")
      .get();

    const agentIds = Array.from(devinAgents.keys());
    const placeholders = agentIds.map(() => '?').join(', ');

    let rows: Array<Record<string, unknown>> = [];
    if (rowCols.has('scope_id') && hasScopes) {
      const scopeCols = new Set(
        (
          db.prepare('PRAGMA table_info(timeline_scopes)').all() as unknown as Array<{
            name: string;
          }>
        ).map((c) => c.name)
      );
      const subagentFilter = scopeCols.has('subagent_id')
        ? "AND (s.subagent_id IS NULL OR s.subagent_id = '')"
        : '';
      const retiredFilter = rowCols.has('retired_by') ? 'AND r.retired_by IS NULL' : '';

      rows = db
        .prepare(
          `
          SELECT
            s.agent_id AS agent_id,
            r.scope_id AS scope_id,
            ${rowCols.has('seq_start') ? 'r.seq_start' : '0 AS seq_start'},
            ${rowCols.has('item_type') ? 'r.item_type' : 'NULL AS item_type'},
            ${rowCols.has('row') ? 'r.row' : 'NULL AS row'}
          FROM timeline_rows r
          JOIN timeline_scopes s ON r.scope_id = s.id
          WHERE s.agent_id IN (${placeholders})
            ${retiredFilter}
            ${subagentFilter}
          ORDER BY r.scope_id ASC, r.seq_start ASC
        `
        )
        .all(...agentIds) as unknown as Array<Record<string, unknown>>;
    } else if (rowCols.has('agent_id')) {
      const retiredFilter = rowCols.has('retired_by') ? 'AND retired_by IS NULL' : '';
      rows = db
        .prepare(
          `
          SELECT
            agent_id,
            NULL AS scope_id,
            ${rowCols.has('seq_start') ? 'seq_start' : '0 AS seq_start'},
            ${rowCols.has('item_type') ? 'item_type' : 'NULL AS item_type'},
            ${rowCols.has('row') ? 'row' : 'NULL AS row'}
          FROM timeline_rows
          WHERE agent_id IN (${placeholders})
            ${retiredFilter}
          ORDER BY seq_start ASC
        `
        )
        .all(...agentIds) as unknown as Array<Record<string, unknown>>;
    }

    const textStmt =
      hasTimelineText && rowCols.has('scope_id') && rowCols.has('seq_start')
        ? db.prepare(
            'SELECT text_json FROM timeline_text WHERE scope_id = ? AND seq_start = ? ORDER BY seq ASC'
          )
        : null;

    for (const r of rows) {
      const agentId = typeof r.agent_id === 'string' ? r.agent_id : '';
      const agent = devinAgents.get(agentId);
      if (!agent) continue;

      const rawRow = typeof r.row === 'string' ? r.row : '';
      if (!rawRow) continue;

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(rawRow) as Record<string, unknown>;
      } catch {
        continue;
      }

      // Guard against provider switches inside a Paseo agent timeline
      if (
        typeof parsed.provider === 'string' &&
        parsed.provider.trim() &&
        !parsed.provider.toLowerCase().includes('devin')
      ) {
        continue;
      }

      const item =
        parsed.item && typeof parsed.item === 'object'
          ? (parsed.item as Record<string, unknown>)
          : null;
      const itemType = String(r.item_type ?? item?.type ?? '');

      let role: 'user' | 'assistant' | null = null;
      if (itemType === 'user_message' || itemType === 'user') {
        role = 'user';
      } else if (itemType === 'assistant_message' || itemType === 'assistant') {
        role = 'assistant';
      } else {
        stats.skippedNonUserOrNoise++;
        continue;
      }

      const timestampUtc = toIsoUtc(parsed.timestamp as string | number | undefined);
      if (!timestampUtc || !isTimestampInWindow(timestampUtc, yearWindow)) {
        continue;
      }

      let rawText =
        typeof item?.text === 'string'
          ? item.text
          : extractTextFromStructured(item?.content);

      // Paseo offloads longer message text into timeline_text chunks
      if (!rawText && textStmt && r.scope_id !== null && r.scope_id !== undefined) {
        try {
          const textRows = textStmt.all(
            Number(r.scope_id),
            Number(r.seq_start ?? 0)
          ) as unknown as Array<{ text_json?: string }>;
          const chunks: string[] = [];
          for (const tr of textRows) {
            if (typeof tr.text_json !== 'string') continue;
            try {
              const decoded = JSON.parse(tr.text_json) as unknown;
              if (typeof decoded === 'string') chunks.push(decoded);
            } catch {
              chunks.push(tr.text_json);
            }
          }
          rawText = chunks.join('');
        } catch {
          // Ignore timeline_text lookup error
        }
      }

      const sanitized = sanitizeAndStripNoise(rawText);
      if (role === 'user') {
        if (isPureNoiseProse(sanitized.userProse)) {
          stats.skippedNonUserOrNoise++;
          continue;
        }
      } else if (!sanitized.userProse) {
        continue;
      }

      // Deduplicate against T3 by (role + timestamp minute + normalized text prefix)
      if (sanitized.userProse) {
        const dedupKey = makeCrossSourceDedupKey(role, timestampUtc, sanitized.userProse);
        if (seenCrossKeys.has(dedupKey)) {
          continue;
        }
        seenCrossKeys.add(dedupKey);
      }

      const project = resolveProjectIdentity(agent.cwd);
      const nativeMsgId =
        typeof item?.messageId === 'string' && item.messageId.trim()
          ? item.messageId.trim()
          : `${String(r.scope_id ?? '')}:${String(r.seq_start ?? '')}`;

      messages.push({
        id: makeMessageId(
          'devin',
          agent.agentId,
          timestampUtc,
          role,
          `paseo:${nativeMsgId}:${sanitized.userProse}`
        ),
        sourceAgent: 'devin',
        sessionId: agent.sessionId,
        nativeThreadId: agent.agentId,
        role,
        timestampUtc,
        ...(agent.model ? { model: agent.model } : {}),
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

export async function collectDevinMessages(options?: {
  year?: number;
  onProgress?: (msg: string) => void;
}): Promise<AdapterScanResult> {
  const home = os.homedir();
  const t3DbPath = path.join(home, '.t3', 'userdata', 'statev2.sqlite');
  const paseoDir = path.join(home, '.paseo');

  const stats: ScanStats = {
    agent: 'devin',
    filesScanned: 0,
    messagesImported: 0,
    userMessages: 0,
    skippedNonUserOrNoise: 0,
    warnings: [],
  };

  const yearWindow = getYearWindowMs(options?.year, 2);
  const messages: UnifiedMessage[] = [];
  const seenCrossKeys = new Set<string>();

  options?.onProgress?.('Scanning Devin sessions (T3 Code & Paseo)...');

  try {
    scanT3DevinSessions(t3DbPath, yearWindow, seenCrossKeys, messages, stats);
  } catch (err) {
    stats.warnings.push(
      `devin T3 Code read failed: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  try {
    scanPaseoDevinSessions(paseoDir, yearWindow, seenCrossKeys, messages, stats);
  } catch (err) {
    stats.warnings.push(
      `devin Paseo read failed: ${err instanceof Error ? err.message : String(err)}`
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
