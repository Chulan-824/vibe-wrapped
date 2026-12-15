import { spawn } from 'node:child_process';
import type { AgentSource, LlmOptions, LlmProviderKind } from '@vibe-wrapped/shared';

export const DEFAULT_MAX_INPUT_TOKENS = 30_000;
const DEFAULT_HTTP_TIMEOUT_MS = 45_000;
const DEFAULT_CLI_TIMEOUT_MS = 60_000;
const OLLAMA_PROBE_TIMEOUT_MS = 1_500;
const CLI_PROBE_TIMEOUT_MS = 2_000;

const EMBEDDING_MODEL_PATTERN = /embed|bge|nomic|mxbai/i;
const PREFERRED_OLLAMA_CHAT_PATTERNS = [/qwen/i, /deepseek/i, /llama/i, /gemma/i, /mistral/i, /phi/i];

export type ActiveLlmProviderKind = Exclude<LlmProviderKind, 'auto' | 'none'>;

export interface LlmJsonCallOptions {
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
}

export interface LlmJsonCallResult {
  data: unknown;
  rawText: string;
  estimatedInputTokens: number;
  estimatedOutputTokens: number;
}

export interface ResolvedLlmClient {
  provider: ActiveLlmProviderKind;
  model: string;
  maxInputTokens: number;
  callJson(options: LlmJsonCallOptions): Promise<LlmJsonCallResult>;
}

/**
 * Conservative bilingual (CJK + Latin) token estimator.
 * Never logs or mutates input.
 */
export function estimateTokens(str: string): number {
  if (!str) return 0;
  let cjkOrWide = 0;
  let ascii = 0;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code > 0x7f) {
      cjkOrWide += 1;
    } else {
      ascii += 1;
    }
  }
  return Math.ceil(cjkOrWide * 0.8 + ascii / 3.5);
}

function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

function sanitizeErrorSnippet(raw: string): string {
  return raw
    .replace(/\b(sk-[A-Za-z0-9_-]{8,}|AIza[0-9A-Za-z_-]{16,}|ghp_[A-Za-z0-9]{16,})\b/g, '[REDACTED_KEY]')
    .replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, '$1[REDACTED]')
    .slice(0, 300)
    .replace(/\s+/g, ' ')
    .trim();
}

function extractBalancedJsonObject(raw: string, startPos: number): string | null {
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = startPos; i < raw.length; i++) {
    const ch = raw[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return raw.slice(startPos, i + 1);
      }
    }
  }
  return null;
}

/**
 * Robustly extracts a JSON object from raw LLM text output.
 * Handles fenced ```json ... ``` blocks, leading/trailing prose, and nested braces in strings.
 */
export function extractJsonFromText(raw: string): unknown {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('LLM 返回内容为空，无法解析 JSON');
  }

  // 1. Direct parse
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      return JSON.parse(trimmed);
    } catch {
      // Fall through to fence / balanced scan
    }
  }

  // 2. Fenced code blocks (```json ... ``` or ``` ... ```)
  const fenceRegex = /```(?:json|JSON)?\s*\n?([\s\S]*?)```/g;
  let match: RegExpExecArray | null;
  while ((match = fenceRegex.exec(trimmed)) !== null) {
    const candidate = match[1].trim();
    if (!candidate) continue;
    try {
      return JSON.parse(candidate);
    } catch {
      const innerStart = candidate.indexOf('{');
      if (innerStart >= 0) {
        const balanced = extractBalancedJsonObject(candidate, innerStart);
        if (balanced) {
          try {
            return JSON.parse(balanced);
          } catch {
            // Try next fence
          }
        }
      }
    }
  }

  // 3. Scan balanced { ... } objects in raw text
  let searchFrom = 0;
  while (searchFrom < trimmed.length) {
    const openIdx = trimmed.indexOf('{', searchFrom);
    if (openIdx < 0) break;
    const balanced = extractBalancedJsonObject(trimmed, openIdx);
    if (balanced) {
      try {
        return JSON.parse(balanced);
      } catch {
        // Keep scanning for a later valid JSON object
      }
    }
    searchFrom = openIdx + 1;
  }

  throw new Error('未能从 LLM 输出中提取合法 JSON 对象');
}

function assertTokenBudget(
  systemPrompt: string,
  userPrompt: string,
  maxInputTokens: number
): number {
  const estimated = estimateTokens(systemPrompt) + estimateTokens(userPrompt);
  if (estimated > maxInputTokens) {
    throw new Error(
      `LLM 输入估算为 ${estimated} tokens，超出预算上限 ${maxInputTokens} tokens，已拦截请求`
    );
  }
  return estimated;
}

function createOpenAiClient(params: {
  apiKey: string;
  baseUrl: string;
  model: string;
  maxInputTokens: number;
}): ResolvedLlmClient {
  const endpoint = `${stripTrailingSlash(params.baseUrl)}/chat/completions`;
  return {
    provider: 'openai',
    model: params.model,
    maxInputTokens: params.maxInputTokens,
    async callJson(options: LlmJsonCallOptions): Promise<LlmJsonCallResult> {
      const estimatedInputTokens = assertTokenBudget(
        options.systemPrompt,
        options.userPrompt,
        params.maxInputTokens
      );

      const headers: Record<string, string> = {
        'content-type': 'application/json',
      };
      if (params.apiKey) {
        headers.authorization = `Bearer ${params.apiKey}`;
      }

      const response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: params.model,
          messages: [
            { role: 'system', content: options.systemPrompt },
            { role: 'user', content: options.userPrompt },
          ],
          response_format: { type: 'json_object' },
          temperature: options.temperature ?? 0.4,
          max_tokens: options.maxOutputTokens ?? 2048,
        }),
        signal: AbortSignal.timeout(options.timeoutMs ?? DEFAULT_HTTP_TIMEOUT_MS),
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        throw new Error(
          `OpenAI API 请求失败 (HTTP ${response.status}): ${sanitizeErrorSnippet(errBody)}`
        );
      }

      const payload = (await response.json()) as {
        choices?: Array<{ message?: { content?: string | null } }>;
      };
      const rawText = payload.choices?.[0]?.message?.content ?? '';
      const data = extractJsonFromText(rawText);
      return {
        data,
        rawText,
        estimatedInputTokens,
        estimatedOutputTokens: estimateTokens(rawText),
      };
    },
  };
}

function createAnthropicClient(params: {
  apiKey: string;
  baseUrl: string;
  model: string;
  maxInputTokens: number;
}): ResolvedLlmClient {
  const normalizedBase = stripTrailingSlash(params.baseUrl);
  const endpoint = normalizedBase.endsWith('/v1')
    ? `${normalizedBase}/messages`
    : `${normalizedBase}/v1/messages`;

  return {
    provider: 'anthropic',
    model: params.model,
    maxInputTokens: params.maxInputTokens,
    async callJson(options: LlmJsonCallOptions): Promise<LlmJsonCallResult> {
      const estimatedInputTokens = assertTokenBudget(
        options.systemPrompt,
        options.userPrompt,
        params.maxInputTokens
      );

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': params.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: params.model,
          max_tokens: options.maxOutputTokens ?? 2048,
          temperature: options.temperature ?? 0.4,
          system: options.systemPrompt,
          messages: [{ role: 'user', content: options.userPrompt }],
        }),
        signal: AbortSignal.timeout(options.timeoutMs ?? DEFAULT_HTTP_TIMEOUT_MS),
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        throw new Error(
          `Anthropic API 请求失败 (HTTP ${response.status}): ${sanitizeErrorSnippet(errBody)}`
        );
      }

      const payload = (await response.json()) as {
        content?: Array<{ type?: string; text?: string }>;
      };
      const rawText = (payload.content ?? [])
        .filter((block) => block.type === 'text' && typeof block.text === 'string')
        .map((block) => block.text)
        .join('\n');
      const data = extractJsonFromText(rawText);
      return {
        data,
        rawText,
        estimatedInputTokens,
        estimatedOutputTokens: estimateTokens(rawText),
      };
    },
  };
}

function createGeminiClient(params: {
  apiKey: string;
  baseUrl: string;
  model: string;
  maxInputTokens: number;
}): ResolvedLlmClient {
  const normalizedBase = stripTrailingSlash(params.baseUrl);
  const endpoint = `${normalizedBase}/models/${encodeURIComponent(params.model)}:generateContent`;

  return {
    provider: 'gemini',
    model: params.model,
    maxInputTokens: params.maxInputTokens,
    async callJson(options: LlmJsonCallOptions): Promise<LlmJsonCallResult> {
      const estimatedInputTokens = assertTokenBudget(
        options.systemPrompt,
        options.userPrompt,
        params.maxInputTokens
      );

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-goog-api-key': params.apiKey,
        },
        body: JSON.stringify({
          system_instruction: {
            parts: [{ text: options.systemPrompt }],
          },
          contents: [
            {
              role: 'user',
              parts: [{ text: options.userPrompt }],
            },
          ],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: options.temperature ?? 0.4,
            maxOutputTokens: options.maxOutputTokens ?? 2048,
          },
        }),
        signal: AbortSignal.timeout(options.timeoutMs ?? DEFAULT_HTTP_TIMEOUT_MS),
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        throw new Error(
          `Gemini API 请求失败 (HTTP ${response.status}): ${sanitizeErrorSnippet(errBody)}`
        );
      }

      const payload = (await response.json()) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{ text?: string }>;
          };
        }>;
      };
      const rawText = (payload.candidates?.[0]?.content?.parts ?? [])
        .map((part) => (typeof part.text === 'string' ? part.text : ''))
        .join('\n');
      const data = extractJsonFromText(rawText);
      return {
        data,
        rawText,
        estimatedInputTokens,
        estimatedOutputTokens: estimateTokens(rawText),
      };
    },
  };
}

async function probeOllamaChatModel(baseUrl: string): Promise<string | null> {
  const endpoint = `${stripTrailingSlash(baseUrl)}/api/tags`;
  try {
    const response = await fetch(endpoint, {
      method: 'GET',
      signal: AbortSignal.timeout(OLLAMA_PROBE_TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as {
      models?: Array<{ name?: string; model?: string }>;
    };
    const names = (payload.models ?? [])
      .map((item) => (item.name ?? item.model ?? '').trim())
      .filter((name) => Boolean(name) && !EMBEDDING_MODEL_PATTERN.test(name));

    if (names.length === 0) return null;

    for (const pattern of PREFERRED_OLLAMA_CHAT_PATTERNS) {
      const matched = names.find((name) => pattern.test(name));
      if (matched) return matched;
    }
    return names[0];
  } catch {
    return null;
  }
}

function createOllamaClient(params: {
  baseUrl: string;
  model: string;
  maxInputTokens: number;
}): ResolvedLlmClient {
  const endpoint = `${stripTrailingSlash(params.baseUrl)}/api/chat`;
  return {
    provider: 'ollama',
    model: params.model,
    maxInputTokens: params.maxInputTokens,
    async callJson(options: LlmJsonCallOptions): Promise<LlmJsonCallResult> {
      const estimatedInputTokens = assertTokenBudget(
        options.systemPrompt,
        options.userPrompt,
        params.maxInputTokens
      );

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          model: params.model,
          stream: false,
          format: 'json',
          options: {
            temperature: options.temperature ?? 0.4,
          },
          messages: [
            { role: 'system', content: options.systemPrompt },
            { role: 'user', content: options.userPrompt },
          ],
        }),
        signal: AbortSignal.timeout(options.timeoutMs ?? DEFAULT_CLI_TIMEOUT_MS),
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        throw new Error(
          `Ollama 请求失败 (HTTP ${response.status}): ${sanitizeErrorSnippet(errBody)}`
        );
      }

      const payload = (await response.json()) as {
        message?: { content?: string };
      };
      const rawText = payload.message?.content ?? '';
      const data = extractJsonFromText(rawText);
      return {
        data,
        rawText,
        estimatedInputTokens,
        estimatedOutputTokens: estimateTokens(rawText),
      };
    },
  };
}

function runCliSubprocess(
  command: string,
  args: string[],
  stdinText: string,
  timeoutMs: number
): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: process.env,
    });

    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill('SIGTERM');
      setTimeout(() => {
        try {
          child.kill('SIGKILL');
        } catch {
          // Process already exited
        }
      }, 2_000).unref();
      reject(new Error(`${command} CLI 执行超时（>${Math.round(timeoutMs / 1000)}s）`));
    }, timeoutMs);

    child.stdout.on('data', (chunk: Buffer) => {
      stdoutChunks.push(chunk);
    });
    child.stderr.on('data', (chunk: Buffer) => {
      stderrChunks.push(chunk);
    });

    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error(`无法启动 ${command} CLI：${err.message}`));
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const stdout = Buffer.concat(stdoutChunks).toString('utf8');
      const stderr = Buffer.concat(stderrChunks).toString('utf8');
      if (code !== 0) {
        reject(
          new Error(
            `${command} CLI 退出异常 (code=${code ?? 'null'}): ${sanitizeErrorSnippet(stderr || stdout)}`
          )
        );
        return;
      }
      resolve(stdout);
    });

    child.stdin.on('error', () => {
      // Ignore EPIPE if child closed stdin early; close event will report actual status
    });
    child.stdin.end(stdinText, 'utf8');
  });
}

function isUnknownFlagError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /unknown option|unexpected argument|unrecognized|invalid option/i.test(msg);
}

function isCliCommandAvailable(command: string): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(ok);
    };

    const child = spawn(command, ['--version'], {
      stdio: ['ignore', 'ignore', 'ignore'],
      env: process.env,
    });

    const timer = setTimeout(() => {
      try {
        child.kill('SIGTERM');
      } catch {
        // Process already exited
      }
      finish(false);
    }, CLI_PROBE_TIMEOUT_MS);

    child.on('error', () => finish(false));
    child.on('close', (code) => finish(code === 0));
  });
}

function resolveCliProbeOrder(
  preferredAgents?: AgentSource[]
): Array<'claude-cli' | 'codex-cli'> {
  const order: Array<'claude-cli' | 'codex-cli'> = [];
  for (const agent of preferredAgents ?? []) {
    if (agent === 'claude-code' && !order.includes('claude-cli')) {
      order.push('claude-cli');
    } else if (agent === 'codex' && !order.includes('codex-cli')) {
      order.push('codex-cli');
    }
  }
  if (!order.includes('claude-cli')) order.push('claude-cli');
  if (!order.includes('codex-cli')) order.push('codex-cli');
  return order;
}

function createCliClient(params: {
  provider: 'claude-cli' | 'codex-cli';
  model?: string;
  maxInputTokens: number;
}): ResolvedLlmClient {
  const command = params.provider === 'claude-cli' ? 'claude' : 'codex';
  const modelLabel = params.model?.trim() || params.provider;

  const buildArgs = (ephemeral: boolean): string[] =>
    params.provider === 'claude-cli'
      ? [
          '-p',
          '--output-format',
          'text',
          '--tools',
          '',
          ...(ephemeral ? ['--no-session-persistence'] : []),
          ...(params.model?.trim() ? ['--model', params.model.trim()] : []),
        ]
      : [
          'exec',
          '--skip-git-repo-check',
          '--sandbox',
          'read-only',
          ...(ephemeral ? ['--ephemeral'] : []),
          ...(params.model?.trim() ? ['--model', params.model.trim()] : []),
          '-',
        ];

  return {
    provider: params.provider,
    model: modelLabel,
    maxInputTokens: params.maxInputTokens,
    async callJson(options: LlmJsonCallOptions): Promise<LlmJsonCallResult> {
      const estimatedInputTokens = assertTokenBudget(
        options.systemPrompt,
        options.userPrompt,
        params.maxInputTokens
      );

      const combinedPrompt = [
        options.systemPrompt,
        '',
        '---',
        '',
        options.userPrompt,
        '',
        '重要：请仅输出一个合法的 JSON 对象，不要附加解释说明。',
      ].join('\n');

      const timeoutMs = options.timeoutMs ?? DEFAULT_CLI_TIMEOUT_MS;
      let rawText: string;
      try {
        rawText = await runCliSubprocess(command, buildArgs(true), combinedPrompt, timeoutMs);
      } catch (err) {
        if (!isUnknownFlagError(err)) {
          throw err;
        }
        rawText = await runCliSubprocess(command, buildArgs(false), combinedPrompt, timeoutMs);
      }

      const data = extractJsonFromText(rawText);
      return {
        data,
        rawText,
        estimatedInputTokens,
        estimatedOutputTokens: estimateTokens(rawText),
      };
    },
  };
}

/**
 * Resolves an LLM provider client from options & environment variables.
 * - `none`: returns null immediately.
 * - `auto`: checks env API keys (OpenAI/VIBE_LLM -> Anthropic -> Gemini)
 *           -> installed local Agent CLIs (claude / codex, ordered by detected primary agent)
 *           -> local Ollama chat model (1.5s probe) -> null.
 */
export async function resolveLlmProvider(options?: LlmOptions): Promise<ResolvedLlmClient | null> {
  const provider: LlmProviderKind = options?.provider ?? 'auto';
  const maxInputTokens = options?.maxInputTokens ?? DEFAULT_MAX_INPUT_TOKENS;

  if (provider === 'none') {
    return null;
  }

  if (provider === 'openai') {
    const baseUrl =
      options?.baseUrl ?? process.env.VIBE_LLM_BASE_URL ?? 'https://api.openai.com/v1';
    const apiKey = options?.apiKey ?? process.env.VIBE_LLM_API_KEY ?? process.env.OPENAI_API_KEY ?? '';
    const isDefaultOpenAi = stripTrailingSlash(baseUrl) === 'https://api.openai.com/v1';
    if (!apiKey && isDefaultOpenAi) {
      options?.onProgress?.('未检测到 VIBE_LLM_API_KEY / OPENAI_API_KEY，自动回退至纯本地智能归纳');
      return null;
    }
    const model = options?.model ?? process.env.VIBE_LLM_MODEL ?? 'gpt-4o-mini';
    return createOpenAiClient({ apiKey, baseUrl, model, maxInputTokens });
  }

  if (provider === 'anthropic') {
    const apiKey = options?.apiKey ?? process.env.ANTHROPIC_API_KEY ?? '';
    if (!apiKey) {
      options?.onProgress?.('未检测到 ANTHROPIC_API_KEY，自动回退至纯本地智能归纳');
      return null;
    }
    const baseUrl =
      options?.baseUrl ?? process.env.ANTHROPIC_BASE_URL ?? 'https://api.anthropic.com';
    const model = options?.model ?? 'claude-haiku-4-5-20251001';
    return createAnthropicClient({ apiKey, baseUrl, model, maxInputTokens });
  }

  if (provider === 'gemini') {
    const apiKey = options?.apiKey ?? process.env.GEMINI_API_KEY ?? '';
    if (!apiKey) {
      options?.onProgress?.('未检测到 GEMINI_API_KEY，自动回退至纯本地智能归纳');
      return null;
    }
    const baseUrl =
      options?.baseUrl ?? 'https://generativelanguage.googleapis.com/v1beta';
    const model = options?.model ?? 'gemini-2.5-flash';
    return createGeminiClient({ apiKey, baseUrl, model, maxInputTokens });
  }

  if (provider === 'ollama') {
    const baseUrl =
      options?.baseUrl ?? process.env.OLLAMA_BASE_URL ?? 'http://127.0.0.1:11434';
    const explicitModel = options?.model?.trim();
    if (explicitModel) {
      return createOllamaClient({ baseUrl, model: explicitModel, maxInputTokens });
    }
    const probed = await probeOllamaChatModel(baseUrl);
    if (!probed) {
      options?.onProgress?.('未探测到可用的本机 Ollama 对话模型（已跳过 embedding 模型），回退至纯本地智能归纳');
      return null;
    }
    return createOllamaClient({ baseUrl, model: probed, maxInputTokens });
  }

  if (provider === 'claude-cli' || provider === 'codex-cli') {
    return createCliClient({
      provider,
      model: options?.model,
      maxInputTokens,
    });
  }

  // Auto detection: env API keys -> installed local Agent CLI (claude / codex) -> local Ollama chat model -> null
  const openAiKey = options?.apiKey ?? process.env.VIBE_LLM_API_KEY ?? process.env.OPENAI_API_KEY;
  if (openAiKey) {
    const baseUrl =
      options?.baseUrl ?? process.env.VIBE_LLM_BASE_URL ?? 'https://api.openai.com/v1';
    const model = options?.model ?? process.env.VIBE_LLM_MODEL ?? 'gpt-4o-mini';
    return createOpenAiClient({ apiKey: openAiKey, baseUrl, model, maxInputTokens });
  }

  if (process.env.ANTHROPIC_API_KEY) {
    const baseUrl =
      options?.baseUrl ?? process.env.ANTHROPIC_BASE_URL ?? 'https://api.anthropic.com';
    const model = options?.model ?? 'claude-haiku-4-5-20251001';
    return createAnthropicClient({
      apiKey: process.env.ANTHROPIC_API_KEY,
      baseUrl,
      model,
      maxInputTokens,
    });
  }

  if (process.env.GEMINI_API_KEY) {
    const baseUrl =
      options?.baseUrl ?? 'https://generativelanguage.googleapis.com/v1beta';
    const model = options?.model ?? 'gemini-2.5-flash';
    return createGeminiClient({
      apiKey: process.env.GEMINI_API_KEY,
      baseUrl,
      model,
      maxInputTokens,
    });
  }

  const cliCandidates = resolveCliProbeOrder(options?.preferredAgents);
  for (const cliProvider of cliCandidates) {
    const bin = cliProvider === 'claude-cli' ? 'claude' : 'codex';
    if (await isCliCommandAvailable(bin)) {
      options?.onProgress?.(
        `自动复用本机已安装的 ${cliProvider === 'claude-cli' ? 'Claude Code' : 'Codex'} CLI（无需 Ollama 或额外 API Key）`
      );
      return createCliClient({
        provider: cliProvider,
        model: options?.model,
        maxInputTokens,
      });
    }
  }

  const ollamaBaseUrl =
    options?.baseUrl ?? process.env.OLLAMA_BASE_URL ?? 'http://127.0.0.1:11434';
  const ollamaModel = await probeOllamaChatModel(ollamaBaseUrl);
  if (ollamaModel) {
    return createOllamaClient({
      baseUrl: ollamaBaseUrl,
      model: options?.model ?? ollamaModel,
      maxInputTokens,
    });
  }

  options?.onProgress?.(
    '未检测到环境变量 API Key、本机 claude/codex CLI 或 Ollama 对话模型，回退至纯本地智能归纳'
  );
  return null;
}
