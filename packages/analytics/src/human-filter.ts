import type { EnrichedMessage } from './time.js';

export type HumanSignal = 'debug_loop' | 'resolved' | 'architecture' | 'creative' | 'frustration';

export interface HumanTurnAssessment {
  isRoutineOrSkillOnly: boolean;
  detectedSkillName: string | null;
  cleanedHumanText: string;
  interestingScore: number;
  suggestedTag: string;
  signals: Array<HumanSignal>;
}

const KNOWN_SKILL_OR_MODE_TOKENS = new Set([
  'commit',
  'git-commit-zh',
  'compact',
  'clear',
  'review',
  'plan',
  'orchestration',
  'help',
  'model',
  'status',
  'skills',
  'init',
  'doctor',
  'cost',
  'mcp',
  'agents',
  'resume',
  'exit',
  'quit',
  'config',
  'memory',
  'search-mode',
  'analyze-mode',
  'plan-mode',
  'agent-mode',
  'debug-mode',
  'review-mode',
  'code-review',
  'code-review-expert',
  'think',
  'spark',
  'grill-me',
  'teamwork',
  'boost',
  'goal',
  'learn',
  'neat',
  'neat-freak',
  'swarm',
]);

const ROUTINE_EXACT_SET = new Set([
  '确认',
  '继续',
  '全部推荐',
  '允许',
  '好的',
  '可以',
  '行',
  '收到',
  '明白',
  '知道了',
  '没问题',
  '同意',
  '通过',
  '批准',
  '采纳',
  '按推荐来',
  '都行',
  '可以的',
  '好的继续',
  '继续吧',
  '继续执行',
  '继续下一步',
  '下一步',
  '开始',
  '开始吧',
  '按方案执行',
  '执行',
  '执行吧',
  '运行',
  '运行吧',
  '重试',
  '再试一次',
  '跳过',
  '取消',
  '停止',
  '算了',
  '不用了',
  '不需要',
  '暂不需要',
  '不需要了',
  '是的',
  '对',
  '对的',
  '没错',
  '嗯',
  '嗯嗯',
  '好',
  '好哒',
  '好滴',
  '谢谢',
  '感谢',
  '辛苦了',
  '好的谢谢',
  '继续蒸馏',
  '继续蒸馏下一个主题',
  '下一个',
  '下一个主题',
  '继续下一个',
  '全部',
  '全部允许',
  '全部确认',
  '都同意',
  '直接改',
  '直接改吧',
  '改吧',
  '可以改',
  '就按这个来',
  '按这个来',
  '没意见',
  '提交',
  '提交一下',
  '提交代码',
  '提交变更',
  '提交改动',
  '帮我提交',
  '帮我提交一下',
  '帮我提交代码',
  '帮我commit',
  '生成提交信息',
  '生成commit',
  '写commit',
  '写个commit',
  '提交并推送',
  '推送一下',
  '帮我push',
  '压缩上下文',
  '清理上下文',
  '查看状态',
  '看下状态',
  'ok',
  'okay',
  'yes',
  'yep',
  'yeah',
  'yup',
  'no',
  'nope',
  'continue',
  'proceed',
  'go',
  'goahead',
  'lgtm',
  'looksgood',
  'soundsgood',
  'approved',
  'approve',
  'confirm',
  'confirmed',
  'done',
  'next',
  'skip',
  'retry',
  'cancel',
  'stop',
  'thanks',
  'thankyou',
  'thx',
  'ty',
  'nice',
  'cool',
  'great',
  'sure',
  'fine',
  'commit',
  'gitcommit',
  'push',
  'gitpush',
  'gitstatus',
  'gitdiff',
  'pleaseproceed',
  'pleasecontinue',
  'doit',
  'shipit',
  'mergeit',
  'allgood',
  'yesplease',
  'goforit',
  '1',
  '2',
  '3',
  '4',
  '5',
  'a',
  'b',
  'c',
  'd',
]);

const ROUTINE_PATTERNS: RegExp[] = [
  /^(?:选|选择|方案|选项|第)?\s*[1-9a-dA-D](?:\s*[,，、/和与&]\s*[1-9a-dA-D])*(?:\s*(?:个|项|号))?$/i,
  /^option\s+[1-9a-d](?:\s*(?:and|,|\/)\s*[1-9a-d])*$/i,
  /^(?:帮我|请帮我|麻烦|请)?\s*(?:把?(?:当前|这些|上述|刚才的?)?(?:改动|变更|代码|修改))?\s*(?:提交|commit|push|推送|合并|merge|压缩|清理|继续|执行|确认|review|审查)(?:一下|吧|掉|了|即可|就行)?$/i,
  /^(?:请|麻烦)?\s*(?:继续|开始)(?:执行|处理|推进|蒸馏|生成|完成)?(?:下一步|下一个(?:主题|步骤|任务|阶段)?)?(?:吧|即可|就行|谢谢|感谢)?$/,
  /^(?:就)?(?:按|照)(?:这个|上述|上面|推荐|你的|方案[1-9a-dA-D]?)?(?:方案|计划|建议|思路)?(?:执行|来做|改|办|处理|继续|来)(?:吧|就行|即可)?$/i,
  /^(?:全部|都)(?:推荐|同意|确认|允许|通过|采纳|可以|没问题|选)(?:吧)?$/,
  /^(?:ok|okay|yes|sure|good|fine|lgtm|好的?|可以|行|收到|确认)[,，.。!！\s]*(?:继续|开始|执行|提交|改吧|proceed|continue|go ahead|do it|thanks?)?$/i,
  /^(?:use|run|invoke|call|使用|调用|运行|执行)\s+(?:this|that|the)?\s*(?:skill|技能)?$/i,
];

// Leading or standalone slash/dollar skill tokens.
// Avoid matching Unix paths (/Users/foo, /src/app.ts) or all-caps env vars ($HOME, $PATH).
const SKILL_TOKEN_REGEX =
  /(?:^|(?<=[\s([{"'「【<\u4e00-\u9fff]))([/$][a-zA-Z][a-zA-Z0-9:_-]{1,40})(?![A-Za-z0-9_./\\-])/g;

const SKILL_WRAPPER_ZH_REGEX =
  /(?:请|帮我|麻烦)?(?:使用|调用|运行|执行|启用|应用|用)\s*[`"'「【]?([/$]?[a-zA-Z][a-zA-Z0-9:_-]{1,40})[`"'」】]?\s*(?:skill|技能)/gi;

const SKILL_WRAPPER_EN_REGEX =
  /(?:please\s+)?(?:use|run|invoke|call|apply)\s+(?:the\s+)?[`"']?([/$]?[a-zA-Z][a-zA-Z0-9:_-]{1,40})[`"']?\s+skill\b/gi;

const SKILL_PREFIX_VERB_REGEX =
  /(?:^|(?<=[\s,，。;；]))(?:(?:please\s+)?(?:use|using|run|invoke|call)\s+|(?:帮我|请|麻烦)?(?:使用|调用|运行|执行|用)\s*)(?=[/$][a-zA-Z][a-zA-Z0-9:_-]{1,40}(?![A-Za-z0-9_./\\-]))/gi;

const ALL_CAPS_ENV_VAR_REGEX = /^\$[A-Z][A-Z0-9_]{1,}$/;
const NON_SKILL_DOLLAR_IDENTIFIERS = new Set([
  '$state',
  '$props',
  '$derived',
  '$effect',
  '$inspect',
  '$host',
  '$bindable',
  '$emit',
  '$refs',
  '$nextTick',
  '$router',
  '$route',
  '$store',
  '$slots',
  '$attrs',
  '$el',
  '$data',
  '$set',
  '$get',
  '$match',
  '$group',
  '$project',
  '$lookup',
]);

const FRUSTRATION_REGEX =
  /还是报错|为什么还是|怎么又|崩了|卡死|锁死|奇怪|不对|无效|踩坑|救命|折腾|太慢|\bstill failing\b|\bbroken\b|\bweird\b|\bwtf\b/i;

const DEBUG_LOOP_REGEX =
  /排查|报错|异常|崩溃|失败|死锁|泄漏|调试|\bdebug(?:ging)?\b|\bbug\b|\btrace\b|\bstack\b|\bfix(?:ed|ing)?\b/i;

const RESOLVED_REGEX =
  /搞定|通了|通过|稳了|完美|修复了|生效|可以了|解决了|\bfixed\b|\bworks\b|\bnice\b/i;

const ARCHITECTURE_REGEX =
  /架构|重构|契约|\bschema\b|解耦|拆分|设计|抽象|管线|模块|状态机|并发|性能/i;

const CREATIVE_REGEX =
  /想要|创意|灵感|动画|海报|卡片|好玩|有意思|风格|体验|视觉|交互|网易云|\bspotify\b|酷炫|仪式感|设计一个/i;

const AESTHETIC_REGEX =
  /扁平|优雅|极简|视觉|风格|排版|配色|质感|高级|顺眼|太丑|好丑|太乱|太挤|太花|留白|动效|动画|字体|审美|精致|呼吸感|层次感|克制/;

const PRODUCT_SPARK_REGEX =
  /我想要|设计一个|做一个|做个|创意|灵感|好玩|有意思|网易云|\bspotify\b|仪式感|年度报告|玩法|体验|故事感|叙事|卡片|海报/i;

const QUESTION_REGEX =
  /[？?]|为什么|怎么会|难道|是不是|能不能|有没有可能|到底|究竟/;

const EXPRESSIVE_CUES: RegExp[] = [
  /我想要/,
  /我觉得/,
  /为什么/,
  /奇怪/,
  /扁平/,
  /优雅/,
  /极简/,
  /先别/,
  /思路/,
  /创意/,
  /能不能/,
  /其实/,
  /太[\u4e00-\u9fff]{1,2}/,
  /感觉/,
  /希望/,
  /不如/,
  /不要/,
  /简直/,
  /居然|竟然/,
  /顺眼|高级|质感|灵魂|仪式感/,
  /本质|核心/,
];

const CJK_REGEX = /[\u4e00-\u9fff]/;
const FILE_PATH_REGEX =
  /(?:~\/|\/(?:Users|home|var|tmp|etc|opt|usr|Applications)\/|[A-Za-z]:\\|(?:^|[\s(`"'])(?:\.\.?\/)?(?:src|packages|apps|lib|dist|components|pages|server|client|api|scripts)\/[A-Za-z0-9._/-]+)/;
const URL_REGEX = /https?:\/\/\S+/i;
const CODE_SNIPPET_REGEX =
  /```|=>|\b(?:const|let|var|function|import|export|return|interface|type|SELECT|INSERT|UPDATE|DELETE)\s+[A-Za-z0-9_{[*]|<\/[a-zA-Z]+>|console\.(?:log|error|warn)\(/;

function normalizeSkillName(raw: string): string {
  const bare = raw.replace(/^[/$]+/, '').trim().toLowerCase();
  return `/${bare}`;
}

function isLikelySkillToken(token: string, rawInput: string, offset: number): boolean {
  if (token.startsWith('$')) {
    if (ALL_CAPS_ENV_VAR_REGEX.test(token)) return false;
    if (NON_SKILL_DOLLAR_IDENTIFIERS.has(token)) return false;
    return true;
  }

  // Starts with '/'
  const bare = token.slice(1).toLowerCase();
  if (KNOWN_SKILL_OR_MODE_TOKENS.has(bare)) return true;

  // Leading slash token at start of prompt (ignoring whitespace/brackets) is almost always a command/skill
  const before = rawInput.slice(0, offset).trim();
  if (before.replace(/[\s([{"'「【<]+/g, '').length === 0) return true;

  // Slash token with colon or hyphen (e.g. /git-commit-zh, /cc:plan) is strongly a command
  if (/[:_-]/.test(bare)) return true;

  // Otherwise avoid false positives on casual English "foo /bar" unless preceded by explicit verb
  if (/(?:use|run|invoke|call|使用|调用|运行|执行)\s*$/i.test(before)) return true;

  return false;
}

function countMeaningfulChars(text: string): number {
  const stripped = text.replace(/[\s\p{P}\p{S}]+/gu, '');
  return stripped.length;
}

function isRoutineText(cleaned: string): boolean {
  const trimmed = cleaned.trim();
  if (!trimmed) return true;

  const compact = trimmed
    .replace(/[\s,，。！？!?；;：:、~～.…\-—_()（）[\]【】"'`“”‘’]+/g, '')
    .toLowerCase();

  if (!compact) return true;
  if (ROUTINE_EXACT_SET.has(compact)) return true;

  // Routine git-commit / PR boilerplate prompts (e.g., IDE auto-commit / branch cleanup skill invocations)
  if (
    /\b(?:generate|write)\s+(?:a\s+)?(?:concise\s+)?(?:conventional\s+)?(?:git\s+)?commit\s+message\b/i.test(
      trimmed
    ) ||
    /^(?:使用\s*)?做当前分支(?:删除前)?收尾/.test(trimmed)
  ) {
    return true;
  }

  if (trimmed.length <= 36) {
    const light = trimmed.replace(/[，。！？!?；;,.~～\s]+$/g, '').trim();
    for (const pat of ROUTINE_PATTERNS) {
      if (pat.test(light)) return true;
    }
  }

  return false;
}

function isMachinePaste(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;

  // Explicit machine output prefixes
  if (
    trimmed.startsWith('{') ||
    /^(?:Error|TypeError|SyntaxError|ReferenceError|RangeError|EvalError|URIError|RuntimeError|ValueError):/.test(
      trimmed
    ) ||
    trimmed.startsWith('Traceback') ||
    /^at\s+\S+/.test(trimmed) ||
    trimmed.startsWith('diff --git') ||
    trimmed.startsWith('Command exited') ||
    trimmed.startsWith('──── From:') ||
    /^--- [a-zA-Z0-9_./-]/.test(trimmed) ||
    /^\+\+\+ [a-zA-Z0-9_./-]/.test(trimmed) ||
    /^@@ -\d+,\d+ \+\d+,\d+ @@/.test(trimmed) ||
    /^<system[-_]/i.test(trimmed) ||
    /^<tool[-_]/i.test(trimmed)
  ) {
    return true;
  }

  // Starts with '[' — treat as machine paste unless it's a short Chinese category tag like "[需求] 我想要..."
  if (trimmed.startsWith('[') && !/^\[[\u4e00-\u9fff]{1,6}\]\s*[\u4e00-\u9fff]/.test(trimmed)) {
    return true;
  }

  // High symbol/path/digit density (> 60% non-conversational chars)
  const nonWs = trimmed.replace(/\s+/g, '');
  if (nonWs.length > 0) {
    // Strip URLs and file paths first to see how much conversational prose actually exists
    const withoutPathsAndUrls = trimmed
      .replace(/https?:\/\/\S+/gi, ' ')
      .replace(
        /(?:~\/|\/(?:Users|home|var|tmp|etc|opt|usr|Applications)\/|[A-Za-z]:\\|(?:^|\s)(?:\.\.?\/)?(?:[A-Za-z0-9._-]+\/){1,}[A-Za-z0-9._-]+)/g,
        ' '
      )
      .replace(/\[REDACTED_[A-Z_]+\]/g, ' ');

    if (countMeaningfulChars(withoutPathsAndUrls) < 10) {
      return true;
    }

    const proseChars = (withoutPathsAndUrls.match(/[\u4e00-\u9fffA-Za-z]/g) ?? []).length;
    const nonConversationalRatio = 1 - proseChars / nonWs.length;
    if (nonConversationalRatio > 0.6) {
      return true;
    }
  }

  // Multi-line structured/machine paste detection (markdown tables, JSON/YAML, stack traces, logs, path lists)
  const lines = trimmed
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length >= 2) {
    let machineLines = 0;
    for (const line of lines) {
      const isTableRow = /^\|.*\|$/.test(line) || /^\|?[\s:-]+\|[\s|:-]+$/.test(line);
      const isStackLine =
        /^at\s+\S+/.test(line) || /^File\s+".*",\s+line\s+\d+/.test(line) || /^\s*\^+\s*$/.test(line);
      const isJsonYamlLine =
        /^(?:["']?[A-Za-z0-9_.-]+["']?\s*:\s*\S+|[{}[\],]+)$/.test(line) &&
        !CJK_REGEX.test(line.slice(0, line.indexOf(':') > 0 ? line.indexOf(':') : 0));
      const isDiffOrLogLine =
        /^(?:diff --git|index [0-9a-f]+|\+{3}\s|-{3}\s|@@\s|\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}|\[(?:INFO|WARN|ERROR|DEBUG|TRACE)\])/i.test(
          line
        );
      const isPathOnlyLine =
        /^(?:[-*]\s+)?(?:~\/|\/|[A-Za-z]:\\|\.\.?\/)?[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)+(?::\d+(?::\d+)?)?$/.test(
          line
        );

      if (isTableRow || isStackLine || isJsonYamlLine || isDiffOrLogLine || isPathOnlyLine) {
        machineLines += 1;
      }
    }

    if (machineLines / lines.length >= 0.6) {
      return true;
    }
  }

  return false;
}

function detectSignals(text: string): HumanSignal[] {
  const signals: HumanSignal[] = [];
  if (FRUSTRATION_REGEX.test(text)) signals.push('frustration');
  if (DEBUG_LOOP_REGEX.test(text)) signals.push('debug_loop');
  if (RESOLVED_REGEX.test(text)) signals.push('resolved');
  if (ARCHITECTURE_REGEX.test(text)) signals.push('architecture');
  if (CREATIVE_REGEX.test(text)) signals.push('creative');
  return signals;
}

function pickSuggestedTag(text: string, signals: HumanSignal[]): string {
  const hasFrustration = signals.includes('frustration');
  const hasArch = signals.includes('architecture');
  const hasCreative = signals.includes('creative');

  if (AESTHETIC_REGEX.test(text)) {
    return '审美挑剔';
  }
  if (hasFrustration) {
    return '排障吐槽';
  }
  if (hasArch) {
    return '架构拍板';
  }
  if (hasCreative || PRODUCT_SPARK_REGEX.test(text)) {
    return '产品灵光';
  }
  if (QUESTION_REGEX.test(text)) {
    return '灵魂发问';
  }
  return '工程洞察';
}

function computeInterestingScore(text: string, signals: HumanSignal[]): number {
  const singleLine = text.replace(/\s+/g, ' ').trim();
  const len = singleLine.length;

  let score = 0;
  if (len >= 22 && len <= 160) {
    score = 44;
  } else if (len >= 14 && len < 22) {
    score = 30;
  } else if (len > 160 && len <= 260) {
    score = 32;
  } else if (len > 260 && len <= 350) {
    score = 20;
  } else if (len > 350) {
    score = 10;
  } else {
    score = 15;
  }

  // Expressive human voice boosts
  let cueBoost = 0;
  for (const cue of EXPRESSIVE_CUES) {
    if (cue.test(singleLine)) {
      cueBoost += 7;
      if (cueBoost >= 28) break;
    }
  }
  score += cueBoost;

  const hasQuestion = /[？?]/.test(singleLine);
  const hasExclamation = /[！!]/.test(singleLine);
  if (hasQuestion) score += 7;
  if (hasExclamation) score += 6;

  if (signals.includes('creative')) score += 10;
  if (signals.includes('architecture')) score += 8;
  if (signals.includes('frustration')) score += 9;
  if (signals.includes('resolved')) score += 5;
  if (signals.includes('debug_loop')) score += 4;

  const lineCount = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean).length;
  if (lineCount <= 2 && CJK_REGEX.test(singleLine)) {
    score += 6;
  }

  // Penalties for non-conversational / noisy strings
  if (lineCount >= 4) score -= 14;
  if (CODE_SNIPPET_REGEX.test(text)) score -= 22;
  const backtickCount = (text.match(/`/g) ?? []).length;
  if (backtickCount >= 4) score -= 12;
  if (FILE_PATH_REGEX.test(text)) score -= 18;
  if (URL_REGEX.test(text)) score -= 18;
  if (text.includes('[REDACTED_')) score -= 35;
  if ((text.match(/\|/g) ?? []).length >= 2) score -= 20;

  const nonWs = singleLine.replace(/\s+/g, '');
  if (nonWs.length > 0) {
    const symbolCount = (nonWs.match(/[^\u4e00-\u9fffA-Za-z，。！？；：、,.!?;:~～"'“”‘’]/g) ?? [])
      .length;
    if (symbolCount / nonWs.length > 0.22) {
      score -= 16;
    }
  }

  return Math.max(0, Math.min(100, Math.round(score)));
}

export function isSkillInvocationPhrase(phrase: string): boolean {
  const trimmed = phrase.trim();
  if (!trimmed) return false;

  // Starts directly with /cmd or $skill (excluding Unix multi-segment paths and ALL_CAPS env vars)
  if (/^[/$][a-zA-Z][a-zA-Z0-9:_-]{1,40}(?:\s|$)/.test(trimmed)) {
    const firstToken = trimmed.split(/\s+/)[0];
    if (firstToken.startsWith('$') && ALL_CAPS_ENV_VAR_REGEX.test(firstToken)) {
      return false;
    }
    if (firstToken.startsWith('$') && NON_SKILL_DOLLAR_IDENTIFIERS.has(firstToken)) {
      return false;
    }
    if (!firstToken.includes('/', 1)) {
      return true;
    }
  }

  const lower = trimmed.toLowerCase();
  if (KNOWN_SKILL_OR_MODE_TOKENS.has(lower)) {
    return true;
  }

  if (/^[a-z][a-z0-9]+-(?:mode|skill|agent|workflow|review|commit|zh)$/i.test(trimmed)) {
    return true;
  }

  if (
    /^(?:use|using|run|invoke|call|使用|调用|运行|执行)\s+(?:the\s+)?[/$]?[a-zA-Z][a-zA-Z0-9:_-]{1,40}(?:\s+(?:skill|技能))?$/i.test(
      trimmed
    )
  ) {
    return true;
  }

  return false;
}

export function assessHumanTurn(rawProse: string): HumanTurnAssessment {
  const source = (rawProse ?? '').replace(/\r\n/g, '\n').trim();
  if (!source) {
    return {
      isRoutineOrSkillOnly: true,
      detectedSkillName: null,
      cleanedHumanText: '',
      interestingScore: 0,
      suggestedTag: '工程洞察',
      signals: [],
    };
  }

  let detectedSkillName: string | null = null;
  let working = source;

  // 1. Detect & strip explicit natural-language skill wrappers ("使用 xxx skill", "use xxx skill")
  SKILL_WRAPPER_ZH_REGEX.lastIndex = 0;
  working = working.replace(SKILL_WRAPPER_ZH_REGEX, (_match, name: string) => {
    if (!detectedSkillName) {
      detectedSkillName = normalizeSkillName(name);
    }
    return ' ';
  });

  SKILL_WRAPPER_EN_REGEX.lastIndex = 0;
  working = working.replace(SKILL_WRAPPER_EN_REGEX, (_match, name: string) => {
    if (!detectedSkillName) {
      detectedSkillName = normalizeSkillName(name);
    }
    return ' ';
  });

  // 2. Strip leading verb before /$skill ("Use $git-commit-zh" -> "$git-commit-zh")
  SKILL_PREFIX_VERB_REGEX.lastIndex = 0;
  working = working.replace(SKILL_PREFIX_VERB_REGEX, '');

  // 3. Detect & strip /skill-name and $skill-name tokens
  SKILL_TOKEN_REGEX.lastIndex = 0;
  working = working.replace(SKILL_TOKEN_REGEX, (match, token: string, offset: number) => {
    if (!isLikelySkillToken(token, working, offset)) {
      return match;
    }
    if (!detectedSkillName) {
      detectedSkillName = normalizeSkillName(token);
    }
    return ' ';
  });

  // 4. Clean leftover empty wrappers, arrows, and excess whitespace
  const cleanedHumanText = working
    .replace(/\(\s*\)|\[\s*\]|（\s*）|【\s*】|<\s*>|``+/g, ' ')
    .replace(/^[\s:：\-—>=>→,，;；]+/gm, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const meaningfulCharCount = countMeaningfulChars(cleanedHumanText);
  const minRequiredChars = detectedSkillName ? 12 : 10;

  const isRoutineOrSkillOnly =
    meaningfulCharCount < minRequiredChars ||
    isRoutineText(cleanedHumanText) ||
    isMachinePaste(cleanedHumanText);

  if (isRoutineOrSkillOnly) {
    return {
      isRoutineOrSkillOnly: true,
      detectedSkillName,
      cleanedHumanText,
      interestingScore: 0,
      suggestedTag: '工程洞察',
      signals: [],
    };
  }

  const signals = detectSignals(cleanedHumanText);
  const interestingScore = computeInterestingScore(cleanedHumanText, signals);
  const suggestedTag = pickSuggestedTag(cleanedHumanText, signals);

  return {
    isRoutineOrSkillOnly: false,
    detectedSkillName,
    cleanedHumanText,
    interestingScore,
    suggestedTag,
    signals,
  };
}

export function extractCleanedHumanText(msg: EnrichedMessage): string {
  return assessHumanTurn(msg.message.userProse).cleanedHumanText;
}
