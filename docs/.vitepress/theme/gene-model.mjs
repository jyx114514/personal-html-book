import { renderPlasmidMap } from './gene-map.mjs'
import { geneStaticUi, geneUi } from './gene-ui.mjs'

/** Coordinates are 1-based and inclusive, on the supplied forward strand. */
export function normalizeGene(input, lang) {
  const ui = geneUi(lang)
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error(`gene-viewer: ${ui.dataObject}`)
  if (typeof input.sequence !== 'string') throw new Error(`gene-viewer: ${ui.missingSequence}`)
  const sequence = parseDna(input.sequence, lang)
  const topology = input.topology ?? 'circular'
  if (!['circular', 'linear'].includes(topology)) throw new Error(`gene-viewer: ${ui.badTopology}`)
  if (input.features !== undefined && !Array.isArray(input.features)) throw new Error(`gene-viewer: ${ui.badFeatures}`)
  const features = (input.features ?? []).map((feature, index) => {
    if (!feature || typeof feature.name !== 'string' || !feature.name.trim()) throw new Error(`gene-viewer: ${ui.missingName}`)
    const { start, end } = feature
    if (![start, end].every(n => Number.isInteger(n) && n >= 1 && n <= sequence.length) || (start > end && topology !== 'circular')) throw new Error(`gene-viewer: ${ui.badFeatureCoordinates}`)
    if (feature.strand !== undefined && ![1, -1, 0].includes(feature.strand)) throw new Error(`gene-viewer: ${ui.badStrand}`)
    if (feature.color !== undefined && (typeof feature.color !== 'string' || !/^#[a-f\d]{6}$/i.test(feature.color))) throw new Error(`gene-viewer: ${ui.badColor}`)
    return { name: feature.name.trim(), start, end, strand: feature.strand ?? 1, description: String(feature.description ?? ''), tone: index % 3, color: feature.color?.toLowerCase() }
  })
  if (features.length > 200) throw new Error(`gene-viewer: ${ui.tooManyFeatures}`)
  return { name: String(input.name ?? 'DNA sequence'), sequence, topology, features }
}

export function parseDna(source, lang) {
  const ui = geneUi(lang)
  const lines = source.trim().split(/\r?\n/)
  const headers = lines.filter(line => line.trim().startsWith('>'))
  if (headers.length > 1 || (headers.length && !lines[0].startsWith('>'))) throw new Error(`gene-viewer: ${ui.oneFasta}`)
  const sequence = lines.filter(line => !line.startsWith('>')).join('').replace(/\s/g, '').toUpperCase()
  if (!sequence || !/^[ACGTRYSWKMBDHVN]+$/.test(sequence)) throw new Error(`gene-viewer: ${ui.badDna}`)
  if (sequence.length > 50000) throw new Error(`gene-viewer: ${ui.sequenceTooLong}`)
  return sequence
}

const complement = { A: 'T', T: 'A', C: 'G', G: 'C', R: 'Y', Y: 'R', S: 'S', W: 'W', K: 'M', M: 'K', B: 'V', V: 'B', D: 'H', H: 'D', N: 'N' }
export const reverseComplement = sequence => Array.from(sequence, base => complement[base]).reverse().join('')
export const featureLength = (feature, length) => feature.end >= feature.start ? feature.end - feature.start + 1 : length - feature.start + feature.end + 1
export const selectedSequence = (sequence, start, end) => start <= end ? sequence.slice(start - 1, end) : sequence.slice(start - 1) + sequence.slice(0, end)
export const inRange = (position, start, end) => start <= end ? position >= start && position <= end : position >= start || position <= end
export const strandLabel = (strand, lang) => strand === 1 ? '→' : strand === -1 ? '←' : geneUi(lang).noDirection
export const escapeGene = text => String(text).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]))

export const renderGeneMap = (gene, view = gene.topology, lang) => renderPlasmidMap(gene, view, lang)

export function renderGeneSequence(sequence, offset = 0, end = Math.min(sequence.length, offset + 600), lang = 'zh-CN') {
  const ui = geneUi(lang)
  const rows = []
  for (let start = offset; start < end; start += 60) {
    const bases = sequence.slice(start, Math.min(start + 60, end))
    const baseMarkup = Array.from(bases, (base, i) => `<span data-gene-position="${start + i + 1}">${base}</span>`).join('')
    rows.push(`<div class="gene-sequence-row"><span class="gene-coordinate">${start + 1}</span><div><div class="gene-forward">${baseMarkup}</div><div class="gene-complement" aria-label="${ui.complement}">${Array.from(bases, base => `<span>${complement[base]}</span>`).join('')}</div></div><span class="gene-coordinate">${start + bases.length}</span></div>`)
  }
  return rows.join('\n')
}

export function renderGeneViewer(input, lang) {
  const ui = geneStaticUi(lang)
  const gene = normalizeGene(input, lang)
  const { sequence, features } = gene
  const gc = (sequence.match(/[GC]/g) ?? []).length / sequence.length * 100
  return `<section class="gene-viewer" data-gene-viewer data-course-outline="exclude" data-topology="${gene.topology}">
<header class="gene-header"><div><div class="eyebrow">${ui.explorer}</div><h3 data-gene-name>${escapeGene(gene.name)}</h3></div><span class="gene-badge">${sequence.length.toLocaleString('en-US')} bp · GC ${gc.toFixed(1)}%</span></header>
<p class="gene-help">${ui.help}</p>
<div class="gene-controls" data-gene-controls hidden><div class="gene-views" role="group" aria-label="${ui.view}"><button type="button" data-gene-view="circular" aria-pressed="${gene.topology === 'circular'}">${ui.circular}</button><button type="button" data-gene-view="linear" aria-pressed="${gene.topology === 'linear'}">${ui.linear}</button></div><label>${ui.search} <input type="search" data-gene-search placeholder="ACGT…" maxlength="50000"></label><button type="button" data-gene-next>${ui.nextMatch}</button></div>
<div class="gene-map-tools" data-gene-controls hidden><span class="gene-label">${ui.mapZoom}</span><button type="button" data-gene-zoom="out" aria-label="${ui.zoomOut}">−</button><output data-gene-zoom-label>100%</output><button type="button" data-gene-zoom="in" aria-label="${ui.zoomIn}">＋</button><button type="button" data-gene-zoom="fit">${ui.fit}</button><span class="gene-map-hint">${ui.mapHint}</span></div>
<div class="gene-overview"><div class="gene-map" data-gene-map tabindex="0" role="region" aria-label="${ui.mapRegion}">${renderGeneMap(gene, gene.topology, lang)}</div><div class="gene-annotations"><div class="gene-label">${ui.annotations} · ${features.length}</div><ol>${features.map((feature, i) => `<li class="gene-tone-${feature.tone}" data-gene-annotation="${i}" data-start="${feature.start}" data-end="${feature.end}" data-strand="${feature.strand}"${feature.color ? ` data-color="${feature.color}"` : ''}><span class="gene-feature-name">${escapeGene(feature.name)}</span><span class="gene-feature-coordinates">${feature.start}–${feature.end} · ${strandLabel(feature.strand, lang)} · ${featureLength(feature, sequence.length)} bp</span><span class="gene-feature-description">${escapeGene(feature.description)}</span></li>`).join('')}</ol>${features.length ? '' : `<p>${ui.empty}</p>`}</div></div>
<details class="gene-source"><summary>${ui.fullSequence} · ${sequence.length} bp · 5′ → 3′</summary><div data-gene-raw>${sequence}</div></details>
<div class="gene-sequence-panel"><div class="gene-sequence-heading"><span class="gene-label">${ui.doubleStrand}</span><div data-gene-controls hidden><button type="button" data-gene-previous-page aria-label="${ui.previousPageLabel}">${ui.previousPage}</button><span data-gene-page>1–${Math.min(600, sequence.length)}</span><button type="button" data-gene-next-page aria-label="${ui.nextPageLabel}">${ui.nextPage}</button></div></div><div class="gene-sequence-scroll" tabindex="0" aria-label="${ui.sequenceRegion}"><div data-gene-sequence>${renderGeneSequence(sequence, 0, undefined, lang)}</div></div></div>
<div class="gene-selection" data-gene-controls hidden><label>${ui.start} <input type="number" data-gene-start value="1" min="1" max="${sequence.length}"></label><label>${ui.end} <input type="number" data-gene-end value="${Math.min(60, sequence.length)}" min="1" max="${sequence.length}"></label><button type="button" data-gene-select>${ui.select}</button><button type="button" data-gene-copy>${ui.copy}</button><button type="button" data-gene-reverse>${ui.reverse}</button><button type="button" data-gene-reset>${ui.reset}</button></div>
<p class="gene-status" data-gene-status role="status" aria-live="polite">${ui.preview(Math.min(600, sequence.length))}</p>
<textarea class="gene-copy-fallback" data-gene-copy-fallback aria-label="${ui.manualCopy}" readonly hidden></textarea>
</section>\n`
}
