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
} from '../utils.js';
import type { AdapterScanResult } from './codex.js';

interface GrokSummary {
  sessionId?: string;
  cwd?: string;
  model?: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}

interface GrokTurnEventMeta {
  timestampUtc: string;
  model?: string;
}

interface GrokUpdatesTurn {
  role: 'user' | 'assistant';
  text: string;
  timestampUtc: string | null;
  toolCallNames: string[];
  tokenUsage?: TokenUsage;
}

interface GrokUpdatesSummary {
  turns: GrokUpdatesTurn[];
  userTimestamps: string[];
  assistantTimestamps: string[];
  turnUsages: Array<TokenUsage | undefined>;
}

function extractGrokText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) {
    if (content && typeof content === 'object') {
      const rec = content as Record<string, unknown>;
      if (typeof rec.text === 'string') return rec.text;
    }
    return '';
  }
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

function extractGrokToolCalls(rawToolCalls: unknown): string[] {
  if (!Array.isArray(rawToolCalls)) return [];
  const names = new Set<string>();
  for (const tc of rawToolCalls) {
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
  return Array.from(names);
}

function extractGrokUsage(rawUsage: unknown): TokenUsage | undefined {
  if (!rawUsage || typeof rawUsage !== 'object') return undefined;
  const u = rawUsage as Record<string, unknown>;
  const input = Number(u.inputTokens ?? u.input_tokens ?? u.input ?? 0) || 0;
  const output = Number(u.outputTokens ?? u.output_tokens ?? u.output ?? 0) || 0;
  const cacheRead =
    Number(u.cachedReadTokens ?? u.cacheReadTokens ?? u.cache_read_tokens ?? 0) || 0;
  const cacheWrite =
    Number(u.cacheCreationTokens ?? u.cacheWriteTokens ?? u.cache_write_tokens ?? 0) || 0;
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

function readGrokSummary(sessionDir: string, fallbackCwdDir: string): GrokSummary {
  const summaryPath = path.join(sessionDir, 'summary.json');
  let decodedDirCwd: string | undefined;
  try {
    decodedDirCwd = decodeURIComponent(fallbackCwdDir);
  } catch {
    decodedDirCwd = fallbackCwdDir;
  }

  if (!fs.existsSync(summaryPath)) {
    return { cwd: decodedDirCwd };
  }

  try {
    const raw = JSON.parse(fs.readFileSync(summaryPath, 'utf8')) as Record<string, unknown>;
    const info =
      raw.info && typeof raw.info === 'object'
        ? (raw.info as Record<string, unknown>)
        : null;
    const cwd =
      (typeof raw.working_directory === 'string' && raw.working_directory.trim()) ||
      (typeof info?.cwd === 'string' && info.cwd.trim()) ||
      (typeof raw.git_root_dir === 'string' && raw.git_root_dir.trim()) ||
      decodedDirCwd;
    const sessionId =
      (typeof info?.id === 'string' && info.id.trim()) ||
      (typeof raw.session_id === 'string' && raw.session_id.trim()) ||
      undefined;
    const model = normalizeModelName(raw.current_model_id as string | undefined);
    const createdAt = toIsoUtc(raw.created_at as string | number | undefined);
    const updatedAt =
      toIsoUtc(raw.updated_at as string | number | undefined) ??
      toIsoUtc(raw.last_active_at as string | number | undefined);

    return { sessionId, cwd, model, createdAt, updatedAt };
  } catch {
    return { cwd: decodedDirCwd };
  }
}

async function readGrokEvents(eventsPath: string): Promise<{
  byTurnNumber: Map<number, GrokTurnEventMeta>;
  ordered: GrokTurnEventMeta[];
}> {
  const byTurnNumber = new Map<number, GrokTurnEventMeta>();
  const ordered: GrokTurnEventMeta[] = [];

  if (!fs.existsSync(eventsPath)) {
    return { byTurnNumber, ordered };
  }

  for await (const line of readLinesStreamOrZst(eventsPath)) {
    if (!line.trim()) continue;
    let obj: Record<string, unknown>;
    try {
      obj = JSON.parse(line) as Record<string, unknown>;
    } catch {
      continue;
    }

    const ts = toIsoUtc((obj.ts ?? obj.timestamp) as string | number | undefined);
    const turnNum = typeof obj.turn_number === 'number' ? obj.turn_number : null;
    if (ts && (obj.type === 'turn_started' || turnNum !== null)) {
      const meta: GrokTurnEventMeta = {
        timestampUtc: ts,
        model: normalizeModelName(obj.model_id as string | undefined),
      };
      if (turnNum !== null) {
        byTurnNumber.set(turnNum, meta);
      }
      ordered.push(meta);
    }
  }

  return { byTurnNumber, ordered };
}

async function readGrokUpdates(updatesPath: string): Promise<GrokUpdatesSummary> {
  const turns: GrokUpdatesTurn[] = [];
  const userTimestamps: string[] = [];
  const assistantTimestamps: string[] = [];
  const turnUsages: Array<TokenUsage | undefined> = [];

  if (!fs.existsSync(updatesPath)) {
    return { turns, userTimestamps, assistantTimestamps, turnUsages };
  }

  let currentRole: 'user' | 'assistant' | null = null;
  let currentTextParts: string[] = [];
  let currentTs: string | null = null;
  let currentTools = new Set<string>();
  let currentUsage: TokenUsage | undefined;

  const flushCurrent = (): void => {
    if (!currentRole) return;
    const text = currentTextParts.join('');
    const toolCallNames = Array.from(currentTools);
    if (text.trim() || toolCallNames.length > 0 || currentUsage) {
      turns.push({
        role: currentRole,
        text,
        timestampUtc: currentTs,
        toolCallNames,
        ...(currentUsage ? { tokenUsage: currentUsage } : {}),
      });
      if (currentRole === 'user' && currentTs) {
        userTimestamps.push(currentTs);
      } else if (currentRole === 'assistant' && currentTs) {
        assistantTimestamps.push(currentTs);
      }
    }
    currentRole = null;
    currentTextParts = [];
    currentTs = null;
    currentTools = new Set<string>();
    currentUsage = undefined;
  };

  for await (const line of readLinesStreamOrZst(updatesPath)) {
    if (!line.trim()) continue;
    let obj: Record<string, unknown>;
    try {
      obj = JSON.parse(line) as Record<string, unknown>;
    } catch {
      continue;
    }

    const params =
      obj.params && typeof obj.params === 'object'
        ? (obj.params as Record<string, unknown>)
        : null;
    const update =
      params?.update && typeof params.update === 'object'
        ? (params.update as Record<string, unknown>)
        : null;
    if (!update) continue;

    const meta =
      params?._meta && typeof params._meta === 'object'
        ? (params._meta as Record<string, unknown>)
        : null;
    const ts =
      toIsoUtc(meta?.agentTimestampMs as number | undefined) ??
      toIsoUtc(obj.timestamp as string | number | undefined);

    const kind = typeof update.sessionUpdate === 'string' ? update.sessionUpdate : '';

    if (kind === 'user_message_chunk') {
      if (currentRole !== 'user') {
        flushCurrent();
        currentRole = 'user';
        currentTs = ts;
      } else if (!currentTs && ts) {
        currentTs = ts;
      }
      const chunkText = extractGrokText(update.content);
      if (chunkText) currentTextParts.push(chunkText);
    } else if (kind === 'agent_message_chunk') {
      if (currentRole !== 'assistant') {
        flushCurrent();
        currentRole = 'assistant';
        currentTs = ts;
      } else if (!currentTs && ts) {
        currentTs = ts;
      }
      const chunkText = extractGrokText(update.content);
      if (chunkText) currentTextParts.push(chunkText);
    } else if (kind === 'tool_call') {
      if (currentRole === 'user') {
        flushCurrent();
        currentRole = 'assistant';
        currentTs = ts;
      } else if (!currentRole) {
        currentRole = 'assistant';
        currentTs = ts;
      }
      const toolLabel =
        (typeof update.title === 'string' && update.title.trim()) ||
        (typeof update.kind === 'string' && update.kind.trim()) ||
        '';
      if (toolLabel) {
        // Keep concise tool identifier without long command arguments
        const cleanTool = toolLabel.split(/[\s:(]/)[0]?.trim() || toolLabel.slice(0, 32);
        if (cleanTool) currentTools.add(cleanTool);
      }
    } else if (kind === 'turn_completed') {
      const usage = extractGrokUsage(update.usage);
      turnUsages.push(usage);
      if (currentRole === 'assistant') {
        currentUsage = usage ?? currentUsage;
        if (!currentTs && ts) currentTs = ts;
        flushCurrent();
      } else if (currentRole === 'user') {
        flushCurrent();
      }
    }
  }

  flushCurrent();
  return { turns, userTimestamps, assistantTimestamps, turnUsages };
}

export async function collectGrokMessages(options?: {
  year?: number;
  onProgress?: (msg: string) => void;
}): Promise<AdapterScanResult> {
  // Strictly scan ~/.grok/sessions/<url-encoded-cwd>/<uuid>/ ONLY (ignore projects, memtrace, *.lock)
  const sessionsRoot = path.join(os.homedir(), '.grok', 'sessions');
  const stats: ScanStats = {
    agent: 'grok',
    filesScanned: 0,
    messagesImported: 0,
    userMessages: 0,
    skippedNonUserOrNoise: 0,
    warnings: [],
  };

  if (!fs.existsSync(sessionsRoot)) {
    return { messages: [], stats };
  }

  const yearWindow = getYearWindowMs(options?.year, 2);
  options?.onProgress?.('Scanning Grok CLI sessions...');

  const messages: UnifiedMessage[] = [];
  let cwdDirs: fs.Dirent[];
  try {
    cwdDirs = fs.readdirSync(sessionsRoot, { withFileTypes: true });
  } catch (err) {
    stats.warnings.push(
      `grok sessions root read failed: ${err instanceof Error ? err.message : String(err)}`
    );
    return { messages: [], stats };
  }

  for (const cwdEntry of cwdDirs) {
    if (!cwdEntry.isDirectory()) continue;
    const cwdDirPath = path.join(sessionsRoot, cwdEntry.name);
    let sessionDirs: fs.Dirent[];
    try {
      sessionDirs = fs.readdirSync(cwdDirPath, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const sessEntry of sessionDirs) {
      if (!sessEntry.isDirectory()) continue;
      const sessionDir = path.join(cwdDirPath, sessEntry.name);
      const summaryPath = path.join(sessionDir, 'summary.json');
      const chatHistoryPath = path.join(sessionDir, 'chat_history.jsonl');
      const eventsPath = path.join(sessionDir, 'events.jsonl');
      const updatesPath = path.join(sessionDir, 'updates.jsonl');

      const hasChatHistory = fs.existsSync(chatHistoryPath);
      const hasUpdates = fs.existsSync(updatesPath);
      if (!hasChatHistory && !hasUpdates) {
        continue;
      }

      const summary = readGrokSummary(sessionDir, cwdEntry.name);
      if (fs.existsSync(summaryPath)) stats.filesScanned++;

      const sessionId = summary.sessionId ?? sessEntry.name;
      const project = resolveProjectIdentity(summary.cwd);
      const fallbackTs = summary.createdAt ?? summary.updatedAt ?? null;

      let events: {
        byTurnNumber: Map<number, GrokTurnEventMeta>;
        ordered: GrokTurnEventMeta[];
      } = { byTurnNumber: new Map(), ordered: [] };
      if (fs.existsSync(eventsPath)) {
        stats.filesScanned++;
        try {
          events = await readGrokEvents(eventsPath);
        } catch (err) {
          stats.warnings.push(
            `grok events read failed (${sessionId}): ${
              err instanceof Error ? err.message : String(err)
            }`
          );
        }
      }

      let updates: GrokUpdatesSummary = {
        turns: [],
        userTimestamps: [],
        assistantTimestamps: [],
        turnUsages: [],
      };
      if (hasUpdates) {
        stats.filesScanned++;
        try {
          updates = await readGrokUpdates(updatesPath);
        } catch (err) {
          stats.warnings.push(
            `grok updates read failed (${sessionId}): ${
              err instanceof Error ? err.message : String(err)
            }`
          );
        }
      }

      if (hasChatHistory) {
        stats.filesScanned++;
        let userTurnIdx = 0;
        let assistantTurnIdx = 0;
        let currentPromptIndex: number | null = null;
        let lastTurnTs: string | null = fallbackTs;
        let activeModel = summary.model;
        let lineNum = 0;
        const usedUsageTurns = new Set<number>();

        try {
          for await (const line of readLinesStreamOrZst(chatHistoryPath)) {
            lineNum++;
            if (!line.trim()) continue;
            let obj: Record<string, unknown>;
            try {
              obj = JSON.parse(line) as Record<string, unknown>;
            } catch {
              continue;
            }

            // Skip synthetic messages (auto-injected recaps, reminders, etc.)
            if (obj.synthetic_reason) {
              stats.skippedNonUserOrNoise++;
              continue;
            }

            const msgType = typeof obj.type === 'string' ? obj.type : '';
            if (msgType !== 'user' && msgType !== 'assistant') {
              stats.skippedNonUserOrNoise++;
              continue;
            }

            const promptIdx =
              typeof obj.prompt_index === 'number' ? obj.prompt_index : null;
            if (promptIdx !== null) {
              currentPromptIndex = promptIdx;
            }

            if (msgType === 'user') {
              const turnIdx = promptIdx ?? userTurnIdx;
              const eventMeta =
                events.byTurnNumber.get(turnIdx) ??
                events.byTurnNumber.get(turnIdx + 1) ??
                events.ordered[userTurnIdx];
              if (eventMeta?.model) {
                activeModel = eventMeta.model;
              }

              const timestampUtc =
                toIsoUtc((obj.timestamp ?? obj.ts ?? obj.created_at) as string | number | undefined) ??
                updates.userTimestamps[userTurnIdx] ??
                eventMeta?.timestampUtc ??
                fallbackTs ??
                summary.updatedAt ??
                null;
              userTurnIdx++;

              if (timestampUtc) lastTurnTs = timestampUtc;
              if (!timestampUtc || !isTimestampInWindow(timestampUtc, yearWindow)) {
                continue;
              }

              const rawText = extractGrokText(obj.content);
              const sanitized = sanitizeAndStripNoise(rawText);
              if (isPureNoiseProse(sanitized.userProse)) {
                stats.skippedNonUserOrNoise++;
                continue;
              }

              const model =
                normalizeModelName(obj.model_id as string | undefined) ?? activeModel;

              messages.push({
                id: makeMessageId(
                  'grok',
                  sessionId,
                  timestampUtc,
                  'user',
                  `${lineNum}:${sanitized.userProse}`
                ),
                sourceAgent: 'grok',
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
              const turnIdx = currentPromptIndex ?? Math.max(0, userTurnIdx - 1);
              const eventMeta =
                events.byTurnNumber.get(turnIdx) ??
                events.byTurnNumber.get(turnIdx + 1) ??
                events.ordered[turnIdx];
              const timestampUtc =
                toIsoUtc((obj.timestamp ?? obj.ts ?? obj.created_at) as string | number | undefined) ??
                updates.assistantTimestamps[assistantTurnIdx] ??
                eventMeta?.timestampUtc ??
                lastTurnTs ??
                summary.updatedAt ??
                fallbackTs ??
                null;
              assistantTurnIdx++;

              if (!timestampUtc || !isTimestampInWindow(timestampUtc, yearWindow)) {
                continue;
              }

              const rawText = extractGrokText(obj.content);
              const sanitized = sanitizeAndStripNoise(rawText);
              const toolCallNames = extractGrokToolCalls(obj.tool_calls);
              const model =
                normalizeModelName(obj.model_id as string | undefined) ??
                eventMeta?.model ??
                activeModel;
              if (model) activeModel = model;

              let tokenUsage: TokenUsage | undefined;
              if (!usedUsageTurns.has(turnIdx) && updates.turnUsages[turnIdx]) {
                tokenUsage = updates.turnUsages[turnIdx];
                usedUsageTurns.add(turnIdx);
              }

              if (!sanitized.userProse && toolCallNames.length === 0 && !tokenUsage) {
                continue;
              }

              messages.push({
                id: makeMessageId(
                  'grok',
                  sessionId,
                  timestampUtc,
                  'assistant',
                  `${lineNum}:${model ?? ''}`
                ),
                sourceAgent: 'grok',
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
            `grok chat_history read failed (${sessionId}): ${
              err instanceof Error ? err.message : String(err)
            }`
          );
        }
      } else if (updates.turns.length > 0) {
        // Fallback: session has summary.json + updates.jsonl but no chat_history.jsonl
        const model = summary.model;
        for (let idx = 0; idx < updates.turns.length; idx++) {
          const turn = updates.turns[idx];
          const timestampUtc =
            turn.timestampUtc ?? fallbackTs ?? summary.updatedAt ?? null;
          if (!timestampUtc || !isTimestampInWindow(timestampUtc, yearWindow)) {
            continue;
          }

          const sanitized = sanitizeAndStripNoise(turn.text);
          if (turn.role === 'user') {
            if (isPureNoiseProse(sanitized.userProse)) {
              stats.skippedNonUserOrNoise++;
              continue;
            }
            messages.push({
              id: makeMessageId(
                'grok',
                sessionId,
                timestampUtc,
                'user',
                `upd-${idx}:${sanitized.userProse}`
              ),
              sourceAgent: 'grok',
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
            if (!sanitized.userProse && turn.toolCallNames.length === 0 && !turn.tokenUsage) {
              continue;
            }
            messages.push({
              id: makeMessageId(
                'grok',
                sessionId,
                timestampUtc,
                'assistant',
                `upd-${idx}:${model ?? ''}`
              ),
              sourceAgent: 'grok',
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
              toolCallNames: turn.toolCallNames,
              charCount: sanitized.charCount,
              ...(turn.tokenUsage ? { tokenUsage: turn.tokenUsage } : {}),
              sanitized: true,
            });
          }
        }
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
