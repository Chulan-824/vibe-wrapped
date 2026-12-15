import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { DatabaseSync } from 'node:sqlite';
import zlib from 'node:zlib';
import type { AgentSource } from '@vibe-wrapped/shared';

const SKIP_DIRS = new Set(['node_modules', '.git']);

function copyFileCow(src: string, dst: string): void {
  try {
    fs.copyFileSync(src, dst, fs.constants.COPYFILE_FICLONE);
  } catch {
    fs.copyFileSync(src, dst);
  }
}

/**
 * Safely copy an agent SQLite database (plus -wal and -shm if present) into a temporary
 * directory under os.tmpdir(), open it read-only with node:sqlite DatabaseSync, invoke fn,
 * and clean up the temporary directory in finally. Never writes to or locks original agent DBs.
 */
export function withSqliteSnapshot<T>(
  dbPath: string,
  fn: (db: DatabaseSync) => T
): T | null {
  if (!dbPath || !fs.existsSync(dbPath)) {
    return null;
  }

  let tmpDir: string | null = null;
  let db: DatabaseSync | null = null;

  try {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-wrapped-snap-'));
    const baseName = path.basename(dbPath);
    const dstPath = path.join(tmpDir, baseName);

    copyFileCow(dbPath, dstPath);
    for (const suffix of ['-wal', '-shm']) {
      const sidecar = `${dbPath}${suffix}`;
      if (fs.existsSync(sidecar)) {
        try {
          copyFileCow(sidecar, `${dstPath}${suffix}`);
        } catch {
          // Sidecar may disappear mid-checkpoint; ignore safely
        }
      }
    }

    db = new DatabaseSync(dstPath, { readOnly: true });
    return fn(db);
  } finally {
    if (db) {
      try {
        db.close();
      } catch {
        // Ignore close errors during cleanup
      }
    }
    if (tmpDir) {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}

/**
 * Recursively walk a directory tree and return all matching file paths.
 * Descends into dot-directories such as `.system_generated`, while skipping `node_modules` and `.git`.
 */
export function walkFiles(
  dir: string,
  matcher: (fullPath: string) => boolean,
  skipDir?: (fullPath: string, name: string) => boolean
): string[] {
  const results: string[] = [];
  if (!dir || !fs.existsSync(dir)) {
    return results;
  }

  const stack: string[] = [dir];
  while (stack.length > 0) {
    const current = stack.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) continue;
        if (skipDir && skipDir(fullPath, entry.name)) continue;
        stack.push(fullPath);
      } else if (entry.isFile()) {
        if (matcher(fullPath)) {
          results.push(fullPath);
        }
      }
    }
  }

  results.sort();
  return results;
}

/**
 * Stream lines from a `.jsonl` or `.jsonl.zst` file.
 * Uses Node's built-in `zlib.zstdDecompressSync` for `.zst` and streaming `readline` for plain `.jsonl`.
 */
export async function* readLinesStreamOrZst(filePath: string): AsyncGenerator<string> {
  if (filePath.endsWith('.zst')) {
    const compressed = fs.readFileSync(filePath);
    const decompressed = zlib.zstdDecompressSync(compressed);
    const text = decompressed.toString('utf8');
    let start = 0;
    for (let i = 0; i < text.length; i++) {
      if (text.charCodeAt(i) === 10) {
        let end = i;
        if (end > start && text.charCodeAt(end - 1) === 13) end--;
        if (end > start) {
          yield text.slice(start, end);
        }
        start = i + 1;
      }
    }
    if (start < text.length) {
      const tail = text.slice(start).replace(/\r$/, '');
      if (tail.length > 0) yield tail;
    }
    return;
  }

  const stream = fs.createReadStream(filePath, { encoding: 'utf8' });
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });
  try {
    for await (const line of rl) {
      if (line.length > 0) {
        yield line;
      }
    }
  } finally {
    rl.close();
    stream.destroy();
  }
}

/**
 * Deterministic message ID generator so re-scans upsert cleanly without creating duplicates.
 */
export function makeMessageId(
  agent: AgentSource,
  nativeThreadId: string,
  timestampUtc: string,
  role: string,
  textPrefix: string
): string {
  const hash = crypto
    .createHash('sha256')
    .update(`${agent}|${nativeThreadId}|${timestampUtc}|${role}|${textPrefix.slice(0, 120)}`)
    .digest('hex')
    .slice(0, 24);
  return `${agent}:${hash}`;
}

/**
 * Normalize unix seconds, unix ms, ISO strings, or SQLite datetime strings into ISO-8601 UTC.
 * Rejects invalid dates or zero/sentinel timestamps (e.g., year < 2020 like 0001-01-01).
 */
export function toIsoUtc(value: string | number | bigint | null | undefined): string | null {
  if (value === null || value === undefined || value === '') return null;

  let ms: number;
  if (typeof value === 'bigint') {
    if (value <= 0n) return null;
    if (value < 100_000_000_000n) {
      ms = Number(value * 1000n);
    } else if (value < 100_000_000_000_000n) {
      ms = Number(value);
    } else if (value < 100_000_000_000_000_000n) {
      ms = Number(value / 1000n);
    } else {
      ms = Number(value / 1_000_000n);
    }
  } else if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) return null;
    // Heuristic: < 1e11 is unix seconds, >= 1e11 is unix milliseconds, >= 1e14 is microseconds/nanoseconds
    if (value < 1e11) {
      ms = value * 1000;
    } else if (value < 1e14) {
      ms = value;
    } else if (value < 1e17) {
      ms = Math.floor(value / 1000);
    } else {
      ms = Math.floor(value / 1_000_000);
    }
  } else {
    let s = value.trim();
    if (!s || s.startsWith('0001-')) return null;
    // Pure integer string (including 64-bit nanosecond timestamps)
    if (/^\d+$/.test(s)) {
      return toIsoUtc(BigInt(s));
    }
    // Floating-point numeric string
    if (/^\d+\.\d+$/.test(s)) {
      return toIsoUtc(Number(s));
    }
    // SQLite / Go format: "2026-09-11 07:14:42.606445+00:00"
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(s)) {
      s = s.replace(' ', 'T');
      if (!/(?:Z|[+-]\d{2}:?\d{2})$/i.test(s)) {
        s += 'Z';
      }
    }
    ms = Date.parse(s);
  }

  if (!Number.isFinite(ms)) return null;
  const date = new Date(ms);
  const year = date.getUTCFullYear();
  if (year < 2020 || year > 2100) return null;
  return date.toISOString();
}

export interface YearWindowMs {
  startMs: number;
  endMs: number;
}

/**
 * Compute UTC millisecond boundaries for a target year with a +/- bufferDays window
 * so local timezone conversion in analytics never loses Jan 1 / Dec 31 edges.
 */
export function getYearWindowMs(year?: number, bufferDays = 2): YearWindowMs | null {
  if (!year || !Number.isInteger(year)) return null;
  const bufferMs = bufferDays * 86_400_000;
  const startMs = Date.UTC(year, 0, 1, 0, 0, 0, 0) - bufferMs;
  const endMs = Date.UTC(year + 1, 0, 1, 0, 0, 0, 0) + bufferMs;
  return { startMs, endMs };
}

export function isTimestampInWindow(isoUtc: string, window: YearWindowMs | null): boolean {
  if (!window) return true;
  const ms = Date.parse(isoUtc);
  if (!Number.isFinite(ms)) return false;
  return ms >= window.startMs && ms <= window.endMs;
}

/**
 * Normalize model names: strip bracket suffixes like `[1m]` and ignore `<synthetic>` / empty values.
 */
export function normalizeModelName(model?: string | null): string | undefined {
  if (!model || typeof model !== 'string') return undefined;
  const cleaned = model.replace(/\[[^\]]*\]/g, '').trim();
  if (!cleaned || cleaned === '<synthetic>' || cleaned.toLowerCase() === 'unknown') {
    return undefined;
  }
  return cleaned;
}

/**
 * Normalize text prefix for cross-source deduplication.
 */
export function normalizeDedupPrefix(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 80);
}
