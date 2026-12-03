import { createRequire } from 'node:module'
import { randomUUID } from 'node:crypto'
import { readFile, writeFile, mkdir, access, readdir, rm, mkdtemp, unlink, rmdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { build } from 'vite'
import vue from '@vitejs/plugin-vue'
import { createMarkdownRenderer } from 'vitepress'
import { assertStandaloneResources } from './standalone-validation.mjs'
import { renderMathWithTex } from './standalone-math.mjs'
import { courseMarkdown } from './course-markdown.mjs'
import { courseUi } from '../docs/.vitepress/theme/course-ui.mjs'
import { labs } from '../docs/.vitepress/theme/labs-registry.mjs'
import { parseHtml, extractBody, escapeStyleEnd, escapeHtml as escape, applyEdits } from './html-utils.mjs'
import { clientSourceHash, loadClientBundle, writeAtomic } from './standalone-cache.mjs'
import { appendArticle, renderArticleOutline, syncOutline, syncMath, syncCode, texFingerprint } from './standalone-edits.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const generated = path.join(root, '.standalone')
const dist = path.join(root, 'dist')
const args = process.argv.slice(2)
// pnpm may forward the separator used in older command examples.
if (args[0] === '--') args.shift()
function fail(message) {
  console.error(`独立 HTML 构建失败：${message}`)
  process.exit(1)
}
let options, topics, chapterPath
try {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: {
    all: { type: 'boolean' }, 'from-markdown': { type: 'boolean' }, append: { type: 'boolean' },
    'sync-outline': { type: 'boolean' }, 'sync-math': { type: 'boolean' }, 'sync-code': { type: 'string', multiple: true },
  } })
  options = values
  topics = positionals
  if (options.append) {
    if (topics.length !== 2 || !/\.md$/i.test(topics[1])) throw new Error('用法：pnpm run append:standalone <topic> <chapter.md>')
    chapterPath = path.resolve(topics.pop())
  }
  const localEdit = options.append || options['sync-outline'] || options['sync-math'] || options['sync-code']
  if (localEdit && (options.all || options['from-markdown'] || topics.length !== 1)) {
    throw new Error('局部更新需要指定一个已有主题，并且不能与 --all 或 --from-markdown 同时使用。')
  }
} catch (error) { fail(error.message) }
const fromMarkdown = options['from-markdown']
const localEdit = chapterPath || options['sync-outline'] || options['sync-math'] || options['sync-code']
const backupRoot = path.join(root, 'internal', 'html-export-backups')
await mkdir(dist, { recursive: true })
if (!topics.length || options.all) {
  topics = [...new Set([...topics, ...(await readdir(dist)).filter(name => name.endsWith('.html')).map(name => name.slice(0, -5))])]
  if (!topics.length) fail('dist/ 中没有已有主题。新克隆不包含教材数据；请先准备 content/<topic>/manifest.json 及清单中的 Markdown 章节，然后运行 pnpm run build:standalone <topic>。')
}
const manifests = new Map()
for (const topic of topics) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(topic)) fail(`Invalid topic: ${topic}`)
  const manifestPath = path.join(root, 'content', topic, 'manifest.json')
  let manifest
  try {
    manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') fail(`未找到 content/${topic}/manifest.json。请先准备或恢复主题清单；首次导入还需要清单中的 Markdown 章节。`)
    fail(`无法读取 content/${topic}/manifest.json：${error.message}`)
  }
  if (!manifest || manifest.topic !== topic || typeof manifest.title !== 'string' || !manifest.title || manifest.output !== `${topic}.html`) fail(`Invalid manifest: content/${topic}/manifest.json`)
  try { manifest.lang = new Intl.Locale(manifest.lang ?? 'zh-CN').toString() }
  catch { fail(`Invalid lang: content/${topic}/manifest.json`) }
  if (manifest.noteMath !== undefined && ![true, false, 'auto'].includes(manifest.noteMath)) fail(`Invalid noteMath: content/${topic}/manifest.json`)
  if (manifest.resourceBackupLimit !== undefined && (!Number.isSafeInteger(manifest.resourceBackupLimit) || manifest.resourceBackupLimit < 1)) fail(`Invalid resourceBackupLimit: content/${topic}/manifest.json`)
  manifests.set(topic, manifest)
}
await mkdir(generated, { recursive: true })

let renderLab
const labNames = Object.keys(labs)
const labImports = names => names.map(name => `import ${name} from '../docs/.vitepress/theme/components/${name}.vue'`)
async function getLabRenderer() {
  if (renderLab) return renderLab
  const basename = path.join(generated, `labs-${randomUUID()}`)
  const entry = basename + '.ts'
  const target = basename + '.mjs'
  await writeFile(entry, `import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
${labImports(labNames).join('\n')}
const labs = { ${labNames.join(', ')} }
export async function renderLab(name, mode) { return renderToString(createSSRApp(labs[name], mode ? { mode } : {})) }
`)
  try {
    const result = await build({ root, configFile: false, plugins: [vue()],
      build: { ssr: entry, write: false, minify: false, rollupOptions: { output: { inlineDynamicImports: true } } } })
    const chunk = result.output.find(file => file.type === 'chunk')
    await writeFile(target, chunk.code)
    renderLab = (await import(pathToFileURL(target).href)).renderLab
    return renderLab
  } finally {
    await Promise.all([rm(entry, { force: true }), rm(target, { force: true })])
  }
}

const nativeEnhancements = [
  { marker: 'data-course-animation', module: 'diagrams', mount: 'mountDiagrams' },
  { marker: 'data-gene-viewer', module: 'gene-viewer', mount: 'mountGeneViewers' },
]
const clientBundles = new Map()
const sourceHash = clientSourceHash(root)
async function getClientBundle(body, noteMath) {
  const used = new Set()
  const markers = new Set()
  let bodyMath = false
  function collect(node) {
    // 模板内容不属于浏览器可直接挂载的页面节点。
    if (node.tag?.toLowerCase() === 'template') return
    for (const prop of node.props ?? []) {
      if (prop.type !== 6) continue
      const attribute = prop.name.toLowerCase()
      markers.add(attribute)
      if (attribute === 'data-course-component' && Object.hasOwn(labs, prop.value?.content)) used.add(prop.value.content)
      if (attribute === 'data-tex' && prop.value?.content) bodyMath = true
    }
    if (['mjx-container', 'math'].includes(node.tag?.toLowerCase())) bodyMath = true
    for (const child of node.children ?? []) collect(child)
  }
  collect(parseHtml(body, { parseMode: 'html' }))
  const names = labNames.filter(name => used.has(name))
  const enhancements = nativeEnhancements.filter(({ marker }) => markers.has(marker))
  const withNoteMath = noteMath === true || (noteMath !== false && bodyMath)
  const key = [...names, ...enhancements.map(({ module }) => module), ...(withNoteMath ? ['note-math'] : [])].join('-') || 'native'
  if (clientBundles.has(key)) return clientBundles.get(key)
  const bundle = await loadClientBundle(path.join(generated, 'cache'), await sourceHash, key, async () => {
    const entry = path.join(generated, `client-${randomUUID()}.ts`)
    const mathRequire = withNoteMath && createRequire(import.meta.resolve('markdown-it-mathjax3'))
    const mathRoot = mathRequire ? path.dirname(mathRequire.resolve('mathjax-full/package.json')) : undefined
    const mathLicense = mathRoot ? `/*! MathJax · Copyright (c) 2017-2022 The MathJax Consortium\n${await readFile(path.join(mathRoot, 'LICENSE'), 'utf8')}\n*/` : undefined
    await writeFile(entry, [
      "import { mountStandalone } from '../standalone/main'",
      ...enhancements.map(({ module, mount }) => `import { ${mount} } from '../docs/.vitepress/theme/${module}'`),
      ...(withNoteMath ? ["import { renderNoteMath } from '../standalone/annotation-math.mjs'"] : []),
      ...(names.length ? [
        "import { createSSRApp } from 'vue'",
        ...labImports(names),
        `const labs = { ${names.join(', ')} }
for (const island of Array.from(document.querySelectorAll<HTMLElement>('[data-course-component]'))) {
  const name = island.dataset.courseComponent as keyof typeof labs
  if (!Object.hasOwn(labs, name)) continue
  createSSRApp(labs[name], island.dataset.mode ? { mode: island.dataset.mode } : {}).mount(island)
}`,
      ] : []),
      `mountStandalone([${enhancements.map(({ mount }) => mount).join(', ')}]${withNoteMath ? ', renderNoteMath' : ''})`,
    ].join('\n'))
    try {
      const client = await build({
        root, configFile: false, plugins: [vue()],
        resolve: { alias: mathRoot ? { 'mathjax-full': mathRoot } : {} },
        define: { 'process.env.NODE_ENV': JSON.stringify('production') },
        build: { write: false, assetsInlineLimit: 10000000, cssCodeSplit: false,
          lib: { entry, name: 'CourseInteractions', formats: ['iife'] },
          rollupOptions: { output: { inlineDynamicImports: true, banner: mathLicense } } },
      })
      const outputs = (Array.isArray(client) ? client : [client]).flatMap(result => result.output)
      const chunks = outputs.filter(file => file.type === 'chunk')
      if (chunks.length !== 1 || outputs.some(file => file.type === 'asset' && !file.fileName.endsWith('.css'))) throw new Error('Unbundled resources')
      return {
        js: chunks[0].code.replace(/<\/script/gi, '<\\/script'),
        css: outputs.filter(file => file.type === 'asset').map(file => file.source).join('\n'),
      }
    } finally {
      await rm(entry, { force: true })
    }
  })
  clientBundles.set(key, bundle)
  return bundle
}
let renderer
async function markdownRenderer() {
  // VitePress caches the renderer: install extensions once for a multi-topic export.
  if (!renderer) {
    renderer = await createMarkdownRenderer(root, { math: true })
    renderer.use(courseMarkdown)
    renderer.core.ruler.push('course-no-author-style', state => {
      const hasStyle = tokens => tokens.some(token =>
        (token.type.startsWith('html_') && /<style\b/i.test(token.content)) || (token.children && hasStyle(token.children)))
      if (hasStyle(state.tokens)) throw new Error(`content/${state.env.courseTopic}：Markdown 中不允许 <style> 块；请复用共享样式，不得编写单页专属 CSS。`)
    })
    const tableOpen = renderer.renderer.rules.table_open || ((tokens, index, options, env, self) => self.renderToken(tokens, index, options))
    const tableClose = renderer.renderer.rules.table_close || ((tokens, index, options, env, self) => self.renderToken(tokens, index, options))
    renderer.renderer.rules.table_open = (...args) => `<div class="course-table-scroll" role="region" aria-label="${escape(courseUi(args[3].courseLang).table)}" tabindex="0">${tableOpen(...args)}`
    renderer.renderer.rules.table_close = (...args) => `${tableClose(...args)}</div>`
    for (const type of ['math_inline', 'math_block']) {
      const rule = renderer.renderer.rules[type]
      if (typeof rule !== 'function') throw new Error(`Missing MathJax renderer: ${type}`)
      renderer.renderer.rules[type] = (...args) => {
        const tex = args[0][args[1]].content
        return renderMathWithTex(rule(...args), escape(tex), args[3].courseMathStyles, type)
          .replace('<mjx-container ', `<mjx-container data-course-tex-hash="${texFingerprint(tex)}" `)
      }
    }
  }
  return renderer
}
async function renderChapter(text, env) {
  const markdown = await markdownRenderer()
  // A single render gives the anchor plugin a book-wide slug namespace.
  let article = markdown.render(text, env) + '\n'
  const replacements = []
  async function convert(node) {
    if (node.type === 1 && (node.tag === 'CoursePanel' || Object.hasOwn(labs, node.tag))) {
      const attrs = new Map(node.props.map(prop => {
        if (prop.type !== 6) throw new Error('组件只支持静态属性：' + node.tag)
        return [prop.name, prop.value?.content ?? '']
      }))
      const raw = node.loc.source
      if (node.tag === 'CoursePanel') {
        if (!attrs.has('title') || [...attrs.keys()].some(key => key !== 'title')) throw new Error('CoursePanel 需要静态 title 属性')
        const openEnd = raw.match(/^<(?:[^>"']|"[^"]*"|'[^']*')*>/)?.[0].length
        if (!openEnd || !raw.endsWith('</CoursePanel>')) throw new Error('CoursePanel 需要闭合标签')
        replacements.push({ start: node.loc.start.offset, end: node.loc.start.offset + openEnd, text: '<section class="course-panel"><div class="course-panel__title">' + escape(attrs.get('title')) + '</div>' })
        replacements.push({ start: node.loc.end.offset - '</CoursePanel>'.length, end: node.loc.end.offset, text: '</section>' })
      } else {
        const mode = attrs.get('mode')
        const { modes } = labs[node.tag]
        if ([...attrs.keys()].some(key => key !== 'mode') || (modes.length ? !modes.includes(mode) : mode !== undefined)) throw new Error('Invalid mode for ' + node.tag + ': ' + String(mode))
        if (node.children.length) throw new Error('实验组件不接受正文：' + node.tag)
        const render = await getLabRenderer()
        replacements.push({ start: node.loc.start.offset, end: node.loc.end.offset, text: '<div data-course-component="' + node.tag + '"' + (mode ? ' data-mode="' + mode + '"' : '') + '>' + await render(node.tag, mode) + '</div>' })
      }
    }
    for (const child of node.children ?? []) await convert(child)
  }
  await convert(parseHtml(article, { parseMode: 'html' }))
  article = applyEdits(article, replacements)
  article = article.replace(/\s+v-pre=""/g, '')
  if (/<\/?[A-Z][A-Za-z]*\b/.test(article)) throw new Error('Unconverted component in article；Markdown 导入仅允许小写原生 HTML 标签（例如 <b>）；组件须使用构建器白名单。')
  return article
}

async function importMarkdown(topic, manifest) {
  const ui = courseUi(manifest.lang)
  const source = path.join(root, 'content', topic)
  if (!Array.isArray(manifest.chapters) || !manifest.chapters.length || new Set(manifest.chapters).size !== manifest.chapters.length) throw new Error('Invalid chapters')
  const chapters = []
  const mathStyles = new Set()
  for (const chapter of manifest.chapters) {
    const target = path.resolve(source, chapter)
    if (!target.startsWith(source + path.sep) || !target.endsWith('.md')) throw new Error('Invalid chapter path')
    await access(target)
    chapters.push(await readFile(target, 'utf8'))
  }
  const article = await renderChapter(chapters.join('\n\n'), { courseTopic: topic, courseLang: manifest.lang, courseMathStyles: mathStyles })
  const nav = renderArticleOutline(parseHtml(article))
  const body = `<main class="textbook course-shell">
  <aside class="course-outline" aria-label="${escape(ui.outline)}">
    <div class="outline-heading">${escape(ui.heading)}</div>
    <button class="outline-toggle" type="button" aria-expanded="false" aria-controls="course-outline-links" data-expand-label="${escape(ui.expand)}" data-collapse-label="${escape(ui.collapse)}">${escape(ui.expand)}</button>
    <nav id="course-outline-links" aria-label="${escape(ui.navigation)}"><ol>
${nav}
    </ol></nav>
  </aside>
  <div class="course-body">
    <article class="vp-doc">
${article}
    </article>
  </div>
</main>`
  return { body, mathCss: [...mathStyles].join('\n') }
}

for (const topic of topics) {
  const manifest = manifests.get(topic)
  const target = path.join(dist, manifest.output)
  let previous
  try { previous = await readFile(target, 'utf8') } catch (error) { if (error.code !== 'ENOENT') throw error }
  const existingBody = previous === undefined ? undefined : extractBody(previous, manifest.output)
  if (existingBody === undefined && localEdit) fail(`未找到可局部更新的 dist/${manifest.output}。`)
  let body, mathCss, title, lang
  if (existingBody && !fromMarkdown) {
    body = existingBody
    mathCss = previous.match(/<style id="course-math-styles">([\s\S]*?)<\/style>/)?.[1] ?? ''
    title = previous.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? escape(manifest.title)
    const htmlNode = parseHtml(previous, { parseMode: 'html' }).children.find(node => node.tag === 'html')
    const currentLang = htmlNode?.props.find(prop => prop.type === 6 && prop.name === 'lang')?.value?.content ?? manifest.lang
    lang = escape(currentLang)
    const styles = new Set()
    const env = { courseTopic: topic, courseLang: currentLang, courseMathStyles: styles }
    if (chapterPath) body = appendArticle(body, await renderChapter(await readFile(chapterPath, 'utf8'), env))
    if (options['sync-outline']) body = syncOutline(body)
    if (options['sync-math']) body = syncMath(body, await markdownRenderer(), env)
    for (const id of options['sync-code'] ?? []) body = syncCode(body, id, await markdownRenderer(), env)
    for (const style of styles) if (!mathCss.includes(style)) mathCss += (mathCss ? '\n' : '') + style
  } else {
    ;({ body, mathCss } = await importMarkdown(topic, manifest))
    title = escape(manifest.title)
    lang = escape(manifest.lang)
  }
  const { js, css } = await getClientBundle(body, manifest.noteMath)
  const html = `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="course-body-format" content="native-html-v1">
  <meta name="course-topic" content="${topic}">
  <title>${title}</title>
  <style id="course-design-system">${escapeStyleEnd(css)}</style>
  <style id="course-math-styles">${escapeStyleEnd(mathCss)}</style>
</head>
<body>
<!-- 正文权威版本：直接编辑下方 HTML；默认重新导出保留这里的修改。 -->
<!-- course:body:start -->
${body}
<!-- course:body:end -->
  <script id="course-interactions">${js}</script>
</body>
</html>
`
  assertStandaloneResources(html)
  if (html === previous) {
    console.log(`Unchanged dist/${manifest.output}`)
    continue
  }
  const routinePrefix = `refresh-${topic}--`
  const routine = !fromMarkdown && !localEdit
  await writeAtomic(target, html, async () => {
    const current = await readFile(target, 'utf8').catch(error => {
      if (error.code !== 'ENOENT') throw error
    })
    if (current !== previous) throw new Error(`构建期间文件已修改：${manifest.output}`)
    if (previous !== undefined) {
      await mkdir(backupRoot, { recursive: true })
      const backup = await mkdtemp(path.join(backupRoot, (routine ? routinePrefix : '') + new Date().toISOString().replace(/[:.]/g, '-') + '-'))
      await writeFile(path.join(backup, manifest.output), previous)
      if (await readFile(target, 'utf8') !== previous) throw new Error(`备份期间文件已修改：${manifest.output}`)
    }
  })
  if (previous !== undefined && routine && manifest.resourceBackupLimit) {
    const directories = await readdir(backupRoot, { withFileTypes: true })
    const old = directories
      .filter(entry => entry.isDirectory() && entry.name.startsWith(routinePrefix))
      .map(entry => entry.name).sort().reverse().slice(manifest.resourceBackupLimit)
    for (const name of old) {
      const directory = path.join(backupRoot, name)
      const files = await readdir(directory, { withFileTypes: true })
      if (files.length !== 1 || files[0].name !== manifest.output || !files[0].isFile()) continue
      await unlink(path.join(directory, manifest.output))
      await rmdir(directory)
    }
  }
  console.log(`Built dist/${manifest.output} (${Buffer.byteLength(html)} bytes; ${existingBody && !fromMarkdown ? 'preserved editable HTML body' : 'imported Markdown to native HTML'})`)
}
