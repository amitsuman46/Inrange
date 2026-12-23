import type { Person, Report } from '../types'
import { readPeople } from './history'

export const PEOPLE_KEY = 'human-anatomy.people.v1'
/** Reports saved before profiles existed have no person and belong to this one. */
export const FIRST = 'me'
export interface People { list: Person[]; active: string }

export function loadPeople(): People {
  let raw: { list?: unknown; active?: unknown } = {}
  try { raw = JSON.parse(localStorage.getItem(PEOPLE_KEY) ?? '{}') ?? {} } catch { /* start fresh */ }
  const list = readPeople(raw.list)
  if (!list.length) list.push({ id: FIRST, name: 'Me' })
  return { list, active: list.find((p) => p.id === raw.active)?.id ?? list[0].id }
}
export function savePeople(people: People): boolean {
  try { localStorage.setItem(PEOPLE_KEY, JSON.stringify(people)); return true } catch { return false }
}
export const belongsTo = (r: Report, id: string) => (r.person ?? FIRST) === id

/** Adds people from a backup. A report whose person is unknown goes to the active one, so it is never hidden. */
export function mergePeople(now: People, incoming: Person[], reports: Report[]): { people: People; reports: Report[] } {
  const ids = new Set(now.list.map((p) => p.id))
  const list = [...now.list, ...incoming.filter((p) => !ids.has(p.id) && reports.some((r) => belongsTo(r, p.id)))]
  const known = new Set(list.map((p) => p.id))
  return { people: { ...now, list }, reports: reports.map((r) => (known.has(r.person ?? FIRST) ? r : { ...r, person: now.active })) }
}
