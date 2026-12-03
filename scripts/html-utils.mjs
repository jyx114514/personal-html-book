import { createRequire } from 'node:module'

const require = createRequire(import.meta.resolve('vue/compiler-sfc'))
const { parse } = require('@vue/compiler-dom')

export const parseHtml = html => parse(html, { parseMode: 'html' })
export const descendants = node => (node.children ?? []).flatMap(child => [child, ...descendants(child)])
export const attribute = (node, name) => node.props?.find(prop => prop.type === 6 && prop.name.toLowerCase() === name)
export const attrValue = (node, name) => attribute(node, name)?.value?.content
export const escapeHtml = text => text.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]))
export const nodeText = node => node.type === 2 ? node.content : (node.children ?? []).map(nodeText).join('')
export const applyEdits = (html, edits) => edits.sort((a, b) => b.start - a.start).reduce(
  (source, { start, end, text }) => source.slice(0, start) + text + source.slice(end), html)

export function extractBody(html, source = '独立 HTML') {
  const startMarker = '<!-- course:body:start -->', endMarker = '<!-- course:body:end -->'
  const start = html.indexOf(startMarker), end = html.indexOf(endMarker)
  if (start < 0 || end <= start || start !== html.lastIndexOf(startMarker) || end !== html.lastIndexOf(endMarker)) {
    throw new Error(`正文保护标记缺失、重复或顺序错误：${source}；请恢复唯一且有序的 course:body:start/end 标记后重试。`)
  }
  const body = html.slice(start + startMarker.length, end).replace(/^\r?\n|\r?\n$/g, '')
  if (!body.trim()) throw new Error(`正文保护标记之间为空：${source}`)
  return body
}

export const escapeStyleEnd = css => css.replace(/<(?=\/style\b)/gi, '\\3c ')
