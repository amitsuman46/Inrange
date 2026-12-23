import { PARAMETERS, PARAMETER_BY_ID } from '../data/parameters'
import type { Person, Range, Report, Result, Version } from '../types'
import { assess, byDate } from './assess'
import { longDate, rangeText } from './format'

const MAX_VERSIONS = 30

const snapshot = ({ savedAt, date, lab, results }: Version): Version => ({ savedAt, date, lab, results })

const sorted = (list: Result[]) => PARAMETERS.flatMap((p) => list.filter((r) => r.parameterId === p.id))
const sameRange = (a: Range, b: Range) => a.low === b.low && a.high === b.high
const key = (v: Version) => JSON.stringify([v.date, v.lab, sorted(v.results).map((r) => [r.parameterId, r.value, r.range.low ?? null, r.range.high ?? null])])

/** Applies an edit and keeps what was there before. Saving without changes adds nothing. */
export function revise(old: Report, next: Version, now: string): Report {
  if (key(old) === key(next)) return old
  return { ...old, ...snapshot(next), savedAt: now, versions: [snapshot(old), ...(old.versions ?? [])].slice(0, MAX_VERSIONS) }
}

/** Brings an earlier version back. The version it replaces stays in the history. */
export function restore(report: Report, index: number, now: string): Report {
  const versions = report.versions ?? []
  const back = versions[index]
  if (!back) return report
  return { ...report, ...snapshot(back), savedAt: now, versions: [snapshot(report), ...versions.filter((_, i) => i !== index)] }
}

/** Plain list of what differs between two versions. */
export function differences(from: Version, to: Version): string[] {
  const out: string[] = []
  if (from.date !== to.date) out.push(`Date ${longDate(from.date)} → ${longDate(to.date)}`)
  if (from.lab !== to.lab) out.push(`Lab ${from.lab || 'blank'} → ${to.lab || 'blank'}`)
  for (const p of PARAMETERS) {
    const a = from.results.find((r) => r.parameterId === p.id), b = to.results.find((r) => r.parameterId === p.id)
    if (a && b && a.value !== b.value) out.push(`${p.name} ${a.value} → ${b.value}`)
    else if (a && b && !sameRange(a.range, b.range)) out.push(`${p.name} range ${rangeText(a.range)} → ${rangeText(b.range)}`)
    else if (a && !b) out.push(`${p.name} removed`)
    else if (!a && b) out.push(`${p.name} ${b.value} added`)
  }
  return out
}

/** How many results clearly moved between two reports. */
export function movement(now: Report, before?: Report) {
  const items = assess(now, before)
  return { worse: items.filter((i) => i.change?.trend === 'worse').length, better: items.filter((i) => i.change?.trend === 'better').length }
}
export const movementText = ({ worse, better }: { worse: number; better: number }) =>
  worse || better ? [worse && `${worse} got worse`, better && `${better} improved`].filter(Boolean).join(', ') : 'No clear changes'

// Reading saved or imported data. Nothing is trusted to have the right shape.
const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const isNumber = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
const isDate = (x: unknown): x is string => {
  if (typeof x !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return false
  const d = new Date(`${x}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(x)
}

function readVersion(x: unknown): Version | undefined {
  if (!isObject(x) || !isDate(x.date) || !Array.isArray(x.results)) return undefined
  const seen = new Set<string>()
  const results = x.results.flatMap((r): Result[] => {
    if (!isObject(r) || typeof r.parameterId !== 'string' || !PARAMETER_BY_ID.has(r.parameterId) || seen.has(r.parameterId)) return []
    if (!isNumber(r.value) || r.value <= 0 || !isObject(r.range)) return []
    const low = isNumber(r.range.low) ? r.range.low : undefined, high = isNumber(r.range.high) ? r.range.high : undefined
    if ((low === undefined && high === undefined) || (low !== undefined && high !== undefined && low >= high)) return []
    seen.add(r.parameterId)
    return [{ parameterId: r.parameterId, value: r.value, range: { ...(low !== undefined && { low }), ...(high !== undefined && { high }) } }]
  })
  if (!results.length) return undefined
  const savedAt = typeof x.savedAt === 'string' && !Number.isNaN(Date.parse(x.savedAt)) ? x.savedAt : undefined
  return { savedAt, date: x.date, lab: typeof x.lab === 'string' ? x.lab.slice(0, 80) : '', results }
}

export function readReport(x: unknown): Report | undefined {
  const version = readVersion(x)
  if (!version || !isObject(x) || typeof x.id !== 'string' || !x.id) return undefined
  const versions = Array.isArray(x.versions) ? x.versions.flatMap((v) => readVersion(v) ?? []).slice(0, MAX_VERSIONS) : []
  return { id: x.id, ...version, ...(typeof x.person === 'string' && { person: x.person }), ...(typeof x.pdf === 'string' && { pdf: x.pdf }), ...(versions.length && { versions }) }
}

export function readPeople(x: unknown): Person[] {
  if (!Array.isArray(x)) return []
  const seen = new Set<string>()
  return x.flatMap((p): Person[] => {
    if (!isObject(p) || typeof p.id !== 'string' || !p.id || seen.has(p.id) || typeof p.name !== 'string' || !p.name.trim()) return []
    seen.add(p.id)
    return [{ id: p.id, name: p.name.trim().slice(0, 40), ...((p.sex === 'female' || p.sex === 'male') && { sex: p.sex }) }]
  })
}

export const makeBackup = (reports: Report[], now: string, people: Person[] = []) =>
  // PDF copies are not in the file, so their names are left out too.
  JSON.stringify({ app: 'human-anatomy', version: 1, savedAt: now, people, reports: reports.map(({ pdf: _, ...r }) => r) }, null, 2)

/** Adds reports from a backup. Reports already here are never overwritten. */
export function mergeBackup(text: string, current: Report[]): { reports: Report[]; people: Person[]; added: number; skipped: number } | undefined {
  let data: unknown
  try { data = JSON.parse(text) } catch { return undefined }
  if (!isObject(data) || data.app !== 'human-anatomy' || !Array.isArray(data.reports)) return undefined
  const ids = new Set(current.map((r) => r.id)), incoming: Report[] = []
  for (const raw of data.reports) {
    const r = readReport(raw)
    if (r && !ids.has(r.id)) { ids.add(r.id); delete r.pdf; incoming.push(r) }
  }
  return { reports: byDate([...current, ...incoming]), people: readPeople(data.people), added: incoming.length, skipped: data.reports.length - incoming.length }
}
