import { mountOutline } from '../docs/.vitepress/theme/outline'
import { mountCopyButtons } from './copy'
import { mountAnnotations } from './annotations'
import { mountReferenceShelf } from './reference-shelf'
import { mountTheme } from './theme'
import type { NoteMathRenderer } from './annotation-format'
import 'vitepress/dist/client/theme-default/styles/vars.css'
import 'vitepress/dist/client/theme-default/styles/base.css'
import 'vitepress/dist/client/theme-default/styles/components/vp-doc.css'
import '../docs/.vitepress/theme/custom.css'
import './layout.css'
import '../docs/.vitepress/theme/outline.css'

// 构建入口只传入当前正文需要的增强模块。
export function mountStandalone(enhancements: Array<(root: Document) => void>, renderNoteMath?: NoteMathRenderer) {
  const toolbar = document.createElement('div')
  toolbar.className = 'course-reader-tools'
  document.body.append(toolbar)
  mountTheme(toolbar)
  mountOutline(document)
  for (const mount of enhancements) mount(document)
  mountCopyButtons(document)
  mountAnnotations(document, toolbar, renderNoteMath)
  mountReferenceShelf(document, toolbar)
}
