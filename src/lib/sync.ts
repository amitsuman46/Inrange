import type { Person, Report } from '../types'
import { byDate } from './assess'
import { readPeople, readReport } from './history'
import { FIRST, type People } from './people'
import { EMPTY_VISIT, MAX_OWN, readVisits, type Visit } from './visit'

/** Everything the app keeps on this device that also goes to the account. PDF copies are not part of it. */
export interface Local { reports: Report[]; people: People; visits: Record<string, Visit> }
export type Kind = 'report' | 'person' | 'visit'
/** A row in the account. `data` is null once the item was deleted. */
export interface Row { kind: Kind; id: string; data: unknown }
/** `base` is a fingerprint of each item as it was when device and account last agreed. `removed` lists deliberate deletions. */
export interface SyncState { owner: string; base: Record<string, string>; removed: string[] }

export const SYNC_KEY = 'human-anatomy.sync.v1'
const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)

export function loadSync(): SyncState | undefined {
  try {
    const x: unknown = JSON.parse(localStorage.getItem(SYNC_KEY) ?? 'null')
    if (!isObject(x) || typeof x.owner !== 'string' || !isObject(x.base) || !Array.isArray(x.removed)) return undefined
    return { owner: x.owner, base: x.base as Record<string, string>, removed: x.removed.map(String) }
  } catch { return undefined }
}
export function saveSync(s: SyncState | undefined): boolean {
  try { if (s) localStorage.setItem(SYNC_KEY, JSON.stringify(s)); else localStorage.removeItem(SYNC_KEY); return true } catch { return false }
}

/** The database does not keep the order of keys, so they are sorted before comparing. */
const stable = (x: unknown): string => Array.isArray(x) ? `[${x.map(stable).join()}]`
  : isObject(x) ? `{${Object.keys(x).filter((k) => x[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${stable(x[k])}`).join()}}` : JSON.stringify(x) ?? 'null'
/** Short fingerprint (cyrb53), so the device does not store every report twice. */
export function print(x: unknown): string {
  const s = stable(x)
  let a = 0xdeadbeef, b = 0x41c6ce57
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677) }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return `${s.length.toString(36)}.${(4294967296 * (2097151 & b) + (a >>> 0)).toString(36)}`
}

/** Both sides go through the same reader, so an item only counts as changed when its meaning changed. */
function read(kind: Kind, id: string, data: unknown): Report | Person | Visit | undefined {
  if (!isObject(data)) return undefined
  if (kind === 'visit') return readVisits(JSON.stringify({ x: data })).x
  if (kind === 'person') { const p = readPeople([data])[0]; return p?.id === id ? p : undefined }
  const r = readReport(data)
  if (r?.id !== id) return undefined
  const { pdf: _, ...rest } = r
  return { ...rest, person: r.person ?? FIRST }
}

const split = (key: string) => { const at = key.indexOf(':'); return { kind: key.slice(0, at) as Kind, id: key.slice(at + 1) } }

export function collect({ reports, people, visits }: Local, base: Record<string, string> = {}): Map<string, unknown> {
  const out = new Map<string, unknown>()
  const add = (kind: Kind, id: string, data: unknown) => { const v = read(kind, id, data); if (v) out.set(`${kind}:${id}`, v) }
  for (const r of reports) add('report', r.id, r)
  for (const [id, v] of Object.entries(visits)) if (base[`visit:${id}`] || print(v) !== print(EMPTY_VISIT)) add('visit', id, v)
  for (const p of people.list) {
    // Every new device starts with an empty "Me". It is not worth keeping until something is in it.
    const untouched = p.id === FIRST && p.name === 'Me' && !p.sex && !reports.some((r) => (r.person ?? FIRST) === FIRST) && !out.has(`visit:${FIRST}`)
    if (base[`person:${p.id}`] || !untouched) add('person', p.id, p)
  }
  return out
}

/** Remembers deletions made here, so an item that is merely missing is never mistaken for a deleted one. */
export function noteRemoved(before: Local, after: Local, s: SyncState): SyncState {
  const was = collect(before, s.base), now = collect(after, s.base)
  const gone = [...was.keys()].filter((k) => !now.has(k) && s.base[k])
  return { ...s, removed: [...new Set([...s.removed, ...gone])].filter((k) => !now.has(k)) }
}

/** Both sides changed the same item. Nothing a person typed is thrown away silently. */
function settle(kind: Kind, mine: unknown, theirs: unknown, first: boolean): unknown {
  if (kind === 'report') {
    const [a, b] = [mine as Report, theirs as Report]
    const [win, lose] = (a.savedAt ?? '') >= (b.savedAt ?? '') ? [a, b] : [b, a]
    const old = [{ savedAt: lose.savedAt, date: lose.date, lab: lose.lab, results: lose.results }, ...(win.versions ?? []), ...(lose.versions ?? [])]
    const seen = new Set([print({ date: win.date, lab: win.lab, results: win.results })])
    const versions = old.filter((v) => { const k = print({ date: v.date, lab: v.lab, results: v.results }); return !seen.has(k) && !!seen.add(k) }).slice(0, 30)
    return { ...win, ...(versions.length && { versions }) }
  }
  if (kind === 'person') return first ? theirs : mine
  const [a, b] = [mine as Visit, theirs as Visit]
  const about = Object.fromEntries(Object.entries(a.about).map(([k, v]) => [k, v || b.about[k as keyof Visit['about']]]))
  return { skip: [...new Set([...b.skip, ...a.skip])], own: [...new Set([...b.own, ...a.own])].slice(0, MAX_OWN), about }
}

export interface Plan { /** Changes for this device. Undefined means delete. */ pull: Map<string, unknown>; /** Changes for the account. */ push: Row[]; base: Record<string, string> }

export function plan(local: Local, rows: Row[], s: SyncState): Plan {
  const mine = collect(local, s.base), removed = new Set(s.removed)
  const theirs = new Map(rows.map((r) => [`${r.kind}:${r.id}`, r.data]))
  const out: Plan = { pull: new Map(), push: [], base: {} }
  for (const key of new Set([...mine.keys(), ...theirs.keys()])) {
    const { kind, id } = split(key), l = mine.get(key), base = s.base[key], raw = theirs.get(key)
    const r = raw === null || raw === undefined ? raw : read(kind, id, raw)
    // Written by a newer version of the app. Left alone, so nothing is lost.
    if (raw && !r) { if (base) out.base[key] = base; continue }
    const lp = l && print(l), rp = r && print(r)
    const push = (data: unknown) => { out.push.push({ kind, id, data }); if (base) out.base[key] = base }
    if (!r) {
      if (l && r === null && lp === base) out.pull.set(key, undefined)
      else if (l) push(l)
    } else if (!l) {
      if (removed.has(key) && rp === base) push(null)
      else { out.pull.set(key, r); out.base[key] = rp! }
    } else if (lp === rp) out.base[key] = rp!
    else if (lp === base) { out.pull.set(key, r); out.base[key] = rp! }
    else if (rp === base) push(l)
    else { const both = read(kind, id, settle(kind, l, r, !base)); out.pull.set(key, both); if (print(both) === rp) out.base[key] = rp!; else push(both) }
  }
  return out
}

export function apply(local: Local, pull: Plan['pull']): Local {
  if (!pull.size) return local
  const reports = new Map(local.reports.map((r) => [r.id, r])), people = new Map(local.people.list.map((p) => [p.id, p])), visits = { ...local.visits }
  for (const [key, data] of pull) {
    const { kind, id } = split(key)
    if (kind === 'report') { if (data) { const pdf = reports.get(id)?.pdf; reports.set(id, { ...(data as Report), ...(pdf && { pdf }) }) } else reports.delete(id) }
    else if (kind === 'person') { if (data) people.set(id, data as Person); else people.delete(id) }
    else if (data) visits[id] = data as Visit
    else delete visits[id]
  }
  // A report added on one device while its person was deleted on another must not become invisible.
  for (const r of reports.values()) { const id = r.person ?? FIRST; if (!people.has(id)) people.set(id, { id, name: id === FIRST ? 'Me' : 'Recovered profile' }) }
  // Drops the empty "Me" of a new device once real people have arrived.
  const me = people.get(FIRST), mine = [...reports.values()].some((r) => (r.person ?? FIRST) === FIRST)
  if (me && me.name === 'Me' && !me.sex && !mine && !visits[FIRST] && !pull.get(`person:${FIRST}`) && people.size > 1) people.delete(FIRST)
  if (!people.size) people.set(FIRST, { id: FIRST, name: 'Me' })
  const list = [...people.values()]
  return { reports: byDate([...reports.values()]), people: { list, active: list.find((p) => p.id === local.people.active)?.id ?? list[0].id }, visits }
}
