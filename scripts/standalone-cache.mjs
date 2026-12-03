import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'

export async function writeAtomic(target, content, beforeReplace) {
  const temporary = path.join(path.dirname(target), `.${path.basename(target)}-${randomUUID()}.tmp`)
  try {
    await writeFile(temporary, content, { flag: 'wx' })
    await beforeReplace?.()
    await rename(temporary, target)
  } finally {
    await rm(temporary, { force: true })
  }
}

export async function clientSourceHash(root) {
  const hash = createHash('sha256').update(JSON.stringify(process.versions))
  async function include(relative) {
    const entries = await readdir(path.join(root, relative), { withFileTypes: true })
    for (const entry of entries.sort((a, b) => a.name < b.name ? -1 : Number(a.name > b.name))) {
      const file = relative + '/' + entry.name
      if (entry.isDirectory()) await include(file)
      else if (entry.isFile()) hash.update(JSON.stringify([file, await readFile(path.join(root, file), 'utf8')]))
    }
  }
  for (const directory of ['standalone', 'docs/.vitepress/theme']) await include(directory)
  for (const file of ['scripts/build-standalone.mjs', 'scripts/standalone-cache.mjs', 'package.json', 'pnpm-lock.yaml']) {
    hash.update(JSON.stringify([file, await readFile(path.join(root, file), 'utf8')]))
  }
  return hash.digest('hex')
}

export async function loadClientBundle(cacheDir, sourceHash, key, build) {
  const digest = createHash('sha256').update(JSON.stringify([sourceHash, key])).digest('hex')
  const cacheFile = path.join(cacheDir, `${digest}.json`)
  try {
    const stored = JSON.parse(await readFile(cacheFile, 'utf8'))
    if (stored?.key === key && typeof stored.css === 'string' && typeof stored.js === 'string') {
      console.log(`Reused standalone client: ${key}`)
      return stored
    }
  } catch (error) {
    if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error
  }
  const bundle = await build()
  await mkdir(cacheDir, { recursive: true })
  await writeAtomic(cacheFile, JSON.stringify({ key, ...bundle }))
  return bundle
}
