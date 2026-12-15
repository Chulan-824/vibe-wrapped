import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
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
} from '../utils.js';
import type { AdapterScanResult } from './codex.js';

const DSH_SESSION_FILE_RE = /^session.*\.jsonl(?:\.(?:zstd|zst))?$/i;

async function* readDshLines(filePath: string): AsyncGenerator<string> {
  if (filePath.endsWith('.zstd') || filePath.endsWith('.zst')) {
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

  for await (const line of readLinesStreamOrZst(filePath)) {
    yield line;
  }
}

function extractDshContent(raw: unknown): {
  text: string;
  toolCallNames: string[];
} {
  if (typeof raw === 'string') {
    return { text: raw, toolCallNames: [] };
  }
  if (!Array.isArray(raw)) {
    return { text: '', toolCallNames: [] };
  }

  const textParts: string[] = [];
  const toolNames = new Set<string>();

  for (const part of raw) {
    if (typeof part === 'string') {
      textParts.push(part);
      continue;
    }
    if (!part || typeof part !== 'object') continue;
    const rec = part as Record<string, unknown>;
    const partType = typeof rec.type === 'string' ? rec.type : '';

    if (
      partType === 'text' ||
      partType === 'input_text' ||
      partType === 'output_text' ||
      !partType
    ) {
      if (typeof rec.text === 'string') {
        textParts.push(rec.text);
      } else if (typeof rec.value === 'string') {
        textParts.push(rec.value);
      }
    } else if (
      (partType === 'tool-call' || partType === 'toolCall' || partType === 'tool_use') &&
      typeof rec.name === 'string' &&
      rec.name.trim()
    ) {
      toolNames.add(rec.name.trim());
    }
  }

  return {
    text: textParts.join('\n'),
    toolCallNames: Array.from(toolNames),
  };
}

function extractDshDataTextAndTools(data: Record<string, unknown>): {
  text: string;
  toolCallNames: string[];
} {
  const nestedMsg =
    data.message && typeof data.message === 'object'
      ? (data.message as Record<string, unknown>)
      : null;

  if (nestedMsg?.content !== undefined) {
    return extractDshContent(nestedMsg.content);
  }
  if (data.content !== undefined) {
    return extractDshContent(data.content);
  }
  if (typeof data.text === 'string') {
    return { text: data.text, toolCallNames: [] };
  }
  if (data.parts !== undefined) {
    return extractDshContent(data.parts);
  }
  if (typeof nestedMsg?.text === 'string') {
    return { text: nestedMsg.text, toolCallNames: [] };
  }
  return { text: '', toolCallNames: [] };
}

function extractDshUsage(rawUsage: unknown): TokenUsage | undefined {
  if (!rawUsage || typeof rawUsage !== 'object') return undefined;
  const u = rawUsage as Record<string, unknown>;
  const input = Number(u.inputTokens ?? u.input_tokens ?? u.input ?? 0) || 0;
  const output = Number(u.outputTokens ?? u.output_tokens ?? u.output ?? 0) || 0;
  const cacheRead =
    Number(u.cacheReadTokens ?? u.cache_read_tokens ?? u.cacheRead ?? 0) || 0;
  const cacheWrite =
    Number(u.cacheWriteTokens ?? u.cache_write_tokens ?? u.cacheWrite ?? 0) || 0;
  if (input <= 0 && output <= 0 && cacheRead <= 0 && cacheWrite <= 0) {
    return undefined;
  }
  return {
    input: Math.max(0, input),
    output: Math.max(0, output),
    ...(cacheRead > 0 ? { cacheRead } : {}),
    ...(cacheWrite > 0 ? { cacheWrite } : {}),
  };
}

export async function collectDshMessages(options?: {
  year?: number;
  onProgress?: (msg: string) => void;
}): Promise<AdapterScanResult> {
  const sessionsDir = path.join(os.homedir(), '.dsh', 'sessions');
  const stats: ScanStats = {
    agent: 'dsh',
    filesScanned: 0,
    messagesImported: 0,
    userMessages: 0,
    skippedNonUserOrNoise: 0,
    warnings: [],
  };

  if (!fs.existsSync(sessionsDir)) {
    return { messages: [], stats };
  }

  const yearWindow = getYearWindowMs(options?.year, 2);
  options?.onProgress?.('Scanning DeepSeek Harness (dsh) sessions...');

  const files = walkFiles(sessionsDir, (fullPath) =>
    DSH_SESSION_FILE_RE.test(path.basename(fullPath))
  );
  const messages: UnifiedMessage[] = [];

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
    let sessionId =
      path.basename(path.dirname(filePath)) ||
      path.basename(filePath).replace(/\.jsonl(?:\.(?:zstd|zst))?$/i, '');
    let cwd: string | null = null;
    let activeModel: string | undefined;
    let fallbackTimestamp: string | null = null;
    const lastAssistantByStep = new Map<string, UnifiedMessage>();

    try {
      for await (const line of readDshLines(filePath)) {
        if (!line.trim()) continue;
        let obj: Record<string, unknown>;
        try {
          obj = JSON.parse(line) as Record<string, unknown>;
        } catch {
          continue;
        }

        const entryType = typeof obj.type === 'string' ? obj.type : '';
        const data =
          obj.data && typeof obj.data === 'object'
            ? (obj.data as Record<string, unknown>)
            : null;

        if (entryType === 'session') {
          if (typeof obj.id === 'string' && obj.id.trim()) {
            sessionId = obj.id.trim();
          }
          if (typeof obj.cwd === 'string' && obj.cwd.trim()) {
            cwd = obj.cwd.trim();
          }
          if (obj.createdAt !== undefined) {
            fallbackTimestamp =
              toIsoUtc(obj.createdAt as string | number) ?? fallbackTimestamp;
          }
          continue;
        }

        if (
          (entryType === 'model/selection' || entryType === 'request/context') &&
          data &&
          typeof data.model === 'string'
        ) {
          activeModel = normalizeModelName(data.model) ?? activeModel;
          continue;
        }

        if (entryType === 'step/end' && data) {
          if (typeof data.model === 'string') {
            activeModel = normalizeModelName(data.model) ?? activeModel;
          }
          const stepUsage = extractDshUsage(data.usage);
          if (stepUsage) {
            const stepKey = `${data.turn ?? ''}:${data.step ?? ''}`;
            const target = lastAssistantByStep.get(stepKey);
            if (target && !target.tokenUsage) {
              target.tokenUsage = stepUsage;
            }
          }
          continue;
        }

        if (entryType !== 'user/message' && entryType !== 'assistant/message') {
          continue;
        }
        if (!data) continue;

        const timestampUtc =
          toIsoUtc(obj.time as string | number | undefined) ?? fallbackTimestamp;
        if (!timestampUtc || !isTimestampInWindow(timestampUtc, yearWindow)) {
          continue;
        }

        const seq = obj.seq !== undefined ? String(obj.seq) : '';
        const nestedMsg =
          data.message && typeof data.message === 'object'
            ? (data.message as Record<string, unknown>)
            : null;
        const msgNativeId =
          (typeof data.id === 'string' && data.id.trim()) ||
          (typeof nestedMsg?.id === 'string' && nestedMsg.id.trim()) ||
          seq;
        const project = resolveProjectIdentity(cwd);

        if (entryType === 'user/message') {
          const { text } = extractDshDataTextAndTools(data);
          const sanitized = sanitizeAndStripNoise(text);
          if (isPureNoiseProse(sanitized.userProse)) {
            stats.skippedNonUserOrNoise++;
            continue;
          }

          messages.push({
            id: makeMessageId(
              'dsh',
              sessionId,
              timestampUtc,
              'user',
              `${msgNativeId}:${sanitized.userProse}`
            ),
            sourceAgent: 'dsh',
            sessionId,
            nativeThreadId: sessionId,
            role: 'user',
            timestampUtc,
            ...(activeModel ? { model: activeModel } : {}),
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
          const { text, toolCallNames } = extractDshDataTextAndTools(data);
          const sanitized = sanitizeAndStripNoise(text);
          const model =
            normalizeModelName(
              (data.model ?? nestedMsg?.model) as string | undefined
            ) ?? activeModel;
          if (model) activeModel = model;

          const tokenUsage = extractDshUsage(data.usage ?? nestedMsg?.usage);
          if (!sanitized.userProse && toolCallNames.length === 0 && !tokenUsage) {
            continue;
          }

          const msg: UnifiedMessage = {
            id: makeMessageId(
              'dsh',
              sessionId,
              timestampUtc,
              'assistant',
              `${msgNativeId}:${model ?? ''}`
            ),
            sourceAgent: 'dsh',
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
          if (data.turn !== undefined || data.step !== undefined) {
            lastAssistantByStep.set(`${data.turn ?? ''}:${data.step ?? ''}`, msg);
          }
        }
      }
    } catch (err) {
      stats.warnings.push(
        `dsh session read failed (${path.basename(filePath)}): ${
          err instanceof Error ? err.message : String(err)
        }`
      );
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
