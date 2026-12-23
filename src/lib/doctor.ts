import { PARAMETERS } from '../data/parameters'
import type { Parameter, Range, Report, Result } from '../types'
import { STATUS_RANK, sideOf, statusOf, type Side } from './assess'

export const MAX_COLUMNS = 6

export interface Point { date: string; value: number; range: Range; side: Side }
export interface Row {
  parameter: Parameter
  /** One per column. Empty when that report did not include the test. */
  cells: (Point | undefined)[]
  /** Every measurement, oldest first, including any from reports without a column. */
  points: Point[]
  latest: Point
  /** Beyond the app's urgent limit, whatever range the lab printed. */
  urgent: boolean
  /** Labs printed different ranges for this test, so the numbers may not compare directly. */
  mixed: boolean
}
export interface Summary { columns: Report[]; left: number; rows: Row[]; off: Row[]; recovered: Row[] }

/**
 * Several reports as one table for a doctor. H and L only compare a value with the range printed on its own report.
 * "Now" means the most recent time each test was done, which may not be the latest report.
 */
export function summarise(reports: Report[]): Summary {
  // The first report shows where things started, the rest show the recent course.
  const columns = reports.length > MAX_COLUMNS ? [reports[0], ...reports.slice(1 - MAX_COLUMNS)] : reports
  const rows = PARAMETERS.flatMap((parameter): Row[] => {
    const point = (r: Report): Point | undefined => {
      const x = r.results.find((q) => q.parameterId === parameter.id)
      return x && { date: r.date, value: x.value, range: x.range, side: sideOf(x.value, x.range) }
    }
    const points = reports.flatMap((r) => point(r) ?? [])
    if (!points.length) return []
    const latest = points[points.length - 1]
    return [{ parameter, cells: columns.map(point), points, latest, urgent: statusOf(parameter, latest) === 'prompt',
      mixed: points.some((p) => p.range.low !== latest.range.low || p.range.high !== latest.range.high) }]
  })
  const weight = ({ parameter, latest }: Row) => STATUS_RANK[statusOf(parameter, latest)] * 100 + Math.min(99, distance(latest))
  const off = rows.filter((r) => r.latest.side !== 'in' || r.urgent).sort((a, b) => weight(b) - weight(a))
  const recovered = rows.filter((r) => !off.includes(r) && r.points.some((p) => p.side !== 'in'))
  return { columns, left: reports.length - columns.length, rows, off, recovered }
}

/** How many times past its limit a value is. */
function distance({ value, range, side }: Pick<Result, 'value' | 'range'> & { side: Side }) {
  return side === 'high' ? value / range.high! - 1 : side === 'low' ? range.low! / value - 1 : 0
}
export const flag = (side: Side) => (side === 'high' ? 'H' : side === 'low' ? 'L' : '')

/** Percent moved since an earlier point. Undefined when there is nothing to compare. */
export function moved(row: Row, since: 'first' | 'previous'): { percent: number; from: Point } | undefined {
  if (row.points.length < 2) return undefined
  const from = since === 'first' ? row.points[0] : row.points[row.points.length - 2]
  return { percent: Math.round(((row.latest.value - from.value) / from.value) * 100), from }
}

/** Which tests the report shows: every one, only those out of range, or the person's own choice. */
export type Show = 'all' | 'off' | 'pick'
/** Leaves out tests the person unticked. The counts let the report say so, as a doctor must not take silence for normal. */
export function without(s: Summary, hidden: string[]): Summary & { hidden: number; hiddenOff: number } {
  const keep = (r: Row) => !hidden.includes(r.parameter.id)
  const rows = s.rows.filter(keep), off = s.off.filter(keep)
  return { ...s, rows, off, recovered: s.recovered.filter(keep), hidden: s.rows.length - rows.length, hiddenOff: s.off.length - off.length }
}
