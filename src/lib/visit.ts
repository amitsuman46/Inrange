import { advise, type Assessed } from './assess'
import { inSentence, joined, sentenceStart } from './format'

/** What a person keeps for a doctor's visit. `skip` holds suggested questions they turned off. */
export interface Visit { skip: string[]; own: string[]; about: About }
/** Filled in by the person for the doctor report. */
export interface About { name: string; age: string; medicines: string; conditions: string; symptoms: string }
const NOBODY: About = { name: '', age: '', medicines: '', conditions: '', symptoms: '' }
export const EMPTY_VISIT: Visit = { skip: [], own: [], about: NOBODY }
export const VISIT_KEY = 'human-anatomy.visit.v1'
export const MAX_OWN = 20, MAX_LENGTH = 300

const listed = (names: string[]) => joined(names.map(inSentence))

/** Fixed questions based on the flags. No AI. */
export function suggestedQuestions(items: Assessed[]): string[] {
  const out: string[] = []
  for (const a of advise(items)) {
    const names = listed(a.tests), one = a.tests.length === 1
    if (a.status === 'prompt') out.push(`My ${names} ${one ? 'result is' : 'results are'} far outside the usual limits. What should happen today?`)
    else if (a.status === 'discuss') out.push(`What could explain my ${names} ${one ? 'result' : 'results'}, and do I need more tests?`)
    else out.push(`My ${names} ${one ? 'result is' : 'results are'} just outside the range. Should ${one ? 'it' : 'they'} be repeated, and when?`)
  }
  const worse = items.filter((i) => i.change?.trend === 'worse').map((i) => i.parameter.name)
  if (worse.length) out.push(`${sentenceStart(listed(worse))} got worse since my earlier report. Does that change anything?`)
  if (out.length) out.push('Could any medicine or supplement I take be affecting these results?')
  out.push('When should I have my next blood test?')
  return out
}
export const questionsToAsk = (items: Assessed[], visit: Visit) => [...suggestedQuestions(items).filter((q) => !visit.skip.includes(q)), ...visit.own]

const strings = (x: unknown) => (Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string' && !!s.trim()) : [])
const readAbout = (x: unknown): About => {
  const from = (typeof x === 'object' && x ? x : {}) as Record<string, unknown>
  return Object.fromEntries(Object.keys(NOBODY).map((k) => [k, typeof from[k] === 'string' ? from[k].slice(0, MAX_LENGTH * 2) : ''])) as unknown as About
}
export function readVisits(raw: string | null): Record<string, Visit> {
  try {
    const data: unknown = JSON.parse(raw ?? '{}')
    if (typeof data !== 'object' || !data || Array.isArray(data)) return {}
    return Object.fromEntries(Object.entries(data).map(([id, v]) => [id, { skip: strings(v?.skip), own: strings(v?.own).slice(0, MAX_OWN).map((s) => s.slice(0, MAX_LENGTH)), about: readAbout(v?.about) }]))
  } catch { return {} }
}
export function loadVisits(): Record<string, Visit> { try { return readVisits(localStorage.getItem(VISIT_KEY)) } catch { return {} } }
/** Returns false when the browser refuses to store. */
export function saveVisits(visits: Record<string, Visit>): boolean {
  try { localStorage.setItem(VISIT_KEY, JSON.stringify(visits)); return true } catch { return false }
}
