import type { SupabaseClient, User } from '@supabase/supabase-js'
import { useCallback, useEffect, useRef, useState } from 'react'
import { loadPeople, savePeople } from './people'
import { loadReports, saveReports } from './storage'
import { SYNC_KEY, apply, loadSync, noteRemoved, plan, print, saveSync, type Local, type Row } from './sync'
import { loadVisits, saveVisits } from './visit'

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined, KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
/** Without these settings the app works as before, with no sign-in. */
export const canSignIn = !!URL_ && !!KEY
const AUTH_KEY = 'human-anatomy.auth.v1'

// Coming back from Google. The one-time code is taken out of the address before anything is drawn.
let returned: { code?: string; error?: string } | undefined
if (canSignIn && typeof location !== 'undefined') {
  const q = new URLSearchParams(location.search), code = q.get('code') ?? undefined, error = q.get('error') ?? undefined
  if (code || error) { returned = { code, error }; history.replaceState(null, '', `${location.pathname}#/body`) }
}

let client: Promise<SupabaseClient> | undefined
/** Loaded only for people who sign in. Everyone else never contacts Supabase. */
const supabase = () => client ??= import('@supabase/supabase-js').then(({ createClient }) =>
  createClient(URL_!, KEY!, { auth: { flowType: 'pkce', storageKey: AUTH_KEY, detectSessionInUrl: false } })).catch((e) => { client = undefined; throw e })
const hasSession = () => { try { return !!localStorage.getItem(AUTH_KEY) } catch { return false } }

export type Saving = 'saved' | 'saving' | 'offline' | 'not-set-up' | 'full' | 'failed'
export interface Account {
  user?: { id: string; email: string; name: string }
  /** The person agreed to keep their reports in this account. */
  on: boolean
  /** The reports on this device belong to a different account. */
  taken: boolean
  saving: Saving
  signIn: () => Promise<boolean>
  turnOn: () => void
  /** Proves to our own server who is asking. Undefined when signed out. */
  token: () => Promise<string | undefined>
  /** Returns false if something could not be saved first, in which case nothing happens. */
  signOut: (clear: boolean) => Promise<boolean>
  remove: () => Promise<boolean>
}

export const readLocal = (): Local => ({ reports: loadReports(), people: loadPeople(), visits: loadVisits() })
const store = (l: Local) => saveReports(l.reports) && savePeople(l.people) && saveVisits(l.visits)
/** Call after a change on this device, with what was there before. */
export function recordRemovals(before: Local) { const s = loadSync(); if (s) saveSync(noteRemoved(before, readLocal(), s)) }

const PAGE = 500
async function download(db: SupabaseClient): Promise<Row[]> {
  const rows: Row[] = []
  for (;;) {
    const { data, error } = await db.from('items').select('kind,id,data').order('kind').order('id').range(rows.length, rows.length + PAGE - 1)
    if (error) throw error
    rows.push(...(data as Row[]))
    if (data.length < PAGE) return rows
  }
}

const reason = (e: unknown): Saving => {
  const code = (e as { code?: string } | null)?.code ?? ''
  return code === 'PGRST205' || code === '42P01' || code === '42501' ? 'not-set-up' : code === 'local-full' ? 'full' : !navigator.onLine || /fetch|network|load failed/i.test(String((e as Error)?.message)) ? 'offline' : 'failed'
}

async function syncOnce(db: SupabaseClient, uid: string, onChange: (l: Local) => void) {
  const rows = await download(db)
  // From here to the save nothing waits, so an edit made meanwhile cannot slip in between.
  const state = loadSync()
  if (state?.owner !== uid) return
  const local = readLocal(), p = plan(local, rows, state), next = apply(local, p.pull)
  if (p.pull.size) {
    if (!store(next)) { store(local); throw Object.assign(new Error('storage'), { code: 'local-full' }) }
    onChange(next)
  }
  saveSync({ ...state, base: p.base })
  for (let i = 0; i < p.push.length; i += 50) {
    const part = p.push.slice(i, i + 50)
    const { error } = await db.from('items').upsert(part.map((r) => ({ ...r, user_id: uid })), { onConflict: 'user_id,kind,id' })
    if (error) throw error
    const now = loadSync()
    if (now?.owner !== uid) return
    const done = new Set(part.map((r) => `${r.kind}:${r.id}`)), base = { ...now.base }
    for (const r of part) if (r.data === null) delete base[`${r.kind}:${r.id}`]; else base[`${r.kind}:${r.id}`] = print(r.data)
    saveSync({ ...now, base, removed: now.removed.filter((k) => !done.has(k) || part.some((r) => `${r.kind}:${r.id}` === k && r.data !== null)) })
  }
}

/** `local` is anything that changes when the person's data changes. */
export function useAccount(local: unknown, onChange: (l: Local) => void, tell: (text: string, bad?: boolean) => void, onArrive: () => void): Account {
  const [user, setUser] = useState<Account['user']>()
  const [owner, setOwner] = useState(() => loadSync()?.owner)
  const [saving, setSaving] = useState<Saving>('saving')
  const calls = useRef({ onChange, tell, onArrive }); calls.current = { onChange, tell, onArrive }
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const on = !!user && owner === user.id

  const know = useCallback((u: User | undefined) => setUser((old) => !u ? undefined : old?.id === u.id ? old : { id: u.id, email: u.email ?? '', name: String(u.user_metadata?.full_name ?? u.email ?? 'Account') }), [])

  useEffect(() => {
    const back = returned
    if (!canSignIn || (!back && !hasSession())) return
    let stop = () => {}, over = false
    void (async () => {
      const db = await supabase()
      if (over) return
      const { data } = db.auth.onAuthStateChange((_, session) => know(session?.user))
      stop = () => data.subscription.unsubscribe()
      if (!back) return
      returned = undefined
      if (back.error) return calls.current.tell(back.error === 'access_denied' ? 'Sign-in was cancelled.' : 'Google sign-in did not work. Please try again.', true)
      const { error } = await db.auth.exchangeCodeForSession(back.code!)
      if (error) calls.current.tell('Google sign-in did not work. Please try again.', true); else calls.current.onArrive()
    })().catch(() => calls.current.tell('Could not reach your account. Your reports on this device are fine.', true))
    return () => { over = true; stop() }
  }, [know])

  const sync = useCallback((uid: string): Promise<boolean> => {
    const work = async () => {
      setSaving('saving')
      try {
        const db = await supabase(), run = () => syncOnce(db, uid, (l) => calls.current.onChange(l))
        // One tab at a time.
        await (navigator.locks ? navigator.locks.request('inrange-sync', run) : run())
        setSaving('saved'); return true
      } catch (e) { setSaving(reason(e)); return false }
    }
    const next = queue.current.then(work, work)
    queue.current = next
    return next
  }, [])

  useEffect(() => {
    if (!on) return
    const t = setTimeout(() => void sync(user!.id), 800)
    return () => clearTimeout(t)
  }, [on, user, local, sync])
  useEffect(() => {
    // Saving was turned on or off in another tab.
    const other = (e: StorageEvent) => { if (e.key === SYNC_KEY || e.key === null) setOwner(loadSync()?.owner) }
    addEventListener('storage', other)
    return () => removeEventListener('storage', other)
  }, [])
  useEffect(() => {
    if (!on) return
    let last = Date.now()
    const look = () => { if (document.visibilityState === 'visible' && Date.now() - last > 20_000) { last = Date.now(); void sync(user!.id) } }
    const online = () => void sync(user!.id)
    document.addEventListener('visibilitychange', look); addEventListener('focus', look); addEventListener('online', online)
    return () => { document.removeEventListener('visibilitychange', look); removeEventListener('focus', look); removeEventListener('online', online) }
  }, [on, user, sync])

  const forget = (clear: boolean) => {
    if (!clear) return
    saveSync(undefined); setOwner(undefined)
    const empty: Local = { reports: [], people: { list: [{ id: 'me', name: 'Me' }], active: 'me' }, visits: {} }
    store(empty); calls.current.onChange(empty)
  }
  return {
    user, on, saving, taken: !!user && !!owner && owner !== user.id,
    async signIn() {
      try {
        const { error } = await (await supabase()).auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${location.origin}/`, queryParams: { prompt: 'select_account' } } })
        return !error
      } catch { return false }
    },
    async token() { return (await (await supabase()).auth.getSession()).data.session?.access_token },
    turnOn() { if (user && (!owner || owner === user.id) && saveSync({ owner: user.id, base: {}, removed: [] })) setOwner(user.id) },
    async signOut(clear) {
      if (on && clear && !(await sync(user!.id))) return false
      // Signs out this browser only, and works offline too.
      await (await supabase()).auth.signOut({ scope: 'local' }).catch(() => {})
      setUser(undefined); forget(clear && on)
      return true
    },
    async remove() {
      try {
        const db = await supabase()
        const { error } = await db.rpc('delete_my_account')
        if (error) return false
        if (on) { saveSync(undefined); setOwner(undefined) }
        await db.auth.signOut({ scope: 'local' }).catch(() => {})
        setUser(undefined)
        return true
      } catch { return false }
    },
  }
}
