import type { WrappedReportData } from '@vibe-wrapped/shared';
import type { EnrichedMessage } from './time.js';
import { isSkillInvocationPhrase } from './human-filter.js';

type TermCategory = 'stack' | 'domain' | 'action';
type TermLang = 'zh' | 'en' | 'mixed';

interface ProtectedTermDef {
  canonical: string;
  patterns: string[];
  category: TermCategory;
  caseSensitive?: boolean;
  rejectAfter?: RegExp;
}

const PROTECTED_TECH_LEXICON: ProtectedTermDef[] = [
  // Multi-word & symbol terms first
  { canonical: 'Framer Motion', patterns: ['framer motion', 'framer-motion'], category: 'stack' },
  { canonical: 'Next.js', patterns: ['next.js', 'nextjs'], category: 'stack' },
  { canonical: 'Node.js', patterns: ['node.js', 'nodejs'], category: 'stack' },
  { canonical: 'CI/CD', patterns: ['ci/cd', 'cicd'], category: 'stack' },
  { canonical: 'C++', patterns: ['c++'], category: 'stack' },
  { canonical: 'C#', patterns: ['c#'], category: 'stack' },

  // Stack terms (longest-first overlap safety handled by sorting)
  { canonical: 'TypeScript', patterns: ['typescript'], category: 'stack' },
  { canonical: 'JavaScript', patterns: ['javascript'], category: 'stack' },
  { canonical: 'PostgreSQL', patterns: ['postgresql', 'postgres'], category: 'stack' },
  { canonical: 'Kubernetes', patterns: ['kubernetes'], category: 'stack' },
  { canonical: 'Playwright', patterns: ['playwright'], category: 'stack' },
  { canonical: 'WebSocket', patterns: ['websocket', 'websockets'], category: 'stack' },
  { canonical: 'Tailwind', patterns: ['tailwindcss', 'tailwind'], category: 'stack' },
  { canonical: 'Markdown', patterns: ['markdown'], category: 'domain' },
  { canonical: 'ECharts', patterns: ['echarts'], category: 'stack' },
  { canonical: 'GraphQL', patterns: ['graphql'], category: 'stack' },
  { canonical: 'Webpack', patterns: ['webpack'], category: 'stack' },
  { canonical: 'SQLite', patterns: ['sqlite'], category: 'stack' },
  { canonical: 'Python', patterns: ['python'], category: 'stack' },
  { canonical: 'Docker', patterns: ['docker'], category: 'stack' },
  { canonical: 'GitHub', patterns: ['github'], category: 'stack' },
  { canonical: 'Golang', patterns: ['golang'], category: 'stack' },
  { canonical: 'Prisma', patterns: ['prisma'], category: 'stack' },
  { canonical: 'OAuth2', patterns: ['oauth2', 'oauth'], category: 'domain' },
  { canonical: 'Claude', patterns: ['claude'], category: 'stack' },
  { canonical: 'Gemini', patterns: ['gemini'], category: 'stack' },
  { canonical: 'Motion', patterns: ['motion'], category: 'stack' },
  { canonical: 'Prompt', patterns: ['prompt', 'prompts'], category: 'domain' },
  { canonical: 'Schema', patterns: ['schema', 'schemas'], category: 'domain' },
  { canonical: 'React', patterns: ['react'], category: 'stack' },
  { canonical: 'MySQL', patterns: ['mysql'], category: 'stack' },
  { canonical: 'Redis', patterns: ['redis'], category: 'stack' },
  { canonical: 'Swift', patterns: ['swift'], category: 'stack' },
  { canonical: 'JSONL', patterns: ['jsonl'], category: 'stack' },
  { canonical: 'Agent', patterns: ['agent', 'agents'], category: 'domain' },
  { canonical: 'Skill', patterns: ['skill', 'skills'], category: 'domain' },
  { canonical: 'Regex', patterns: ['regex', 'regexp'], category: 'domain' },
  { canonical: 'Codex', patterns: ['codex'], category: 'stack' },
  { canonical: 'HTML', patterns: ['html'], category: 'stack' },
  { canonical: 'Vite', patterns: ['vite'], category: 'stack' },
  { canonical: 'pnpm', patterns: ['pnpm'], category: 'stack' },
  { canonical: 'Rust', patterns: ['rust'], category: 'stack' },
  { canonical: 'gRPC', patterns: ['grpc'], category: 'stack' },
  {
    canonical: 'REST',
    patterns: ['REST', 'RESTful'],
    category: 'stack',
    caseSensitive: true,
  },
  { canonical: 'CORS', patterns: ['cors'], category: 'domain' },
  { canonical: 'JSON', patterns: ['json'], category: 'stack' },
  { canonical: 'YAML', patterns: ['yaml'], category: 'stack' },
  { canonical: 'Diff', patterns: ['diff'], category: 'domain' },
  { canonical: 'Antd', patterns: ['antd'], category: 'stack' },
  { canonical: 'Orca', patterns: ['orca'], category: 'stack' },
  { canonical: 'Vue', patterns: ['vue'], category: 'stack' },
  { canonical: 'CSS', patterns: ['css'], category: 'stack' },
  { canonical: 'SVG', patterns: ['svg'], category: 'stack' },
  { canonical: 'k8s', patterns: ['k8s'], category: 'stack' },
  { canonical: 'Git', patterns: ['git'], category: 'stack' },
  { canonical: 'MCP', patterns: ['mcp'], category: 'stack' },
  { canonical: 'npm', patterns: ['npm'], category: 'stack' },
  { canonical: 'SQL', patterns: ['sql'], category: 'stack' },
  { canonical: 'JWT', patterns: ['jwt'], category: 'domain' },
  { canonical: 'SSR', patterns: ['ssr'], category: 'domain' },
  { canonical: 'CSR', patterns: ['csr'], category: 'domain' },
  { canonical: 'AST', patterns: ['ast'], category: 'domain' },
  { canonical: 'RAG', patterns: ['rag'], category: 'domain' },
  { canonical: 'LLM', patterns: ['llm', 'llms'], category: 'domain' },
  { canonical: 'Zod', patterns: ['zod'], category: 'stack' },
  { canonical: 'API', patterns: ['api', 'apis'], category: 'domain' },
  { canonical: 'SDK', patterns: ['sdk'], category: 'stack' },
  { canonical: 'CLI', patterns: ['cli'], category: 'stack' },
  { canonical: 'WAL', patterns: ['wal'], category: 'domain' },
  { canonical: 'OOM', patterns: ['oom'], category: 'domain' },
  {
    canonical: 'Go',
    patterns: ['Go'],
    category: 'stack',
    caseSensitive: true,
    rejectAfter: /^\s+(?:to|ahead|back|with|on|for|through|into|over|up|down|out|away|from|by|in|at|and|or|the|a|it|there|here)\b/i,
  },
  { canonical: 'UI', patterns: ['ui'], category: 'domain' },
  { canonical: 'UX', patterns: ['ux'], category: 'domain' },
  { canonical: 'PR', patterns: ['pr'], category: 'domain' },
];

const ZH_ACTION_TERMS = [
  '重构', '排查', '优化', '联调', '回滚', '部署', '导出', '脱敏', '解析',
  '压缩', '去重', '构建', '拆解', '设计', '迁移', '校验', '修复', '调试',
  '实现', '分析', '总结', '预览', '配置', '适配', '同步',
] as const;

const ZH_DOMAIN_TERMS = [
  '状态管理', '内存泄漏', '热力图', '数据库',
  '架构', '鉴权', '并发', '埋点', '死锁', '缓存', '权限', '接口', '组件',
  '样式', '动画', '卡片', '日志', '异步', '队列', '流式', '性能', '类型',
  '方案', '规范', '报错', '插件', '路由', '弹窗', '表格', '表单', '主题', '皮肤',
] as const;

const ZH_LEXICON_CATEGORY = new Map<string, TermCategory>();
for (const t of ZH_ACTION_TERMS) ZH_LEXICON_CATEGORY.set(t, 'action');
for (const t of ZH_DOMAIN_TERMS) ZH_LEXICON_CATEGORY.set(t, 'domain');

const ALL_ZH_LEXICON_SORTED = [...ZH_DOMAIN_TERMS, ...ZH_ACTION_TERMS].sort(
  (a, b) => b.length - a.length
);

const PROTECTED_LOOKUP = new Map<string, { canonical: string; category: TermCategory }>();
for (const def of PROTECTED_TECH_LEXICON) {
  PROTECTED_LOOKUP.set(def.canonical.toLowerCase(), {
    canonical: def.canonical,
    category: def.category,
  });
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

interface CompiledProtectedPattern {
  canonical: string;
  category: TermCategory;
  regex: RegExp;
  rejectAfter?: RegExp;
}

const COMPILED_TECH_PATTERNS: CompiledProtectedPattern[] = PROTECTED_TECH_LEXICON.flatMap((def) =>
  def.patterns.map((pat) => {
    const escaped = escapeRegExp(pat);
    const hasTrailingSpecial = /[+#]$/.test(pat);
    const lookbehind = '(?<![A-Za-z0-9_])';
    const lookahead = hasTrailingSpecial ? '(?![A-Za-z0-9_+#])' : '(?![A-Za-z0-9_])';
    const flags = def.caseSensitive ? 'g' : 'gi';
    return {
      canonical: def.canonical,
      category: def.category,
      regex: new RegExp(`${lookbehind}${escaped}${lookahead}`, flags),
      rejectAfter: def.rejectAfter,
      sortLen: pat.length,
    };
  })
)
  .sort((a, b) => b.sortLen - a.sortLen)
  .map(({ canonical, category, regex, rejectAfter }) => ({
    canonical,
    category,
    regex,
    rejectAfter,
  }));

const COMPILED_ZH_LEXICON_REGEX = new RegExp(
  ALL_ZH_LEXICON_SORTED.map(escapeRegExp).join('|'),
  'g'
);

// Layer 1: General Chinese stopwords
const ZH_GENERAL_STOPWORDS = new Set([
  '的', '了', '在', '是', '我', '有', '和', '就', '不', '人', '都', '一', '上', '也', '很', '到',
  '说', '要', '去', '你', '会', '着', '没有', '看', '好', '自己', '这', '那', '里', '为', '与',
  '对', '把', '被', '让', '给', '从', '中', '下', '前', '后', '再', '还', '已', '已经', '比较',
  '非常', '但是', '因为', '所以', '虽然', '而且', '同时', '另外', '其他', '所有', '每个', '一些',
  '这些', '那些', '这里', '那里', '什么', '怎样', '如何', '是否', '能否', '可能', '应该', '必须',
  '希望', '想要', '觉得', '感觉', '知道', '明白', '理解', '发现', '看到', '找到', '使用', '利用',
  '通过', '根据', '按照', '关于', '对于', '还是', '只是', '不是', '为了', '之后', '之前', '以后',
  '以前', '时候', '时间', '地方', '方面', '部分', '结果', '情况', '方式', '方法', '步骤', '过程',
  '直接', '重新', '继续', '开始', '结束', '完成', '确认', '确保', '注意', '例如', '比如', '包括',
  '主要', '具体', '相关', '当前', '默认', '自动', '手动', '本地', '全局', '全部', '完整', '简单',
  '复杂', '正常', '正确', '对应', '如下', '以下', '上面', '下面', '左边', '右边', '里面', '外面',
  '中间', '最后', '首先', '其次', '接着', '此外', '否则', '假如', '只要', '只有', '哪怕', '即使',
  '不过', '然而', '因此', '于是', '并且', '而是', '既然', '不管', '无论', '多少', '几个', '一点',
  '一次', '一直', '一起', '一样', '一般', '一定', '其实', '确实', '当然', '本来', '原本', '刚刚',
  '马上', '立刻', '很快', '稍微', '尽量', '最好', '不要', '不用', '不能', '不会', '好的', '收到',
  '谢谢', '辛苦', '麻烦', '请问', '咱们', '我们', '你们', '他们', '它们', '这个', '那个', '它们',
]);

// Layer 2: General English stopwords
const EN_GENERAL_STOPWORDS = new Set([
  'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'had', 'her', 'was', 'one', 'our',
  'out', 'has', 'his', 'how', 'its', 'may', 'new', 'now', 'old', 'see', 'two', 'way', 'who', 'did',
  'get', 'let', 'put', 'say', 'she', 'too', 'use', 'been', 'each', 'find', 'good', 'high', 'keep',
  'last', 'long', 'many', 'most', 'much', 'must', 'name', 'next', 'open', 'over', 'part', 'same',
  'seem', 'show', 'side', 'such', 'sure', 'take', 'tell', 'than', 'time', 'turn', 'very', 'well',
  'went', 'were', 'will', 'word', 'year', 'back', 'call', 'come', 'done', 'down', 'even', 'ever',
  'feel', 'give', 'goes', 'gone', 'know', 'line', 'list', 'made', 'mean', 'move', 'note', 'once',
  'onto', 'real', 'said', 'seen', 'self', 'send', 'sent', 'sets', 'soon', 'step', 'stop', 'text',
  'true', 'false', 'null', 'undefined', 'void', 'const', 'return', 'import', 'export', 'default',
  'function', 'class', 'string', 'number', 'boolean', 'object', 'array', 'value', 'error', 'index',
  'items', 'again', 'being', 'below', 'between', 'every', 'found', 'great', 'large', 'might',
  'never', 'other', 'place', 'point', 'right', 'shall', 'since', 'small', 'these', 'thing', 'think',
  'those', 'three', 'under', 'which', 'while', 'world', 'write', 'better', 'system', 'things',
  'update', 'thank', 'hello', 'sorry', 'actually', 'really', 'maybe', 'already', 'always', 'around',
  'because', 'cannot', 'doesnt', 'trying', 'current', 'currently', 'instead', 'without', 'through',
  'another', 'something', 'anything', 'everything', 'nothing', 'someone', 'anyone', 'everyone',
  'add', 'set', 'run', 'try', 'fix', 'use', 'end', 'top', 'yes', 'non', 'via', 'etc', 'per', 'off',
  'does', 'dont', 'didnt', 'cant', 'wont', 'isnt', 'arent', 'wasnt', 'werent', 'hasnt', 'havent',
  'data', 'info', 'page', 'user', 'users', 'view', 'type', 'path', 'name', 'files', 'lines',
  'await', 'async', 'eof', 'quot', 'src', 'dist', 'shell', 'stdout', 'stderr', 'stdin',
  'http', 'https', 'localhost', 'utf', 'utf8', 'redacted', 'redacted_secret', 'redacted_email',
  'redacted_ip', 'param', 'params', 'args', 'argv', 'console', 'log', 'logs', 'var', 'let',
  'typeof', 'instanceof', 'static', 'public', 'private', 'readonly', 'unknown', 'any', 'promise',
  'catch', 'throw', 'finally', 'switch', 'case', 'break', 'continue', 'else', 'elif', 'def',
  'lambda', 'none', 'nbsp', 'amp', 'taskspace', 'identify', 'command', 'output', 'input', 'status',
  'result', 'results', 'check', 'checks', 'report', 'source', 'target', 'current', 'session',
]);

// Layer 3: AI prompt filler words
const AI_PROMPT_FILLER_STOPWORDS = new Set([
  '帮我', '一下', '看看', '怎么', '为什么', '可以', '这个', '那个', '需要', '现在', '目前',
  '一个', '然后', '就是', '如果', '以及', '或者', '进行', '处理', '问题', '东西', '代码',
  '文件', '内容', '一下吧', '帮我看下', '看下', '帮忙', '改成', '修改', '加上', '去掉', '删除',
  'please', 'help', 'make', 'change', 'want', 'file', 'code', 'just', 'need', 'this', 'that',
  'with', 'from', 'have', 'should', 'would', 'could', 'check', 'look', 'also', 'like', 'some',
  'more', 'into', 'only', 'when', 'what', 'where', 'here', 'there', 'they', 'them', 'their',
  'your', 'about', 'after', 'before', 'still', 'using', 'used', 'work', 'working', 'first',
  'then', 'thanks',
]);

const CJK_REGEX = /[\u4e00-\u9fff]/;
const LATIN_REGEX = /[A-Za-z]/;

const zhSegmenter = new Intl.Segmenter('zh-CN', { granularity: 'word' });

function classifyLang(term: string): TermLang {
  const hasCjk = CJK_REGEX.test(term);
  const hasLatin = LATIN_REGEX.test(term);
  if (hasCjk && hasLatin) return 'mixed';
  if (hasCjk) return 'zh';
  return 'en';
}

function isStopword(token: string): boolean {
  const lower = token.toLowerCase();
  return (
    ZH_GENERAL_STOPWORDS.has(token) ||
    EN_GENERAL_STOPWORDS.has(lower) ||
    AI_PROMPT_FILLER_STOPWORDS.has(token) ||
    AI_PROMPT_FILLER_STOPWORDS.has(lower)
  );
}

function stripNoiseForVocab(prose: string): string {
  return prose
    .replace(/\[REDACTED_[A-Z_]+\]/g, ' ')
    .replace(/&(?:quot|amp|lt|gt|nbsp|#\d+);/gi, ' ')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/(?:~|\/Users|\/home|\/var|\/tmp|\/etc|\/opt|[A-Za-z]:\\)\S+/g, ' ')
    .replace(/\b[0-9a-f]{12,}\b/gi, ' ')
    .replace(/\b[a-z]\.[a-z_][a-z0-9_]*\b/gi, ' ')
    .replace(/`+/g, ' ');
}

interface ExtractedToken {
  term: string;
  category: TermCategory;
  isLexicon: boolean;
}

function extractTokensFromProse(rawProse: string): ExtractedToken[] {
  if (!rawProse || !rawProse.trim()) return [];
  const tokens: ExtractedToken[] = [];
  let working = stripNoiseForVocab(rawProse);

  // 1. Extract protected tech lexicon (multi-word & symbol-safe, longest first)
  for (const pat of COMPILED_TECH_PATTERNS) {
    pat.regex.lastIndex = 0;
    working = working.replace(pat.regex, (match, offset: number, full: string) => {
      if (pat.rejectAfter) {
        const after = full.slice(offset + match.length);
        if (pat.rejectAfter.test(after)) {
          return match;
        }
      }
      tokens.push({ term: pat.canonical, category: pat.category, isLexicon: true });
      return ' ';
    });
  }

  // 2. Extract Chinese engineering domain/action lexicon (longest first so compounds stay intact)
  COMPILED_ZH_LEXICON_REGEX.lastIndex = 0;
  working = working.replace(COMPILED_ZH_LEXICON_REGEX, (match) => {
    const category = ZH_LEXICON_CATEGORY.get(match) ?? 'domain';
    tokens.push({ term: match, category, isLexicon: true });
    return ' ';
  });

  // 3. Segment remaining text with Intl.Segmenter('zh-CN')
  for (const seg of zhSegmenter.segment(working)) {
    if (!seg.isWordLike) continue;
    const raw = seg.segment.trim();
    if (!raw || raw.length > 24) continue;
    if (/^\d+$/.test(raw)) continue;

    const hasCjk = CJK_REGEX.test(raw);
    const hasLatin = LATIN_REGEX.test(raw);
    if (!hasCjk && !hasLatin) continue;

    // Require >= 2 chars for CJK, >= 3 chars for generic Latin words (protected 2-char tech terms already extracted)
    if (hasCjk && !hasLatin && raw.length < 2) continue;
    if (!hasCjk && hasLatin && raw.length < 3) continue;

    if (isStopword(raw)) continue;

    const protectedHit = PROTECTED_LOOKUP.get(raw.toLowerCase());
    if (protectedHit) {
      tokens.push({
        term: protectedHit.canonical,
        category: protectedHit.category,
        isLexicon: true,
      });
      continue;
    }

    // Normalize purely ASCII words to lowercase unless all-caps acronym
    const display =
      !hasCjk && hasLatin
        ? /^[A-Z0-9]{2,6}$/.test(raw)
          ? raw
          : raw.toLowerCase()
        : raw;

    tokens.push({
      term: display,
      category: 'domain',
      isLexicon: false,
    });
  }

  return tokens;
}

export function extractSessionKeywords(messages: EnrichedMessage[], limit = 5): string[] {
  const counts = new Map<string, { count: number; isLexicon: boolean }>();
  for (const item of messages) {
    if (item.message.role !== 'user') continue;
    const extracted = extractTokensFromProse(item.message.userProse);
    for (const tok of extracted) {
      const prev = counts.get(tok.term);
      if (prev) {
        prev.count += 1;
        prev.isLexicon = prev.isLexicon || tok.isLexicon;
      } else {
        counts.set(tok.term, { count: 1, isLexicon: tok.isLexicon });
      }
    }
  }

  return Array.from(counts.entries())
    .sort((a, b) => {
      const scoreA = a[1].count * (a[1].isLexicon ? 1.6 : 1.0);
      const scoreB = b[1].count * (b[1].isLexicon ? 1.6 : 1.0);
      if (scoreB !== scoreA) return scoreB - scoreA;
      return b[1].count - a[1].count;
    })
    .slice(0, limit)
    .map(([term]) => term);
}

const CATCHPHRASE_NOISE = new Set([
  'ok', 'okay', 'yes', 'no', 'hi', 'hey', 'hello', 'thanks', 'thank you', 'thx', 'done', 'good',
  'great', 'nice', 'sure', 'fine', 'cool', 'lgtm', 'go', 'continue', 'proceed', 'confirm',
  'confirmed', 'approve', 'approved', 'commit', 'push', 'skip', 'retry', 'next',
  'search-mode', 'analyze-mode', 'plan-mode', 'agent-mode', 'identify',
  'redacted_secret', 'redacted_email', 'redacted_ip',
  '好', '好的', '行', '嗯', '哦', '啊', '对', '对的', '是的', '收到', '可以', '明白', '知道了',
  '没问题', '谢谢', '感谢', '辛苦了', '好的谢谢',
  '确认', '继续', '继续吧', '继续下一步', '下一步', '开始吧', '执行吧', '按方案执行',
  '全部推荐', '全部允许', '全部确认', '允许', '同意', '通过', '采纳',
  '继续蒸馏', '继续蒸馏下一个主题', '下一个主题', '继续下一个',
  '提交', '提交一下', '提交代码', '生成提交信息', '帮我commit', '帮我提交',
]);

const ROUTINE_CATCHPHRASE_REGEX =
  /^(?:继续蒸馏(?:下一个主题)?|全部推荐|全部允许|全部确认|按方案执行|继续下一步|帮我\s*commit|提交一下|提交代码|生成提交信息)$/i;

function normalizeCatchphraseCandidate(raw: string): string | null {
  let text = raw
    .replace(/^[\s>*#\-\d.、]+/, '')
    .replace(/[`"'“”‘’()（）[\]【】]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!text) return null;
  // Reject pure slash/dollar skill commands and skill invocation phrases
  if (text.startsWith('/') || text.startsWith('$') || isSkillInvocationPhrase(text)) {
    return null;
  }
  text = text.replace(/(?:^|\s)[/$][a-zA-Z][a-zA-Z0-9:_-]*/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return null;

  // Reject URLs, file paths, pure digits/symbols
  if (/https?:\/\//i.test(text)) return null;
  if (/[\\/][A-Za-z0-9._-]+/.test(text)) return null;
  if (/^[\d\s.,:;!?+\-*/=_#@$%^&~|]+$/.test(text)) return null;

  // Trim trailing light punctuation
  text = text.replace(/[，。！？；,.!?;:~～]+$/g, '').trim();

  const len = text.length;
  if (len < 2 || len > 14) return null;
  if (!CJK_REGEX.test(text) && !LATIN_REGEX.test(text)) return null;
  if (isSkillInvocationPhrase(text)) return null;
  if (CATCHPHRASE_NOISE.has(text.toLowerCase())) return null;
  if (ROUTINE_CATCHPHRASE_REGEX.test(text)) return null;

  return text;
}

function mineCatchphrases(userMessages: EnrichedMessage[]): Array<{ phrase: string; count: number }> {
  const counts = new Map<string, { displayCounts: Map<string, number>; total: number }>();

  const record = (candidate: string, seenInMsg: Set<string>) => {
    const key = candidate.toLowerCase();
    if (seenInMsg.has(key)) return;
    seenInMsg.add(key);

    let entry = counts.get(key);
    if (!entry) {
      entry = { displayCounts: new Map(), total: 0 };
      counts.set(key, entry);
    }
    entry.total += 1;
    entry.displayCounts.set(candidate, (entry.displayCounts.get(candidate) ?? 0) + 1);
  };

  for (const item of userMessages) {
    const prose = item.message.userProse.trim();
    if (!prose) continue;
    const seenInMsg = new Set<string>();

    // Candidate 1: Whole short prompt
    if (prose.length <= 24 && !prose.includes('\n')) {
      const whole = normalizeCatchphraseCandidate(prose);
      if (whole) {
        record(whole, seenInMsg);
      }
    }

    // Candidate 2: Common clause starters split by punctuation/newlines
    const clauses = prose.split(/[，。！？；\n\r!?;]+/);
    const maxClauses = Math.min(2, clauses.length);
    for (let i = 0; i < maxClauses; i++) {
      const clause = normalizeCatchphraseCandidate(clauses[i]);
      if (clause) {
        record(clause, seenInMsg);
      }
    }
  }

  const pickBestDisplay = (displayCounts: Map<string, number>): string => {
    let best = '';
    let bestCount = -1;
    for (const [disp, cnt] of displayCounts.entries()) {
      if (cnt > bestCount) {
        bestCount = cnt;
        best = disp;
      }
    }
    return best;
  };

  const all = Array.from(counts.values()).map((entry) => ({
    phrase: pickBestDisplay(entry.displayCounts),
    count: entry.total,
  }));

  const recurring = all.filter((item) => item.count >= 2);
  const pool = recurring.length > 0 ? recurring : all;

  pool.sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return b.phrase.length - a.phrase.length;
  });

  return pool.slice(0, 8);
}

const LANG_NORMALIZATION: Record<string, string> = {
  ts: 'TypeScript',
  tsx: 'TypeScript',
  typescript: 'TypeScript',
  js: 'JavaScript',
  jsx: 'JavaScript',
  mjs: 'JavaScript',
  cjs: 'JavaScript',
  javascript: 'JavaScript',
  py: 'Python',
  python: 'Python',
  python3: 'Python',
  go: 'Go',
  golang: 'Go',
  rs: 'Rust',
  rust: 'Rust',
  sh: 'Bash',
  bash: 'Bash',
  zsh: 'Bash',
  shell: 'Bash',
  shellscript: 'Bash',
  sql: 'SQL',
  sqlite: 'SQL',
  mysql: 'SQL',
  postgres: 'SQL',
  postgresql: 'SQL',
  md: 'Markdown',
  markdown: 'Markdown',
  mdx: 'Markdown',
  json: 'JSON',
  jsonc: 'JSON',
  jsonl: 'JSON',
  yml: 'YAML',
  yaml: 'YAML',
  css: 'CSS',
  scss: 'CSS',
  sass: 'CSS',
  less: 'CSS',
  html: 'HTML',
  htm: 'HTML',
  vue: 'Vue',
  svelte: 'Svelte',
  swift: 'Swift',
  kt: 'Kotlin',
  kotlin: 'Kotlin',
  java: 'Java',
  cpp: 'C++',
  'c++': 'C++',
  cc: 'C++',
  cxx: 'C++',
  hpp: 'C++',
  c: 'C',
  cs: 'C#',
  csharp: 'C#',
  'c#': 'C#',
  rb: 'Ruby',
  ruby: 'Ruby',
  php: 'PHP',
  dockerfile: 'Dockerfile',
  graphql: 'GraphQL',
  gql: 'GraphQL',
  toml: 'TOML',
};

const IGNORED_CODE_LANGS = new Set([
  '', 'text', 'txt', 'plaintext', 'plain', 'diff', 'patch', 'log', 'output', 'console', 'mermaid',
]);

const TECH_TERM_TO_LANG: Record<string, string> = {
  TypeScript: 'TypeScript',
  JavaScript: 'JavaScript',
  Python: 'Python',
  Go: 'Go',
  Golang: 'Go',
  Rust: 'Rust',
  Swift: 'Swift',
  SQL: 'SQL',
  SQLite: 'SQL',
  PostgreSQL: 'SQL',
  MySQL: 'SQL',
  CSS: 'CSS',
  HTML: 'HTML',
  Vue: 'Vue',
  'C++': 'C++',
  'C#': 'C#',
  Markdown: 'Markdown',
  GraphQL: 'GraphQL',
};

function computeTopLanguages(
  allMessages: EnrichedMessage[],
  userMessages: EnrichedMessage[],
  termCounts: Map<string, number>
): WrappedReportData['vocabulary']['topLanguages'] {
  const counts = new Map<string, number>();

  // First aggregate codeBlocks from user messages
  let codeBlockTotal = 0;
  for (const item of userMessages) {
    for (const block of item.message.codeBlocks) {
      const raw = block.lang.trim().toLowerCase();
      if (IGNORED_CODE_LANGS.has(raw)) continue;
      const normalized = LANG_NORMALIZATION[raw];
      if (!normalized) continue;
      counts.set(normalized, (counts.get(normalized) ?? 0) + 1);
      codeBlockTotal += 1;
    }
  }

  // Also include assistant codeBlocks if user codeBlocks are sparse
  if (codeBlockTotal < 10) {
    for (const item of allMessages) {
      if (item.message.role === 'user') continue;
      for (const block of item.message.codeBlocks) {
        const raw = block.lang.trim().toLowerCase();
        if (IGNORED_CODE_LANGS.has(raw)) continue;
        const normalized = LANG_NORMALIZATION[raw];
        if (!normalized) continue;
        counts.set(normalized, (counts.get(normalized) ?? 0) + 1);
        codeBlockTotal += 1;
      }
    }
  }

  // Supplement with language mentions in tech terms when codeBlocks are sparse
  if (codeBlockTotal < 15) {
    for (const [term, lang] of Object.entries(TECH_TERM_TO_LANG)) {
      const mentions = termCounts.get(term) ?? 0;
      if (mentions > 0) {
        counts.set(lang, (counts.get(lang) ?? 0) + mentions);
      }
    }
  }

  const sorted = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);

  const totalMentions = sorted.reduce((acc, [, c]) => acc + c, 0);
  if (totalMentions === 0) {
    return [];
  }

  return sorted.map(([lang, mentions]) => ({
    lang,
    mentions,
    sharePct: Number(((mentions / totalMentions) * 100).toFixed(1)),
  }));
}

const POLITE_REGEX =
  /(?:请|麻烦|谢谢|感谢|辛苦|劳烦|拜托|不好意思|您好|\bplease\b|\bthanks?\b|\bappreciate\b|\bkindly\b)/i;

export function analyzeVocabulary(
  allMessages: EnrichedMessage[],
  userMessages: EnrichedMessage[]
): WrappedReportData['vocabulary'] {
  const sessionIds = new Set<string>();
  const termStats = new Map<
    string,
    {
      count: number;
      cappedCount: number;
      sessionCounts: Map<string, number>;
      sessions: Set<string>;
      category: TermCategory;
      isLexicon: boolean;
    }
  >();

  let politeCount = 0;
  let totalChars = 0;
  let codePasteCount = 0;

  for (const item of userMessages) {
    const sid = item.logicalSessionId || item.message.sessionId || item.message.id;
    sessionIds.add(sid);

    const prose = item.message.userProse;
    totalChars += item.message.charCount;
    if (POLITE_REGEX.test(prose)) {
      politeCount += 1;
    }
    if (item.message.codeBlocks.length > 0) {
      codePasteCount += 1;
    }

    const tokens = extractTokensFromProse(prose);
    for (const tok of tokens) {
      let stat = termStats.get(tok.term);
      if (!stat) {
        stat = {
          count: 0,
          cappedCount: 0,
          sessionCounts: new Map<string, number>(),
          sessions: new Set<string>(),
          category: tok.category,
          isLexicon: tok.isLexicon,
        };
        termStats.set(tok.term, stat);
      }
      stat.count += 1;
      const prevInSession = stat.sessionCounts.get(sid) ?? 0;
      if (prevInSession < 3) {
        stat.sessionCounts.set(sid, prevInSession + 1);
        stat.cappedCount += 1;
      }
      stat.sessions.add(sid);
      if (tok.isLexicon && !stat.isLexicon) {
        stat.isLexicon = true;
        stat.category = tok.category;
      }
    }
  }

  const totalSessions = Math.max(1, sessionIds.size);
  const minDf = totalSessions >= 20 ? 3 : 1;
  const applyMaxDfGate = totalSessions >= 5;

  const scoredCandidates: Array<{
    term: string;
    count: number;
    sessionDf: number;
    rawScore: number;
    lang: TermLang;
    category: TermCategory;
  }> = [];

  for (const [term, stat] of termStats.entries()) {
    const df = stat.sessions.size;
    if (df < minDf) continue;
    if (applyMaxDfGate && df / totalSessions >= 0.9) continue;

    const idf = 0.5 + Math.log(1 + totalSessions / (df + 1));
    const lexiconBoost = stat.isLexicon ? 1.45 : 1.0;
    const rawScore = stat.cappedCount * idf * lexiconBoost;

    scoredCandidates.push({
      term,
      count: stat.cappedCount,
      sessionDf: df,
      rawScore,
      lang: classifyLang(term),
      category: stat.category,
    });
  }

  // Graceful fallback if strict df gate filtered everything on unusual small corpora
  if (scoredCandidates.length === 0 && termStats.size > 0) {
    for (const [term, stat] of termStats.entries()) {
      const df = stat.sessions.size;
      const idf = 0.5 + Math.log(1 + totalSessions / (df + 1));
      const lexiconBoost = stat.isLexicon ? 1.45 : 1.0;
      scoredCandidates.push({
        term,
        count: stat.cappedCount,
        sessionDf: df,
        rawScore: stat.cappedCount * idf * lexiconBoost,
        lang: classifyLang(term),
        category: stat.category,
      });
    }
  }

  scoredCandidates.sort((a, b) => {
    if (b.rawScore !== a.rawScore) return b.rawScore - a.rawScore;
    return b.count - a.count;
  });

  const top24 = scoredCandidates.slice(0, 24);
  const maxRaw = top24[0]?.rawScore ?? 0;

  const topTechTerms = top24.map((entry) => ({
    term: entry.term,
    count: entry.count,
    sessionDf: entry.sessionDf,
    score: maxRaw > 0 ? Number(((entry.rawScore / maxRaw) * 100).toFixed(1)) : 0,
    lang: entry.lang,
    category: entry.category,
  }));

  const termCountsMap = new Map<string, number>();
  for (const [term, stat] of termStats.entries()) {
    termCountsMap.set(term, stat.count);
  }

  const catchphrases = mineCatchphrases(userMessages);
  const topLanguages = computeTopLanguages(allMessages, userMessages, termCountsMap);

  const userCount = userMessages.length;
  const politenessScore =
    userCount > 0 ? Math.min(100, Math.round((politeCount / userCount) * 100)) : 0;
  const avgPromptChars = userCount > 0 ? Math.round(totalChars / userCount) : 0;
  const codePasteRatio =
    userCount > 0 ? Math.min(100, Number(((codePasteCount / userCount) * 100).toFixed(1))) : 0;

  return {
    topTechTerms,
    catchphrases,
    topLanguages,
    toneProfile: {
      politenessScore,
      avgPromptChars,
      codePasteRatio,
    },
  };
}
