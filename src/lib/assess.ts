import { ORGANS, ORGAN_IDS, PARAMETERS } from '../data/parameters'
import type { OrganId, Parameter, Range, Report, Result, Status } from '../types'

/**
 * Fixed rules that turn results into flags. No AI is involved here on purpose:
 * the same input must always give the same answer, and a doctor must be able to review it.
 */
export const STATUS_RANK: Record<Status, number> = { normal: 0, borderline: 1, discuss: 2, prompt: 3 }

export type Side = 'low' | 'in' | 'high'
export const sideOf = (value: number, range: Range): Side =>
  range.low !== undefined && value < range.low ? 'low'
  : range.high !== undefined && value > range.high ? 'high' : 'in'

export function statusOf(p: Parameter, { value, range }: Pick<Result, 'value' | 'range'>): Status {
  const r = p.rules
  // Urgent limits apply whatever range the lab printed.
  if (r.promptAt !== undefined && value >= r.promptAt) return 'prompt'
  if (r.promptBelow !== undefined && value < r.promptBelow) return 'prompt'
  const side = sideOf(value, range)
  if (side === 'high' && !r.ignoreHigh) return value >= (r.discussAt ?? range.high! * 1.1) ? 'discuss' : 'borderline'
  if (side === 'low' && !r.ignoreLow) return value < (r.discussBelow ?? range.low! * 0.9) ? 'discuss' : 'borderline'
  return 'normal'
}

export type Trend = 'better' | 'worse' | 'moved' | 'steady'
export interface Change { from: number; percent: number; trend: Trend }

/** How far outside its own lab range a result is, as a fraction of the crossed limit. */
function excess(p: Parameter, { value, range }: Result): number {
  const side = sideOf(value, range)
  if (side === 'high' && !p.rules.ignoreHigh) return value / range.high! - 1
  if (side === 'low' && !p.rules.ignoreLow) return 1 - value / range.low!
  return 0
}

export function compare(p: Parameter, now: Result, before: Result): Change {
  const percent = ((now.value - before.value) / before.value) * 100
  const gap = excess(p, now) - excess(p, before)
  const trend: Trend = Math.abs(percent) < p.rules.variation ? 'steady' : gap > 0 ? 'worse' : gap < 0 ? 'better' : 'moved'
  return { from: before.value, percent, trend }
}

export interface Assessed { parameter: Parameter; result: Result; status: Status; side: Side; change?: Change }

export function assess(report: Report, baseline?: Report): Assessed[] {
  const find = (r: Report | undefined, id: string) => r?.results.find((x) => x.parameterId === id)
  return PARAMETERS.flatMap((parameter) => {
    const result = find(report, parameter.id)
    if (!result) return []
    const before = find(baseline, parameter.id)
    return [{
      parameter, result, status: statusOf(parameter, result), side: sideOf(result.value, result.range),
      change: before && compare(parameter, result, before),
    }]
  })
}

export const worst = (items: Assessed[]): Status | undefined =>
  items.reduce<Status | undefined>((w, i) => (!w || STATUS_RANK[i.status] > STATUS_RANK[w] ? i.status : w), undefined)

export const forOrgan = (items: Assessed[], organ: OrganId) => items.filter((i) => i.parameter.organs.includes(organ))

export interface Advice { key: string; status: Exclude<Status, 'normal'>; title: string; text: string; tests: string[] }

/** Who to see. A specialist is named only when two or more related tests are off and one is well out of range. */
export function advise(items: Assessed[]): Advice[] {
  const names = (list: Assessed[]) => list.map((i) => i.parameter.name)
  const out: Advice[] = []
  const urgent = items.filter((i) => i.status === 'prompt')
  if (urgent.length) out.push({
    key: 'urgent', status: 'prompt', title: 'Contact a doctor today', tests: names(urgent),
    text: 'These are far outside the usual limits. Check that the numbers match your report, then call a doctor or clinic now. If you feel unwell, go to emergency care.',
  })
  for (const organ of ORGAN_IDS) {
    const off = items.filter((i) => i.parameter.organs[0] === organ && i.status !== 'normal' && i.status !== 'prompt')
    if (!off.some((i) => i.status === 'discuss')) continue
    const pattern = off.length >= 2
    out.push({
      key: organ, status: 'discuss', title: `${ORGANS[organ].name}: book a general physician`, tests: names(off),
      text: pattern
        ? `Several related results are off together. The physician may refer you to ${ORGANS[organ].specialist}.`
        : 'One result is clearly outside its range. The physician can decide whether to repeat it or look further.',
    })
  }
  const covered = new Set(out.flatMap((a) => a.tests))
  const mild = items.filter((i) => i.status === 'borderline' && !covered.has(i.parameter.name))
  if (mild.length) out.push({
    key: 'mild', status: 'borderline', title: 'Mention at your next check-up', tests: names(mild),
    text: 'Just outside the range. This is common and often settles, so a repeat test is the usual next step.',
  })
  return out
}

/** Checks one typed row. `error` blocks saving; `warning` asks the person to look again. */
export function checkEntry(p: Parameter, value: string, low: string, high: string):
  { result?: Result; error?: string; warning?: string } {
  if (!value.trim()) return {}
  const num = (s: string) => (s.trim() ? Number(s) : undefined)
  const v = num(value)!, lo = num(low), hi = num(high)
  if (!Number.isFinite(v) || v <= 0) return { error: 'Enter a number above 0' }
  if ([lo, hi].some((n) => n !== undefined && (!Number.isFinite(n) || n < 0))) return { error: 'Range must be numbers' }
  if (lo === undefined && hi === undefined) return { error: 'Add the range from your report' }
  if (lo !== undefined && hi !== undefined && lo >= hi) return { error: 'Low end must be below high end' }
  const [min, max] = p.plausible
  return {
    result: { parameterId: p.id, value: v, range: { ...(lo !== undefined && { low: lo }), ...(hi !== undefined && { high: hi }) } },
    warning: v < min || v > max ? `Very unusual in ${p.unit}. Check the decimal point and unit` : undefined,
  }
}

export const byDate = (reports: Report[]) => [...reports].sort((a, b) => a.date.localeCompare(b.date))

/** Everyday words for a result, such as "Slightly high". */
export function levelText({ parameter: p, result, status, side }: Pick<Assessed, 'parameter' | 'result' | 'status' | 'side'>): string {
  if (status === 'normal') return 'Normal'
  // An urgent value can sit inside a range that was typed too wide.
  const way = side === 'in' ? (p.rules.promptAt !== undefined && result.value >= p.rules.promptAt ? 'high' : 'low') : side
  return status === 'borderline' ? `Slightly ${way}` : status === 'discuss' ? (way === 'high' ? 'High' : 'Low') : `Very ${way}`
}
