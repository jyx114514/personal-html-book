# Maintenance and Verification Guide

[Project overview](../README.en.md) · [Authoring and build](authoring.en.md)

Keep the README focused on project purpose, getting started, limitations, and documentation links. Authoring procedures belong in the authoring guide, engineering details here, and task-specific review records in `internal/`.

<!-- readme-section: dependencies -->
## Dependencies

- Node.js ≥ 22.13.
- Use `markdown-it-mathjax3@^4.3.2`, matching VitePress 1.6's `^4` peer range; do not upgrade this dependency alone to v5.
- pnpm ≥ 10.26 and < 11; the project pins 10.26.0 via `packageManager`, and `allowBuilds` is supported from that release onward ([release notes](https://github.com/pnpm/pnpm.io/blob/main/blog/releases/10.26.md)). Dependencies are locked by the committed `pnpm-lock.yaml`.
- Playwright and the Vue/TypeScript ESLint plugins and parsers are declared and locked dev dependencies, installed by `pnpm install --frozen-lockfile`.
- Browser binaries are separate from npm packages. Windows defaults to existing Microsoft Edge; other platforms default to Playwright Chromium. Verification never silently installs browsers and fails with a nonzero exit when they are missing. Explicitly run `pnpm exec playwright install chromium` and set `COURSE_BROWSER_CHANNEL=chromium` to use a test browser without replacing system Edge. Supported channels: `msedge`, `chrome`, `chromium`.

The default module is the project's `node_modules/playwright`; an external install is no longer required. `COURSE_PLAYWRIGHT_DIR` can still point to an existing `node_modules` that directly contains `playwright/`. See [Playwright's browser documentation](https://playwright.dev/docs/browsers). PowerShell: `$env:COURSE_BROWSER_CHANNEL='chromium'`; Bash: `export COURSE_BROWSER_CHANNEL=chromium`. Missing infrastructure must not become skipped tests reported as success.

<!-- readme-section: checks -->
## Checks and local site build

```bash
# Full local verification (no textbook data required; a working browser is required)
pnpm run verify

# Static diagnosis only; this does not establish offline usability
pnpm run verify:static

# Mandatory browser fixture regression on its own
pnpm run verify:browser

# All unit and browser regressions
pnpm test

# Full lint, including Vue, TypeScript, and browser runtime code
pnpm run lint

# Generate AGENTS and synchronize the Skill copy after editing the source
pnpm run sync:agents

# Once local site pages are ready, preview or build the VitePress site
pnpm run dev
pnpm run build
pnpm run preview

# Delivery verification of the current built standalone HTML files
pnpm run verify:html
pnpm run verify:html --topic my-topic
```

| Command | Coverage | What passing establishes |
| --- | --- | --- |
| `verify:static` | Documentation, types, full lint, model checks, isolated export and site builds | Static and build checks passed; offline usability remains unverified |
| `verify:browser` | Chinese/English shell, SVG, annotation and Gene map fixtures, offline `file://`, request monitoring, no JS, interactions, wide and narrow viewports | Browser regression of the workflow passed, not acceptance of arbitrary textbooks |
| `verify` | Both layers required; missing browsers fail | Complete local workflow verification passed |
| `verify:html` | All current local `dist/` books or the book selected by `--topic`, copied with manifests for isolated verification | The current books listed in the report passed automated delivery checks; scientific content still requires review |

<!-- readme-section: regression -->
### Regression coverage

| Check | Entry point | Output under `internal/` |
| --- | --- | --- |
| Build contracts, privacy, outline, Markdown, note models and registered lab checks | `verify:static` | |
| Standalone shell, outline, code copying, print and responsive layout | `scripts/browser-shell.test.mjs` | `test-feedback-browser/` |
| Gene, native diagrams, notes and reference shelf | `scripts/browser-{genes,diagrams,annotations,reference-shelf}.test.mjs` | `gene-viewer-test/`, `native-diagram-test/`, `annotation-test/`, `reference-shelf-test/` |
| Delivery checks for the current HTML | `scripts/verify-native-html.mjs` | `native-html-test/` |

Specific assertions live in the tests. Local verification uses isolated copies to check offline loading, resource requests, no-JavaScript readability, body preservation, component interactions and repacking after append operations. For workflow and export preview changes, refresh the assets in root `example.html`, preserve its body and verify it.

<!-- readme-section: operations -->
### Maintenance operations

- Register new labs in `docs/.vitepress/theme/labs-registry.mjs` with their component name, supported modes and optional self-check scripts. Place components at `components/<name>.vue`. The exporter, site and verifier read the registry.
- After editing root `SKILL.md`, run `pnpm run sync:agents`. Verification checks AGENTS, the Skill copy, and section markers and executable examples in both language editions of the README and handbooks. Authors verify translation meaning. Verification runs locally.
- For `verify:html`, the default minimum body length is 1 and minimum formula count is 0. Set `minBodyLength` and `minFormulas` under `validation` in the topic manifest. Pass additional private identifiers in the local `COURSE_PRIVATE_TERMS` environment variable as a JSON array of nonempty strings. Verification fails when the textbook, manifest or verification environment is missing.
- Exports back up the old HTML to `internal/html-export-backups/` when the output changes. The optional positive integer `resourceBackupLimit` caps new backups from ordinary asset refreshes for that book. Backups of targeted edits, Markdown replacements and historical exports remain available for manual archiving.
- The client cache under `.standalone/cache/` is keyed by feature set, shared source and dependency versions. Delete the cache to rebuild client bundles. Repository text uses LF.
- Use `--browser msedge`, `--browser chrome`, or `--browser chromium` to select a verification browser. The existing positional Playwright dependency directory remains supported.

<!-- readme-section: scope -->
## Repository scope

| Tracked in version control | Local only |
| --- | --- |
| Project instructions, the two synced `SKILL.md` files, docs, license | `sources/` raw material, `internal/` notes and backups |
| `scripts/` build and verification scripts, `standalone/` export runtime | `content/<topic>/` topic manifests and historical Markdown |
| `docs/.vitepress/` site config, shared theme, interactive components | `docs/index.md`, `docs/chapters/`, `docs/public/` pages and assets |
| Dependency manifests, lockfile, TypeScript config, local check scripts | `dist/` single-file textbooks, site cache and build output, deps and local config |
| Root `example.html` public style and interaction preview | Other HTML, personal textbooks, and temporary comparisons |

`content/` contributes only its `README.md`; `docs/` contributes only the config and shared theme code under `.vitepress/`, excluding caches and build output. Root `example.html` is the explicitly retained public style preview and reuses current shared resources; all other HTML files are ignored. Do not use `git add -f` to add textbooks or pages to this repository.

Git ignore rules do not remove tracked or previously published content. Keep a local copy when removing files from tracking. Rewriting history requires a private backup and authorization.

**Back up textbook bodies and local topic data separately.** This workflow repository does not back up or restore teaching content.

<!-- readme-section: layout -->
## Directory layout

```text
.
├─ .agents/skills/dialogue-to-course/SKILL.md
├─ AGENTS.md、SKILL.md、README.md    # project instructions, conventions, docs
├─ README.en.md                    # English project overview
├─ handbook/                       # authoring and maintenance guides
├─ content/README.md                # local textbook data usage
├─ docs/.vitepress/                 # site config, shared theme, interactive components
├─ standalone/                     # single-file export runtime and shared layout
├─ scripts/                        # build and verification scripts
├─ package.json、pnpm-lock.yaml、pnpm-workspace.yaml、tsconfig.json
└─ LICENSE
```

Topic data, site pages and assets, `dist/`, `sources/`, `internal/`, `.standalone/`, and `node_modules/` are created or restored locally as needed and are outside version control.
