# Vibe Wrapped

> **把这一年里你和本机所有 AI Coding Agent 并肩敲下的代码、深夜灵光与排障名场面，装进一份沉浸式的多页交互年度报告。**

[![License: MIT](https://img.shields.io/badge/License-MIT-34d399.svg)](./LICENSE)
[![Node.js >= 22.15](https://img.shields.io/badge/Node.js-%3E%3D22.15-339933.svg)](https://nodejs.org/)
[![pnpm workspace](https://img.shields.io/badge/pnpm-workspace-f69220.svg)](https://pnpm.io/)
[![Local-First](https://img.shields.io/badge/Privacy-Local--First-38bdf8.svg)](#隐私与安全设计)

**Vibe Wrapped** 是一款**本地优先（Local-First）、默认脱敏、零原生编译依赖**的 AI 编程年度报告生成器。它自动扫描本机多款 AI 编程助手的历史对话，在本地完成脱敏清洗、确定性统计、常规 Skill 过滤与语义聚类，既支持 **10 页翻页动效故事流（Story Deck）**，也支持 **独立分享卡片墙（PNG 批量导出）**、**纯矢量 SVG 海报** 和 **双击即可离线浏览的单文件 HTML**。

---

## 核心亮点

- **全量本机多 Agent 采集（支持 9 款主流工具）**：原生支持 Codex（含 `.jsonl.zst` 压缩与 SQLite WAL 快照）、Claude Code、Antigravity、Pi、VS Code Chat / Copilot、Grok CLI、Hermes、DeepSeek Harness (`dsh`) 以及 T3 Code / Paseo 中的独占 Devin 会话，自动跨编排器去重，绝不锁死正在运行的 IDE。
- **三模式单源视觉引擎**：
  - **故事模式（Story Deck）**：沉浸式多页动效故事流，支持顶部 10 段进度条、点击左右翻页、键盘 `←`/`→`/`Space`/`1-9`/`0`、手势左右滑动、自动播放与弹簧入场动画。
  - **卡片墙（Card Gallery）**：10 张独立分享卡片一览，支持实时切换 **3 种画幅**（`9:16` 竖版海报 / `1:1` 方图 / `16:9` 横版）、**3 套视觉皮肤**（午夜流光 / 画报白纸 / 终端绿）、**一键隐私打码**，以及 **单张 / 全部 10 张 2x 高清 PNG 导出**。
  - **年度长图（Long Landing）**：单页浓缩年度长图，重点突出 **年度编程人格与 3 条实证特质**、**年度高频词星图**、**你的 AI 口头禅**，并浓缩热力图、生物钟与高光名场面，支持一键导出 **2x 高清长 PNG** 与 **矢量长图 SVG**。
- **硬核且好玩的确定性统计**：
  - **05:00 逻辑编码日切分**：`03:32` 自动归属前一天深夜档，区分「深夜连轴转」与「凌晨早醒灵感」，告别 `00:00` 切日误判。
  - **中英双语高频词 + 口头禅**：基于 `Intl.Segmenter('zh-CN')` + 技术专有词保护词典 + 单会话词频封顶 TF-IDF，自动剥离代码块/文件路径/脱敏占位符，准确捕捉你的技术栈与真实 AI 口头禅。
  - **GitHub 风格 365 天贡献热力图 + 24h 极坐标生物钟**：非零日动态分位数定级，支持切换 **「经典色阶」↔「按主力 Agent 着色」**，一眼看清工具迁移轨迹。
- **懂人话的 LLM 语义叙事（可选，默认可纯离线运行）**：
  - **自动过滤常规 Skill / 机械指令**：自动识别并略过 `/git-commit-zh`、`/code-review-expert`、`/compact`、自动 commit 模板与纯「确认/继续」等低信息轮次，聚焦真正有意思的人类对话。
  - **零 Ollama 依赖的本地聚类 + 并行 3-Call Map-Reduce**：默认使用纯 Node.js 本地 TF-IDF 球面聚类，无需安装 Ollama 或 Python；显式传入 `--llm` 时自动按「环境变量 Key → 本机已安装 `claude` / `codex` CLI → 本机 Ollama → 纯本地兜底」顺序探测并复用现有工具，Call 1 与 Call 2 并行执行且默认启用无痕模式不污染聊天记录，内置 `--dry-run` 隐私审计包。
- **多形态便携交付**：支持一键生成 **1080×1920 / 1600×900 / 自适应长 Landing 纯矢量 SVG 海报**，以及 **单文件离线便携 HTML**（内联数据与全部资源，双击 `file://` 断网直开），并支持在网页端拖拽导入任意年份 `wrapped-YYYY.json` 跨年回看。

---

## 效果预览（画报白纸主题 · Demo 演示）

以下预览均基于仓库内置的脱敏演示数据（`pnpm wrapped:demo`）生成，展示 **画报白纸（editorial）** 主题下的三种核心视图。

### 1. 故事模式（Story Deck）

![Vibe Wrapped 故事模式预览（画报白纸主题）](./docs/assets/demo-story-editorial.png)

### 2. 卡片墙（Card Gallery）

![Vibe Wrapped 卡片墙预览（画报白纸主题）](./docs/assets/demo-gallery-editorial.png)

### 3. 年度长图（Long Landing 纯矢量 SVG）

<p align="center">
  <img src="./docs/assets/demo-landing-editorial.svg" alt="Vibe Wrapped 年度长图预览（画报白纸主题）" width="760" />
</p>

---

## 10 张年度报告卡片一览

| 页序 | 卡片 | 核心展示内容 |
| :---: | :--- | :--- |
| `01` | **年度开篇** | `YYYY VIBE WRAPPED` 封面、总交互次数滚动计数、已识别本机 Agent 徽章阵列与日期跨度 |
| `02` | **年度总览与 AI 搭档** | 总提问数、活跃天数、最长连击、专注时长与 Token 总吞吐、交互式 Agent 占比条、常用模型与高频项目 |
| `03` | **365 天编程热力图** | GitHub 风格 53×7 矢量热力图（「经典色阶 / 按主力 Agent 着色」切换）、年度最肝一天、最高产月份与月度柱状图 |
| `04` | **24 小时编程生物钟** | 24h 极坐标径向时钟（首尾无缝衔接深夜高峰）、峰值时段、最安静 3 小时、生物钟人格与工作日/周末日均对比 |
| `05` | **深夜最晚 Coding 时刻** | 星空氛围巨幅电子时钟（05:00 切日逻辑）、全年凌晨天数、当晚连续轮次、关联项目与关键词 |
| `06` | **年度高频词与 AI 口头禅** | 中英双语技术词星图（点击查看出现次数与跨会话数）、贴纸风 AI 口头禅计数与高频编程语言占比 |
| `07` | **年度探索方向与季度迁徙** | 剔除常规 Skill 后的 5 大核心方向占比、关键词与高峰月，以及 Q1 → Q4 关注重心演进时间轴 |
| `08` | **硬核排障三幕剧** | 从真实多轮排障对话提炼的三幕剧（起因 → 转折 → 破局 + 收官神评），故事模式支持逐幕揭晓 |
| `09` | **年度有趣人类发言录** | 剥离 `/skill` 与机械确认后，精选 3 条高辨识度真实人类原话与趣味短评 |
| `10` | **年度编程人格海报** | 年度称号、3 条带真实数据证据的特质、4 项核心 KPI、52 周迷你热力条，适合一键保存分享 |

---

## 支持的本机 AI Agent（9 款）

所有采集器均为**严格只读**（SQLite 均通过临时只读快照拷贝读取，绝不写入或阻塞正在运行的工具），且遵循单工具容错隔离——未安装的工具自动跳过。

| Agent | 参数名 | 默认扫描路径（macOS） | 存储格式与去重策略 |
| :--- | :--- | :--- | :--- |
| **OpenAI Codex** | `codex` | `~/.codex/{state_5,thread_history_1}.sqlite`、`sessions/**/*.jsonl[.zst]` | SQLite WAL 快照优先 + `.jsonl.zst` 回退；自动剔除 subagent / automation / observer 线程 |
| **Claude Code** | `claude-code` | `~/.claude/projects/**/*.jsonl`、`~/.claude/history.jsonl`、`~/.claude-mem/claude-mem.db` | 跳过 `/subagents/`、`isMeta` 与纯 `tool_result`；按 `message.id` 合并流式用量（含 cache tokens） |
| **Antigravity** | `antigravity` | `~/.gemini/antigravity*`、`orca/agy-sessions/`、`.t3/userdata/providers/antigravity/` | 遍历 `.system_generated/logs/transcript.jsonl` + `conversation_summaries.db` FTS 回补 |
| **Pi** | `pi` | `~/.pi/agent/sessions/**/*.jsonl` | 树状 JSONL 去重解析，读取会话头 `cwd` 与模型用量 |
| **VS Code Chat / Copilot** | `vscode-chat` | `~/Library/Application Support/Code/User/workspaceStorage/*/chatSessions/*.json[l]` | 同时兼容旧版快照 `.json` 与新版增量 patch `.jsonl` |
| **Grok CLI** | `grok` | `~/.grok/sessions/*/*/` | 关联 `summary.json`、`chat_history.jsonl`、`events.jsonl` 与 `updates.jsonl` |
| **Hermes** | `hermes` | `~/.hermes/state.db` | SQLite WAL 快照只读采集 |
| **DeepSeek Harness** | `dsh` | `~/.dsh/sessions/**/session*.jsonl.zstd` | 基于 Node 原生 `zlib.zstdDecompressSync` 解压解析 |
| **Devin** | `devin` | `~/.t3/userdata/statev2.sqlite`、`~/.paseo/paseo.db` | 仅提取编排器中的独占 Devin 会话，严防与 Codex/Claude/Antigravity 重复统计 |

---

## 环境要求

- **Node.js `>= 22.15.0`**（推荐 Node 24+ / 26+：直接复用内置 `node:sqlite` 与 `zlib.zstdDecompressSync`，**零 C++ 原生编译依赖**）
- **pnpm `>= 10.0.0`**
- **系统**：默认路径针对 macOS 优化，Linux 用户可通过 `--db` 或同结构 `~/.claude` / `~/.codex` 路径直接运行

---

## 快速开始

### 1. 安装依赖

```bash
git clone https://github.com/Chulan-824/vibe-wrapped.git
cd vibe-wrapped
pnpm install
```

### 2. 先用演示数据体验界面（不扫描本机）

```bash
pnpm wrapped:demo
pnpm dev:web
```

浏览器打开 **`http://localhost:5178/`** 即可预览完整 10 页交互式年度报告。

### 3. 一键生成你的真实年度报告（100% 纯本地，零外部请求）

```bash
pnpm wrapped run --year 2026
pnpm dev:web
```

该命令会自动完成：
1. 只读扫描本机全部 9 款 Agent 的对话并脱敏写入 `~/.vibe-wrapped/wrapped.db`；
2. 计算全部统计指标、过滤常规 Skill / 机械指令并执行本地主题聚类与叙事归纳；
3. 输出报告至 `~/.vibe-wrapped/wrapped-2026.json` 与 `packages/web/public/wrapped-data.json`。

---

## LLM 语义增强指南（可选，无需 Ollama）

默认执行 `pnpm wrapped run` 保持 **100% 纯本地离线、零外部请求**。如果你想让第 `07 / 08 / 09 / 10` 页以及年度长图的主题标题、排障三幕剧、人类发言点评与年度人格更具个性化，只需加上 `--llm`：

### Step 1：先跑 Dry-Run 审核外发脱敏包（可选推荐）

```bash
pnpm wrapped analyze --year 2026 --dry-run
```

该命令**不会发送任何外部请求**，仅将即将发给 LLM 的 3 轮极简脱敏 Prompt 与估算 Token 写入 `~/.vibe-wrapped/llm-dry-run-2026.json`，供你逐项确认无代码、无密钥、无真实项目名。

### Step 2：一行命令自动启用 LLM 叙事（自动复用本机 Agent CLI）

```bash
# 推荐：自动按「环境变量 API Key -> 本机已安装 claude/codex CLI -> 本机 Ollama -> 纯本地兜底」探测
pnpm wrapped run --year 2026 --llm

# 仅重新分析已有本地库（跳过扫描）
pnpm wrapped analyze --year 2026 --llm

# 如需显式指定提供方：
pnpm wrapped analyze --year 2026 --llm-provider claude-cli
pnpm wrapped analyze --year 2026 --llm-provider codex-cli
OPENAI_API_KEY=sk-... pnpm wrapped analyze --year 2026 --llm-provider openai --llm-model gpt-4o-mini
ANTHROPIC_API_KEY=sk-ant-... pnpm wrapped analyze --year 2026 --llm-provider anthropic
GEMINI_API_KEY=... pnpm wrapped analyze --year 2026 --llm-provider gemini

# 高级可选（本地离线模型 / 本地向量聚类，仅在已安装 Ollama 时使用）：
pnpm wrapped analyze --year 2026 --llm-provider ollama --llm-model qwen2.5:14b
pnpm wrapped analyze --year 2026 --llm --embed-ollama
```

> **无痕与防幻觉保障**：复用本机 `claude` / `codex` CLI 时会自动附带 `--no-session-persistence` / `--ephemeral` 防止污染本地聊天记录。LLM 仅负责撰写主题标题、三幕剧润色、短评与人格文案，所有统计数字全部强绑定自确定性统计引擎，调用失败会自动回退至纯本地归纳。

---

## 导出与分享：离线 HTML / 矢量 SVG / 批量 PNG

### 1. 打包单文件离线便携 HTML（推荐长期留存）

```bash
# 生成默认单文件离线 HTML（含全部 10 页动效与交互）
pnpm wrapped bundle --year 2026

# 默认开启隐私打码（适合分享给朋友或公开演示）
pnpm wrapped bundle --year 2026 --privacy
```

默认输出至 `~/.vibe-wrapped/vibe-wrapped-2026.html` 与 `packages/web/dist-standalone/vibe-wrapped-2026.html`，**双击即可在浏览器断网打开，无需启动本地服务**。

### 2. 导出纯矢量 SVG 年度总览海报与长 Landing 图

```bash
# 长 Landing 图（1080px 宽自适应长图，重点突出年度人格、高频词星图与 AI 口头禅）
pnpm wrapped export-svg --year 2026 --aspect long

# 9:16 竖版海报（1080×1920，默认午夜流光皮肤）
pnpm wrapped export-svg --year 2026

# 16:9 宽屏横幅 + 画报白纸皮肤 + 隐私打码（适合 GitHub README / 博客 / X）
pnpm wrapped export-svg --year 2026 --theme editorial --aspect 16:9 --privacy
```

### 3. 浏览器内批量导出 10 张高清 PNG & 跨年对比

打开 `http://localhost:5178/`（或离线 HTML）：
- 切至 **卡片墙**，选择画幅（`9:16` / `1:1` / `16:9`）、皮肤与隐私打码开关，点击 **批量导出 10 张 PNG** 或 **导出矢量 SVG**。
- 可用 `pnpm wrapped run --year 2025 --no-llm --out ~/.vibe-wrapped/wrapped-2025.json` 生成往年报告，然后在页面顶栏点击 **导入 JSON**（或直接把 `.json` 文件拖入页面）随时切换年份回看。

---

## CLI 命令完整速查

```bash
pnpm wrapped <command> [options]
```

| 命令 | 说明 | 常用参数 |
| :--- | :--- | :--- |
| `scan` | 仅扫描本机 Agent 日志并增量写入本地 SQLite | `--year <YYYY>`、`--agents <list>`、`--db <path>` |
| `analyze` | 基于本地数据库生成年度报告 JSON | `--year`、`--tz Asia/Shanghai`、`--cutoff 5`、`--llm`、`--no-llm`、`--llm-provider`、`--llm-model`、`--llm-base-url`、`--embed-ollama`、`--dry-run`、`--privacy`、`--out <path>` |
| `run` | 一键执行 `scan` + `analyze` 并同步到 Web 目录 | 支持 `scan` 与 `analyze` 全部参数，外加 `--demo` |
| `export-svg` | 导出 100% 纯矢量 SVG 总结海报或长 Landing 图 | `--year`、`--theme midnight\|editorial\|terminal`、`--aspect 9:16\|16:9\|long`、`--privacy`、`--in <json>`、`--out <svg>` |
| `bundle` | 构建并内联数据为单文件离线 HTML | `--year`、`--privacy`、`--in <json>`、`--out <htmlPath>` |

查看完整帮助：`pnpm wrapped --help`

---

## 隐私与安全设计

你的编程对话里可能包含项目名、内网地址、API Key 或业务细节。Vibe Wrapped 默认遵循 **Privacy-by-Default**：

1. **全本地只读采集**：所有原始解析结果仅落盘在本机 `~/.vibe-wrapped/wrapped.db`，默认不产生任何外网请求。
2. **入库前三级脱敏**：
   - 正则 + Shannon 高熵检测自动打码 `sk-` / `ghp_` / `AKIA` / `AIza` / JWT / Bearer / PEM / 数据库连接串等凭据为 `[REDACTED_SECRET]`；
   - 归一化本机用户名路径为 `~/...`，脱敏邮箱与私网 IP；
   - 为每个项目稳定分配匿名代号（`Project-01`、`Project-02`…），前端与导出均支持一键切换隐私打码模式。
3. **LLM 最小化外发原则**：即便显式开启云端 LLM，也严格遵循 **Never-Send-Code / Never-Send-Real-Project-Name**，仅发送每场对话 ≤120 tokens 的脱敏摘要卡片，并提供 `--dry-run` 先审后发。
4. **防误提交保护**：`.gitignore` 已默认屏蔽 `*.db`、`wrapped-*.json`、`llm-dry-run-*.json`、`vibe-wrapped-*.html`、`vibe-wrapped-*.svg` 与 `dist-standalone/`。

---

## 项目架构

```text
vibe-wrapped/
├── packages/
│   ├── shared/      # Zod 数据契约、统一 Schema、演示数据与纯矢量 SVG 海报引擎
│   ├── collectors/  # 9 款本机 Agent 只读采集器、前置脱敏器与 node:sqlite WAL 存储
│   ├── analytics/   # 确定性统计、Skill/机械指令过滤、本地/Ollama 聚类与 3-Call LLM 叙事引擎
│   ├── cli/         # `scan` / `analyze` / `run` / `export-svg` / `bundle` 命令行工具
│   └── web/         # React 19 + Vite + Tailwind v4 + Motion 10 页 Story Deck 与卡片墙
├── CONTRIBUTING.md
└── LICENSE          # MIT
```

---

## 常见问题

- **为什么运行 `pnpm wrapped` 后没有扫描到某些 Agent？**
  仅扫描本机存在有效本地对话日志的工具（如 Trae 的本地库为 SQLCipher 静态加密、Cursor 仅存云端或无本地日志时会自动跳过）。如需只扫指定工具，可使用 `--agents codex,claude-code`。
- **为什么 Node.js 要求 `>= 22.15.0`？**
  采集器直接使用 Node 内置 `node:sqlite` 与 `zlib.zstdDecompressSync`，免去了 `better-sqlite3` 等 C++ 原生插件的跨平台编译问题。
- **单文件离线 HTML 断网打开时字体怎么显示？**
  离线 HTML 在有网环境会自动加载 Google Fonts（`Plus Jakarta Sans` / `Barlow Semi Condensed` / `Noto Sans SC` / `JetBrains Mono`），断网环境会自动优雅回退至 macOS 原生 `PingFang SC` / `DIN Condensed` / `SF Mono`，交互与图表 100% 离线可用。
