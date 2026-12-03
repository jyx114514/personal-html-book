import { courseUi } from './course-ui.mjs'
import { buildOutlineTree, collectDomOutline, renderOutlineTree } from './outline-model.mjs'

function decodeHash(hash: string) {
  try { return decodeURIComponent(hash.slice(1)) } catch { return hash.slice(1) }
}
export function mountOutline(scope: ParentNode) {
  const nav = scope.querySelector<HTMLElement>('#course-outline-links')
  const toggle = scope.querySelector<HTMLButtonElement>('.outline-toggle')
  const article = scope.querySelector('article')
  // Enhance historical flat outlines without changing the saved article or its text.
  if (article && nav) nav.innerHTML = '<ol>' + renderOutlineTree(buildOutlineTree(collectDomOutline(article, nav))) + '</ol>'
  const ui = courseUi(document.documentElement.lang || 'zh-CN')
  const expandLabel = toggle?.dataset.expandLabel || toggle?.textContent?.trim() || ui.expand
  const collapseLabel = toggle?.dataset.collapseLabel || ui.collapse
  const media = matchMedia('(max-width: 800px)')
  let expanded = false
  let frame = 0
  const links = Array.from(nav?.querySelectorAll<HTMLAnchorElement>('a[href^="#"]') ?? [])
  const filter = document.createElement('input')
  filter.type = 'search'
  filter.className = 'course-outline-filter'
  filter.placeholder = ui.filterOutline
  filter.setAttribute('aria-label', ui.filterOutline)
  const empty = document.createElement('p')
  empty.textContent = ui.noChapters
  empty.className = 'course-outline-empty'
  empty.setAttribute('role', 'status')
  empty.hidden = true
  const items = Array.from(nav?.querySelectorAll('li') ?? []).reverse()
  const branchState = new Map<HTMLDetailsElement, boolean>()
  const itemLabels = items.map(item => ({
    item,
    name: item.querySelector(':scope > a, :scope > details > summary > a')?.textContent?.toLocaleLowerCase() ?? '',
    branch: item.querySelector<HTMLDetailsElement>(':scope > details'),
  }))
  if (nav && items.length) nav.prepend(filter, empty)
  function filterItems() {
    const query = filter.value.trim().toLocaleLowerCase()
    if (!query) {
      items.forEach(item => { item.hidden = false })
      for (const [branch, open] of branchState) branch.open = open
      branchState.clear()
      empty.hidden = true
      return
    }
    for (const { item, name, branch } of itemLabels) {
      const hasChild = !!branch?.querySelector(':scope > ol > li:not([hidden])')
      item.hidden = !name.includes(query) && !hasChild
      if (branch) {
        if (!branchState.has(branch)) branchState.set(branch, branch.open)
        branch.open = hasChild
      }
    }
    empty.hidden = items.some(item => !item.hidden)
  }
  filter.addEventListener('input', filterItems)
  const targets = links.flatMap(link => {
    const element = document.getElementById(decodeHash(link.hash))
    return element ? [{ link, element }] : []
  })
  function setExpanded(value: boolean) {
    expanded = value
    if (nav) nav.hidden = media.matches && !expanded
    toggle?.setAttribute('aria-expanded', String(expanded))
    if (toggle) toggle.textContent = expanded ? collapseLabel : expandLabel
  }
  function updateActive() {
    frame = 0
    let current = targets[0]
    for (const target of targets) {
      if (!target.element.getClientRects().length) continue
      if (target.element.getBoundingClientRect().top <= 140) current = target
      else break
    }
    if (current && !filter.value.trim()) {
      let branch = current.link.closest<HTMLDetailsElement>('details.outline-branch')
      while (branch) { branch.open = true; branch = branch.parentElement?.closest<HTMLDetailsElement>('details.outline-branch') ?? null }
    }
    for (const target of targets) {
      if (target === current) target.link.setAttribute('aria-current', 'location')
      else target.link.removeAttribute('aria-current')
    }
  }
  function onScroll() { if (!frame) frame = requestAnimationFrame(updateActive) }
  const onToggle = () => setExpanded(!expanded)
  toggle?.addEventListener('click', onToggle)
  const onResize = () => { setExpanded(false); onScroll() }
  media.addEventListener('change', onResize)
  const cleanups: (() => void)[] = []
  for (const { link, element } of targets) {
    const navigate = (event: MouseEvent) => {
      event.preventDefault()
      setExpanded(false)
      if (location.hash !== link.hash) {
        try { history.pushState(null, '', link.hash) } catch { location.hash = link.hash }
      }
      let container = element.parentElement?.closest('details')
      while (container) { container.open = true; container = container.parentElement?.closest('details') ?? null }
      element.scrollIntoView({ block: 'start' })
      element.setAttribute('tabindex', '-1')
      element.focus({ preventScroll: true })
      updateActive()
    }
    link.addEventListener('click', navigate)
    cleanups.push(() => link.removeEventListener('click', navigate))
  }
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('hashchange', onScroll)
  setExpanded(false)
  updateActive()

  return () => {
    filter.removeEventListener('input', filterItems)
    filter.remove()
    empty.remove()
    cleanups.forEach(cleanup => cleanup())
    toggle?.removeEventListener('click', onToggle)
    media.removeEventListener('change', onResize)
    window.removeEventListener('scroll', onScroll)
    window.removeEventListener('hashchange', onScroll)
    cancelAnimationFrame(frame)
  }
}
