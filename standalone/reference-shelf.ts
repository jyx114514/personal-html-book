import { mountCopyButtons } from './copy'
import './reference-shelf.css'

const messages = {
  zh: {
    title: '参考栏', close: '收起参考栏', clear: '清空', remove: '移除', jump: '回到原文',
    handle: '拖到右侧参考栏；点击也可挂起',
    help: '悬停段落、代码块、图片或表格，拖动右上角的「挂起」到这里，也可直接点击。选中文字后按 Ctrl+Alt+P 同样可挂起所在内容。',
    temporary: '仅本次阅读保留，刷新后清空。窄屏自动收起。',
    pin: '挂起', added: '已挂到参考栏', duplicate: '此内容已在参考栏中',
    paragraph: '段落', code: '代码', image: '图片', table: '表格', empty: '把需要对照的内容挂在这里',
  },
  en: {
    title: 'References', close: 'Collapse references', clear: 'Clear', remove: 'Remove', jump: 'Go to source',
    handle: 'Drag to references, or click to pin',
    help: 'Hover over a paragraph, code block, image or table and drag its Pin handle here, or click it. Select text and press Ctrl+Alt+P to pin its block.',
    temporary: 'Kept for this reading session; refreshing clears it. Hidden on narrow screens.',
    pin: 'Pin', added: 'Pinned to references', duplicate: 'Already pinned',
    paragraph: 'Paragraph', code: 'Code', image: 'Image', table: 'Table', empty: 'Keep content here for comparison',
  },
}

export function mountReferenceShelf(scope: ParentNode, toolbar: HTMLElement) {
  const article = scope.querySelector<HTMLElement>('article.vp-doc')
  if (!article || document.querySelector('.course-reference-ui')) return
  const ui = messages[/^zh(?:-|$)/i.test(document.documentElement.lang) ? 'zh' : 'en']
  const wide = matchMedia('(min-width: 1280px)')
  const root = document.createElement('div')
  root.className = 'course-reference-ui'
  const makeButton = (label: string, action: () => void) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = label
    button.addEventListener('click', action)
    return button
  }
  const toggle = makeButton(ui.title, () => setOpen(panel.hidden))
  toggle.className = 'course-reference-toggle'
  toggle.setAttribute('aria-expanded', 'false')
  toggle.setAttribute('aria-controls', 'course-reference-panel')
  const panel = document.createElement('aside')
  panel.id = 'course-reference-panel'
  panel.className = 'course-reference-panel'
  panel.setAttribute('aria-label', ui.title)
  panel.hidden = true
  const header = document.createElement('div')
  header.className = 'course-reference-header'
  const heading = document.createElement('h2')
  heading.textContent = ui.title
  const clear = makeButton(ui.clear, () => {
    cards.clear()
    list.replaceChildren()
    updateCount()
    clear.disabled = true
  })
  clear.disabled = true
  const close = makeButton('×', () => { setOpen(false); toggle.focus() })
  close.setAttribute('aria-label', ui.close)
  header.append(heading, clear, close)
  const help = document.createElement('p')
  help.className = 'course-reference-help'
  help.textContent = ui.help
  const empty = document.createElement('p')
  empty.className = 'course-reference-empty'
  empty.textContent = ui.empty
  const list = document.createElement('div')
  list.className = 'course-reference-list'
  list.tabIndex = 0
  list.setAttribute('role', 'region')
  list.setAttribute('aria-label', ui.title)
  const footer = document.createElement('p')
  footer.className = 'course-reference-help'
  footer.textContent = ui.temporary
  const status = document.createElement('span')
  status.className = 'course-reference-status'
  status.setAttribute('role', 'status')
  const handle = makeButton(ui.pin, () => { if (current) pin(current) })
  handle.className = 'course-reference-handle'
  handle.title = ui.handle
  handle.setAttribute('aria-label', ui.handle)
  handle.draggable = true
  handle.hidden = true
  panel.append(header, help, empty, list, footer, status)
  toolbar.append(toggle)
  root.append(panel, handle)
  document.body.append(root)

  let current: Element | null = null
  let dragging: Element | null = null
  let handleFrame = 0
  let serial = 0
  const cards = new Map<Element, HTMLElement>()

  function setOpen(open: boolean) {
    open = open && wide.matches
    if (open) document.dispatchEvent(new Event('course:reference-open'))
    panel.hidden = !open
    document.documentElement.classList.toggle('course-reference-open', open)
    toggle.setAttribute('aria-expanded', String(open))
    positionHandle()
  }

  function updateCount() {
    toggle.textContent = `${ui.title}${cards.size ? ` (${cards.size})` : ''}`
    empty.hidden = cards.size > 0
    clear.disabled = cards.size === 0
  }

  function sourceBlock(target: Element | null): Element | null {
    if (!target || !article!.contains(target)) return null
    if (target.closest('[data-course-component], .gene-viewer, .course-notes-ui, button, input, textarea, select, [contenteditable]')) return null
    // 单元格内的段落、图片也归属整张表，保留表头、表注和滚动容器。
    const table = target.closest('table')
    if (table) return table.closest('figure') ?? table.closest('.course-table-scroll, .table-wrap') ?? table
    // 图片及代码保留完整容器，避免只挂起图注或丢失代码语言和配色。
    return target.closest('figure, div[class*="language-"], .code, .course-table-scroll, .table-wrap') ?? target.closest('pre, p, img, svg')
  }

  function positionHandle() {
    if (!current || !wide.matches || dragging) { handle.hidden = true; return }
    const rect = current.getBoundingClientRect()
    handle.hidden = rect.bottom < 60 || rect.top > innerHeight - 36
    if (handle.hidden) return
    // 代码工具栏右侧已有复制按钮，挂起手柄放在它左边，避免挡住复制。
    const copy = current.querySelector('button.copy')?.getBoundingClientRect()
    const right = copy?.left ?? rect.right
    handle.style.top = `${Math.max(56, Math.min(rect.top, innerHeight - 36))}px`
    handle.style.left = `${Math.max(260, Math.min(right - handle.offsetWidth - 8, innerWidth - 70))}px`
  }
  function scheduleHandlePosition() {
    if (!current || handleFrame) return
    handleFrame = requestAnimationFrame(() => { handleFrame = 0; positionHandle() })
  }

  function pin(source: Element) {
    setOpen(true)
    const existing = cards.get(source)
    if (existing) {
      existing.scrollIntoView({ block: 'nearest' })
      existing.focus({ preventScroll: true })
      status.textContent = ui.duplicate
      return
    }
    const card = document.createElement('section')
    card.className = 'course-reference-card'
    card.tabIndex = -1
    const tools = document.createElement('div')
    tools.className = 'course-reference-tools'
    const label = document.createElement('span')
    if (source.matches('table') || source.querySelector('table')) label.textContent = ui.table
    else if (source.matches('pre, .code, div[class*="language-"]')) label.textContent = ui.code
    else if (source.matches('figure, img, svg') || source.querySelector('img, svg')) label.textContent = ui.image
    else label.textContent = ui.paragraph
    const jump = makeButton(ui.jump, () => {
      // 展开折叠祖先后定位，不给原文增添 ID 或改变正文标签。
      let parent = source.parentElement
      while (parent) {
        if (parent instanceof HTMLDetailsElement) parent.open = true
        parent = parent.parentElement
      }
      source.scrollIntoView({ block: 'center', behavior: 'instant' })
    })
    const remove = makeButton(ui.remove, () => {
      const next = card.nextElementSibling ?? card.previousElementSibling
      cards.delete(source)
      card.remove()
      updateCount()
      if (next instanceof HTMLElement) next.focus({ preventScroll: true })
      else toggle.focus()
    })
    tools.append(label, jump, remove)
    const content = document.createElement('div')
    content.className = 'vp-doc course-reference-content'
    content.tabIndex = 0
    content.setAttribute('role', 'region')
    content.setAttribute('aria-label', label.textContent)
    const clone = source.cloneNode(true) as Element
    // 仅复制静态内容；按钮重新绑定，实验、动画控件与批注不在参考卡里运行。
    clone.querySelectorAll('script, iframe, object, embed, input, textarea, select, [data-course-animation-controls], .course-notes-ui, .course-copy-status, button:not(.copy)').forEach(node => node.remove())
    const nodes = [clone, ...Array.from(clone.querySelectorAll('*'))]
    const ids = new Map<string, string>()
    const prefix = `course-reference-${++serial}-`
    for (const node of nodes) {
      if (node.id) { ids.set(node.id, prefix + node.id); node.id = prefix + node.id }
      for (const attribute of Array.from(node.attributes)) {
        if (/^on/i.test(attribute.name) || attribute.name === 'autofocus' || attribute.name === 'draggable') node.removeAttribute(attribute.name)
      }
    }
    // SVG 的渐变、箭头、文字路径和无障碍引用使用独立 ID，避免与原图冲突。
    for (const node of nodes) {
      for (const attribute of Array.from(node.attributes)) {
        let value = attribute.value.replace(/url\(#([^)]*)\)/g, (whole, id) => ids.has(id) ? `url(#${ids.get(id)})` : whole)
        if (['href', 'xlink:href'].includes(attribute.name) && ids.has(value.slice(1)) && value.startsWith('#')) value = `#${ids.get(value.slice(1))}`
        if (['aria-labelledby', 'aria-describedby', 'aria-controls', 'headers'].includes(attribute.name)) value = value.split(/\s+/).map(id => ids.get(id) ?? id).join(' ')
        if (value !== attribute.value) node.setAttribute(attribute.name, value)
      }
    }
    content.append(clone)
    mountCopyButtons(content)
    card.append(tools, content)
    cards.set(source, card)
    list.append(card)
    updateCount()
    card.scrollIntoView({ block: 'nearest' })
    status.textContent = `${ui.added} (${cards.size})`
  }

  article.addEventListener('pointermove', event => {
    if (dragging) return
    const target = event.target instanceof Element ? event.target : null
    const next = sourceBlock(target)
    if (next === current) return
    current = next
    positionHandle()
  })
  document.addEventListener('pointermove', event => {
    const target = event.target as Node
    if (!article.contains(target) && target !== handle && !dragging) { current = null; handle.hidden = true }
  })
  function startDrag(event: DragEvent, source: Element | null) {
    if (!wide.matches || !source || !event.dataTransfer) return
    dragging = source
    event.dataTransfer.effectAllowed = 'copy'
    event.dataTransfer.setData('application/x-course-reference', 'current-block')
    setOpen(true)
    panel.classList.add('is-dragging')
  }
  handle.addEventListener('dragstart', event => startDrag(event, current))
  article.addEventListener('dragstart', event => {
    if (event.target instanceof HTMLImageElement) startDrag(event, sourceBlock(event.target))
  })
  const finishDrag = () => {
    dragging = null
    panel.classList.remove('is-dragging', 'is-drop-target')
    positionHandle()
  }
  panel.addEventListener('dragover', event => {
    if (!dragging || !wide.matches) return
    event.preventDefault()
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
    panel.classList.add('is-drop-target')
  })
  panel.addEventListener('dragleave', event => {
    if (!(event.relatedTarget instanceof Node) || !panel.contains(event.relatedTarget)) panel.classList.remove('is-drop-target')
  })
  panel.addEventListener('drop', event => {
    if (!dragging || !wide.matches) return
    event.preventDefault()
    pin(dragging)
    finishDrag()
  })
  document.addEventListener('dragend', finishDrag)
  document.addEventListener('course:notes-open', () => setOpen(false))
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !panel.hidden && (root.contains(document.activeElement) || document.activeElement === toggle)) { setOpen(false); toggle.focus() }
    if (!wide.matches || !event.ctrlKey || !event.altKey || event.key.toLowerCase() !== 'p') return
    const anchor = getSelection()?.anchorNode
    const source = sourceBlock(anchor instanceof Element ? anchor : anchor?.parentElement ?? null)
    if (source) { event.preventDefault(); pin(source) }
  })
  window.addEventListener('scroll', scheduleHandlePosition, { passive: true })
  window.addEventListener('resize', scheduleHandlePosition)
  wide.addEventListener('change', () => {
    if (!wide.matches) { finishDrag(); setOpen(false) }
  })
}
