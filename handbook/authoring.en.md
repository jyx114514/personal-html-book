# Authoring and Build Guide

[Project overview](../README.en.md) · [Maintenance and verification](maintenance.en.md)

<!-- readme-section: environment -->
## Environment and preparation

Use Node.js ≥ 22.13 and the pinned pnpm 10.26.0. See the [maintenance guide](maintenance.en.md) for dependency constraints.

```bash
pnpm install --frozen-lockfile
pnpm run verify
```

Full workflow verification requires offline browser fixtures; see the [maintenance guide](maintenance.en.md) for browser setup. Only `verify:static` avoids launching a browser, and it does not establish offline acceptance. After building a real textbook, run `pnpm run verify:html`; passing fixtures does not replace verification of the current deliverable.

A fresh clone contains no textbook data. Before building, prepare or restore locally:

1. `content/<topic>/manifest.json` — topic metadata.
2. `dist/<topic>.html` — the authoritative body of an existing textbook; for a first build, supply the Markdown chapters listed in the manifest instead.
3. For site mode, provide `docs/index.md`, chapters and page assets. The build requires a home page. The sidebar discovers Markdown under `docs/chapters/`, groups it by directory, and sorts and labels entries by filename.

Manifest format; the topic id uses lowercase letters, digits, and hyphens:

```json
{
  "topic": "my-topic",
  "title": "Textbook title",
  "lang": "zh-CN",
  "output": "my-topic.html",
  "chapters": ["01-introduction.md"]
}
```

The manifest lives at `content/my-topic/manifest.json`; chapters needed for the first import sit in the same directory. Refreshing the assets of an existing HTML still requires the manifest, but does not re-read the old Markdown.

<!-- readme-section: authoring -->
## Authoring and editing

`scripts/build-standalone.mjs` converts Markdown into static semantic HTML at build time, rendering formulas, code highlighting, and experiment initial values, reusing the shared theme and inlining every asset. Runtime JavaScript only enhances the outline, copy buttons, and experiment interaction — it never rebuilds the body. The root [SKILL.md](../SKILL.md) is the sole editable source of authoring conventions. After editing it, run `pnpm run sync:agents` to generate `AGENTS.md` and synchronize `.agents/skills/dialogue-to-course/SKILL.md`; verification rejects drift.

The current `example.html` and shared implementation are the approved default style. New topics retain the existing fonts, colors, wide-screen layout, code toolbar, notes and map styling. Changes to these defaults require an explicit user request. The visual baseline does not restrict textbook subjects, languages or content.

The exporter scans the current HTML body for `data-course-component`, `data-gene-viewer`, and `data-course-animation`. It bundles the requested experiments, Gene viewer, and animation code with their styles. After adding or removing those sections in HTML, use default re-export to refresh the embedded dependencies and preserve the body.

```bash
# First build: after supplying the manifest and chapters, export the topic
pnpm run build:standalone my-topic

# Existing HTML: refresh inlined assets while preserving body edits
pnpm run build:standalone my-topic

# Process every topic already present in dist/
pnpm run build:standalone --all

# Explicitly re-import from Markdown, replacing the body (old file is backed up)
pnpm run build:standalone my-topic --from-markdown

# Append a Markdown chapter and update the static outline
pnpm run append:standalone my-topic chapter.md

# Refresh the outline, formulas or a selected block
pnpm run build:standalone my-topic --sync-outline
pnpm run build:standalone my-topic --sync-math
pnpm run build:standalone my-topic --sync-code code-example
```

With no topic or with `--all`, the exporter only processes topics already in `dist/`; an empty directory prompts you to prepare local data and exits with a non-zero code. The first build must name a prepared topic explicitly.

`dist/<topic>.html` is the **single source of truth for the body**. Edit titles, paragraphs, lists, tables, code, and references directly, save, and refresh the browser. Keep exactly one ordered pair of `<!-- course:body:start -->` / `<!-- course:body:end -->` markers. Empty existing files or missing, duplicated, or reversed markers stop the build without overwriting. A default re-export preserves the body; `--from-markdown` replaces it and backs the old file up to `internal/html-export-backups/`.

After changing `data-tex`, run `--sync-math` to refresh the corresponding MathJax SVG and assistive MathML. The first sync of a legacy formula checks its static rendering and records a source fingerprint. For code, give the block or its container a unique ID and a `language-*` class, then run `--sync-code <id>` to regenerate its Shiki tokens. The command reports custom tags or styles inside the code and keeps the original file.

The standalone body fills the available width beside the outline, with horizontal padding ranging from 24 to 64px according to the viewport, avoiding the former fixed 850px cap on wide screens. Opening the notes panel reserves its own space; viewports of 800px or less keep the collapsible top outline. Default repacking refreshes this shared layout while preserving the body, fonts, colors and visual system.

Code and text blocks reuse the toolbar in `docs/.vitepress/theme/custom.css`: a dedicated 48px top row shows the language on the left and an always-visible “Copy code” text button on the right. Code occupies the next row and can scroll horizontally. Successful copying shows “Copied” inside the same button, without a tooltip covering the code. Keep a visible keyboard focus indicator and prevent overlap in light mode, dark mode, and narrow layouts; do not restore a hover-only floating icon. For standalone HTML, the default `build:standalone <topic>` refreshes shared assets while preserving the body; site mode uses the same theme. Acceptance checks cover Chinese and English labels, persistent visibility, separation from code, and the position of copy feedback.

Standalone HTML supports both highlighted code blocks and `.code` / `.code-bar` markup. If clipboard permission is denied or the API is unavailable, it selects the relevant code and displays a Ctrl+C or ⌘C instruction below the block; if selection fails, it asks the reader to copy manually. Feedback supports Chinese, English, and screen readers without covering code. Browser regression clicks the actual buttons, reads the clipboard, and verifies feedback when permission is denied or the API is missing.

Standalone HTML prints code blocks with a light background and border and hides copy buttons.

The outline keeps its fixed left desktop layout and collapsible top navigation on narrow screens, nesting body headings from H2 through H6. Parent headings remain links; arrows or the keyboard expand their subsections. Newly exported outlines use native `details`, which work with JavaScript disabled. Headings inside experiment containers are excluded; mark custom experiments with `data-course-outline="exclude"`. Give manually authored HTML headings stable, unique `id` values. Resource refresh preserves the existing body, while the runtime enhances historical flat outlines with subsections. With JavaScript enabled, use the search field at the top of the outline to filter chapters.

Use `append:standalone` to add the rendered Markdown before `</article>` in the current HTML. The exporter resolves new ID collisions and updates internal references in the fragment, then refreshes the static outline. After manually appending content or editing a heading, use `--sync-outline`. Verify the current HTML.

Manually added `<span>` elements, including nesting, anchors, `class`, `style`, `data-*`, and color emphasis, belong to the body. Updates must not unwrap them, delete them, or remove attributes to enforce the shared visual style. Stop and report unclosed tags instead of deleting them and keeping only their text. One-off update scripts must compare the current file with their authoring baseline and stop if it is stale rather than writing an old snapshot back. Verification compares HTML outside the intended edit and checks that manual emphasis remains with JavaScript enabled and disabled.

When importing multiple chapters from Markdown for the first time, unique heading anchors are generated in one pass. Resource validation parses HTML attributes and CSS and rejects non-inlined images, styles, and other assets; ordinary reference links may remain. External images must be converted to data URLs first — validation does not download anything.

Markdown import uses conservative validation: native HTML tags must be lowercase (for example, `<b>` rather than `<B>`), and components must be allowlisted. A `<style>` block in the body causes an explicit error; reuse shared styles. Tag and style examples inside code fences remain allowed. Each formula is checked at build time for `data-tex` injection and a static SVG; incompatible output fails immediately.

Markdown imports and site pages share emphasis parsing: CJK punctuation boundaries such as `**注意：**后文` and `这是**关键结论。**后文` produce `<strong>`. Prose inside HTML panels (including `CoursePanel`) supports emphasis while preserving tags and attributes. Code, scripts, SVG and rendered formulas retain their stars. Use `\*\*literal stars\*\*` or backticks for syntax examples. This applies during Markdown rendering; default repacking never rewrites an existing HTML body.

Standalone HTML provides a right-hand References shelf at widths of 1280px and above. Hover over a paragraph, code block, image or table to reveal its Pin handle; drag the handle to the shelf or click it to keep a static copy. Images also support direct dragging. Select text and press Ctrl+Alt+P to pin its containing block. The shelf and long cards scroll independently. Code keeps its syntax highlighting and copy button; SVG figures keep captions and internal references. Tables keep headers, captions, merged cells and all data; wide tables scroll horizontally inside their cards. Pinning from a paragraph or image inside a cell keeps the whole table. The source stays in place. Cards offer Go to source and Remove; the shelf offers Clear and Collapse. References and the notes summary panel alternate, with space reserved beside the body. Narrow screens collapse the shelf without discarding cards; reopen it after returning to a wide screen. Pins last only for the current page session and clear on refresh; they are not written into the HTML or annotation backups. Default repacking enables this for existing textbooks.

<!-- readme-section: genes -->
## Gene sequence viewer

The default theme includes a native sequence viewer inspired by the [Addgene Sequence Analyzer](https://www.addgene.org/browse/sequence/260863/). It reuses the warm paper, teal accents, serif headings and dark mode without loading remote assets. Features include circular/linear maps, annotations and strand direction, double-stranded sequence, GC percentage, forward-strand search, coordinate selection, selection copying and reverse-complement copying. Without JavaScript, maps, annotations, the first 600 bp of both strands and an expandable full sequence remain readable.

Circular maps use a SnapGene-style scientific layout: a double backbone, non-overlapping coordinate-based tracks, outlined curved arrows, internal names and outside callouts, and the plasmid name and length in the center. Dense callout labels are separated on each side without dropping annotations. Features may specify `color` (for example, `"#00ff00"`); only six-digit hexadecimal colors are accepted. Otherwise the default map palette is used. The drawing stays on white paper while its surrounding frame follows textbook light/dark mode. Wide screens give the map a larger main column; smaller screens move annotations below. Zoom in/out, fit-to-window and independent horizontal scrolling are supported. Labels and shapes both locate the sequence when clicked. Restriction sites, primers and biological annotations are never copied from a reference screenshot.

`gene-map.mjs`, `gene-viewer.css` and `gene-viewer.ts` maintain the shared map defaults. Above 1699px the map uses the main column with a 240–280px annotation list; smaller viewports place the list below. At 100%, the map is at least 860px wide and scrolls within its frame on narrow screens. Zoom ranges from 50% to 200% in 20-percentage-point steps; fit-to-window fits the whole map into its current frame. Circular coordinate ticks depend on sequence length, overlapping features use separate tracks, and outside labels retain at least 32 drawing units of separation. These shared drawing parameters do not change biological lengths or functions.

A saved HTML map is static SVG. Default repacking preserves it. To adopt the new layout, generate and replace the relevant viewer fragment from the current HTML sequence, coordinates and optional `data-color` attributes before refreshing shared assets; never rebuild the body from historical Markdown. Internal text paths have independent IDs across maps and remain readable without JavaScript.

Use a `gene-viewer` Markdown fence containing JSON:

```gene-viewer
{
  "name": "教学序列（合成示意）",
  "sequence": "ATGCGTACGTAGCTAGCGTACGATCGATCGTACGATCGTACGATCGTACGATCGTACGATCG",
  "topology": "circular",
  "features": [
    { "name": "正向区段", "start": 5, "end": 24, "strand": 1, "description": "仅说明坐标，不代表真实功能。" },
    { "name": "跨起点区段", "start": 50, "end": 8, "strand": -1 }
  ]
}
```

`sequence` accepts one FASTA record or DNA letters (ACGT and IUPAC ambiguity letters), ignoring whitespace, up to 50,000 bp. `features` is optional, with at most 200 annotations. Coordinates are **1-based, inclusive**, relative to the input forward strand; `strand` is `1`, `-1`, or `0` (undirected, drawn without an arrow). Only `circular` allows `start > end` to cross the origin. Switching the map view does not change topology. Search ignores case and whitespace, searches the forward strand only, and matches ambiguity letters literally; circular matches may cross the origin. The double-stranded view pages through 600 bp at a time; copying uses the entire selected range. Reverse-complement copying explicitly transforms the selection; annotation direction does not automatically change copied content. Clipboard failure exposes a selected text field for manual copying.

Authors provide annotation names, coordinates, directions and descriptions. The viewer does not predict genes, ORFs or restriction sites, or read SnapGene/GenBank files. Example sequences and annotations illustrate interaction only. For existing HTML, generate a native fragment with the shared `renderGeneViewer` export (`docs/.vitepress/theme/gene-model.mjs`), append it to the current article, then refresh assets through default repacking. The fragment stores the complete forward sequence and annotations directly in HTML, read by the runtime; textbook prose is never hidden in scripts. Open the root `example.html` for a preview with the shared style.

<!-- readme-section: diagrams -->
## Native explanatory diagrams

Use inline SVG in the body when relationships, processes, or changes benefit from a diagram; static drawings require no script. Geometry belongs in drawing attributes, colors use shared variables, and figures, captions, and buttons reuse existing styles without additional drawing libraries or dependencies. Each diagram needs a `viewBox`, an accessible name and description, and a caption. IDs must be unique throughout the HTML. Support quantitative values with evidence and identify conceptual simplifications. Split complex figures to keep labels readable on phones and in dark mode.

The example stays still until the reader plays it, then moves a signal along a path; it supports pause, resume, and reset. Each `data-course-animation` region contains one SVG. All `animate`, `animateMotion`, `animateTransform`, and `set` elements must have `begin="indefinite"`; the shared native script starts them together. Unsupported structures or browsers leave the controls hidden. With JavaScript disabled, animations never start. Reduced motion hides the controls, and backgrounding the page pauses playback. Continuous demonstrations can use `repeatCount="indefinite"` with a fixed duration; after a finite animation ends, reset before playing again.

```html
<figure data-course-animation>
  <svg id="signal-diagram" viewBox="0 0 360 120" role="img" aria-labelledby="signal-title" aria-describedby="signal-desc">
    <title id="signal-title">Signal propagation along a path</title>
    <desc id="signal-desc">A dot travels from input on the left to output on the right. The arrow shows direction. Schematic, not quantitative results.</desc>
    <defs>
      <marker id="signal-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 0 L 10 5 L 0 10 Z" fill="var(--muted)"></path>
      </marker>
    </defs>
    <path d="M 40 60 H 320" fill="none" stroke="var(--muted)" stroke-width="2" marker-end="url(#signal-arrow)"></path>
    <circle cx="40" cy="60" r="9" fill="var(--accent)">
      <animate attributeName="cx" from="40" to="320" dur="4s" begin="indefinite" repeatCount="indefinite"></animate>
    </circle>
    <text x="40" y="100" text-anchor="middle" font-size="24" fill="var(--ink)">Input</text>
    <text x="320" y="100" text-anchor="middle" font-size="24" fill="var(--ink)">Output</text>
  </svg>
  <div data-course-animation-controls hidden>
    <button class="reset" type="button" data-course-animation-play aria-controls="signal-diagram">Play / Resume</button>
    <button class="reset" type="button" data-course-animation-pause aria-controls="signal-diagram" disabled>Pause</button>
    <button class="reset" type="button" data-course-animation-reset aria-controls="signal-diagram">Reset</button>
  </div>
  <figcaption>Read left to right: input → propagation → output. The dot represents a signal and the arrow its direction. Schematic, not quantitative results; the 4-second cycle is only for observation.</figcaption>
</figure>
```

For a static diagram, remove `animate`, the controls, and `data-course-animation`, keeping the SVG and caption. Static attributes must match animation starting values; explain essential steps and conclusions in prose or static panels as well. More complex parameter demonstrations can use native JavaScript inside an isolated region. Canvas drawings require a static SVG/table and a textual alternative.

SVG `<use>`, `<image>`, and drawing attributes may only reference embedded resources. Arrows, gradients, and filters use `#id` / `url(#id)` within the file, never external SVG files. Resource validation also checks animated changes to links, fill, filters, and related properties; it does not download resources. Default repackaging preserves SVG and captions verbatim. Adding diagrams to an existing textbook still means appending only at the end of its current `<article>`.

Browser verification covers initial drawings, actual movement, pause/resume/reset, keyboard controls, JavaScript disabled, reduced motion, offline requests, dark mode, and narrow screens. Implementation references: [SVG animation controls](https://developer.mozilla.org/en-US/docs/Web/API/SVGSVGElement), [starting an animation](https://developer.mozilla.org/en-US/docs/Web/API/SVGAnimationElement/beginElement), and [SVG local and resource references](https://developer.mozilla.org/en-US/docs/Web/SVG/Guides/Linking).

<!-- readme-section: annotations -->
## Highlights and reading notes

New standalone HTML includes a “Notes” button. Selecting body text opens a compact toolbar nearby. Color dots have no preselected color for a new selection; clicking one immediately marks with the current pen. The highlighter or underline icon uses default yellow for new marks and keeps the actual color of an existing mark. New marks do not inherit the last color used. “Note” opens an editor near the quote. Clicking an existing mark lets you change color or style, add a note, or delete it. Selections may span inline elements and paragraphs. The toolbar supports 1–4 for colors and N for notes, with Ctrl+Alt+H / Ctrl+Alt+N retained. Formula graphics, interactive experiments, and controls are excluded.

Reselecting the complete marked range at the same location shows its existing color and style in the toolbar. Recoloring or switching between highlight and underline updates that record and keeps its note; “Note” opens the existing note. Applying an unchanged color and style adds neither a record nor an undo step. Identical wording at different locations and distinct overlapping selections retain independent annotations.

Notes appear below their paragraphs on every screen, expanded by default, with a paragraph note pin to collapse them. Notes on the same paragraph are grouped together, reserving room before the following text. Editing happens inside the card and saves automatically after a pause. Clicking outside, Escape, or Ctrl/⌘+Enter finishes editing. Autosave preserves the caret, empty notes become plain marks, and marks without notes do not occupy the paragraph note area.

Notes support `**bold**`, inline formulas such as `$E=mc^2, display formulas such as `$\sum_{i=1}^{n}x_i$`, and literal code in backticks. The editor keeps the original syntax and previews it; paragraph notes and the overview use the same renderer. JSON and Markdown exports retain Markdown and TeX source. Incomplete or unsupported formulas remain visible as source; HTML, link, and image syntax is not executed. The existing MathJax dependency supplies offline rendering with scripts, glyphs, and its license embedded. Only base and AMS math packages are enabled, with [formula links and styles filtered](https://docs.mathjax.org/en/v3.2/options/safe.html).

The manifest's `noteMath` defaults to `"auto"` and bundles MathJax for notes when the body has formulas. Set it to `true` to enable note formulas in a book without formulas. With `false`, notes display and export TeX source, and static formulas in the body remain readable.

The “Notes” panel groups annotations by section for review, with All / My notes / Highlights, search, color filtering, quote navigation, and editing inside cards. Import, export, undo, and storage guidance are under “More actions”. The mobile overview uses a closable drawer.

Each textbook allows up to 2000 active annotations, counting both marks and notes. Deletion immediately releases active capacity. Deletion records remain in JSON backups to prevent older backups from resurrecting deleted annotations during merging, and do not count toward the active limit. Backup file size limits and the browser's storage quota still apply.

Annotations stay in the current browser. Use “More actions” to export or import a JSON backup, or to export Markdown. Export saves current input first, and import merges records for the same textbook. The menu shows estimated annotation storage accessible to the current page and when this book last started a JSON export. Export JSON and confirm it was saved before moving or renaming the HTML, clearing browser data, or switching devices. The browser determines the storage scope for `file://`. You can still export notes from the current page if storage fails.

Use the reader toolbar to open References, Notes, or the theme selector. The browser stores the theme choice and the System option follows live system changes. With JavaScript disabled the page follows the system. To move an annotation whose original quote is missing, choose “Reattach to selection”, select the replacement passage, and confirm in the selection toolbar.

The exporter adds a stable textbook identity. Default repackaging preserves the body and keeps that identity for notes. Anchors store the quoted text and surrounding context: inserting text before a quote triggers relocation. Missing or ambiguous quotes stay in the list with an explicit message rather than guessing a new location. JSON from another textbook is rejected. Default `build:standalone <topic>` adds annotation support to existing books.

Interaction design references [EasyRead](https://github.com/Edwardxlai/easyread/tree/ac031c7041836ca157b8b3ce178204f48e923124); this project uses independently written native modules. It uses the [CSS Custom Highlight API](https://developer.mozilla.org/en-US/docs/Web/API/CSS_Custom_Highlight_API) when available and temporary text marks otherwise. Required scripts and styles are embedded in the single HTML file.

<!-- readme-section: language -->
## Output language

**The body text has no language restriction.** You can author a textbook in Chinese, English, or any other language — the builder does not detect or translate the body language, and the resource validator only checks that assets are inlined. Body text uses a shared sans-serif stack; headings use Georgia, Times New Roman, and Chinese serif fallbacks. Both support Latin and CJK text.

Set `"lang": "en"` in the topic manifest; the default is `zh-CN`. On first import, it sets `<html lang>` and the export shell's outline heading, navigation labels, expand/collapse button, table labels, and copy-button labels. Shared shell messages support Chinese and English; other valid language tags use English shell messages without translating the body.

Default repackaging preserves the existing HTML body and `lang`, including manually revised navigation and tables. For an existing file, edit `<html lang>`, outline text, and the toggle's `data-expand-label` / `data-collapse-label` directly; an existing copy-button `aria-label` is also preserved.

The Gene viewer renders static labels in the textbook language and uses the current `<html lang>` for interactive feedback. When generating a native fragment directly, pass the book language as the second argument to `renderGeneViewer(input, lang)`. To translate static labels in an existing viewer, regenerate that fragment from the current HTML data, replace it and refresh the assets.

Built-in experiments OmicsLab, ComputerLab, GradientDemo and the site's CourseOutline component still contain Chinese text; experiments are not translated automatically, and `OmicsLab.vue` still formats numbers with `zh-CN`. Site language, title, and navigation are configured separately in `docs/.vitepress/config.mts`.

<!-- readme-section: delivery -->
## Local delivery

Standalone textbooks are written to `dist/<topic>.html`, directly editable and usable offline. The optional VitePress site output goes to `docs/.vitepress/dist/`; the local build path is set through the `SITE_BASE` environment variable — `/` for a domain root, the matching path for a subdirectory.
