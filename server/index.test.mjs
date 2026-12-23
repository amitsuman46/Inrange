import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { appServer } from './index.mjs'

let top, server, port
beforeAll(async () => {
  top = mkdtempSync(join(tmpdir(), 'inrange-')); const dir = join(top, 'dist')
  mkdirSync(join(dir, 'tests/alt'), { recursive: true }); mkdirSync(join(dir, 'assets'))
  writeFileSync(join(top, '.env'), 'SECRET'); writeFileSync(join(dir, 'index.html'), 'home'); writeFileSync(join(dir, 'tests/alt/index.html'), 'alt page'); writeFileSync(join(dir, 'assets/a.js'), 'let a'); writeFileSync(join(dir, 'assets/w.mjs'), 'let w'); writeFileSync(join(dir, 'sw.js'), 'let s')
  server = appServer({ dir, chat: (req, res) => res.end(`chat ${req.method}`) })
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); port = server.address().port
})
afterAll(() => { server.close(); rmSync(top, { recursive: true, force: true }) })
/** Sends the path exactly as written. fetch would tidy up "..". */
const get = (path, method = 'GET', headers = {}) => new Promise((ok, no) => request({ port, host: '127.0.0.1', path, method, headers }, (res) => { let body = ''; res.on('data', (c) => { body += c }).on('end', () => ok({ status: res.statusCode, headers: res.headers, body })) }).on('error', no).end())

it('serves pages, and sends folders to one address', async () => {
  expect(await get('/?code=1')).toMatchObject({ status: 200, body: 'home', headers: { 'cache-control': 'no-cache' } })
  expect(await get('/tests/alt/')).toMatchObject({ status: 200, body: 'alt page' })
  expect(await get('/tests/alt')).toMatchObject({ status: 301, headers: { location: '/tests/alt/' } })
  expect((await get('//evil.example/..//tests')).headers.location ?? '').not.toMatch(/^\/\//)
})
it('compresses, and keeps assets for a long time', async () => {
  const r = await get('/assets/a.js', 'GET', { 'Accept-Encoding': 'gzip' })
  expect(r.headers).toMatchObject({ 'content-encoding': 'gzip', 'content-type': 'text/javascript; charset=utf-8' }); expect(r.headers['cache-control']).toContain('immutable')
})
it.each(['/../.env', '/%2e%2e/.env', '/..%2f.env', '/assets/../../.env', '/%2e%2e%2f%2e%2e%2f.env', '/.env', '/missing', '/%00'])('never serves %s', async (p) => {
  const r = await get(p); expect(r.status).toBe(404); expect(r.body).not.toContain('SECRET')
})
it('sends the PDF reader as a script, and never holds back an update', async () => {
  expect((await get('/assets/w.mjs')).headers['content-type']).toBe('text/javascript; charset=utf-8')
  expect((await get('/sw.js')).headers['cache-control']).toBe('no-cache')
})
it('handles other requests', async () => {
  expect((await get('/%zz')).status).toBe(400); expect((await get('/', 'POST')).status).toBe(405)
  expect(await get('/', 'HEAD')).toMatchObject({ status: 200, body: '' }); expect((await get('/api/chat', 'POST')).body).toBe('chat POST')
})
