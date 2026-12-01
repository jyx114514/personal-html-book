import assert from 'node:assert/strict'
import { test } from 'node:test'
import { execFileSync } from 'node:child_process'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createFixture } from './test-fixture.mjs'
import { browserRuntime, launchBrowser } from './browser-runtime.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))

test('reference tables retain full structure, header references and independent scrolling', async t => {
  const { fixture, cleanup } = await createFixture()
  t.after(cleanup)
  const folder = path.join(fixture, 'content/shelf-tables')
  await mkdir(folder, { recursive: true })
  await writeFile(path.join(folder, 'manifest.json'), JSON.stringify({ topic: 'shelf-tables', title: 'Reference tables', output: 'shelf-tables.html', chapters: ['one.md'] }))
  const table = id => {
    const headers = Array.from({ length: 12 }, (_, column) =>
      `<th id="${id}-header-${column}" scope="col">Measurement column ${column}</th>`)
    const rows = Array.from({ length: 20 }, (_, row) => {
      const cells = Array.from({ length: 12 }, (_, column) =>
        `<td headers="${id}-header-${column}"><p><strong>Sample ${row}, ${column}</strong></p></td>`)
      return `<tr>${cells.join('')}</tr>`
    })
    return `<table id="${id}"><caption>${id} caption</caption><thead><tr>${headers.join('')}</tr></thead><tbody>${rows.join('')}</tbody><tfoot><tr><td colspan="12">All samples retained</td></tr></tfoot></table>`
  }
  await writeFile(path.join(folder, 'one.md'), `## Tables\n\n<div class="course-table-scroll">${table('wrapped')}</div>\n\n${table('plain')}\n\n<div class="table-wrap">${table('legacy')}</div>\n\n<figure>${table('figure-table')}<figcaption>Complete figure caption</figcaption></figure>\n`)
  execFileSync(process.execPath, ['scripts/build-standalone.mjs', 'shelf-tables'], { cwd: fixture, stdio: 'pipe' })
  const file = path.join(fixture, 'dist/shelf-tables.html')
  const saved = await readFile(file, 'utf8')
  const browser = await launchBrowser(browserRuntime())
  t.after(() => browser.close())
  const context = await browser.newContext({ offline: true, viewport: { width: 1440, height: 900 } })
  t.after(() => context.close())
  const page = await context.newPage()
  const errors = [], requests = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => { if (/^https?:/.test(request.url())) requests.push(request.url()) })
  await page.goto(pathToFileURL(file).href)
  const cards = page.locator('.course-reference-card')
  const handle = page.locator('.course-reference-handle')
  const panel = page.locator('.course-reference-panel')
  for (const [index, id] of ['wrapped', 'plain', 'legacy', 'figure-table'].entries()) {
    const original = await page.locator(`#${id}`).evaluate(node => node.outerHTML)
    await page.locator(`#${id} tbody strong`).first().hover()
    await handle.waitFor({ state: 'visible' })
    if (index === 0) {
      // 验证从表格单元格发起真实拖拽时，挂起整张表而非单独段落。
      const bounds = await handle.boundingBox()
      await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
      await page.mouse.down()
      await page.mouse.move(bounds.x - 30, bounds.y + 30, { steps: 8 })
      await panel.waitFor({ state: 'visible' })
      await page.mouse.move(1350, 300, { steps: 12 })
      await page.mouse.up()
    } else await handle.click()
    await cards.nth(index).waitFor()
    const card = cards.nth(index)
    const clone = card.locator('table')
    assert.equal(await card.locator('.course-reference-tools>span').textContent(), '表格')
    assert.equal(await clone.locator('thead th').count(), 12)
    assert.equal(await clone.locator('tbody tr').count(), 20)
    assert.equal(await clone.locator('tbody td').count(), 240)
    assert.equal(await clone.locator('caption').textContent(), `${id} caption`)
    assert.equal(await clone.locator('tfoot td').getAttribute('colspan'), '12')
    assert.equal(await clone.locator('td[headers]').first().getAttribute('headers'), await clone.locator('th').first().getAttribute('id'))
    if (id === 'figure-table') assert.equal(await card.locator('figcaption').textContent(), 'Complete figure caption')
    const scroll = card.locator(id === 'wrapped' ? '.course-table-scroll' : id === 'legacy' ? '.table-wrap' : '.course-reference-content')
    assert.ok(await scroll.evaluate(node => node.scrollWidth > node.clientWidth), `${id} must scroll horizontally inside the card`)
    const pageScroll = await page.evaluate(() => ({ x: scrollX, y: scrollY }))
    await clone.locator('tbody td').first().hover()
    await page.mouse.wheel(400, 0)
    await page.waitForFunction(index => {
      const card = document.querySelectorAll('.course-reference-card')[index]
      return Array.from(card.querySelectorAll('.course-reference-content, .course-table-scroll, .table-wrap')).some(node => node.scrollLeft > 0)
    }, index)
    assert.deepEqual(await page.evaluate(() => ({ x: scrollX, y: scrollY })), pageScroll, 'Table scrolling must not move the textbook')
    assert.equal(await page.locator(`#${id}`).evaluate(node => node.outerHTML), original)
    // 在单元格选字后用快捷键挂起，仍识别同一张表并去重。
    await page.evaluate(id => {
      const range = document.createRange()
      range.selectNodeContents(document.querySelector(`#${id} tbody strong`))
      getSelection().removeAllRanges()
      getSelection().addRange(range)
    }, id)
    await page.keyboard.press('Control+Alt+p')
    assert.equal(await cards.count(), index + 1)
  }
  for (const width of [1280, 1440, 1920, 2560]) {
    await page.setViewportSize({ width, height: 900 })
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    const body = await page.locator('.course-body').boundingBox()
    const side = await panel.boundingBox()
    assert.ok(body.x + body.width <= side.x)
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  const reportDir = path.join(root, 'internal/reference-shelf-test')
  await mkdir(reportDir, { recursive: true })
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme })
    await page.screenshot({ path: path.join(reportDir, `tables-${colorScheme}.png`) })
  }
  const ids = await page.locator('[id]').evaluateAll(nodes => nodes.map(node => node.id))
  assert.equal(ids.length, new Set(ids).size)
  assert.deepEqual(errors, [])
  assert.deepEqual(requests, [])
  assert.equal(await readFile(file, 'utf8'), saved)
})

test('offline reference shelf pins native blocks without changing prose, IDs, notes or document scrolling', async t => {
  const { fixture, cleanup } = await createFixture()
  t.after(cleanup)
  const longCode = Array.from({ length: 80 }, (_, index) => `const value${index} = "${'long line '.repeat(20)}";`).join('\n')
  const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aF1cAAAAASUVORK5CYII='
  for (const lang of ['zh-CN', 'en']) {
    const topic = `shelf-${lang.toLowerCase()}`
    const folder = path.join(fixture, 'content', topic)
    await mkdir(folder, { recursive: true })
    await writeFile(path.join(folder, 'manifest.json'), JSON.stringify({ topic, lang, title: 'References', output: `${topic}.html`, chapters: ['one.md'] }))
    await writeFile(path.join(folder, 'one.md'), `## First

<p id="original">Read <strong>this paragraph</strong> while comparing another chapter.</p>

<figure id="drawing"><svg viewBox="0 0 200 80" role="img" aria-labelledby="drawing-title"><title id="drawing-title">Static figure</title><defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6"><path d="M0 0 L10 5 L0 10Z"/></marker></defs><path d="M10 40 H180" stroke="currentColor" marker-end="url(#arrow)"/></svg><figcaption>Figure caption</figcaption></figure>

<p><img id="pixel" src="${image}" alt="Embedded pixel" width="80" height="80"></p>

\`\`\`js
${longCode}
\`\`\`

## Second

${Array.from({ length: 30 }, (_, index) => `<p>Following paragraph ${index}. Keep the original readable.</p>`).join('\n\n')}
`)
  }
  execFileSync(process.execPath, ['scripts/build-standalone.mjs', 'shelf-zh-cn', 'shelf-en'], { cwd: fixture, stdio: 'pipe' })
  const browser = await launchBrowser(browserRuntime())
  t.after(() => browser.close())
  const reportDir = path.join(root, 'internal/reference-shelf-test')
  await mkdir(reportDir, { recursive: true })
  for (const lang of ['zh-CN', 'en']) {
    const context = await browser.newContext({ offline: true, viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] })
    t.after(() => context.close())
    const page = await context.newPage()
    const errors = [], requests = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('request', request => { if (/^https?:/.test(request.url())) requests.push(request.url()) })
    const file = path.join(fixture, 'dist', `shelf-${lang.toLowerCase()}.html`)
    const saved = await readFile(file, 'utf8')
    await page.goto(pathToFileURL(file).href)
    const original = await page.locator('#original').evaluate(node => node.outerHTML)
    const cards = page.locator('.course-reference-card')
    const panel = page.locator('.course-reference-panel')
    const handle = page.locator('.course-reference-handle')
    const hover = async selector => {
      await page.locator(selector).hover({ position: { x: 10, y: 10 } })
      await handle.waitFor({ state: 'visible' })
    }
    // 真实鼠标拖拽从关闭状态展开面板，然后在右栏放下。
    await hover('#original')
    const grip = await handle.boundingBox()
    await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2)
    await page.mouse.down()
    await page.mouse.move(grip.x - 30, grip.y + 30, { steps: 8 })
    await panel.waitFor({ state: 'visible' })
    await page.mouse.move(1350, 330, { steps: 12 })
    await page.mouse.up()
    await cards.first().waitFor()
    assert.equal(await cards.count(), 1)
    assert.equal(await page.locator('#original').evaluate(node => node.outerHTML), original)
    assert.ok(await cards.first().locator('strong').isVisible())
    await hover('#original')
    await handle.click()
    assert.equal(await cards.count(), 1, 'Repeated pins reuse the same card')
    await hover('#drawing svg')
    await handle.click()
    assert.equal(await cards.count(), 2)
    const svg = cards.nth(1).locator('svg')
    assert.equal(await svg.getAttribute('aria-labelledby'), 'course-reference-2-drawing-title')
    assert.equal(await svg.locator('path[marker-end]').getAttribute('marker-end'), 'url(#course-reference-2-arrow)')
    assert.equal(await cards.nth(1).locator('figcaption').textContent(), 'Figure caption')
    // 图片可直接使用浏览器原生拖拽。
    await page.locator('#pixel').dragTo(panel)
    assert.equal(await cards.count(), 3)
    await hover('article .language-js pre')
    const pinBounds = await handle.boundingBox()
    const copyBounds = await page.locator('article .language-js button.copy').boundingBox()
    assert.ok(pinBounds.x + pinBounds.width <= copyBounds.x, 'Pin handle must not cover the original copy button')
    await handle.focus()
    await page.keyboard.press('Enter')
    assert.equal(await cards.count(), 4)
    const codeCard = cards.nth(3)
    const copy = codeCard.locator('button.copy')
    await copy.click()
    await page.waitForFunction(expected => navigator.clipboard.readText().then(value => value.replace(/\r\n/g, '\n').trim() === expected), longCode)
    assert.ok(await codeCard.locator('pre span[style]').count() > 0, 'Shiki tokens survive copying')
    const codeScroll = codeCard.locator('.course-reference-content')
    assert.ok(await codeScroll.evaluate(node => node.scrollHeight > node.clientHeight))
    await page.evaluate(() => window.scrollTo(0, 600))
    const scrollBefore = await page.evaluate(() => scrollY)
    await codeScroll.hover({ position: { x: 3, y: 60 } })
    await page.mouse.wheel(0, 300)
    await page.waitForFunction(() => document.querySelector('.course-reference-card:last-child .course-reference-content').scrollTop > 0)
    assert.equal(await page.evaluate(() => scrollY), scrollBefore, 'Card scrolling does not move the textbook')
    const ids = await page.locator('[id]').evaluateAll(nodes => nodes.map(node => node.id))
    assert.equal(ids.length, new Set(ids).size, 'Clones must not duplicate document IDs')
    for (const width of [1280, 1440, 1920, 2560]) {
      await page.setViewportSize({ width, height: 900 })
      const body = await page.locator('.course-body').boundingBox()
      const side = await panel.boundingBox()
      assert.ok(body.x + body.width <= side.x, `Reference panel must not cover prose at ${width}px`)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `No page overflow at ${width}px`)
    }
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.locator('.course-notes-toggle').click()
    await panel.waitFor({ state: 'hidden' })
    await page.locator('.course-reference-toggle').click()
    await page.waitForFunction(() => !document.querySelector('.course-notes-panel').open)
    assert.equal(await cards.count(), 4)
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.screenshot({ path: path.join(reportDir, `${lang}-dark.png`) })
    await page.emulateMedia({ colorScheme: 'light' })
    await page.screenshot({ path: path.join(reportDir, `${lang}-light.png`) })
    for (const width of [320, 390, 800, 1279]) {
      await page.setViewportSize({ width, height: 844 })
      assert.equal(await page.locator('.course-reference-toggle').isVisible(), false)
      assert.equal(await panel.isVisible(), false)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    }
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.locator('.course-reference-toggle').click()
    assert.equal(await cards.count(), 4, 'Narrowing the viewport keeps temporary references')
    await cards.first().getByRole('button', { name: lang === 'en' ? 'Go to source' : '回到原文', exact: true }).click()
    assert.ok(await page.locator('#original').evaluate(node => {
      const rect = node.getBoundingClientRect()
      return rect.bottom > 0 && rect.top < innerHeight
    }))
    await cards.first().getByRole('button', { name: lang === 'en' ? 'Remove' : '移除', exact: true }).click()
    assert.equal(await cards.count(), 3)
    await panel.getByRole('button', { name: lang === 'en' ? 'Clear' : '清空', exact: true }).click()
    assert.equal(await cards.count(), 0)
    await page.evaluate(() => {
      const range = document.createRange()
      range.selectNodeContents(document.querySelector('#original strong'))
      getSelection().removeAllRanges()
      getSelection().addRange(range)
    })
    await page.keyboard.press('Control+Alt+p')
    assert.equal(await cards.count(), 1, 'Keyboard shortcut pins the selected paragraph')
    await page.reload()
    assert.equal(await cards.count(), 0)
    assert.equal(await page.locator('#original').evaluate(node => node.outerHTML), original)
    assert.equal(await readFile(file, 'utf8'), saved)
    assert.deepEqual(errors, [])
    assert.deepEqual(requests, [])
  }
  const noJs = await browser.newContext({ offline: true, javaScriptEnabled: false })
  t.after(() => noJs.close())
  const page = await noJs.newPage()
  await page.goto(pathToFileURL(path.join(fixture, 'dist/shelf-en.html')).href)
  assert.ok(await page.locator('#original').isVisible())
  assert.equal(await page.locator('.course-reference-ui').count(), 0)
})
