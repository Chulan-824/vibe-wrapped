# 贡献指南（Contributing）

欢迎为 **Vibe Wrapped** 贡献代码、新增本地 AI Agent 采集器、优化可视化卡片或改进文档！

## 开发环境

- **Node.js**：`>= 22.15.0`（推荐 Node 24+）
- **pnpm**：`>= 10.0.0`

```bash
pnpm install
pnpm typecheck
pnpm wrapped:demo
pnpm dev:web
```

## Monorepo 包职责

| 包路径 | 职责 |
| :--- | :--- |
| `packages/shared` | `UnifiedMessage`、`WrappedReportData` Zod Schema、演示数据及纯矢量 SVG 海报生成器 |
| `packages/collectors` | 本机各 AI Agent 只读采集器、前置隐私脱敏与本地 `node:sqlite` 存储 |
| `packages/analytics` | 确定性指标计算、Skill/机械指令过滤、本地/Ollama 聚类与多源 LLM 叙事引擎 |
| `packages/cli` | 命令行入口（`scan` / `analyze` / `run` / `export-svg` / `bundle`） |
| `packages/web` | React 19 + Tailwind v4 + Motion 前端 Story Deck 与 Card Gallery |

## 如何新增一款本地 AI Agent 采集器

1. 在 `packages/shared/src/schema.ts` 的 `AgentSourceSchema`、`AGENT_LABELS`、`AGENT_COLORS` 中注册新 Agent ID。
2. 在 `packages/collectors/src/adapters/` 下新建 `<agent>.ts`，实现并返回 `AdapterScanResult`：
   - **严格只读**：若读取 SQLite 数据库，必须使用 `utils.ts` 中的 `withSqliteSnapshot()` 复制到临时目录再以只读模式打开，避免锁死正在运行的工具。
   - **前置脱敏**：所有用户与助手文本必须经过 `sanitizer.ts` 的 `sanitizeAndStripNoise()` 清洗与打码。
   - **剥离噪音**：过滤系统提示词、工具调用原文、自动化子代理与定时任务，仅保留真实人工交互记录。
3. 在 `packages/collectors/src/index.ts` 的 `DEFAULT_AGENTS` 与调度器中注册该采集器，并在 `packages/cli/src/index.ts` 同步更新 `ALL_AGENTS`。
4. 在 `README.md` 的支持列表中补充路径与格式说明。

## 如何新增卡片或视觉主题

- **新增主题**：在 `packages/web/src/lib/themes.ts` 中补齐 `ThemeTokens` 与 `SLIDE_GLOWS`，并同步支持 `packages/shared/src/svg-poster.ts`。
- **新增卡片**：所有卡片统一实现 `WrappedCardProps`（`mode: 'story' | 'export'`、`aspect: '9:16' | '1:1' | '16:9'`、`theme`、`privacyMask`），确保 `mode="export"` 锁定最终静态帧、所有项目名均通过 `resolveProjectName()` 响应隐私打码，并在 3 种画幅下无文字裁切。

## 提交前检查清单

1. **绝不提交个人数据或密钥**：不要提交 `wrapped-*.json`、`*.db`、`vibe-wrapped-*.html`、`vibe-wrapped-*.svg`、`.env*` 或包含本机真实路径/私密项目名的示例。
2. **通过静态校验与构建**：
   ```bash
   pnpm typecheck
   pnpm build:web
   BUILD_SINGLEFILE=1 pnpm build:web
   ```
3. **验证演示模式可用**：运行 `pnpm wrapped:demo` 并在浏览器核验交互、3 种画幅、3 套皮肤与隐私打码模式。

## 开源协议

提交至本仓库的贡献默认遵循 [MIT License](./LICENSE)。
