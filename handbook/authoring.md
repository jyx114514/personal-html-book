# 制作与构建指南

[项目介绍](../README.md) · [维护与验证](maintenance.md)

<!-- readme-section: environment -->
## 环境与准备

使用 Node.js ≥ 22.13 和固定的 pnpm 10.26.0。依赖维护约束见[维护指南](maintenance.md)。

```bash
pnpm install --frozen-lockfile
pnpm run verify
```

完整工作流验收包含强制离线浏览器夹具，浏览器准备见[维护指南](maintenance.md)。只有 `verify:static` 可以不启动浏览器，它不代表离线验收通过。具体教材完成构建后运行 `pnpm run verify:html`；夹具通过不能代替当前交付文件的验收。

新克隆仓库不包含教材数据。构建教材前，先在本地准备或恢复：

1. `content/<topic>/manifest.json`：主题元数据。
2. `dist/<topic>.html`：已有教材的正文权威版本；首次制作时可先提供清单中的 Markdown 章节。
3. 使用网站模式时，提供 `docs/index.md`、章节和页面资源。缺少首页时构建会失败。侧边栏自动发现 `docs/chapters/` 下的 Markdown，按目录分组、按名称排序，使用文件名作为标签。

主题清单格式如下，主题标识使用小写字母、数字和连字符：

```json
{
  "topic": "my-topic",
  "title": "教材标题",
  "lang": "zh-CN",
  "output": "my-topic.html",
  "chapters": ["01-introduction.md"]
}
```

清单位于 `content/my-topic/manifest.json`；首次导入所需的章节放在同一目录。已有 HTML 的资源刷新仍需该主题清单，但不需要重新读取旧 Markdown。

<!-- readme-section: authoring -->
## 制作和编辑

`scripts/build-standalone.mjs` 在构建期将 Markdown 转成静态语义化 HTML，渲染公式、代码高亮和实验初值，复用共享主题，并内联全部资源。运行时 JavaScript 只增强目录、复制与实验交互，不重建正文。制作规范的唯一可编辑来源是根目录 [SKILL.md](../SKILL.md)；修改后运行 `pnpm run sync:agents`，生成 `AGENTS.md` 并同步 `.agents/skills/dialogue-to-course/SKILL.md`，验收会拒绝副本漂移。

当前 `example.html` 与共享实现是已确认固定的默认样式。新主题沿用现有字体、配色、宽屏布局、代码工具栏、笔记和图谱样式；如需改变这些默认项，必须有用户明确要求。样式基准不限定教材的主题、正文语言或内容。

导出器扫描当前 HTML 正文，按 `data-course-component`、`data-gene-viewer` 和 `data-course-animation` 打包所需的实验、Gene 查看器及动画脚本，连同各自的样式。直接在 HTML 中增删这些区域后，可默认重新导出以更新内嵌依赖并保留正文。

```bash
# 首次制作：提供清单及章节后，导出该主题
pnpm run build:standalone my-topic

# 已有 HTML：刷新内嵌资源，保留正文编辑
pnpm run build:standalone my-topic

# 处理 dist 中已有的全部主题
pnpm run build:standalone --all

# 显式重新从 Markdown 导入，替换正文（旧文件会备份）
pnpm run build:standalone my-topic --from-markdown

# 追加 Markdown 章节并更新静态目录
pnpm run append:standalone my-topic chapter.md

# 局部更新目录、公式或指定代码块
pnpm run build:standalone my-topic --sync-outline
pnpm run build:standalone my-topic --sync-math
pnpm run build:standalone my-topic --sync-code code-example
```

不指定主题或使用 `--all` 时，导出器只处理 `dist/` 中已有主题；目录为空会提示准备本地数据并以非零退出码停止。首次构建需显式指定已经准备好的主题。

`dist/<topic>.html` 是正文的**唯一权威版本**。可直接编辑标题、段落、列表、表格、代码与参考文献，保存后刷新浏览器即可。保留唯一且有序的一对 `<!-- course:body:start -->` / `<!-- course:body:end -->` 标记。已有文件为空或标记缺失、重复、顺序错误时，构建器停止覆盖。默认重新导出保留正文；`--from-markdown` 会替换正文，旧文件备份到 `internal/html-export-backups/`。

修改公式的 `data-tex` 后，用 `--sync-math` 更新对应 MathJax SVG 与辅助 MathML。首次同步旧公式会检查其静态结果并记录源码指纹。更新代码时，给目标代码块或其容器加唯一 ID 和 `language-*` 类，再用 `--sync-code <id>` 重建内部 Shiki 高亮。代码含人工标签或样式时，命令会报告并保留原文件。

独立 HTML 的正文在目录之外按可用宽度伸展，左右内边距随视口在 24–64px 之间变化，避免宽屏仍受固定 850px 上限限制。打开笔记面板后，正文使用扣除面板后的空间；800px 及以下继续使用顶部折叠目录。默认重新打包可更新此共享布局，保留正文和字体、配色等视觉规范。

独立 HTML 在 1280px 及以上提供右侧“参考栏”。悬停段落、代码块、图片或表格时，右上角显示“挂起”手柄；拖到右栏或点击手柄即可保留一份静态副本，图片也能直接拖入。选中文字后按 Ctrl+Alt+P 可挂起所在内容。参考栏与长卡片各自滚动，代码保留高亮和复制按钮，SVG 保留图注及内部图形引用；表格保留表头、表注、合并单元格和完整数据，宽表可在卡片内部横向滚动。从单元格内的段落或图片发起挂起时，复制整张表；原文不移动。卡片支持“回到原文”“移除”，栏顶可清空或收起。参考栏与笔记汇总面板切换显示，正文为当前侧栏留出空间。窄屏自动收起，恢复宽屏后可重新打开；挂起内容仅保留在当前页面，刷新即清空，不写入 HTML 或批注备份。已有教材默认重新打包后即可使用。

代码与文本框复用 `docs/.vitepress/theme/custom.css` 的统一工具栏：顶部独占一行（48px），左侧显示语言，右侧常驻“复制代码”文字按钮；代码在下一行显示并可横向滚动。复制成功时在原按钮内显示“已复制”，不弹出覆盖代码的提示。按钮保留可见键盘焦点，明暗模式与窄屏均不得遮挡内容，不恢复为悬停才出现的浮动图标。独立 HTML 通过默认 `build:standalone <topic>` 刷新内嵌共享资源即可采用此样式，正文原样保留；网站模式直接复用同一主题。验收需检查中英文文案、常驻可见性、按钮与代码不重叠，以及复制反馈的位置。

独立 HTML 同时支持高亮代码块和 `.code` / `.code-bar` 结构。剪贴板权限被拒绝或 API 不可用时，选中对应代码并在代码块下方提示使用 Ctrl+C 或 ⌘C；无法选中时显示手动复制提示。提示支持中英文与屏幕阅读器，不覆盖代码。浏览器回归实际点击按钮、读取剪贴板，并验证权限拒绝及 API 缺失时的反馈。

独立 HTML 打印时使用浅底带边框的代码块，并隐藏复制按钮。

目录保留桌面左侧固定布局与窄屏顶部折叠布局，根据正文的 H2–H6 生成层级。父标题可跳转，箭头或键盘可展开小标题；新导出的目录使用原生 `details`，关闭 JavaScript 仍可展开。实验容器内部的标题不进目录；自定义实验请使用 `data-course-outline="exclude"`。直接编写 HTML 时，为正文标题设置稳定且唯一的 `id`。资源刷新保留已有正文，运行时会增强旧的平面目录以支持子标题。 启用 JavaScript 后，目录顶部可按关键词筛选章节。

用 `append:standalone` 从当前 HTML 的 `</article>` 前追加 Markdown 渲染结果。命令处理新增 ID 冲突及片段内引用，并同步静态目录。手工追加或改标题后可用 `--sync-outline` 单独同步静态目录。验收以当前 HTML 为基准。

人工添加的 `<span>`（含嵌套、锚点、`class`、`style`、`data-*` 及颜色强调）属于正文的一部分，更新时不得解包、删除或以“统一样式”为由移除属性。标签未闭合时应停止并报告，不能删掉标签后只保留文字。一次性更新脚本须核对当前文件与制作时的基线，基线过期即停止，不能直接把旧快照写回当前教材。验收应比较更新范围之外的 HTML，并检查人工强调在启用和关闭 JavaScript 时均保留。

首次从 Markdown 导入多个章节时，统一生成唯一标题锚点。资源校验解析 HTML 属性和 CSS，拒绝未内嵌的图片、样式及其他资源；普通参考文献链接可以保留。外部图片须先转换为 data URL，校验不会自动下载资源。

Markdown 导入采用保守校验：原生 HTML 标签必须小写（例如 `<b>`，不能写 `<B>`），组件须来自白名单；正文中的 `<style>` 块会明确报错，请复用共享样式。代码块中的标签和样式示例不受此限制。每个公式在构建时校验 `data-tex` 注入与静态 SVG 的存在，输出结构不兼容会立即报错。

Markdown 导入及网站模式共用强调解析：`**注意：**后文`、`这是**关键结论。**后文` 等中文标点边界会输出 `<strong>`。HTML 面板（包括 `CoursePanel`）内的文本也支持强调，保留原标签和属性；代码、脚本、SVG 和已渲染公式中的星号不转换。用 `\*\*字面星号\*\*` 或反引号保留语法示例。此修复只作用于 Markdown 渲染，不在默认重新打包时改写已有 HTML 正文。

<!-- readme-section: genes -->
## Gene 序列查看器

默认主题提供原生序列查看器，交互参考 [Addgene Sequence Analyzer](https://www.addgene.org/browse/sequence/260863/)。使用共享暖白纸面、青绿强调、衬线标题及深色模式，不加载外站资源。支持环形/线性图、功能注释及方向、双链序列、GC 比例、正链搜索、坐标选择、选区复制和反向互补复制。没有 JavaScript 时仍提供图谱、注释、前 600 bp 双链和可展开的完整序列。

环形图采用 SnapGene 式科学图谱排版：双线骨架、按坐标分配的非重叠轨道、带描边的弧形箭头、弧内名称与外侧引线标签、圆心质粒名称和长度。密集标签在两侧避让，不省略原注释。特征可指定 `color`（如 `"#00ff00"`），只接受六位十六进制颜色；省略时使用默认图谱配色。图谱保持白色绘图纸面，外壳仍随教材切换明暗模式。宽屏扩大地图主栏，较窄屏幕将注释列表放到图下；支持放大、缩小、适合窗口及独立横向滚动。标签和图形均可点击定位。不会从参考截图复制酶切位点、引物或其他生物学标注。

默认图谱布局由 `gene-map.mjs`、`gene-viewer.css` 和 `gene-viewer.ts` 共享维护：视口宽于 1699px 时，地图为主栏、注释列表宽 240–280px；较窄时列表移至图下。100% 图谱宽度至少为 860px，窄屏在图框内滚动；缩放为 50%–200%，每次增减 20 个百分点，“适合窗口”可完整缩入当前图框。环形图按长度生成坐标刻度，重叠特征分轨，外侧标签按至少 32 个绘图单位避让；这些为共享绘图参数，不表示生物学长度或功能变化。

已保存 HTML 的图谱是静态 SVG。默认重新打包保留该 SVG；采用新图谱布局时，应从当前 HTML 的序列、坐标及可选 `data-color` 属性生成并替换对应查看器片段，再更新共享资源，不能从历史 Markdown 重建正文。多个图谱的弧内文字路径使用独立 ID，关闭 JavaScript 仍能阅读。

在 Markdown 中使用 `gene-viewer` 代码围栏，内容为 JSON：

```gene-viewer
{
  "name": "教学序列（合成示意）",
  "sequence": "ATGCGTACGTAGCTAGCGTACGATCGATCGTACGATCGTACGATCGTACGATCGTACGATCG",
  "topology": "circular",
  "features": [
    { "name": "正向区段", "start": 5, "end": 24, "strand": 1, "description": "仅说明坐标，不代表真实功能。" },
    { "name": "跨起点区段", "start": 50, "end": 8, "strand": -1 }
  ]
}
```

`sequence` 接受单条 FASTA 或 DNA 字母（ACGT 及 IUPAC 模糊字母），忽略空白，最多 50,000 bp。`features` 可省略，最多 200 条。坐标从 **1** 开始、包含两端，均相对于输入正链；`strand` 为 `1`、`-1` 或 `0`（无方向，不绘制箭头）。仅 `circular` 允许 `start > end`，表示跨越起点；切换图谱视图不会改变实际拓扑。搜索忽略大小写和空白，仅搜索正链，IUPAC 模糊字母按字面匹配；环形序列包含跨起点匹配。双链按每段 600 bp 分页，复制使用完整选区。反向互补按钮明确转换选区，不因注释方向自动切换复制内容；剪贴板失败时显示可手动复制的文本框。

注释名称、坐标、方向和描述均由作者提供，查看器不自动预测基因、ORF、酶切位点，也不读取 SnapGene/GenBank 文件。示例序列及注释只用于说明交互。已有 HTML 可使用共享 `renderGeneViewer`（`docs/.vitepress/theme/gene-model.mjs`）生成原生片段，追加到当前 article 末尾，再默认重新打包以刷新资源。片段直接保存完整正链及注释，运行时读取当前 HTML；不把教材正文隐藏在脚本里。根目录 `example.html` 提供同风格的可打开预览。

<!-- readme-section: diagrams -->
## 原生讲解图片

在关系、流程或变化过程需要图解时，优先直接在正文中绘制内嵌 SVG；静态图无需脚本。图形属性负责几何布局，配色使用共享变量，图框、图注和按钮复用已有样式，不引入额外绘图库或依赖。每张图提供 `viewBox`、可访问名称与描述、图注，整份 HTML 的 ID 必须唯一。坐标与数值需有依据，概念示意图说明简化与非定量性质。复杂图可拆分，确保手机与深色模式可读。

下面的图默认静止，读者点击播放后展示信号沿路径移动；可暂停、继续、重置。`data-course-animation` 区域只放一个 SVG；所有 `animate`、`animateMotion`、`animateTransform` 和 `set` 必须用 `begin="indefinite"`，由共享原生脚本同时开始。不支持该结构或 SVG 动画时，控件保持隐藏。关闭 JavaScript 时动画不启动，系统要求减少动态效果时隐藏控件；页面进入后台时自动暂停。连续演示可以使用 `repeatCount="indefinite"`，设置固定周期；有限动画结束后可点击重置再播放。

```html
<figure data-course-animation>
  <svg id="signal-diagram" viewBox="0 0 360 120" role="img" aria-labelledby="signal-title" aria-describedby="signal-desc">
    <title id="signal-title">信号沿路径传播</title>
    <desc id="signal-desc">圆点从左侧输入移向右侧输出，箭头表示传播方向。示意，非定量结果。</desc>
    <defs>
      <marker id="signal-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 0 L 10 5 L 0 10 Z" fill="var(--muted)"></path>
      </marker>
    </defs>
    <path d="M 40 60 H 320" fill="none" stroke="var(--muted)" stroke-width="2" marker-end="url(#signal-arrow)"></path>
    <circle cx="40" cy="60" r="9" fill="var(--accent)">
      <animate attributeName="cx" from="40" to="320" dur="4s" begin="indefinite" repeatCount="indefinite"></animate>
    </circle>
    <text x="40" y="100" text-anchor="middle" font-size="24" fill="var(--ink)">输入</text>
    <text x="320" y="100" text-anchor="middle" font-size="24" fill="var(--ink)">输出</text>
  </svg>
  <div data-course-animation-controls hidden>
    <button class="reset" type="button" data-course-animation-play aria-controls="signal-diagram">播放 / 继续</button>
    <button class="reset" type="button" data-course-animation-pause aria-controls="signal-diagram" disabled>暂停</button>
    <button class="reset" type="button" data-course-animation-reset aria-controls="signal-diagram">重置</button>
  </div>
  <figcaption>从左向右读：输入 → 传播 → 输出。圆点表示信号，箭头表示方向；示意，非定量结果，4 秒周期仅为方便观察。</figcaption>
</figure>
```

只需要静态图时，移除示例中的 `animate`、控件和 `data-course-animation` 属性，保留 SVG 与图注。动画起点与静态属性保持一致；过程中的关键步骤和结论需同时用文字或静态分步图说明。更复杂的参数演示可以在独立区域使用原生 JavaScript；Canvas 绘图需提供静态 SVG/表格和文字替代。

SVG 的 `<use>`、`<image>` 和绘图属性只能引用内嵌资源；箭头、渐变、滤镜等使用当前文件中的 `#id` / `url(#id)`，不得引用外部 SVG 文件。资源校验也检查动画对链接、填充和滤镜等属性的修改，不会自动下载资源。默认重新打包原样保留 SVG 和图注；在已有教材中追加图解仍只追加到当前 `<article>` 末尾。

浏览器验收时，检查初始图、播放后的实际变化、暂停与继续、重置、键盘操作、关闭 JavaScript、减少动态效果、离线资源请求、深色模式和窄屏布局。实现参考：[SVG 动画控制](https://developer.mozilla.org/en-US/docs/Web/API/SVGSVGElement)、[启动动画](https://developer.mozilla.org/en-US/docs/Web/API/SVGAnimationElement/beginElement)、[SVG 本地与资源引用](https://developer.mozilla.org/en-US/docs/Web/SVG/Guides/Linking)。

<!-- readme-section: annotations -->
## 高亮与阅读笔记

新导出的独立 HTML 提供“笔记”入口。选中正文后，附近出现紧凑工具条：新选区的色点不预选颜色，点四色色点即用当前笔划线；点荧光笔或下划线图标时，新标记使用默认黄色，已有标记保留原色。新标记不沿用上次颜色，点“笔记”就近输入。点已有划线可改色、切换标记方式、添加笔记或删除。选区支持跨行内标签和跨段落；工具条可用 1–4 选色、N 写笔记，也保留 Ctrl+Alt+H / Ctrl+Alt+N。公式图形、交互实验和控件不作为文字批注目标。

再次选中同一位置的完整标记范围时，工具条显示已有颜色和标记方式；改色或切换高亮/下划线会更新原记录，保留笔记，点“笔记”会打开原笔记。重复使用相同颜色和标记方式不新增记录或撤销步骤。相同文字出现在不同位置，或只选择部分重叠范围时，分别保留各自的批注。

笔记在所有屏幕上统一显示在对应段落下方，默认展开，可用段落笔记角标折叠。同一段的多条笔记放在一起，为笔记预留空间，后文顺延。笔记直接在卡片里编辑，停顿后自动保存，点击空白、Esc 或 Ctrl/⌘+Enter 收起编辑；输入时保留光标，空笔记退回为划线。仅划线不占用段落笔记区。

笔记支持 `**粗体**`、`$E=mc^2 行内公式和 `$\sum_{i=1}^{n}x_i$` 独立公式，也可用反引号保留代码原样。编辑时保留原始语法并预览效果，段落笔记和汇总面板使用相同渲染。JSON 和 Markdown 导出保留粗体及 TeX 源码。未闭合或不支持的公式显示原文；HTML、链接与图片语法不执行。公式使用现有依赖中的 MathJax，脚本、字形和许可证内嵌，断网也可渲染；只启用基础与 AMS 数学包，并[过滤公式中的链接及样式](https://docs.mathjax.org/en/v3.2/options/safe.html)。

清单的 `noteMath` 默认为 `"auto"`，仅在正文含公式时打包批注 MathJax。设为 `true` 可在无公式教材中启用批注公式渲染。设为 `false` 时批注显示并导出 TeX 源码，正文的静态公式依旧可读。

“笔记”面板用于按章节汇总和回看，提供“全部 / 我的笔记 / 划线”、搜索、颜色筛选、点击定位原文和原位编辑。导入、导出、撤销及存储说明收在“更多操作”中。手机汇总面板使用可关闭的抽屉。

每份教材最多保留 2000 条有效批注（划线和笔记合计）；删除后立即释放有效额度。删除记录仍随 JSON 备份保留，用于合并时防止较旧备份恢复已删除内容，不占有效额度。备份文件仍有大小限制，浏览器存储容量也受浏览器约束。

批注保存在当前浏览器。“更多操作”可导出或导入 JSON 备份，也可导出 Markdown。导出前会保存当前输入，导入会合并同一教材的记录。菜单显示当前页面可访问的批注存储估算值，以及本教材上次发起 JSON 导出的时间。移动或重命名 HTML、清理浏览器数据或换设备前，先导出 JSON 并确认文件已保存。`file://` 下的存储范围由浏览器决定；存储失败时，当前页仍可导出。

阅读工具栏提供参考栏、笔记和主题入口。主题选择随浏览器存储保留，跟随系统时实时响应系统变化。关闭 JavaScript 时使用系统偏好。找不到原文的批注可点击“重新绑定到选区”，选择新正文并在选区工具条确认。

导出器写入稳定的教材标识，默认重新打包保留正文，笔记仍使用相同标识。选区同时保存原文及前后文；正文前面新增文字后会尝试重新定位，找不到或存在歧义时，在列表中保留笔记并提示无法定位，不猜测新的位置。不同教材的 JSON 会拒绝导入。已有教材运行默认 `build:standalone <topic>` 即可添加批注功能。

交互参考 [EasyRead](https://github.com/Edwardxlai/easyread/tree/ac031c7041836ca157b8b3ce178204f48e923124)，本项目使用独立编写的原生模块实现。支持时使用 [CSS Custom Highlight API](https://developer.mozilla.org/en-US/docs/Web/API/CSS_Custom_Highlight_API)，其他浏览器使用临时文字标记；所需脚本和样式都内嵌在单文件中。

<!-- readme-section: language -->
## 语言

**正文语言不受限制**，中文、英文或其他语言均可：构建器不判断正文语言，也不翻译正文，资源校验只检查是否内联。正文使用共享无衬线字体栈，标题使用 Georgia、Times New Roman、宋体等衬线回退，均支持拉丁字母与汉字。

主题清单可指定 `"lang": "en"`，默认 `zh-CN`。首次导入时，它设置 `<html lang>` 和导出外壳的目录标题、导航标签、展开/收起按钮、表格与复制按钮标签。共享文案支持中文和英文；其他有效语言标记使用英文外壳，不翻译正文。

默认重新打包保留已有 HTML 的正文与 `lang`，不会改写人工修订的目录或表格。已有文件可直接修改 `<html lang>`、目录文本及按钮的 `data-expand-label` / `data-collapse-label`；复制按钮已有的 `aria-label` 也会保留。

Gene 查看器按教材语言生成静态文案，交互反馈读取当前页面的 `<html lang>`。直接生成原生片段时，把教材语言作为 `renderGeneViewer(input, lang)` 的第二个参数。若要翻译已有查看器的静态标签，用当前 HTML 中的数据重新生成该片段，替换后再刷新资源。

内置实验 OmicsLab、ComputerLab、GradientDemo 和网站组件 CourseOutline 的内容仍为中文，实验不会自动翻译；`OmicsLab.vue` 的数字格式仍使用 `zh-CN`。网站模式的语言、标题与导航由 `docs/.vitepress/config.mts` 单独配置。

<!-- readme-section: delivery -->
## 本地交付

独立教材输出为 `dist/<topic>.html`，可直接编辑并离线使用。可选 VitePress 网站输出为 `docs/.vitepress/dist/`；本地构建路径通过环境变量 `SITE_BASE` 设置，域名根目录使用 `/`，子目录使用对应的路径。
