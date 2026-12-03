import { annotationMessages, element } from './annotation-ui'

export function mountTheme(toolbar: HTMLElement) {
  const html = document.documentElement
  const ui = annotationMessages[/^zh(?:-|$)/i.test(html.lang) ? 'zh' : 'en']
  const key = 'course-theme:v1'
  const media = matchMedia('(prefers-color-scheme: dark)')
  const select = element('select', '', 'course-theme-toggle')
  select.setAttribute('aria-label', ui.theme)
  select.title = ui.theme
  select.append(new Option(ui.systemTheme, 'system'), new Option(ui.lightTheme, 'light'), new Option(ui.darkTheme, 'dark'))
  function load(value: string | null) {
    select.value = value === 'light' || value === 'dark' ? value : 'system'
  }
  function apply() {
    if (select.value === 'system') delete html.dataset.courseTheme
    else html.dataset.courseTheme = select.value
    html.classList.toggle('dark', select.value === 'dark' || (select.value === 'system' && media.matches))
  }
  try { load(localStorage.getItem(key)) } catch { load(null) }
  select.addEventListener('change', () => {
    apply()
    try { localStorage.setItem(key, select.value) } catch { /* 存储不可用时只保留页面内的选择。 */ }
  })
  media.addEventListener('change', apply)
  window.addEventListener('storage', event => {
    if (event.key === key) { load(event.newValue); apply() }
  })
  toolbar.append(select)
  apply()
}
