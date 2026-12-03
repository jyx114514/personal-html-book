import { createHash } from 'node:crypto'
import { parseHtml, descendants, attribute, attrValue, nodeText, applyEdits, escapeHtml } from './html-utils.mjs'
import { buildOutlineTree, renderOutlineTree, outlineExcludedClasses } from '../docs/.vitepress/theme/outline-model.mjs'

const hasClass = (node, name) => attrValue(node, 'class')?.split(/\s+/).includes(name)
const inside = (node, parent) => node.loc.start.offset >= parent.loc.start.offset && node.loc.end.offset <= parent.loc.end.offset
const elements = node => descendants(node).filter(child => child.type === 1)

function contentRange(node) {
  const opening = /^<(?:[^>"']|"[^"]*"|'[^']*')*>/.exec(node.loc.source)?.[0]
  const closing = /<\/[^>]+>$/i.exec(node.loc.source)?.[0]
  if (!opening || !closing) throw new Error(`缺少显式闭合标签：${node.tag}`)
  return { start: node.loc.start.offset + opening.length, end: node.loc.end.offset - closing.length }
}

function byId(nodes) {
  const ids = new Map()
  for (const node of nodes) {
    const id = attrValue(node, 'id')
    if (!id) continue
    if (ids.has(id)) throw new Error(`正文中包含重复 ID：${id}`)
    ids.set(id, node)
  }
  return ids
}

function articleIn(nodes) {
  const articles = nodes.filter(node => node.tag.toLowerCase() === 'article' && hasClass(node, 'vp-doc'))
  if (articles.length !== 1) throw new Error('局部更新要求唯一的 article.vp-doc。')
  return articles[0]
}

function outlineItems(article, savedNav, preserveLabels) {
  const nodes = elements(article)
  const excluded = nodes.filter(node => attribute(node, 'data-course-component') || node.tag === 'template' ||
    attrValue(node, 'data-course-outline') === 'exclude' || outlineExcludedClasses.some(name => hasClass(node, name)))
  const included = nodes.filter(node => !excluded.some(parent => inside(node, parent)))
  const ids = byId(included)
  const records = new Map(included.filter(node => /^h[2-6]$/i.test(node.tag) && attrValue(node, 'id')).map(node => [
    node, { href: '#' + attrValue(node, 'id'), title: nodeText(node).replace(/\u200b/g, '').trim(), level: Number(node.tag.slice(1)) },
  ]))
  const sources = nodes.filter(node => hasClass(node, 'course-outline-source'))
  for (const nav of [savedNav, ...sources].filter(Boolean)) {
    for (const link of elements(nav).filter(node => node.tag === 'a')) {
      const href = attrValue(link, 'href')
      if (!href?.startsWith('#')) continue
      let id = href.slice(1)
      try { id = decodeURIComponent(id) } catch { /* 保留原始 ID。 */ }
      const target = ids.get(id)
      if (!target || (nav === savedNav && !preserveLabels && records.has(target))) continue
      records.set(target, { href, title: nodeText(link).trim(), level: records.get(target)?.level ?? 2 })
    }
  }
  return [...records.entries()].sort(([a], [b]) => a.loc.start.offset - b.loc.start.offset).map(([, item]) => item)
}

export function renderArticleOutline(article, nav, preserveLabels) {
  return renderOutlineTree(buildOutlineTree(outlineItems(article, nav, preserveLabels)))
}

export function syncOutline(body, preserveLabels = false) {
  const nodes = elements(parseHtml(body))
  const nav = byId(nodes).get('course-outline-links')
  const article = articleIn(nodes)
  if (!nav || nav.tag.toLowerCase() !== 'nav' || inside(nav, article)) throw new Error('局部更新要求正文外的 nav#course-outline-links。')
  return applyEdits(body, [{ ...contentRange(nav), text: `<ol>\n${renderArticleOutline(article, nav, preserveLabels)}\n    </ol>` }])
}

export function appendArticle(body, fragment) {
  const nodes = elements(parseHtml(body))
  const used = new Set(byId(nodes).keys())
  const appendix = elements(parseHtml(fragment))
  const ids = byId(appendix), changed = new Map()
  for (const id of ids.keys()) {
    if (!used.has(id)) { used.add(id); continue }
    let suffix = 2
    while (used.has(`${id}-${suffix}`) || ids.has(`${id}-${suffix}`)) suffix++
    const next = `${id}-${suffix}`
    changed.set(id, next)
    used.add(next)
  }
  const edits = []
  for (const node of appendix) {
    for (const prop of node.props) {
      if (prop.type !== 6 || !prop.value) continue
      const name = prop.name.toLowerCase()
      const value = prop.value.content
      let next = name === 'id' ? changed.get(value) ?? value : value
      if (['href', 'xlink:href'].includes(name) && value.startsWith('#')) {
        let id = value.slice(1)
        try { id = decodeURIComponent(id) } catch { /* 保留原始 ID。 */ }
        if (changed.has(id)) next = '#' + encodeURIComponent(changed.get(id))
      }
      if (['for', 'headers', 'aria-activedescendant', 'aria-labelledby', 'aria-describedby', 'aria-controls', 'aria-owns'].includes(name)) {
        next = value.replace(/\S+/g, id => changed.get(id) ?? id)
      }
      if (name !== 'id') next = next.replace(/url\(\s*(['"]?)#([^)'"]+)\1\s*\)/g, (raw, quote, id) =>
        changed.has(id.trim()) ? `url(${quote}#${changed.get(id.trim())}${quote})` : raw)
      if (next !== value) edits.push({ start: prop.value.loc.start.offset, end: prop.value.loc.end.offset, text: `"${escapeHtml(next)}"` })
    }
  }
  const end = contentRange(articleIn(nodes)).end
  const appended = applyEdits(fragment, edits)
  return syncOutline(body.slice(0, end) + '\n' + appended.trimEnd() + '\n' + body.slice(end), true)
}

export const texFingerprint = tex => createHash('sha256').update(tex.replace(/\r\n/g, '\n')).digest('hex')

export function syncMath(body, renderer, env) {
  const edits = []
  const article = articleIn(elements(parseHtml(body)))
  for (const formula of elements(article).filter(node => node.tag === 'mjx-container' && attribute(node, 'data-tex'))) {
    const tex = attrValue(formula, 'data-tex') ?? ''
    const hash = texFingerprint(tex)
    const mark = attribute(formula, 'data-course-tex-hash')
    if (mark?.value?.content === hash) continue
    const type = attrValue(formula, 'display') === 'true' ? 'math_block' : 'math_inline'
    const rendered = renderer.renderer.rules[type]([{ content: tex }], 0, renderer.options, env)
    if (/data-mjx-error\b|<merror\b/i.test(rendered)) throw new Error('公式渲染失败，请检查 data-tex。')
    const replacement = elements(parseHtml(rendered)).find(node => node.tag === 'mjx-container')
    const generatedChildren = node => node.children.filter(child => ['svg', 'mjx-assistive-mml'].includes(child.tag))
    if (!replacement) throw new Error('公式渲染结果缺少 MathJax 容器。')
    const fresh = generatedChildren(replacement), previous = generatedChildren(formula)
    if (fresh.filter(node => node.tag === 'svg').length !== 1 || previous.filter(node => node.tag === 'svg').length !== 1) {
      throw new Error('局部同步公式需要唯一的静态 MathJax SVG。')
    }
    for (const old of previous) {
      const current = fresh.find(node => node.tag === old.tag)
      if (current && old.loc.source !== current.loc.source) edits.push({ start: old.loc.start.offset, end: old.loc.end.offset, text: current.loc.source })
    }
    const missing = fresh.filter(node => !previous.some(old => old.tag === node.tag))
    const insertion = missing.map(node => node.loc.source).join('')
    if (insertion) {
      const end = contentRange(formula).end
      edits.push({ start: end, end, text: insertion })
    }
    const start = formula.loc.start.offset + '<mjx-container'.length
    edits.push(mark
      ? { start: mark.loc.start.offset, end: mark.loc.end.offset, text: `data-course-tex-hash="${hash}"` }
      : { start, end: start, text: ` data-course-tex-hash="${hash}"` })
  }
  return applyEdits(body, edits)
}

export function syncCode(body, id, renderer, env) {
  const nodes = elements(parseHtml(body))
  const article = articleIn(nodes)
  const selected = byId(nodes).get(id)
  if (!selected || !inside(selected, article)) throw new Error(`未找到正文代码块 ID：${id}`)
  const blocks = [selected, ...elements(selected)].filter(node => node.tag === 'code' &&
    nodes.some(parent => parent.tag === 'pre' && inside(node, parent)))
  if (blocks.length !== 1) throw new Error(`代码块 ${id} 必须对应唯一的 pre > code。`)
  const code = blocks[0]
  const languages = nodes.filter(node => inside(code, node)).reverse().flatMap(node => (attrValue(node, 'class') ?? '').split(/\s+/))
  const language = languages.find(name => /^language-[\w+-]+$/.test(name))?.slice(9)
  if (!language || ['text', 'txt', 'plain'].includes(language)) throw new Error(`请为代码块 ${id} 设置真实的 language-* 类。`)
  // 标准 Shiki token 可以重建，带自定义属性或结构的代码标记需要人工保留。
  const plainToken = node => node.type === 2 || (node.tag === 'span' && node.props.every(prop =>
    prop.type === 6 && (prop.name === 'class' && prop.value?.content === 'line' ||
      prop.name === 'style' && /^(?:--shiki-(?:light|dark)(?:-[a-z-]+)?:[^;]*;?)+$/i.test(prop.value?.content ?? ''))) &&
    node.children.every(plainToken))
  if (!code.children.every(plainToken)) throw new Error(`代码块 ${id} 含人工标签或样式，请保留原标记并单独处理。`)
  const source = nodeText(code).replace(/\r\n/g, '\n')
  const fence = '`'.repeat(Math.max(3, ...[...source.matchAll(/`+/g)].map(match => match[0].length + 1)))
  const html = renderer.render(`${fence}${language}\n${source}\n${fence}\n`, env)
  const highlighted = elements(parseHtml(html)).find(node => node.tag === 'code')
  if (!highlighted || nodeText(highlighted) !== source || (source.trim() && !/--shiki-/.test(highlighted.loc.source))) {
    throw new Error(`代码块 ${id} 无法用 Shiki 无损刷新，请检查代码语言和格式。`)
  }
  const range = contentRange(highlighted)
  return applyEdits(body, [{ ...contentRange(code), text: html.slice(range.start, range.end) }])
}
