import { createServer } from 'node:http'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { buildRequest, chatHandler, readEvents } from './chat.mjs'

const ask = (content) => ({ messages: [{ role: 'user', content }], results: ['ALP: 180 U/L, high'] })
const sse = (...events) => events.map((e) => `event: x\ndata: ${JSON.stringify(e)}\n\n`).join('')

describe('buildRequest', () => {
  it('asks OpenAI not to store the reply and includes the results', () => {
    const r = buildRequest(ask('why?'), 'm')
    expect(r).toMatchObject({ model: 'm', store: false, stream: true }); expect(r.instructions).toContain('- ALP: 180 U/L, high')
  })
  it('says when results are not shared', () => expect(buildRequest({ ...ask('why?'), results: [] }, 'm').instructions).toContain('chose not to share'))
  it.each([[undefined], [{}], [{ messages: [] }], [ask('')], [ask('x'.repeat(2001))], [{ messages: [{ role: 'system', content: 'hi' }] }], [{ messages: [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }] }], [{ ...ask('a'), results: [{}] }]])('rejects bad input %#', (b) => expect(buildRequest(b, 'm')).toBeUndefined())
})

it('reads events split in the middle of a character', async () => {
  const bytes = new TextEncoder().encode(sse({ type: 'response.output_text.delta', delta: 'दवा ok' }, { type: 'response.completed' }))
  const chunks = Array.from({ length: Math.ceil(bytes.length / 7) }, (_, i) => bytes.slice(i * 7, i * 7 + 7))
  const got = []; for await (const e of readEvents(chunks)) got.push(e)
  expect(got).toEqual([{ text: 'दवा ok' }])
})
it('reports a stream that just stops', async () => {
  const got = []; for await (const e of readEvents([new TextEncoder().encode(sse({ type: 'response.output_text.delta', delta: 'a' }))])) got.push(e)
  expect(got.at(-1)).toEqual({ error: 'cut-short' })
})

describe('server', () => {
  let openai, supabase, app, base, seen, asked, mode = 'ok', gate = [200, true]
  const token = (sub) => `h.${Buffer.from(JSON.stringify({ sub })).toString('base64url')}.s`
  const listen = (h) => new Promise((r) => { const s = createServer(h); s.listen(0, '127.0.0.1', () => r(s)) })
  const at = (s) => `http://127.0.0.1:${s.address().port}`
  beforeAll(async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    openai = await listen((req, res) => {
      seen = { url: req.url, auth: req.headers.authorization }
      if (mode !== 'ok') { res.writeHead(mode); return res.end('{"error":{"code":"x","message":"secret detail"}}') }
      res.end(sse({ type: 'response.output_text.delta', delta: 'Hello' }, { type: 'response.completed' }))
    })
    supabase = await listen((req, res) => { asked = { url: req.url, auth: req.headers.authorization, apikey: req.headers.apikey }; res.writeHead(gate[0], { 'Content-Type': 'application/json' }); res.end(JSON.stringify(gate[1])) })
    app = await listen(chatHandler({ key: 'sk-test', url: at(openai), accounts: { url: at(supabase), key: 'pub' } })); base = at(app)
  })
  afterAll(() => { openai.close(); supabase.close(); app.close() })
  const post = (body, headers = {}) => fetch(base, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token('asha')}`, ...headers } })

  it('streams an answer', async () => {
    expect(await (await post(ask('hi'))).text()).toBe('{"text":"Hello"}\n{"done":true}\n')
    expect(seen).toEqual({ url: '/responses', auth: 'Bearer sk-test' })
  })
  it('never reveals the key or upstream details', async () => {
    expect(await (await fetch(base)).text()).toBe('{"ready":true}')
    mode = 401; expect(await (await post(ask('hi'))).text()).toBe('{"error":"bad-key"}'); mode = 'ok'
  })
  it.each([[''], ['Bearer sb_publishable_x'], ['Basic a.b.c']])('refuses anyone not signed in: "%s"', async (Authorization) => {
    seen = asked = undefined
    const res = await post(ask('hi'), { Authorization })
    expect([res.status, await res.text()]).toEqual([401, '{"error":"sign-in"}']); expect(seen).toBeUndefined(); expect(asked).toBeUndefined()
  })
  it.each([[401, { code: 'PGRST301' }, 401, 'sign-in'], [409, { code: '23503' }, 401, 'sign-in'], [403, { code: '42501' }, 401, 'sign-in'], [200, false, 429, 'daily'], [404, { code: 'PGRST202' }, 503, 'not-set-up'], [500, {}, 502, 'upstream'], [200, null, 502, 'upstream']])('does not reach OpenAI when Supabase says %s %j', async (status, body, code, error) => {
    seen = undefined; gate = [status, body]
    const res = await post(ask('hi')); gate = [200, true]
    expect([res.status, await res.json()]).toEqual([code, { error }]); expect(seen).toBeUndefined()
    expect(asked).toEqual({ url: '/rest/v1/rpc/use_ai', auth: `Bearer ${token('asha')}`, apikey: 'pub' })
  })
  it('stays closed when accounts are not set up', async () => {
    const s = await listen(chatHandler({ key: 'sk-test', url: at(openai) })); seen = undefined
    const res = await fetch(at(s), { method: 'POST', body: JSON.stringify(ask('hi')), headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token('asha')}` } }); s.close()
    expect(await res.json()).toEqual({ error: 'no-accounts' }); expect(seen).toBeUndefined()
  })
  it('refuses other websites', async () => {
    expect((await post(ask('hi'), { Origin: 'https://evil.example' })).status).toBe(403)
    expect((await post(ask('hi'), { 'Content-Type': 'text/plain' })).status).toBe(403)
    expect((await post(ask('hi'), { Origin: 'null' })).status).toBe(403)
  })
  it('limits how fast it can be used', async () => {
    const codes = []; for (let i = 0; i < 16; i++) codes.push((await post(ask('hi'))).status)
    expect(codes.at(-1)).toBe(429)
    expect((await post(ask('hi'), { Authorization: `Bearer ${token('ben')}` })).status).toBe(200) // others are not held up
  })
})
