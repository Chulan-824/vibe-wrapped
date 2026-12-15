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
} from '../utils.js';
import type { AdapterScanResult } from './codex.js';

function extractPiUserText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  const parts: string[] = [];
  for (const block of content) {
    if (typeof block === 'string') {
      parts.push(block);
      continue;
    }
    if (!block || typeof block !== 'object') continue;
    const rec = block as Record<string, unknown>;
    if (rec.type === 'text' && typeof rec.text === 'string') {
      parts.push(rec.text);
    }
  }
  return parts.join('\n');
}

function extractPiAssistantContent(content: unknown): {
  text: string;
  toolCallNames: string[];
} {
  if (typeof content === 'string') {
    return { text: content, toolCallNames: [] };
  }
  if (!Array.isArray(content)) {
    return { text: '', toolCallNames: [] };
  }
  const textParts: string[] = [];
  const toolCalls = new Set<string>();
  for (const block of content) {
    if (typeof block === 'string') {
      textParts.push(block);
      continue;
    }
    if (!block || typeof block !== 'object') continue;
    const rec = block as Record<string, unknown>;
    if (rec.type === 'text' && typeof rec.text === 'string') {
      textParts.push(rec.text);
    } else if (
      (rec.type === 'toolCall' || rec.type === 'tool_use') &&
      typeof rec.name === 'string' &&
      rec.name.trim()
    ) {
      toolCalls.add(rec.name.trim());
    }
  }
  return {
    text: textParts.join('\n'),
    toolCallNames: Array.from(toolCalls),
  };
}

function extractPiUsage(rawUsage: unknown): TokenUsage | undefined {
  if (!rawUsage || typeof rawUsage !== 'object') return undefined;
  const u = rawUsage as Record<string, unknown>;
  const input = Number(u.input ?? u.input_tokens ?? 0) || 0;
  const output = Number(u.output ?? u.output_tokens ?? 0) || 0;
  const cacheRead = Number(u.cacheRead ?? u.cache_read_tokens ?? 0) || 0;
  const cacheWrite = Number(u.cacheWrite ?? u.cache_write_tokens ?? 0) || 0;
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

export async function collectPiMessages(options?: {
  year?: number;
  onProgress?: (msg: string) => void;
}): Promise<AdapterScanResult> {
  const sessionsDir = path.join(os.homedir(), '.pi', 'agent', 'sessions');
  const stats: ScanStats = {
    agent: 'pi',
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
  options?.onProgress?.('Scanning Pi sessions...');

  // Strictly read ONLY .jsonl files; skip .json sidecars and .last-cleanup files
  const files = walkFiles(sessionsDir, (fullPath) => fullPath.endsWith('.jsonl'));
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
    let sessionId = path.basename(filePath, '.jsonl');
    let cwd: string | null = null;
    let activeModel: string | undefined;
    let fallbackTimestamp: string | null = null;
    const seenLineIds = new Set<string>();

    try {
      for await (const line of readLinesStreamOrZst(filePath)) {
        if (!line.trim()) continue;
        let obj: Record<string, unknown>;
        try {
          obj = JSON.parse(line) as Record<string, unknown>;
        } catch {
          continue;
        }

        const entryType = typeof obj.type === 'string' ? obj.type : '';
        if (entryType === 'session') {
          if (typeof obj.id === 'string' && obj.id.trim()) {
            sessionId = obj.id.trim();
          }
          // Use exact cwd from session header, never the lossy encoded directory name
          if (typeof obj.cwd === 'string' && obj.cwd.trim()) {
            cwd = obj.cwd.trim();
          }
          if (obj.timestamp !== undefined) {
            fallbackTimestamp =
              toIsoUtc(obj.timestamp as string | number) ?? fallbackTimestamp;
          }
          continue;
        }

        if (entryType === 'model_change') {
          if (typeof obj.modelId === 'string') {
            activeModel = normalizeModelName(obj.modelId) ?? activeModel;
          }
          continue;
        }

        if (entryType !== 'message') {
          continue;
        }

        const lineId =
          typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : '';
        if (lineId) {
          if (seenLineIds.has(lineId)) continue;
          seenLineIds.add(lineId);
        }

        const msgObj =
          obj.message && typeof obj.message === 'object'
            ? (obj.message as Record<string, unknown>)
            : null;
        if (!msgObj) continue;

        const role = typeof msgObj.role === 'string' ? msgObj.role : '';
        if (role !== 'user' && role !== 'assistant') {
          stats.skippedNonUserOrNoise++;
          continue;
        }

        const timestampUtc =
          toIsoUtc(obj.timestamp as string | number | undefined) ??
          toIsoUtc(msgObj.timestamp as string | number | undefined) ??
          fallbackTimestamp;
        if (!timestampUtc || !isTimestampInWindow(timestampUtc, yearWindow)) {
          continue;
        }

        const project = resolveProjectIdentity(cwd);

        if (role === 'user') {
          const rawText = extractPiUserText(msgObj.content);
          const sanitized = sanitizeAndStripNoise(rawText);
          if (isPureNoiseProse(sanitized.userProse)) {
            stats.skippedNonUserOrNoise++;
            continue;
          }

          messages.push({
            id: makeMessageId(
              'pi',
              sessionId,
              timestampUtc,
              'user',
              lineId ? `${lineId}:${sanitized.userProse}` : sanitized.userProse
            ),
            sourceAgent: 'pi',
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
          const msgModel = normalizeModelName(msgObj.model as string | undefined);
          if (msgModel) activeModel = msgModel;
          const model = msgModel ?? activeModel;

          const { text, toolCallNames } = extractPiAssistantContent(msgObj.content);
          const tokenUsage = extractPiUsage(msgObj.usage);
          const sanitized = sanitizeAndStripNoise(text);

          if (!sanitized.userProse && toolCallNames.length === 0 && !tokenUsage) {
            continue;
          }

          messages.push({
            id: makeMessageId(
              'pi',
              sessionId,
              timestampUtc,
              'assistant',
              lineId
                ? `${lineId}:${model ?? ''}`
                : `${sanitized.userProse}:${toolCallNames.join(',')}`
            ),
            sourceAgent: 'pi',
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
          });
        }
      }
    } catch (err) {
      stats.warnings.push(
        `pi session read failed (${path.basename(filePath)}): ${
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
