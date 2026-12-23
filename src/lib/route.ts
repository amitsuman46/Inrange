import { useEffect, useState } from 'react'
import { ORGAN_IDS, PARAMETER_BY_ID } from '../data/parameters'
import type { OrganId } from '../types'

/** `auto` marks an address with no page in it, where the app picks the first screen. */
export type Route = { page: 'home'; auto?: boolean } | { page: 'body'; organ?: OrganId } | { page: 'results'; /** The test shown in detail. */ test?: string } | { page: 'reports' } | { page: 'doctor' } | { page: 'about' } | { page: 'add' } | { page: 'edit'; id: string }

export function readRoute(hash: string): Route {
  const [page, arg] = hash.replace(/^#\/?/, '').split('/')
  if (!page) return { page: 'home', auto: true }
  if (page === 'home') return { page }
  if (page === 'results') return { page, test: arg && PARAMETER_BY_ID.has(arg) ? arg : undefined }
  if (page === 'reports' || page === 'doctor' || page === 'about' || page === 'add') return { page }
  if (page === 'edit' && arg) return { page, id: arg }
  return { page: 'body', organ: ORGAN_IDS.find((o) => o === arg) }
}
export const link = (r: Route) => `#/${r.page}${r.page === 'body' && r.organ ? `/${r.organ}` : r.page === 'edit' ? `/${r.id}` : r.page === 'results' && r.test ? `/${r.test}` : ''}`
export const go = (r: Route) => { location.hash = link(r) }
/** Like `go`, but Back skips over the page being left. For small steps that should not fill the history. */
export const swap = (r: Route) => location.replace(link(r))

let unsaved = false
/** A form calls this so that Back, links and closing the tab ask before typed numbers are lost. */
export const setUnsaved = (value: boolean) => { unsaved = value }

export function useRoute(): Route {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    let shown = location.hash
    setHash(shown) // the address may have changed between the first render and now
    const change = () => {
      if (location.hash === shown) return
      if (unsaved && !confirm('Leave without saving? The numbers you entered will be lost.')) { history.pushState(null, '', shown || '#/body'); return }
      unsaved = false; shown = location.hash; setHash(shown)
    }
    const leave = (e: BeforeUnloadEvent) => { if (unsaved) e.preventDefault() }
    addEventListener('hashchange', change); addEventListener('beforeunload', leave)
    return () => { removeEventListener('hashchange', change); removeEventListener('beforeunload', leave) }
  }, [])
  return readRoute(hash)
}
