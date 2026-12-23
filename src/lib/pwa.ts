import { useEffect, useRef, useSyncExternalStore } from 'react'

/** Chrome, Edge and Samsung Internet hand over their own install window. Safari has none, so people get instructions. */
interface InstallEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
export type Install = 'installed' | 'ready' | 'ios' | 'none'

let offer: InstallEvent | undefined, installed = false
const listeners = new Set<() => void>(), changed = () => listeners.forEach((l) => l())
export const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
const ios = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

if (typeof window !== 'undefined') {
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e as InstallEvent; changed() })
  addEventListener('appinstalled', () => { offer = undefined; installed = true; changed() })
}
const state = (): Install => (installed || standalone() ? 'installed' : offer ? 'ready' : ios() ? 'ios' : 'none')
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
export const useInstall = () => useSyncExternalStore(subscribe, state)
export async function install() {
  const e = offer
  if (!e) return
  offer = undefined // the browser allows each offer to be used once
  await e.prompt(); await e.userChoice; changed()
}

/** Starts offline support once someone uses the app itself, so a quick look at the front page downloads nothing extra. */
export function useOffline(start: boolean, onUpdate: (apply: () => void) => void) {
  const tell = useRef(onUpdate); tell.current = onUpdate
  useEffect(() => {
    if (!start || !import.meta.env.PROD || !('serviceWorker' in navigator)) return
    const sw = navigator.serviceWorker
    let over = false, applying = false, reg: ServiceWorkerRegistration | undefined, last = Date.now()
    const offerUpdate = (w: ServiceWorker) => { if (!over) tell.current(() => { applying = true; w.postMessage('update') }) }
    const reload = () => { if (applying) location.reload() }
    const look = () => { if (document.visibilityState === 'visible' && Date.now() - last > 3_600_000) { last = Date.now(); void reg?.update().catch(() => {}) } }
    sw.addEventListener('controllerchange', reload); document.addEventListener('visibilitychange', look)
    void (async () => {
      reg = await sw.register('/sw.js')
      if (over) return
      if (reg.waiting && sw.controller) offerUpdate(reg.waiting)
      reg.addEventListener('updatefound', () => { const w = reg!.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed' && sw.controller) offerUpdate(w) }) })
      const ready = await sw.ready
      ready.active?.postMessage({ keep: performance.getEntriesByType('resource').map((r) => new URL(r.name)).filter((u) => u.origin === location.origin).map((u) => u.pathname) })
      // Asks the browser not to clear an installed app's reports when space runs low.
      if (standalone()) await navigator.storage?.persist?.()
    })().catch(() => { /* the app works without it */ })
    return () => { over = true; sw.removeEventListener('controllerchange', reload); document.removeEventListener('visibilitychange', look) }
  }, [start])
}
