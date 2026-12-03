import { defineConfig, type DefaultTheme } from 'vitepress'
import { existsSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { courseMarkdown } from '../../scripts/course-markdown.mjs'

const lang = 'zh-CN'
const docs = fileURLToPath(new URL('../', import.meta.url))
const chapters = path.join(docs, 'chapters')
const hasHome = existsSync(path.join(docs, 'index.md'))
const label = (name: string) => name.replace(/[-_]+/g, ' ')

// 用目录分组，用 Markdown 文件名生成链接。排序与扫描顺序无关。
function chapterItems(directory: string, route: string): DefaultTheme.SidebarItem[] {
  return readdirSync(directory, { withFileTypes: true })
    .filter(entry => !entry.name.startsWith('.'))
    .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
    .flatMap((entry): DefaultTheme.SidebarItem[] => {
      if (entry.isDirectory()) {
        const items = chapterItems(path.join(directory, entry.name), route + encodeURIComponent(entry.name) + '/')
        return items.length ? [{ text: label(entry.name), items }] : []
      }
      if (!entry.isFile() || !entry.name.endsWith('.md')) return []
      const name = entry.name.slice(0, -3)
      return [{ text: name === 'index' ? '概览' : label(name), link: name === 'index' ? route : route + encodeURIComponent(name) }]
    })
}
const sidebar = existsSync(chapters) ? chapterItems(chapters, '/chapters/') : []
const firstChapter = (items: DefaultTheme.SidebarItem[]): string | undefined =>
  items[0]?.link || (items[0]?.items && firstChapter(items[0].items))

export default defineConfig({
  lang, title:'我的交互式教材', description:'交互式学习笔记',
  // 本地预览默认根路径；子路径构建可显式设置 SITE_BASE=/books/。
  base: process.env.SITE_BASE || '/', cleanUrls:true,
  markdown:{math:true,lineNumbers:true,config: md => courseMarkdown(md, lang)},
  themeConfig:{
    nav:[...(hasHome ? [{text:'首页',link:'/'}] : []), ...(sidebar.length ? [{text:'章节',link:firstChapter(sidebar)!,activeMatch:'^/chapters/'}] : [])],
    sidebar,
    search:{provider:'local'}, outline:{level:[2,3],label:'本页目录'}
  }
})
