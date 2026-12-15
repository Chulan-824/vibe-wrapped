import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { ScanStats, UnifiedMessage } from '@vibe-wrapped/shared';
import {
  isPureNoiseProse,
  resolveProjectIdentity,
  sanitizeAndStripNoise,
  type ProjectIdentity,
} from '../sanitizer.js';
import {
  getYearWindowMs,
  isTimestampInWindow,
  makeMessageId,
  normalizeModelName,
  readLinesStreamOrZst,
  toIsoUtc,
  type YearWindowMs,
} from '../utils.js';
import type { AdapterScanResult } from './codex.js';

interface VsCodeSessionState {
  sessionId?: string;
  creationDate?: number | string;
  lastMessageDate?: number | string;
  requests?: unknown[];
}

function readWorkspaceProject(workspaceDir: string): ProjectIdentity {
  const wsFile = path.join(workspaceDir, 'workspace.json');
  if (!fs.existsSync(wsFile)) {
    return resolveProjectIdentity(null);
  }
  try {
    const raw = JSON.parse(fs.readFileSync(wsFile, 'utf8')) as Record<string, unknown>;
    const uri =
      (typeof raw.folder === 'string' && raw.folder.trim()) ||
      (typeof raw.workspace === 'string' && raw.workspace.trim()) ||
      '';
    if (!uri) {
      return resolveProjectIdentity(null);
    }
    let cleanPath = uri;
    if (cleanPath.startsWith('file://')) {
      try {
        cleanPath = decodeURIComponent(cleanPath.slice('file://'.length));
      } catch {
        cleanPath = cleanPath.slice('file://'.length);
      }
    }
    // Strip `.code-workspace` suffix so workspace files map to clean project names
    cleanPath = cleanPath.replace(/\.code-workspace$/i, '');
    return resolveProjectIdentity(cleanPath);
  } catch {
    return resolveProjectIdentity(null);
  }
}

function extractRequestMessageText(message: unknown): string {
  if (typeof message === 'string') return message;
  if (!message || typeof message !== 'object') return '';
  const rec = message as Record<string, unknown>;
  if (typeof rec.text === 'string' && rec.text.trim()) {
    return rec.text;
  }
  if (Array.isArray(rec.parts)) {
    const parts: string[] = [];
    for (const part of rec.parts) {
      if (typeof part === 'string') {
        parts.push(part);
      } else if (part && typeof part === 'object') {
        const p = part as Record<string, unknown>;
        if (typeof p.text === 'string') {
          parts.push(p.text);
        } else if (typeof p.value === 'string') {
          parts.push(p.value);
        }
      }
    }
    return parts.join('');
  }
  return '';
}

function extractResponseContent(response: unknown): {
  text: string;
  toolCallNames: string[];
} {
  if (typeof response === 'string') {
    return { text: response, toolCallNames: [] };
  }
  if (!Array.isArray(response)) {
    return { text: '', toolCallNames: [] };
  }

  const textParts: string[] = [];
  const toolNames = new Set<string>();

  for (const item of response) {
    if (typeof item === 'string') {
      textParts.push(item);
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const kind = typeof rec.kind === 'string' ? rec.kind : '';

    if (kind === 'toolInvocationSerialized' || kind === 'prepareToolInvocation') {
      const toolName =
        (typeof rec.toolName === 'string' && rec.toolName.trim()) ||
        (typeof rec.toolId === 'string' && rec.toolId.trim()) ||
        '';
      if (toolName) toolNames.add(toolName);
      continue;
    }

    if (kind === 'progressMessage' || kind === 'thinking' || kind === 'textEditGroup') {
      continue;
    }

    if (typeof rec.value === 'string') {
      textParts.push(rec.value);
    } else if (rec.value && typeof rec.value === 'object') {
      const nested = rec.value as Record<string, unknown>;
      if (typeof nested.value === 'string') {
        textParts.push(nested.value);
      } else if (typeof nested.text === 'string') {
        textParts.push(nested.text);
      }
    }
  }

  return {
    text: textParts.join('\n'),
    toolCallNames: Array.from(toolNames),
  };
}

function toEpochMsNumber(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
    return val < 1e11 ? val * 1000 : val;
  }
  if (typeof val === 'string' && val.trim()) {
    const iso = toIsoUtc(val);
    if (iso) {
      const parsed = Date.parse(iso);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return null;
}

function resolveRequestTimestampUtc(
  req: Record<string, unknown>,
  idx: number,
  total: number,
  creationMs: number | null,
  lastMessageMs: number | null,
  fileMtimeMs: number | null
): string | null {
  const direct = toIsoUtc(req.timestamp as string | number | undefined);
  if (direct) return direct;

  if (creationMs !== null && lastMessageMs !== null && lastMessageMs >= creationMs) {
    if (total <= 1) {
      return toIsoUtc(creationMs);
    }
    const span = lastMessageMs - creationMs;
    const interp = Math.round(creationMs + (span * idx) / (total - 1));
    return toIsoUtc(interp);
  }
  if (creationMs !== null) {
    return toIsoUtc(creationMs + idx * 1000);
  }
  if (lastMessageMs !== null) {
    return toIsoUtc(lastMessageMs);
  }
  if (fileMtimeMs !== null) {
    return toIsoUtc(fileMtimeMs);
  }
  return null;
}

function extractRequestModel(req: Record<string, unknown>): string | undefined {
  if (typeof req.modelId === 'string') {
    const normalized = normalizeModelName(req.modelId);
    if (normalized) return normalized;
  }
  const result =
    req.result && typeof req.result === 'object'
      ? (req.result as Record<string, unknown>)
      : null;
  const meta =
    result?.metadata && typeof result.metadata === 'object'
      ? (result.metadata as Record<string, unknown>)
      : null;
  if (typeof meta?.modelId === 'string') {
    return normalizeModelName(meta.modelId);
  }
  return undefined;
}

function processVsCodeSession(
  state: VsCodeSessionState,
  fallbackSessionId: string,
  fileMtimeMs: number | null,
  project: ProjectIdentity,
  yearWindow: YearWindowMs | null,
  messages: UnifiedMessage[],
  stats: ScanStats
): void {
  const requests = Array.isArray(state.requests) ? state.requests : [];
  if (requests.length === 0) return;

  const sessionId =
    typeof state.sessionId === 'string' && state.sessionId.trim()
      ? state.sessionId.trim()
      : fallbackSessionId;
  const creationMs = toEpochMsNumber(state.creationDate);
  const lastMessageMs = toEpochMsNumber(state.lastMessageDate);

  for (let i = 0; i < requests.length; i++) {
    const rawReq = requests[i];
    if (!rawReq || typeof rawReq !== 'object') continue;
    const req = rawReq as Record<string, unknown>;

    const timestampUtc = resolveRequestTimestampUtc(
      req,
      i,
      requests.length,
      creationMs,
      lastMessageMs,
      fileMtimeMs
    );
    if (!timestampUtc || !isTimestampInWindow(timestampUtc, yearWindow)) {
      continue;
    }

    const reqId =
      typeof req.requestId === 'string' && req.requestId.trim()
        ? req.requestId.trim()
        : `req-${i}`;
    const model = extractRequestModel(req);

    const rawUserText = extractRequestMessageText(req.message);
    const userSanitized = sanitizeAndStripNoise(rawUserText);
    if (isPureNoiseProse(userSanitized.userProse)) {
      stats.skippedNonUserOrNoise++;
    } else {
      messages.push({
        id: makeMessageId(
          'vscode-chat',
          sessionId,
          timestampUtc,
          'user',
          `${reqId}:${userSanitized.userProse}`
        ),
        sourceAgent: 'vscode-chat',
        sessionId,
        nativeThreadId: sessionId,
        role: 'user',
        timestampUtc,
        ...(model ? { model } : {}),
        projectId: project.projectId,
        projectName: project.projectName,
        projectAlias: project.projectAlias,
        userProse: userSanitized.userProse,
        codeBlocks: userSanitized.codeBlocks,
        toolCallNames: [],
        charCount: userSanitized.charCount,
        sanitized: true,
      });
    }

    const { text: rawAssistantText, toolCallNames } = extractResponseContent(req.response);
    const assistantSanitized = sanitizeAndStripNoise(rawAssistantText);
    if (assistantSanitized.userProse || toolCallNames.length > 0) {
      messages.push({
        id: makeMessageId(
          'vscode-chat',
          sessionId,
          timestampUtc,
          'assistant',
          `${reqId}:${model ?? ''}`
        ),
        sourceAgent: 'vscode-chat',
        sessionId,
        nativeThreadId: sessionId,
        role: 'assistant',
        timestampUtc,
        ...(model ? { model } : {}),
        projectId: project.projectId,
        projectName: project.projectName,
        projectAlias: project.projectAlias,
        userProse: assistantSanitized.userProse,
        codeBlocks: assistantSanitized.codeBlocks,
        toolCallNames,
        charCount: assistantSanitized.charCount,
        sanitized: true,
      });
    }
  }
}

function setNestedPath(
  target: Record<string, unknown>,
  keyPath: Array<string | number>,
  value: unknown
): void {
  if (keyPath.length === 0) return;
  let curr: unknown = target;
  for (let i = 0; i < keyPath.length - 1; i++) {
    const key = keyPath[i];
    const nextKey = keyPath[i + 1];
    if (curr === null || typeof curr !== 'object') return;
    const container = curr as Record<string | number, unknown>;
    if (container[key] === undefined || container[key] === null || typeof container[key] !== 'object') {
      container[key] = typeof nextKey === 'number' ? [] : {};
    }
    curr = container[key];
  }
  if (curr !== null && typeof curr === 'object') {
    const lastKey = keyPath[keyPath.length - 1];
    (curr as Record<string | number, unknown>)[lastKey] = value;
  }
}

function spliceNestedPath(
  target: Record<string, unknown>,
  keyPath: Array<string | number>,
  items: unknown[],
  index?: number
): void {
  if (keyPath.length === 0) return;
  let curr: unknown = target;
  for (let i = 0; i < keyPath.length - 1; i++) {
    const key = keyPath[i];
    const nextKey = keyPath[i + 1];
    if (curr === null || typeof curr !== 'object') return;
    const container = curr as Record<string | number, unknown>;
    if (container[key] === undefined || container[key] === null || typeof container[key] !== 'object') {
      container[key] = typeof nextKey === 'number' ? [] : {};
    }
    curr = container[key];
  }
  if (curr === null || typeof curr !== 'object') return;
  const lastKey = keyPath[keyPath.length - 1];
  const container = curr as Record<string | number, unknown>;
  if (!Array.isArray(container[lastKey])) {
    container[lastKey] = [];
  }
  const arr = container[lastKey] as unknown[];
  if (typeof index === 'number' && Number.isInteger(index) && index >= 0 && index <= arr.length) {
    arr.splice(index, arr.length - index, ...items);
  } else {
    arr.push(...items);
  }
}

async function parseVsCodeJsonlSession(filePath: string): Promise<VsCodeSessionState> {
  let state: Record<string, unknown> = { requests: [] };

  for await (const line of readLinesStreamOrZst(filePath)) {
    if (!line.trim()) continue;
    let patch: Record<string, unknown>;
    try {
      patch = JSON.parse(line) as Record<string, unknown>;
    } catch {
      continue;
    }

    const kind = patch.kind;
    const v = patch.v;

    if (kind === 0) {
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        state = { ...(v as Record<string, unknown>) };
        if (!Array.isArray(state.requests)) {
          state.requests = [];
        }
      }
      continue;
    }

    const keyPath = Array.isArray(patch.k)
      ? patch.k.filter((k): k is string | number => typeof k === 'string' || typeof k === 'number')
      : [];

    if (kind === 1 && keyPath.length > 0) {
      setNestedPath(state, keyPath, v);
      continue;
    }

    if (kind === 2 && keyPath.length > 0 && Array.isArray(v)) {
      const idx = typeof patch.i === 'number' ? patch.i : undefined;
      spliceNestedPath(state, keyPath, v, idx);
      continue;
    }

    // Defensive fallback for unversioned/object patch lines containing requests directly
    if (kind === undefined && v && typeof v === 'object' && !Array.isArray(v)) {
      const vObj = v as Record<string, unknown>;
      if (Array.isArray(vObj.requests)) {
        if (!Array.isArray(state.requests)) state.requests = [];
        (state.requests as unknown[]).push(...vObj.requests);
      }
    }
  }

  return {
    sessionId: typeof state.sessionId === 'string' ? state.sessionId : undefined,
    creationDate:
      typeof state.creationDate === 'number' || typeof state.creationDate === 'string'
        ? state.creationDate
        : undefined,
    lastMessageDate:
      typeof state.lastMessageDate === 'number' || typeof state.lastMessageDate === 'string'
        ? state.lastMessageDate
        : undefined,
    requests: Array.isArray(state.requests) ? state.requests : [],
  };
}

export async function collectVscodeChatMessages(options?: {
  year?: number;
  onProgress?: (msg: string) => void;
}): Promise<AdapterScanResult> {
  const storageRoot = path.join(
    os.homedir(),
    'Library',
    'Application Support',
    'Code',
    'User',
    'workspaceStorage'
  );
  const stats: ScanStats = {
    agent: 'vscode-chat',
    filesScanned: 0,
    messagesImported: 0,
    userMessages: 0,
    skippedNonUserOrNoise: 0,
    warnings: [],
  };

  if (!fs.existsSync(storageRoot)) {
    return { messages: [], stats };
  }

  const yearWindow = getYearWindowMs(options?.year, 2);
  options?.onProgress?.('Scanning VS Code Chat sessions...');

  const messages: UnifiedMessage[] = [];
  let workspaceEntries: fs.Dirent[];
  try {
    workspaceEntries = fs.readdirSync(storageRoot, { withFileTypes: true });
  } catch (err) {
    stats.warnings.push(
      `vscode-chat workspaceStorage read failed: ${
        err instanceof Error ? err.message : String(err)
      }`
    );
    return { messages: [], stats };
  }

  for (const wsEntry of workspaceEntries) {
    if (!wsEntry.isDirectory()) continue;
    const wsDir = path.join(storageRoot, wsEntry.name);
    const chatDir = path.join(wsDir, 'chatSessions');
    if (!fs.existsSync(chatDir)) continue;

    let sessionFiles: fs.Dirent[];
    try {
      sessionFiles = fs.readdirSync(chatDir, { withFileTypes: true });
    } catch {
      continue;
    }

    const project = readWorkspaceProject(wsDir);

    for (const fileEntry of sessionFiles) {
      if (!fileEntry.isFile()) continue;
      const isJson = fileEntry.name.endsWith('.json');
      const isJsonl = fileEntry.name.endsWith('.jsonl');
      if (!isJson && !isJsonl) continue;

      const filePath = path.join(chatDir, fileEntry.name);
      let fileMtimeMs: number | null = null;
      try {
        const st = fs.statSync(filePath);
        fileMtimeMs = st.mtimeMs;
        if (yearWindow && st.mtimeMs < yearWindow.startMs) {
          continue;
        }
      } catch {
        continue;
      }

      stats.filesScanned++;
      const fallbackSessionId = fileEntry.name.replace(/\.jsonl?$/, '');

      try {
        if (isJson) {
          const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as VsCodeSessionState;
          processVsCodeSession(
            parsed,
            fallbackSessionId,
            fileMtimeMs,
            project,
            yearWindow,
            messages,
            stats
          );
        } else {
          const state = await parseVsCodeJsonlSession(filePath);
          processVsCodeSession(
            state,
            fallbackSessionId,
            fileMtimeMs,
            project,
            yearWindow,
            messages,
            stats
          );
        }
      } catch (err) {
        stats.warnings.push(
          `vscode-chat session read failed (${fileEntry.name}): ${
            err instanceof Error ? err.message : String(err)
          }`
        );
      }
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
