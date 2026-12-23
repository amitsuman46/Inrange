/**
 * Runs after `vite build`. Writes pages that can be read without JavaScript into dist, for search engines and link previews:
 * the landing page inside index.html, one page per blood test, the guides, sitemap.xml and robots.txt.
 * Set SITE_URL (for example https://inrange.example) so pages can state their full address.
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build, loadEnv } from 'vite'
import { makeServiceWorker } from './make-sw.mjs'

const out = resolve(process.argv[2] ?? 'dist'), temp = resolve('node_modules/.prerender')
const raw = loadEnv('production', '.', 'SITE_URL').SITE_URL?.trim()
let site
if (raw) {
  const url = new URL(raw) // stops the build on a typing mistake
  if (!/^https?:$/.test(url.protocol) || url.pathname !== '/') throw new Error('SITE_URL must be only the start of the address, such as https://inrange.example')
  site = url.origin
}
try {
  await build({ configFile: false, logLevel: 'error', publicDir: false, build: { ssr: 'src/seo/render.tsx', outDir: temp, emptyOutDir: true, rollupOptions: { output: { entryFileNames: 'render.mjs' } } } })
  const { PAGES, homeTags, landing, render, sitemap } = await import(pathToFileURL(join(temp, 'render.mjs')).href)
  const write = async (path, text) => { const file = join(out, path); await mkdir(dirname(file), { recursive: true }); await writeFile(file, text) }

  const index = await readFile(join(out, 'index.html'), 'utf8')
  for (const mark of ['<!--head-->', '<!--landing-->']) if (!index.includes(mark)) throw new Error(`dist/index.html has no ${mark}. Run vite build first.`)
  const styles = (index.match(/<link rel="stylesheet"[^>]*>/g) ?? []).join('\n    ')
  await write('index.html', index.replace('<!--head-->', () => homeTags(site)).replace('<!--landing-->', () => landing()))
  for (const page of PAGES) await write(join(page.path, 'index.html'), render(page, { site, styles }))
  await write('robots.txt', `User-agent: *\nAllow: /\nDisallow: /api/\n${site ? `\nSitemap: ${site}/sitemap.xml\n` : ''}`)
  if (site) await write('sitemap.xml', sitemap(site))
  console.log(`${await makeServiceWorker(out)} files work offline.`)
  console.log(`${PAGES.length + 1} pages written${site ? ` for ${site}` : ''}.`)
  if (!site) console.warn('SITE_URL is not set, so sitemap.xml, canonical links and preview images were left out. Set it before going online.')
} finally { await rm(temp, { recursive: true, force: true }) }
