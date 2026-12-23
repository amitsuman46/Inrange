/** Writes dist/sw.js with the list of files to keep for use without a connection. Runs last, once every file is final. */
import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

// Letters most people never need are fetched when used, not in advance.
const RARE = /-(cyrillic|greek|vietnamese|latin-ext)[a-z-]*-wght.*\.woff2$/
export async function makeServiceWorker(out) {
  const assets = (await readdir(join(out, 'assets'))).filter((f) => !RARE.test(f)).sort().map((f) => `/assets/${f}`)
  const files = ['/', ...assets, '/site.webmanifest', '/icon.svg', '/icon-192.png', '/icon-512.png']
  const template = await readFile(new URL('./sw.js', import.meta.url), 'utf8')
  const hash = async (list, extra = '') => { const h = createHash('sha256').update(extra); for (const f of list) h.update(f).update(await readFile(join(out, f === '/' ? 'index.html' : f))); return h.digest('hex').slice(0, 12) }
  const text = template.replace('__VERSION__', await hash(files, template)).replace('__MODELS__', await hash(['/body-female.glb', '/body-male.glb'])).replace('__FILES__', () => JSON.stringify(files))
  if (/__[A-Z]+__/.test(text)) throw new Error('sw.js has an empty value')
  await writeFile(join(out, 'sw.js'), text)
  return files.length
}
