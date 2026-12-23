/* Lets InRange open without a connection. The build fills in the three values below, see make-sw.mjs. */
const VERSION = '__VERSION__', MODELS = 'inrange-models-__MODELS__', FILES = __FILES__
const APP = `inrange-app-${VERSION}`, PAGES = 'inrange-pages'

self.addEventListener('install', (e) => e.waitUntil(caches.open(APP).then((c) => c.addAll(FILES.map((f) => new Request(f, f.startsWith('/assets/') ? {} : { cache: 'reload' }))))))
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith('inrange-') && ![APP, MODELS, PAGES].includes(name)) await caches.delete(name)
  await self.clients.claim()
})()))

const isModel = (path) => /^\/body-(fe)?male\.glb$/.test(path)
self.addEventListener('message', (e) => {
  if (e.data === 'update') self.skipWaiting()
  // Files the page loaded before this worker was in charge.
  else if (Array.isArray(e.data?.keep)) e.waitUntil(Promise.all(e.data.keep.map(async (path) => {
    if (!isModel(path) && !path.startsWith('/assets/')) return
    const cache = await caches.open(isModel(path) ? MODELS : APP)
    if (!(await cache.match(path))) await cache.add(path).catch(() => {})
  })))
})

async function kept(name, request) {
  const cache = await caches.open(name), hit = await cache.match(request)
  if (hit) return hit
  const res = await fetch(request)
  if (res.status === 200) await cache.put(request, res.clone()).catch(() => {}) // a full disk must not break the app
  return res
}
async function guide(request) {
  const cache = await caches.open(PAGES)
  try { const res = await fetch(request); if (res.status === 200) await cache.put(request, res.clone()).catch(() => {}); return res }
  catch { return (await cache.match(request)) ?? Response.redirect('/') }
}

self.addEventListener('fetch', (e) => {
  const { request } = e, url = new URL(request.url)
  // Sign-in, saved reports and Ask AI always go straight to the network. Health data is never kept here.
  if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return
  if (request.mode === 'navigate') e.respondWith(url.pathname === '/' ? caches.open(APP).then((c) => c.match('/')).then((r) => r ?? fetch(request)) : guide(request))
  else if (isModel(url.pathname)) e.respondWith(kept(MODELS, url.pathname))
  else if (FILES.includes(url.pathname) || url.pathname.startsWith('/assets/')) e.respondWith(kept(APP, url.pathname))
})
