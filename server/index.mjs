/** Runs the finished app online: the built pages from dist, and Ask AI. Start it with `npm start` after `npm run build`. */
import { readFile, stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { gzip } from 'node:zlib'
import { chatHandler } from './chat.mjs'

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.wasm': 'application/wasm' }
const SMALLER = new Set(['.html', '.js', '.mjs', '.css', '.svg', '.json', '.webmanifest', '.txt', '.xml', '.glb', '.wasm'])
const squeeze = promisify(gzip)

export function appServer({ dir, chat }) {
  const root = resolve(dir), kept = new Map()
  /** The files never change while the server runs, so each is read and compressed once. */
  const load = (file) => {
    if (!kept.has(file)) kept.set(file, readFile(file).then(async (raw) => ({ raw, small: SMALLER.has(extname(file)) ? await squeeze(raw) : undefined })).catch((e) => { kept.delete(file); throw e }))
    return kept.get(file)
  }
  return createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin'); res.setHeader('X-Frame-Options', 'DENY')
    const plain = (status, text) => { res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end(req.method === 'HEAD' ? undefined : text) }
    try {
      let path
      try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname) } catch { return plain(400, 'Bad address') }
      if (path === '/api/chat') return await chat(req, res)
      if (req.method !== 'GET' && req.method !== 'HEAD') return plain(405, 'Not allowed')
      let file = join(root, path)
      if (path.includes('\0') || (file !== root && !file.startsWith(root + sep))) return plain(404, 'Page not found')
      const info = await stat(file).catch(() => undefined)
      if (info?.isDirectory()) {
        // Search engines should see one address per page.
        if (!path.endsWith('/')) { res.writeHead(301, { Location: `${encodeURI(path).replace(/^\/+/, '/')}/` }); return res.end() }
        file = join(file, 'index.html')
      }
      const found = await load(file).catch(() => undefined)
      if (!found) return plain(404, 'Page not found')
      const zip = found.small && /\bgzip\b/.test(req.headers['accept-encoding'] ?? ''), body = zip ? found.small : found.raw
      res.writeHead(200, {
        'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Content-Length': body.length, Vary: 'Accept-Encoding', ...(zip && { 'Content-Encoding': 'gzip' }),
        // Files in assets have a new name whenever they change.
        'Cache-Control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : extname(file) === '.html' || path === '/sw.js' ? 'no-cache' : 'public, max-age=3600',
      })
      res.end(req.method === 'HEAD' ? undefined : body)
    } catch (e) {
      console.error('Request failed:', e?.message)
      if (res.headersSent) res.end(); else plain(500, 'Something went wrong')
    }
  })
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const env = process.env, port = Number(env.PORT) || 4173
  const chat = chatHandler({ key: env.OPENAI_API_KEY?.trim(), accounts: { url: env.VITE_SUPABASE_URL?.trim(), key: env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() }, model: env.OPENAI_MODEL?.trim() || undefined, url: env.OPENAI_BASE_URL?.trim() || undefined })
  const server = appServer({ dir: fileURLToPath(new URL('../dist', import.meta.url)), chat })
  server.listen(port, '0.0.0.0', () => console.log(`InRange is running on port ${port}`))
  process.on('SIGTERM', () => { server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 10_000).unref() })
}
