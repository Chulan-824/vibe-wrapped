import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  AgentSource,
  TokenUsage,
  UnifiedMessage,
  WrappedDbStore,
} from '@vibe-wrapped/shared';

interface MessageRow {
  id: string;
  source_agent: string;
  session_id: string;
  native_thread_id: string;
  role: string;
  timestamp_utc: string;
  model: string | null;
  project_id: string;
  project_name: string;
  project_alias: string;
  user_prose: string;
  code_blocks_json: string;
  tool_calls_json: string;
  char_count: number;
  token_usage_json: string | null;
  sanitized: number;
}

export function getDefaultDbPath(): string {
  return path.join(os.homedir(), '.vibe-wrapped', 'wrapped.db');
}

function safeParseJson<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function openWrappedDb(dbPath = getDefaultDbPath()): WrappedDbStore {
  const resolvedPath = path.resolve(dbPath);
  const parentDir = path.dirname(resolvedPath);
  if (!fs.existsSync(parentDir)) {
    fs.mkdirSync(parentDir, { recursive: true });
  }

  const db = new DatabaseSync(resolvedPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA synchronous = NORMAL;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      source_agent TEXT NOT NULL,
      session_id TEXT NOT NULL,
      native_thread_id TEXT NOT NULL,
      role TEXT NOT NULL,
      timestamp_utc TEXT NOT NULL,
      model TEXT,
      project_id TEXT NOT NULL,
      project_name TEXT NOT NULL,
      project_alias TEXT NOT NULL,
      user_prose TEXT NOT NULL,
      code_blocks_json TEXT NOT NULL,
      tool_calls_json TEXT NOT NULL,
      char_count INTEGER NOT NULL,
      token_usage_json TEXT,
      sanitized INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_messages_timestamp_utc ON messages(timestamp_utc);
    CREATE INDEX IF NOT EXISTS idx_messages_source_agent ON messages(source_agent);
  `);

  const upsertStmt = db.prepare(`
    INSERT OR REPLACE INTO messages (
      id,
      source_agent,
      session_id,
      native_thread_id,
      role,
      timestamp_utc,
      model,
      project_id,
      project_name,
      project_alias,
      user_prose,
      code_blocks_json,
      tool_calls_json,
      char_count,
      token_usage_json,
      sanitized
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const loadAllStmt = db.prepare(`
    SELECT
      id, source_agent, session_id, native_thread_id, role, timestamp_utc,
      model, project_id, project_name, project_alias, user_prose,
      code_blocks_json, tool_calls_json, char_count, token_usage_json, sanitized
    FROM messages
    ORDER BY timestamp_utc ASC
  `);

  const loadByRangeStmt = db.prepare(`
    SELECT
      id, source_agent, session_id, native_thread_id, role, timestamp_utc,
      model, project_id, project_name, project_alias, user_prose,
      code_blocks_json, tool_calls_json, char_count, token_usage_json, sanitized
    FROM messages
    WHERE timestamp_utc >= ? AND timestamp_utc <= ?
    ORDER BY timestamp_utc ASC
  `);

  const statsCountStmt = db.prepare(`
    SELECT
      COUNT(*) AS total_messages,
      SUM(CASE WHEN role = 'user' THEN 1 ELSE 0 END) AS user_messages
    FROM messages
  `);

  const statsAgentsStmt = db.prepare(`
    SELECT DISTINCT source_agent FROM messages ORDER BY source_agent ASC
  `);

  const mapRow = (row: MessageRow): UnifiedMessage => {
    const tokenUsage = row.token_usage_json
      ? safeParseJson<TokenUsage | undefined>(row.token_usage_json, undefined)
      : undefined;

    return {
      id: row.id,
      sourceAgent: row.source_agent as AgentSource,
      sessionId: row.session_id,
      nativeThreadId: row.native_thread_id,
      role: row.role as UnifiedMessage['role'],
      timestampUtc: row.timestamp_utc,
      ...(row.model ? { model: row.model } : {}),
      projectId: row.project_id,
      projectName: row.project_name,
      projectAlias: row.project_alias,
      userProse: row.user_prose,
      codeBlocks: safeParseJson(row.code_blocks_json, []),
      toolCallNames: safeParseJson(row.tool_calls_json, []),
      charCount: Number(row.char_count) || 0,
      ...(tokenUsage ? { tokenUsage } : {}),
      sanitized: Boolean(row.sanitized),
    };
  };

  return {
    dbPath: resolvedPath,

    upsertMessages(messages: UnifiedMessage[]): number {
      if (messages.length === 0) return 0;
      db.exec('BEGIN');
      try {
        for (const msg of messages) {
          upsertStmt.run(
            msg.id,
            msg.sourceAgent,
            msg.sessionId,
            msg.nativeThreadId,
            msg.role,
            msg.timestampUtc,
            msg.model ?? null,
            msg.projectId,
            msg.projectName,
            msg.projectAlias,
            msg.userProse,
            JSON.stringify(msg.codeBlocks),
            JSON.stringify(msg.toolCallNames),
            msg.charCount,
            msg.tokenUsage ? JSON.stringify(msg.tokenUsage) : null,
            msg.sanitized ? 1 : 0
          );
        }
        db.exec('COMMIT');
        return messages.length;
      } catch (err) {
        try {
          db.exec('ROLLBACK');
        } catch {
          // Ignore rollback error
        }
        throw err;
      }
    },

    loadMessages(options?: { year?: number; timezone?: string }): UnifiedMessage[] {
      const year = options?.year;
      let rows: MessageRow[];
      if (year && Number.isInteger(year)) {
        // Include +/- 1 day UTC boundary around the calendar year so local timezone conversion
        // never loses Jan 1 or Dec 31 edges in any UTC-12..UTC+14 timezone.
        const startIso = `${year - 1}-12-31T00:00:00.000Z`;
        const endIso = `${year + 1}-01-02T00:00:00.000Z`;
        rows = loadByRangeStmt.all(startIso, endIso) as unknown as MessageRow[];
      } else {
        rows = loadAllStmt.all() as unknown as MessageRow[];
      }
      return rows.map(mapRow);
    },

    getStats() {
      const counts = statsCountStmt.get() as unknown as {
        total_messages?: number;
        user_messages?: number | null;
      };
      const agentRows = statsAgentsStmt.all() as unknown as Array<{
        source_agent: string;
      }>;
      return {
        totalMessages: Number(counts?.total_messages ?? 0),
        userMessages: Number(counts?.user_messages ?? 0),
        agents: agentRows.map((r) => r.source_agent as AgentSource),
      };
    },

    close(): void {
      db.close();
    },
  };
}
