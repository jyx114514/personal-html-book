# 维护与验证指南

[项目介绍](../README.md) · [制作与构建](authoring.md)

README 只放项目定位、使用入口、能力边界与文档导航。制作操作放在制作指南，工程维护说明放在本指南，具体任务审查与修复记录放在 `internal/`。

<!-- readme-section: dependencies -->
## 依赖环境

- Node.js ≥ 22.13。
- 数学插件使用 `markdown-it-mathjax3@^4.3.2`，与 VitePress 1.6 的 `^4` peer 范围对齐；不要单独升级到 v5。
- pnpm ≥ 10.26 且 < 11；项目通过 `packageManager` 固定为 10.26.0，`allowBuilds` 从该版本起受支持（[官方说明](https://github.com/pnpm/pnpm.io/blob/main/blog/releases/10.26.md)）。使用仓库中的 `pnpm-lock.yaml` 锁定依赖。
- Playwright 及 Vue/TypeScript 的 ESLint 插件与解析器已列入并锁定开发依赖，随 `pnpm install --frozen-lockfile` 安装。
- 浏览器二进制独立于 npm 依赖：Windows 默认使用已有 Microsoft Edge，其他系统默认使用 Playwright Chromium。验收脚本不会静默安装浏览器，缺失时非零退出。可显式执行 `pnpm exec playwright install chromium` 后设置 `COURSE_BROWSER_CHANNEL=chromium`；这只安装测试浏览器，不替换系统 Edge。支持的通道为 `msedge`、`chrome`、`chromium`。

默认读取本项目 `node_modules/playwright`，不再要求外部安装。仍可通过 `COURSE_PLAYWRIGHT_DIR` 指向直接包含 `playwright/` 的已有 `node_modules` 目录。浏览器设置参考 [Playwright 官方文档](https://playwright.dev/docs/browsers)。Windows PowerShell 示例：`$env:COURSE_BROWSER_CHANNEL='chromium'`；Bash 使用 `export COURSE_BROWSER_CHANNEL=chromium`。验收环境缺失不能用跳过测试换取“全部通过”。

<!-- readme-section: checks -->
## 检查与本地网站构建

```bash
# 本地完整验收（无需教材数据；必须有可启动的浏览器）
pnpm run verify

# 仅静态排查，不代表离线可用
pnpm run verify:static

# 单独运行强制浏览器夹具回归
pnpm run verify:browser

# 全部单元与浏览器回归
pnpm test

# 全范围 lint（包括 Vue、TypeScript 与浏览器运行时）
pnpm run lint

# 规范修改后生成 AGENTS 并同步 Skill 副本
pnpm run sync:agents

# 准备好本地网站页面后，预览或构建 VitePress 网站
pnpm run dev
pnpm run build
pnpm run preview

# 对已构建的当前独立 HTML 做交付验收
pnpm run verify:html
pnpm run verify:html --topic my-topic
```

| 入口 | 覆盖范围 | 能证明什么 |
| --- | --- | --- |
| `verify:static` | 文档同步、类型、全范围 lint、模型自检、导出和网站隔离构建 | 静态检查与构建通过；尚未验证离线可用 |
| `verify:browser` | 中英文外壳、SVG、阅读批注与 Gene 图谱夹具，真实断网 `file://`、请求监控、禁用 JS、交互、宽屏与窄屏 | 导出工作流的浏览器回归通过，不代表任意教材已达标 |
| `verify` | 以上两层全部必过；缺浏览器即失败 | 工作流完整本地验收通过 |
| `verify:html` | 本地 `dist/` 中全部当前 HTML 或 `--topic` 指定教材及其清单，逐份复制隔离验收 | 报告中列出的当前教材通过自动交付检查；科学内容仍需审阅 |

<!-- readme-section: regression -->
### 回归覆盖

| 检查 | 入口 | 产物目录（位于 `internal/`） |
| --- | --- | --- |
| 构建契约、隐私、目录、Markdown、批注模型与注册的实验自检 | `verify:static` | |
| 独立外壳、目录、代码复制、打印与响应式 | `scripts/browser-shell.test.mjs` | `test-feedback-browser/` |
| Gene、原生图解、批注与参考栏 | `scripts/browser-{genes,diagrams,annotations,reference-shelf}.test.mjs` | `gene-viewer-test/`、`native-diagram-test/`、`annotation-test/`、`reference-shelf-test/` |
| 当前 HTML 交付验收 | `scripts/verify-native-html.mjs` | `native-html-test/` |

具体断言维护在测试文件中。本地验收在隔离副本上执行，检查断网打开、资源请求、无 JavaScript 可读性、只读正文、组件操作及追加后重新打包。工作流和导出示例改动后，刷新根目录 `example.html` 的资源并验收，保留正文。

<!-- readme-section: operations -->
### 维护操作

- 添加实验时，在 `docs/.vitepress/theme/labs-registry.mjs` 注册组件名、合法 `mode` 和可选的自检脚本，组件使用 `components/<名称>.vue`。构建、网站注册和自检读取同一份配置。
- 修改根目录 `SKILL.md` 后运行 `pnpm run sync:agents`。同步检查覆盖 AGENTS、Skill 副本及 README 和手册的中英文章节标记与可执行示例。语义由作者核对。仓库仅运行本地验收。
- `verify:html` 的默认正文长度下限为 1，公式数下限为 0；可在主题清单的 `validation` 中设置 `minBodyLength` 和 `minFormulas`。额外私有标识通过本地 `COURSE_PRIVATE_TERMS` 传入非空字符串组成的 JSON 数组。缺少教材、清单或验收环境时检查失败。
- 导出仅在替换内容时备份旧 HTML，备份位于 `internal/html-export-backups/`。可选的 `resourceBackupLimit` 为正整数，仅限制该主题新建的普通资源刷新备份数。局部编辑、Markdown 覆盖及历史备份保留，可在确认恢复点后人工归档。
- 客户端缓存位于 `.standalone/cache/`，按功能组合、共享源码和依赖版本复用。可删除缓存以重新打包。仓库文本统一使用 LF。
- 验收可用 `--browser msedge`、`--browser chrome` 或 `--browser chromium` 指定浏览器通道。原有 Playwright 依赖目录参数仍可使用。

<!-- readme-section: scope -->
## 仓库范围

| 纳入版本控制 | 仅保留在本地 |
| --- | --- |
| 项目指令、两份同步的 `SKILL.md`、说明文档、许可证 | `sources/` 原始材料、`internal/` 内部记录与备份 |
| `scripts/` 构建与验收脚本、`standalone/` 导出运行时 | `content/<topic>/` 主题清单和历史 Markdown |
| `docs/.vitepress/` 网站配置、共享主题和交互组件 | `docs/index.md`、`docs/chapters/`、`docs/public/` 等页面和资源 |
| 依赖清单、锁文件、TypeScript 配置、本地检查脚本 | `dist/` 单文件教材、网站缓存及构建结果、依赖与本地配置 |
| 根目录 `example.html` 公开样式与交互预览 | 其他 HTML、个人教材与临时对比文件 |

`content/` 仅提交 `README.md`；`docs/` 仅提交 `.vitepress/` 的配置和共享主题代码，缓存与构建结果除外。根目录 `example.html` 是明确保留的公开样式预览，复用当前共享资源；其他 HTML 文件均被忽略。不要使用 `git add -f` 把教材或网页加入此仓库。

Git 忽略规则不撤回已跟踪或已公开的内容。需要停止跟踪时保留本地文件。重写历史须有私有备份和授权。

**教材正文及本地主题数据需单独备份。** 工作流仓库不承担教材备份与恢复。

<!-- readme-section: layout -->
## 目录结构

```text
.
├─ .agents/skills/dialogue-to-course/SKILL.md
├─ AGENTS.md、SKILL.md、README.md    # 项目指令、制作规范与说明
├─ README.en.md                     # 英文项目说明
├─ handbook/                       # 制作与维护手册
├─ content/README.md                # 本地教材数据的使用说明
├─ docs/.vitepress/                 # 网站配置、共享主题与交互组件
├─ standalone/                     # 单文件导出运行时与共享布局
├─ scripts/                        # 构建与验收脚本
├─ package.json、pnpm-lock.yaml、pnpm-workspace.yaml、tsconfig.json
└─ LICENSE
```

主题数据、网站页面和资源、`dist/`、`sources/`、`internal/`、`.standalone/`、`node_modules/` 在本地按需创建或恢复，均不属于版本控制范围。
