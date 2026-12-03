import { noteColors, parseNoteFile, maxNoteFileLength, type NoteFile, type ReadingNote } from './annotation-model'
import { button, element, type AnnotationUi } from './annotation-ui'
import { noteMarkdown } from './annotation-format-model'

type TransferOptions = {
  root: HTMLElement
  ui: AnnotationUi
  lang: string
  storagePrefix: string
  storageKey: string
  payload: () => NoteFile
  orderedNotes: () => ReadingNote[]
  flushEditor: () => void
  importNotes: (notes: ReadingNote[]) => void
  announce: (message: string, persistent?: boolean) => void
}

export function createAnnotationTransfer(options: TransferOptions) {
  const { root, ui, lang, storagePrefix, storageKey, payload, orderedNotes, flushEditor, importNotes, announce } = options
  const backupKey = `${storageKey}:last-json-export`
  let lastBackup = ''
  try { lastBackup = localStorage.getItem(backupKey) ?? '' } catch { /* 本页仍可导出。 */ }
  const help = element('p', location.protocol === 'file:' ? `${ui.help} ${ui.fileStorage}` : ui.help, 'course-notes-help')
  const details = element('p', '', 'course-notes-storage-details')
  const file = element('input')
  file.type = 'file'; file.accept = '.json,application/json'; file.hidden = true; file.setAttribute('aria-label', ui.import)

  function updateStorageDetails() {
    let used = ui.storageUnknown
    try {
      // 估算当前页面能访问的批注键和值，计入共享存储中的其他教材。
      let units = 0
      for (let index = 0; index < localStorage.length; index++) {
        const key = localStorage.key(index)
        if (key?.startsWith(storagePrefix)) units += key.length + (localStorage.getItem(key)?.length ?? 0)
      }
      used = `${new Intl.NumberFormat(lang || 'en', { maximumFractionDigits: 2 }).format(units * 2 / 1024)} KiB`
    } catch { /* 禁用存储时保留不可用提示。 */ }
    const date = new Date(lastBackup)
    details.replaceChildren(
      element('span', `${ui.storageUsed} · ${used}`),
      element('span', `${ui.lastBackup} · ${Number.isFinite(date.getTime()) ? date.toLocaleString(lang || 'en') : ui.noBackup}`),
    )
  }
  function download(text: string, extension: string, type: string) {
    try {
      const url = URL.createObjectURL(new Blob([text], { type })), link = element('a')
      link.href = url
      link.download = `${payload().bookId.replace(/[^a-z0-9_-]/gi, '-').slice(0, 100) || 'textbook'}-notes.${extension}`
      root.append(link); link.click(); link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 30000)
      return true
    } catch { announce(ui.exportError, true); return false }
  }
  const escapeMarkdown = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const markdownButton = button(ui.markdown, () => {
    flushEditor()
    const lines = [`# ${escapeMarkdown(document.title)} — ${ui.notes}`, '']
    for (const row of orderedNotes()) lines.push(`## ${ui[row.style]} · ${ui.colors[noteColors.indexOf(row.color)]}`, '', ...escapeMarkdown(row.anchor.exact).split('\n').map(line => '> ' + line), '', noteMarkdown(row.note), '')
    download(lines.join('\n'), 'md', 'text/markdown;charset=utf-8')
  })
  const jsonButton = button(ui.json, () => {
    flushEditor()
    if (!download(JSON.stringify(payload(), null, 2), 'json', 'application/json')) return
    lastBackup = new Date().toISOString()
    try { localStorage.setItem(backupKey, lastBackup) } catch { /* 本页仍显示本次时间。 */ }
    updateStorageDetails()
  })
  const importButton = button(ui.import, () => { flushEditor(); file.click() })
  file.addEventListener('change', async () => {
    const selected = file.files?.[0]
    if (!selected) return
    try {
      if (selected.size > maxNoteFileLength) throw new Error('File too large')
      importNotes(parseNoteFile(await selected.text(), payload().bookId).records)
    } catch { announce(ui.invalid, true) }
    file.value = ''
  })
  return { markdownButton, jsonButton, importButton, help, details, file, updateStorageDetails }
}
