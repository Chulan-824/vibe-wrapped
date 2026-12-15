import crypto from 'node:crypto';
import path from 'node:path';

export interface CodeBlockMeta {
  lang: string;
  lineCount: number;
}

export interface SanitizedTextResult {
  userProse: string;
  codeBlocks: CodeBlockMeta[];
  charCount: number;
}

export interface ProjectIdentity {
  projectId: string;
  projectName: string;
  projectAlias: string;
}

// Stage A: Explicit secret / credential patterns
const PEM_BLOCK_RE =
  /-----BEGIN [A-Z0-9 ]+-----[\s\S]*?-----END [A-Z0-9 ]+-----/g;

const CONN_STRING_RE =
  /((?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|redis|rediss|amqp|amqps|mssql|sqlserver):\/\/[^:\s/@]+:)[^@\s]+(@)/gi;

const BEARER_TOKEN_RE = /(\bBearer\s+)[A-Za-z0-9._~+/=-]{16,}/g;

const EXPLICIT_SECRET_PATTERNS: RegExp[] = [
  /\bsk-(?:ant-|proj-|live-|test-)?[A-Za-z0-9_-]{16,}\b/g,
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bAIza[0-9A-Za-z_-]{30,}\b/g,
  /\bxox[bpoa]-[0-9A-Za-z-]{10,}\b/g,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}(?:\.[A-Za-z0-9_-]*)?\b/g,
];

// High-entropy token candidate: ASCII token >= 24 chars without spaces/slashes
const HIGH_ENTROPY_CANDIDATE_RE = /(?<![A-Za-z0-9_/+=-])[A-Za-z0-9_/+=-]{24,}(?![A-Za-z0-9_/+=-])/g;

// Stage B: Path & PII patterns
const MAC_USER_PATH_RE = /\/Users\/[^/\s"'`<>|)\]]+/g;
const LINUX_USER_PATH_RE = /\/home\/[^/\s"'`<>|)\]]+/g;
const WIN_USER_PATH_RE = /[A-Za-z]:\\Users\\[^\\\s"'`<>|)\]]+/g;
const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const PRIVATE_IP_RE =
  /\b(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})\b/g;

// Noise stripper patterns
const FENCED_CODE_RE = /```([^\n`]*)\n([\s\S]*?)```/g;

const STRIP_XML_BLOCK_TAGS = [
  'system-reminder',
  'context',
  'ADDITIONAL_METADATA',
  'file_content',
  'environment_context',
  'INSTRUCTIONS',
  'permissions instructions',
  'collaboration_mode',
  'turn_aborted',
  'local-command-caveat',
  'command-message',
  'command-name',
  'command-args',
  'local-command-stdout',
  'USER_SETTINGS_CHANGE',
  'SYSTEM_MESSAGE',
  'antigravity_workspace',
  'attached_files',
  'task-notification',
  'system_instruction',
];

const STRIP_XML_BLOCK_REGEXES: RegExp[] = STRIP_XML_BLOCK_TAGS.map((tag) => {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`<${escaped}(?:\\s[^>]*)?>[\\s\\S]*?<\\/${escaped}>`, 'gi');
});

const STRIP_UNCLOSED_TAIL_TAGS = [
  'ADDITIONAL_METADATA',
  'environment_context',
  'system-reminder',
  'file_content',
  'SYSTEM_MESSAGE',
];

const STRIP_UNCLOSED_TAIL_REGEXES: RegExp[] = STRIP_UNCLOSED_TAIL_TAGS.map((tag) => {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`<${escaped}(?:\\s[^>]*)?>[\\s\\S]*$`, 'gi');
});

const UNWRAP_TAG_RE = /<\/?(?:USER_REQUEST|user_query)>/gi;

const STACK_TRACE_LINE_RE =
  /^\s*(?:at\s+(?:async\s+)?[\w$.<>[\] -]+\s*\([^)]*:\d+:\d+\)|at\s+(?:file:\/\/|node:|\/|~\/)[^\s]+:\d+:\d+|File\s+"[^"]+",\s+line\s+\d+|goroutine\s+\d+\s+\[|Traceback\s+\(most recent call last\):|\s*\^\s*$|Caused by:\s+)/;

// Long file paths (4+ segments or >= 60 chars)
const LONG_FILE_PATH_RE =
  /(?:file:\/\/)?(?:~|\/|[A-Za-z]:\\)(?:[^\s"'`<>|)\]]+[\\/]){3,}[^\s"'`<>|)\]]+/g;

const BOILERPLATE_NOISE_PATTERNS: RegExp[] = [
  /^\[?Request interrupted by user(?:\s+for tool use)?\]?\.?$/i,
  /^Continue\s+from\s+where\s+you\s+left\s+off\.?$/i,
  /^This session is being continued from a previous conversation/i,
  /^You are working inside Orca, a multi-agent IDE\. You are a dispatched worker\./i,
];

export function shannonEntropy(input: string): number {
  if (input.length === 0) return 0;
  const counts = new Map<string, number>();
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    counts.set(ch, (counts.get(ch) ?? 0) + 1);
  }
  let entropy = 0;
  const len = input.length;
  for (const count of counts.values()) {
    const p = count / len;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}

function isLikelyHighEntropySecret(token: string): boolean {
  if (token.length < 24) return false;
  if (token === 'REDACTED_SECRET' || token === 'REDACTED_EMAIL' || token === 'REDACTED_IP') {
    return false;
  }
  // Require at least two character classes so plain identifiers/words are not flagged
  let classes = 0;
  if (/[a-z]/.test(token)) classes++;
  if (/[A-Z]/.test(token)) classes++;
  if (/[0-9]/.test(token)) classes++;
  if (/[_/+=-]/.test(token)) classes++;
  if (classes < 2) return false;
  // Pure lowercase+underscore snake_case or kebab-case identifier without digits is usually code
  if (!/[0-9]/.test(token) && !/[+/=]/.test(token)) {
    if (/^[a-zA-Z]+(?:[_-][a-zA-Z]+)+$/.test(token)) return false;
  }
  return shannonEntropy(token) > 4.2;
}

/**
 * Stage A: Redact known API keys, tokens, PEM blocks, connection strings, and high-entropy secrets.
 */
export function redactSecrets(input: string): string {
  if (!input) return '';
  let out = input;
  out = out.replace(PEM_BLOCK_RE, '[REDACTED_SECRET]');
  out = out.replace(CONN_STRING_RE, '$1[REDACTED_SECRET]$2');
  out = out.replace(BEARER_TOKEN_RE, '$1[REDACTED_SECRET]');
  for (const re of EXPLICIT_SECRET_PATTERNS) {
    out = out.replace(re, '[REDACTED_SECRET]');
  }
  out = out.replace(HIGH_ENTROPY_CANDIDATE_RE, (match) =>
    isLikelyHighEntropySecret(match) ? '[REDACTED_SECRET]' : match
  );
  return out;
}

/**
 * Stage B: Normalize local user paths and mask emails / private IPs.
 */
export function anonymizePiiAndPaths(input: string): string {
  if (!input) return '';
  let out = input;
  out = out.replace(MAC_USER_PATH_RE, '~');
  out = out.replace(LINUX_USER_PATH_RE, '~');
  out = out.replace(WIN_USER_PATH_RE, '~');
  out = out.replace(EMAIL_RE, '[REDACTED_EMAIL]');
  out = out.replace(PRIVATE_IP_RE, '[REDACTED_IP]');
  return out;
}

/**
 * Stage C + A + B combined: Extract fenced code blocks, strip XML/system wrappers & stack traces,
 * redact secrets and PII, and return clean user prose + code block metadata.
 */
export function sanitizeAndStripNoise(rawText: string): SanitizedTextResult {
  if (!rawText || typeof rawText !== 'string') {
    return { userProse: '', codeBlocks: [], charCount: 0 };
  }

  let text = rawText.replace(/\r\n/g, '\n');

  // 1. Strip XML / system wrappers first (before code block extraction so system prompt blocks don't pollute codeBlocks)
  for (const re of STRIP_XML_BLOCK_REGEXES) {
    text = text.replace(re, '\n');
  }
  for (const re of STRIP_UNCLOSED_TAIL_REGEXES) {
    text = text.replace(re, '\n');
  }
  text = text.replace(UNWRAP_TAG_RE, '\n');

  // 2. Extract fenced code blocks and strip them from prose
  const codeBlocks: CodeBlockMeta[] = [];
  text = text.replace(FENCED_CODE_RE, (_match, rawLang: string, body: string) => {
    const lang = (rawLang || '').trim().split(/\s+/)[0]?.toLowerCase() || 'text';
    const trimmedBody = body.replace(/\n$/, '');
    const lineCount = trimmedBody.length === 0 ? 0 : trimmedBody.split('\n').length;
    codeBlocks.push({ lang, lineCount });
    return '\n';
  });

  // 3. Stage A secret redaction
  text = redactSecrets(text);

  // 4. Stage B path & PII anonymization
  text = anonymizePiiAndPaths(text);

  // 5. Strip stack trace lines and long file paths
  const keptLines: string[] = [];
  for (const rawLine of text.split('\n')) {
    if (STACK_TRACE_LINE_RE.test(rawLine)) {
      continue;
    }
    const line = rawLine.replace(LONG_FILE_PATH_RE, (matched) =>
      matched.length >= 60 ? '' : matched
    );
    keptLines.push(line);
  }

  const userProse = keptLines
    .join('\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return {
    userProse,
    codeBlocks,
    charCount: userProse.length,
  };
}

/**
 * Determine whether sanitized user prose is empty or purely automated/interruption boilerplate.
 */
export function isPureNoiseProse(userProse: string): boolean {
  const trimmed = userProse.trim();
  if (!trimmed) return true;
  for (const re of BOILERPLATE_NOISE_PATTERNS) {
    if (re.test(trimmed)) return true;
  }
  return false;
}

/**
 * Normalize a raw workspace path / URI / project name into deterministic projectId & clean projectName.
 */
export function resolveProjectIdentity(rawCwdOrName?: string | null): ProjectIdentity {
  const cleaned = normalizeProjectPath(rawCwdOrName);
  if (!cleaned) {
    return {
      projectId: hashProjectKey('general-chat'),
      projectName: 'General Chat',
      projectAlias: 'Project-00',
    };
  }

  // Determine a clean basename
  const parts = cleaned.split('/').filter(Boolean);
  let projectName = parts[parts.length - 1] || 'General Chat';

  // If the path ends at user home '~' or root or common scratch folders, treat as General Chat
  if (
    projectName === '~' ||
    projectName === 'tmp' ||
    projectName === 'private' ||
    projectName === 'Users' ||
    cleaned === '~'
  ) {
    return {
      projectId: hashProjectKey('general-chat'),
      projectName: 'General Chat',
      projectAlias: 'Project-00',
    };
  }

  // Collapse worktree suffixes like `<repo>-worktrees/<branch>` or `.worktrees/<branch>` to parent repo name
  const worktreesIdx = parts.findIndex(
    (p) => p === 'worktrees' || p === '.worktrees' || p === '.git-worktrees'
  );
  if (worktreesIdx > 0) {
    projectName = parts[worktreesIdx - 1];
  }

  // Strip any accidental PII/secrets in projectName
  projectName = anonymizePiiAndPaths(redactSecrets(projectName)).trim() || 'General Chat';
  const normalizedKey = projectName.toLowerCase();

  return {
    projectId: hashProjectKey(normalizedKey),
    projectName,
    projectAlias: 'Project-00',
  };
}

function normalizeProjectPath(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  let s = raw.trim();
  if (!s) return '';
  if (s.startsWith('file://')) {
    try {
      s = decodeURIComponent(s.slice('file://'.length));
    } catch {
      s = s.slice('file://'.length);
    }
  }
  s = s.replace(/\\/g, '/');
  s = anonymizePiiAndPaths(s);
  s = s.replace(/\/+$/, '');
  return s;
}

function hashProjectKey(key: string): string {
  return crypto.createHash('sha256').update(key).digest('hex').slice(0, 16);
}

/**
 * Decode Claude Code encoded project directory name like `-Users-alice-projects-my-app`
 * into a best-effort fallback project name when `cwd` is absent.
 */
export function inferProjectNameFromClaudeDir(dirName: string): string {
  if (!dirName) return 'General Chat';
  const trimmed = dirName.replace(/^-+/, '');
  const segments = trimmed.split('-').filter(Boolean);
  // Drop leading Users/<username>
  if (segments[0]?.toLowerCase() === 'users' && segments.length >= 3) {
    const rest = segments.slice(2);
    if (rest.length === 0) return 'General Chat';
    return rest.slice(-2).join('-');
  }
  return path.basename(dirName) || 'General Chat';
}
