#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeMessagesAsync } from '@vibe-wrapped/analytics';
import { getDefaultDbPath, openWrappedDb, scanLocalAgents } from '@vibe-wrapped/collectors';
import {
  AGENT_LABELS,
  AgentSourceSchema,
  CardThemeSchema,
  WrappedReportDataSchema,
  createDemoWrappedReport,
  renderSummaryPosterSvg,
  type AgentSource,
  type CardTheme,
  type LlmOptions,
  type LlmProviderKind,
  type ScanResult,
  type WrappedReportData,
} from '@vibe-wrapped/shared';

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(THIS_DIR, '../../..');
const DEFAULT_WEB_DATA_PATH = path.resolve(REPO_ROOT, 'packages/web/public/wrapped-data.json');
const DEFAULT_STANDALONE_INDEX_PATH = path.resolve(
  REPO_ROOT,
  'packages/web/dist-standalone/index.html'
);

const ALL_AGENTS: readonly AgentSource[] = [
  'codex',
  'claude-code',
  'antigravity',
  'pi',
  'vscode-chat',
  'grok',
  'hermes',
  'dsh',
  'devin',
];

const VALID_LLM_PROVIDERS: readonly LlmProviderKind[] = [
  'auto',
  'openai',
  'anthropic',
  'gemini',
  'ollama',
  'claude-cli',
  'codex-cli',
  'none',
];

const VALID_SVG_ASPECTS = ['9:16', '16:9', 'long'] as const;
type SvgAspect = (typeof VALID_SVG_ASPECTS)[number];

interface ParsedArgs {
  command: string;
  year: number;
  yearExplicit: boolean;
  agents?: AgentSource[];
  dbPath?: string;
  timezone: string;
  cutoffHour: number;
  inPath?: string;
  outPath?: string;
  theme: CardTheme;
  aspect: SvgAspect;
  privacy: boolean;
  demo: boolean;
  llm?: boolean;
  llmProvider?: LlmProviderKind;
  llmModel?: string;
  llmBaseUrl?: string;
  dryRun: boolean;
  embedOllama: boolean;
  help: boolean;
}

function printUsage(): void {
  console.log(`Vibe Wrapped CLI — 本地 AI 编程年度报告生成器

用法:
  vibe-wrapped <command> [options]

命令:
  scan        扫描本机 AI 编程助手会话并写入本地 SQLite 数据库
  analyze     基于本地数据库生成年度报告 JSON
  run         一键执行扫描 + 分析并写入 Web 展示数据（支持 --demo 演示模式）
  export-svg  基于报告 JSON 生成纯矢量年度总结海报 SVG（支持 9:16 / 16:9 / long 长图与 3 套主题）
  bundle      构建并内联年度报告数据为单文件离线可分享 HTML

通用选项:
  --year <YYYY>         目标年份（默认: ${new Date().getFullYear()}）
  --agents <list>       逗号分隔的本机 Agent 列表，支持全部 9 个本机数据源：
                        ${ALL_AGENTS.join(',')}
  --tz <IANA>           本地时区（默认: Asia/Shanghai）
  --cutoff <0-8>        深夜逻辑日切点小时（默认: 5）
  --db <path>           自定义 SQLite 数据库路径
  --in <path>           指定输入报告 JSON 路径（export-svg / bundle）
  --out <path>          自定义输出文件路径（JSON / SVG / HTML）
  --privacy             默认开启隐私脱敏展示标记（隐藏真实项目名）
  --demo                使用内置演示数据生成报告（仅 run 命令）

SVG 海报选项 (export-svg):
  --theme <name>        海报主题：midnight | editorial | terminal（默认: midnight）
  --aspect <ratio>      画幅比例：9:16 (1080×1920 竖版海报) | 16:9 (1600×900 宽屏横幅) | long (1080px 宽长 Landing 图，突出人格/高频词/口头禅，默认: 9:16)

LLM 叙事与聚类选项 (analyze / run):
  --llm                 开启自动 LLM 探测（环境变量 Key -> 本机已安装 claude/codex CLI -> 本机 Ollama -> 纯本地回退，无需安装 Ollama）
  --no-llm              强制使用纯本地智能归纳（默认模式，100% 离线零外发）
  --llm-provider <name> 指定 LLM 提供方：auto | openai | anthropic | gemini | claude-cli | codex-cli | ollama | none
  --llm-model <model>   指定模型名称（如 gpt-4o-mini / claude-haiku-4-5-20251001 / gemini-2.5-flash）
  --llm-base-url <url>  自定义 OpenAI/Anthropic/Gemini/Ollama 接口地址
  --dry-run             导出脱敏后的 3 轮 LLM 审计包至 ~/.vibe-wrapped/llm-dry-run-<year>.json（不发送外部请求）
  --embed-ollama        [高级可选] Stage 1 主题聚类改用本机 Ollama bge-m3 向量模型（默认纯本地 TF-IDF，无需 Ollama）
  -h, --help            显示帮助信息

示例:
  pnpm wrapped:demo
  pnpm wrapped -- run --year 2026 --tz Asia/Shanghai
  pnpm wrapped -- run --year 2026 --llm
  pnpm wrapped -- scan --agents ${ALL_AGENTS.join(',')}
  pnpm wrapped -- analyze --year 2026 --dry-run
  pnpm wrapped -- export-svg --year 2026 --aspect long --theme midnight
  pnpm wrapped -- export-svg --year 2026 --theme editorial --aspect 16:9 --privacy
  pnpm wrapped -- bundle --year 2026 --privacy`);
}

function expandHome(inputPath: string): string {
  if (inputPath === '~') return os.homedir();
  if (inputPath.startsWith('~/')) {
    return path.join(os.homedir(), inputPath.slice(2));
  }
  return path.resolve(inputPath);
}

function parseIntStrict(raw: string, flagName: string, min: number, max: number): number {
  const num = Number(raw);
  if (!Number.isInteger(num) || num < min || num > max) {
    throw new Error(`参数 ${flagName} 无效："${raw}"（需为 ${min} 到 ${max} 之间的整数）`);
  }
  return num;
}

function parseAgentsList(raw: string): AgentSource[] {
  const parts = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 0) {
    throw new Error('参数 --agents 不能为空');
  }
  if (parts.length === 1 && parts[0].toLowerCase() === 'all') {
    return [...ALL_AGENTS];
  }
  const result: AgentSource[] = [];
  for (const part of parts) {
    const parsed = AgentSourceSchema.safeParse(part);
    if (!parsed.success) {
      throw new Error(
        `未知的 Agent 名称："${part}"。可选值：${ALL_AGENTS.join(', ')}`
      );
    }
    if (!result.includes(parsed.data)) {
      result.push(parsed.data);
    }
  }
  return result;
}

function parseLlmProvider(raw: string): LlmProviderKind {
  const normalized = raw.trim().toLowerCase() as LlmProviderKind;
  if (!VALID_LLM_PROVIDERS.includes(normalized)) {
    throw new Error(
      `未知的 --llm-provider："${raw}"。可选值：${VALID_LLM_PROVIDERS.join(', ')}`
    );
  }
  return normalized;
}

function parseTheme(raw: string): CardTheme {
  const normalized = raw.trim().toLowerCase();
  const parsed = CardThemeSchema.safeParse(normalized);
  if (!parsed.success) {
    throw new Error(
      `未知的 --theme："${raw}"。可选值：${CardThemeSchema.options.join(', ')}`
    );
  }
  return parsed.data;
}

function parseSvgAspect(raw: string): SvgAspect {
  const normalized = raw.trim();
  if ((VALID_SVG_ASPECTS as readonly string[]).includes(normalized)) {
    return normalized as SvgAspect;
  }
  throw new Error(
    `未知的 --aspect："${raw}"。可选值：${VALID_SVG_ASPECTS.join(', ')}`
  );
}

function parseArgs(argv: string[]): ParsedArgs {
  const tokens = [...argv];
  while (tokens[0] === '--') {
    tokens.shift();
  }

  const parsed: ParsedArgs = {
    command: '',
    year: new Date().getFullYear(),
    yearExplicit: false,
    timezone: 'Asia/Shanghai',
    cutoffHour: 5,
    theme: 'midnight',
    aspect: '9:16',
    privacy: false,
    demo: false,
    dryRun: false,
    embedOllama: false,
    help: false,
  };

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token === '--') continue;

    if (token === '-h' || token === '--help') {
      parsed.help = true;
      continue;
    }

    if (!token.startsWith('-') && !parsed.command) {
      parsed.command = token;
      continue;
    }

    if (token === '--privacy') {
      parsed.privacy = true;
      continue;
    }

    if (token === '--demo') {
      parsed.demo = true;
      continue;
    }

    if (token === '--llm') {
      parsed.llm = true;
      continue;
    }

    if (token === '--no-llm') {
      parsed.llm = false;
      continue;
    }

    if (token === '--dry-run') {
      parsed.dryRun = true;
      continue;
    }

    if (token === '--embed-ollama') {
      parsed.embedOllama = true;
      continue;
    }

    let flag = token;
    let inlineVal: string | undefined;
    const eqIdx = token.indexOf('=');
    if (eqIdx > 0) {
      flag = token.slice(0, eqIdx);
      inlineVal = token.slice(eqIdx + 1);
    }

    const readValue = (): string => {
      if (inlineVal !== undefined) return inlineVal;
      const next = tokens[i + 1];
      if (!next || next.startsWith('-')) {
        throw new Error(`参数 ${flag} 缺少取值`);
      }
      i += 1;
      return next;
    };

    switch (flag) {
      case '--year':
        parsed.year = parseIntStrict(readValue(), '--year', 2020, 2100);
        parsed.yearExplicit = true;
        break;
      case '--agents':
        parsed.agents = parseAgentsList(readValue());
        break;
      case '--db':
        parsed.dbPath = expandHome(readValue());
        break;
      case '--tz':
        parsed.timezone = readValue().trim() || 'Asia/Shanghai';
        break;
      case '--cutoff':
        parsed.cutoffHour = parseIntStrict(readValue(), '--cutoff', 0, 8);
        break;
      case '--in':
        parsed.inPath = expandHome(readValue());
        break;
      case '--out':
        parsed.outPath = expandHome(readValue());
        break;
      case '--theme':
        parsed.theme = parseTheme(readValue());
        break;
      case '--aspect':
        parsed.aspect = parseSvgAspect(readValue());
        break;
      case '--llm-provider':
        parsed.llmProvider = parseLlmProvider(readValue());
        break;
      case '--llm-model':
        parsed.llmModel = readValue().trim();
        break;
      case '--llm-base-url':
        parsed.llmBaseUrl = readValue().trim();
        break;
      default:
        throw new Error(`未知参数：${token}`);
    }
  }

  return parsed;
}

function writeJsonFile(filePath: string, data: WrappedReportData): string {
  const resolved = path.resolve(filePath);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  fs.writeFileSync(resolved, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  return resolved;
}

function writeTextFile(filePath: string, content: string): { path: string; bytes: number } {
  const resolved = path.resolve(filePath);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  const buf = Buffer.from(content, 'utf8');
  fs.writeFileSync(resolved, buf);
  return { path: resolved, bytes: buf.byteLength };
}

function getArchiveOutputPath(year: number): string {
  return path.join(os.homedir(), '.vibe-wrapped', `wrapped-${year}.json`);
}

function getDryRunOutputPath(year: number): string {
  return path.join(os.homedir(), '.vibe-wrapped', `llm-dry-run-${year}.json`);
}

function getDefaultSvgOutputPath(year: number, aspect: SvgAspect): string {
  const suffix = aspect === 'long' ? 'landing' : 'poster';
  return path.join(os.homedir(), '.vibe-wrapped', `vibe-wrapped-${year}-${suffix}.svg`);
}

function getDefaultHtmlArchivePath(year: number): string {
  return path.join(os.homedir(), '.vibe-wrapped', `vibe-wrapped-${year}.html`);
}

function getDefaultHtmlDistPath(year: number): string {
  return path.resolve(REPO_ROOT, 'packages/web/dist-standalone', `vibe-wrapped-${year}.html`);
}

function readAndValidateReport(filePath: string): WrappedReportData {
  let rawText: string;
  try {
    rawText = fs.readFileSync(filePath, 'utf8');
  } catch (err) {
    throw new Error(
      `无法读取报告 JSON（${filePath}）：${err instanceof Error ? err.message : String(err)}`
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch (err) {
    throw new Error(
      `报告 JSON 格式无效（${filePath}）：${err instanceof Error ? err.message : String(err)}`
    );
  }

  const validated = WrappedReportDataSchema.safeParse(parsedJson);
  if (!validated.success) {
    const issueSummary = validated.error.issues
      .slice(0, 3)
      .map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`)
      .join('; ');
    throw new Error(`报告 Schema 校验失败（${filePath}）：${issueSummary}`);
  }
  return validated.data;
}

function loadWrappedReport(args: ParsedArgs): { report: WrappedReportData; sourcePath: string } {
  if (args.inPath) {
    if (!fs.existsSync(args.inPath)) {
      throw new Error(`指定的输入文件不存在：${args.inPath}`);
    }
    return {
      report: readAndValidateReport(args.inPath),
      sourcePath: args.inPath,
    };
  }

  const archivePath = getArchiveOutputPath(args.year);
  const webExists = fs.existsSync(DEFAULT_WEB_DATA_PATH);
  const archiveExists = fs.existsSync(archivePath);

  if (webExists) {
    const webReport = readAndValidateReport(DEFAULT_WEB_DATA_PATH);
    if (args.yearExplicit && webReport.meta.year !== args.year && archiveExists) {
      return {
        report: readAndValidateReport(archivePath),
        sourcePath: archivePath,
      };
    }
    return {
      report: webReport,
      sourcePath: DEFAULT_WEB_DATA_PATH,
    };
  }

  if (archiveExists) {
    return {
      report: readAndValidateReport(archivePath),
      sourcePath: archivePath,
    };
  }

  throw new Error(
    `未找到年度报告 JSON。已检查：\n  1. ${DEFAULT_WEB_DATA_PATH}\n  2. ${archivePath}\n请先运行 \`pnpm wrapped -- run --year ${args.year}\` 或使用 \`--in <jsonPath>\` 指定报告文件。`
  );
}

function serializeJsonForScript(data: unknown): string {
  return JSON.stringify(data)
    .replace(/<\/script/gi, '<\\/script')
    .replace(/<!--/g, '<\\!--')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function buildLlmOptions(args: ParsedArgs): { llmOptions: LlmOptions; dryRunPath?: string } {
  let provider: LlmProviderKind;
  if (args.llm === false) {
    provider = 'none';
  } else if (args.llmProvider) {
    provider = args.llmProvider;
  } else if (
    args.llm === true ||
    Boolean(args.llmModel) ||
    Boolean(args.llmBaseUrl) ||
    Boolean(process.env.VIBE_LLM_API_KEY)
  ) {
    provider = 'auto';
  } else {
    provider = 'none';
  }

  const dryRunPath = args.dryRun ? getDryRunOutputPath(args.year) : undefined;
  return {
    dryRunPath,
    llmOptions: {
      provider,
      ...(args.llmModel ? { model: args.llmModel } : {}),
      ...(args.llmBaseUrl ? { baseUrl: args.llmBaseUrl } : {}),
      dryRun: args.dryRun,
      ...(dryRunPath ? { dryRunOutPath: dryRunPath } : {}),
      useLocalEmbedding: args.embedOllama,
      onProgress: (msg) => {
        console.log(`[narrative] ${msg}`);
      },
    },
  };
}

function printScanSummary(result: ScanResult): void {
  console.log('');
  console.log('=== Vibe Wrapped 扫描完成 ===');
  console.log(`数据库路径  : ${result.dbPath}`);
  console.log(
    `导入消息数  : ${result.totalImported.toLocaleString('en-US')} 条（用户消息 ${result.totalUserMessages.toLocaleString('en-US')} 条）`
  );
  console.log(`扫描耗时    : ${(result.durationMs / 1000).toFixed(2)}s`);

  if (result.stats.length > 0) {
    console.log('各 Agent 明细:');
    for (const st of result.stats) {
      const label = AGENT_LABELS[st.agent] ?? st.agent;
      console.log(
        `  - ${label}: 扫描 ${st.filesScanned} 个文件，导入 ${st.messagesImported} 条（用户 ${st.userMessages} 条）`
      );
      for (const warn of st.warnings) {
        console.log(`      [警告] ${warn}`);
      }
    }
  }
  console.log('');
}

function printReportSummary(
  report: WrappedReportData,
  outputPaths: string[],
  extra?: { dryRunPath?: string }
): void {
  const modeLabel = report.meta.isDemo ? '演示模式 (Demo)' : '本地实测数据';
  const agentsText =
    report.meta.detectedAgents.length > 0
      ? report.meta.detectedAgents.map((a) => AGENT_LABELS[a] ?? a).join(' / ')
      : '无';

  const streakText =
    report.overview.longestStreakDays > 0
      ? `${report.overview.longestStreakDays} 天（${report.overview.longestStreakRange.start} ~ ${report.overview.longestStreakRange.end}）`
      : '0 天';

  const lateNightText = report.lateNightRecord.hasRecord
    ? `${report.lateNightRecord.displayTime}（${report.lateNightRecord.logicalDate} 深夜档，全年共 ${report.lateNightRecord.lateNightTotalNights} 个凌晨）`
    : report.lateNightRecord.displayTime !== '--:--'
      ? `无跨午夜记录（最晚 ${report.lateNightRecord.displayTime}）`
      : '无记录';

  const top5Terms =
    report.vocabulary.topTechTerms.length > 0
      ? report.vocabulary.topTechTerms
          .slice(0, 5)
          .map((t) => `${t.term}(${t.count})`)
          .join('、')
      : '暂无足够语料';

  const llmStatusText = extra?.dryRunPath
    ? `Dry-Run 审计包已导出（${extra.dryRunPath}）`
    : report.meta.llmEnriched
      ? `LLM 增强 (${report.meta.llmProvider ?? 'auto'}/${report.meta.llmModel ?? 'default'})`
      : '纯本地智能归纳';

  console.log('');
  console.log(`=== Vibe Wrapped ${report.meta.year} 年度报告摘要 [${modeLabel}] ===`);
  console.log(`已识别 Agent : ${agentsText}`);
  console.log(
    `用户提问总数 : ${report.overview.totalUserMessages.toLocaleString('en-US')} 条（共 ${report.overview.totalSessions.toLocaleString('en-US')} 场对话，约 ${report.overview.estimatedActiveHours} 小时）`
  );
  console.log(`年度活跃天数 : ${report.overview.activeDays} 天`);
  console.log(`最长连续打卡 : ${streakText}`);
  console.log(`年度最晚时刻 : ${lateNightText}`);
  console.log(`年度热词 Top5: ${top5Terms}`);

  if (report.narrative) {
    const fsStats = report.narrative.filterSummary;
    const topSkill = fsStats.topFilteredSkills[0];
    const topSkillHint = topSkill ? `（如 ${topSkill.name} ×${topSkill.count}）` : '';
    console.log(
      `有效对话提炼 : 过滤常规 Skill/机械指令 ${fsStats.filteredRoutineOrSkillTurns.toLocaleString('en-US')} 条${topSkillHint}，提炼真实人类对话 ${fsStats.meaningfulSessions.toLocaleString('en-US')} 场`
    );

    if (report.narrative.themes.length > 0) {
      const top3Themes = report.narrative.themes
        .slice(0, 3)
        .map((t) => `${t.title}(${t.sharePct}%)`)
        .join(' / ');
      console.log(`年度探索 Top3: ${top3Themes}`);
    }

    if (report.narrative.debugStory.hasStory) {
      console.log(
        `硬核排障三幕 : ${report.narrative.debugStory.title}（${report.narrative.debugStory.logicalDate}，${report.narrative.debugStory.turnCount} 轮）`
      );
    }
  }

  console.log(`叙事生成引擎 : ${llmStatusText}`);
  console.log(`年度编程人格 : ${report.persona.title} — ${report.persona.subtitle}`);
  console.log('输出 JSON 路径:');
  for (const out of outputPaths) {
    console.log(`  - ${out}`);
  }
  console.log('');
  console.log('下一步：运行 `pnpm dev:web` 预览交互卡片，`export-svg` 导出矢量海报，或 `bundle` 生成单文件离线 HTML。');
  console.log('');
}

async function runScan(args: ParsedArgs): Promise<ScanResult> {
  const result = await scanLocalAgents({
    year: args.year,
    agents: args.agents,
    dbPath: args.dbPath,
    onProgress: (msg) => {
      console.log(`[scan] ${msg}`);
    },
  });
  return result;
}

async function runAnalyzeFromDb(
  args: ParsedArgs,
  dbPath?: string
): Promise<{
  report: WrappedReportData;
  outputPaths: string[];
  dryRunPath?: string;
}> {
  const targetDbPath = dbPath ?? args.dbPath ?? getDefaultDbPath();
  const store = openWrappedDb(targetDbPath);
  let messages;
  try {
    messages = store.loadMessages({ year: args.year, timezone: args.timezone });
  } finally {
    store.close();
  }

  const { llmOptions, dryRunPath } = buildLlmOptions(args);

  const report = await analyzeMessagesAsync(messages, {
    year: args.year,
    timezone: args.timezone,
    cutoffHour: args.cutoffHour,
    privacyMaskedByDefault: args.privacy,
    llm: llmOptions,
  });

  const archivePath = getArchiveOutputPath(args.year);
  const webOrCustomPath = args.outPath ?? DEFAULT_WEB_DATA_PATH;

  const written: string[] = [];
  const writtenArchive = writeJsonFile(archivePath, report);
  written.push(writtenArchive);

  const resolvedWebOrCustom = path.resolve(webOrCustomPath);
  if (resolvedWebOrCustom !== writtenArchive) {
    written.push(writeJsonFile(resolvedWebOrCustom, report));
  }

  return { report, outputPaths: written, dryRunPath };
}

function runExportSvg(args: ParsedArgs): void {
  const { report, sourcePath } = loadWrappedReport(args);
  const privacyMask = args.privacy || Boolean(report.meta.privacyMaskedByDefault);
  const svg = renderSummaryPosterSvg(report, {
    theme: args.theme,
    aspect: args.aspect,
    privacyMask,
  });

  const targetYear = args.yearExplicit ? args.year : report.meta.year;
  const outPath = args.outPath ?? getDefaultSvgOutputPath(targetYear, args.aspect);
  const written = writeTextFile(outPath, `${svg}\n`);

  console.log('');
  console.log(`=== Vibe Wrapped ${report.meta.year} 纯矢量 SVG 海报已导出 ===`);
  console.log(`数据来源 : ${sourcePath}`);
  console.log(`主题/比例: ${args.theme} / ${args.aspect}${privacyMask ? ' (隐私脱敏已开启)' : ''}`);
  console.log(`输出路径 : ${written.path}`);
  console.log(`文件大小 : ${written.bytes.toLocaleString('en-US')} bytes (${(written.bytes / 1024).toFixed(1)} KB)`);
  console.log('');
}

function runBundle(args: ParsedArgs): void {
  const { report, sourcePath } = loadWrappedReport(args);
  const embeddedReport: WrappedReportData = args.privacy
    ? {
        ...report,
        meta: {
          ...report.meta,
          privacyMaskedByDefault: true,
        },
      }
    : report;

  console.log(`[bundle] 已加载报告数据：${sourcePath}`);
  console.log('[bundle] 正在执行单文件前端构建 (BUILD_SINGLEFILE=1)...');

  const buildResult = spawnSync('pnpm', ['--filter', '@vibe-wrapped/web', 'build'], {
    cwd: REPO_ROOT,
    env: {
      ...process.env,
      BUILD_SINGLEFILE: '1',
    },
    stdio: 'inherit',
  });

  if (buildResult.error) {
    throw new Error(`启动单文件前端构建失败：${buildResult.error.message}`);
  }
  if (buildResult.status !== 0) {
    throw new Error(`单文件前端构建失败（退出码 ${buildResult.status ?? 'unknown'}）`);
  }

  if (!fs.existsSync(DEFAULT_STANDALONE_INDEX_PATH)) {
    throw new Error(
      `构建完成但未找到单文件产物：${DEFAULT_STANDALONE_INDEX_PATH}。请确认 @vibe-wrapped/web 已启用 BUILD_SINGLEFILE=1 输出至 dist-standalone/index.html。`
    );
  }

  const templateHtml = fs.readFileSync(DEFAULT_STANDALONE_INDEX_PATH, 'utf8');
  if (!/<\/head>/i.test(templateHtml)) {
    throw new Error(`单文件 HTML 模板缺少 </head> 标签：${DEFAULT_STANDALONE_INDEX_PATH}`);
  }

  const safeJson = serializeJsonForScript(embeddedReport);
  const injection = `<script>window.__VIBE_WRAPPED_DATA__ = ${safeJson};</script>`;
  const bundledHtml = templateHtml.replace(/<\/head>/i, () => `${injection}\n</head>`);

  const targetYear = args.yearExplicit ? args.year : report.meta.year;
  const outputTargets: string[] = args.outPath
    ? [path.resolve(args.outPath)]
    : [getDefaultHtmlArchivePath(targetYear), getDefaultHtmlDistPath(targetYear)];

  const uniqueTargets = Array.from(new Set(outputTargets));
  const writtenFiles = uniqueTargets.map((target) => writeTextFile(target, bundledHtml));
  const sizeKb = (writtenFiles[0].bytes / 1024).toFixed(1);

  console.log('');
  console.log(`=== Vibe Wrapped ${report.meta.year} 单文件离线 HTML 打包完成 ===`);
  console.log(`数据来源 : ${sourcePath}${embeddedReport.meta.privacyMaskedByDefault ? ' (默认隐私脱敏)' : ''}`);
  console.log(`文件大小 : ${sizeKb} KB (${writtenFiles[0].bytes.toLocaleString('en-US')} bytes)`);
  console.log('输出路径 :');
  for (const item of writtenFiles) {
    console.log(`  - ${item.path}`);
  }
  console.log('');
  console.log('可直接双击在浏览器离线打开，无需启动本地服务');
  console.log('');
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));

  if (args.help || !args.command) {
    printUsage();
    return;
  }

  switch (args.command) {
    case 'scan': {
      const result = await runScan(args);
      printScanSummary(result);
      return;
    }

    case 'analyze': {
      const { report, outputPaths, dryRunPath } = await runAnalyzeFromDb(args);
      printReportSummary(report, outputPaths, { dryRunPath });
      return;
    }

    case 'run': {
      if (args.demo) {
        const rawDemo = createDemoWrappedReport(args.year);
        const demoReport = WrappedReportDataSchema.parse({
          ...rawDemo,
          meta: {
            ...rawDemo.meta,
            timezone: args.timezone,
            logicalDayCutoffHour: args.cutoffHour,
            privacyMaskedByDefault: args.privacy,
          },
        });
        const targetPath = args.outPath ?? DEFAULT_WEB_DATA_PATH;
        const writtenPath = writeJsonFile(targetPath, demoReport);
        printReportSummary(demoReport, [writtenPath]);
        return;
      }

      const scanResult = await runScan(args);
      printScanSummary(scanResult);
      const { report, outputPaths, dryRunPath } = await runAnalyzeFromDb(
        args,
        scanResult.dbPath
      );
      printReportSummary(report, outputPaths, { dryRunPath });
      return;
    }

    case 'export-svg': {
      runExportSvg(args);
      return;
    }

    case 'bundle': {
      runBundle(args);
      return;
    }

    default:
      throw new Error(
        `未知命令："${args.command}"。请使用 scan、analyze、run、export-svg 或 bundle（--help 查看用法）。`
      );
  }
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`[vibe-wrapped] 执行失败：${message}`);
  process.exitCode = 1;
});
