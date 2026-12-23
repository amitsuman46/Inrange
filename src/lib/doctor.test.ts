import { expect, it } from 'vitest'
import { SAMPLE_REPORTS } from '../data/sampleReports'
import type { Report } from '../types'
import { flag, moved, summarise, without } from './doctor'

const report = (id: string, date: string, results: Report['results']): Report => ({ id, date, lab: '', results })
const alt = (value: number, high = 45) => ({ parameterId: 'alt', value, range: { high } })
const names = (rows: { parameter: { id: string } }[]) => rows.map((r) => r.parameter.id)

it('combines the sample reports', () => {
  const s = summarise(SAMPLE_REPORTS)
  expect(names(s.off)).toHaveLength(10)
  expect(s.off[0].parameter.id).toBe('alt')
  expect(names(s.recovered)).toEqual(['tsh', 'vitamin-d'])
  expect(s.off[0].cells.map((c) => `${c!.value}${flag(c!.side)}`)).toEqual(['41', '63H', '92H'])
  expect(moved(s.off[0], 'first')!.percent).toBe(124)
  expect(moved(s.off[0], 'previous')!.percent).toBe(46)
})
it('uses the last time a test was done, even if later reports skip it', () => {
  const s = summarise([report('a', '2025-01-01', [alt(90)]), report('b', '2026-01-01', [{ parameterId: 'tsh', value: 2, range: { low: 0.4, high: 4.5 } }])])
  expect(names(s.off)).toEqual(['alt']); expect(s.off[0].latest.date).toBe('2025-01-01'); expect(s.off[0].cells[1]).toBeUndefined()
  expect(moved(s.off[0], 'first')).toBeUndefined()
})
it('judges each value by its own report and notes when ranges differ', () => {
  const [row] = summarise([report('a', '2025-01-01', [alt(50, 45)]), report('b', '2026-01-01', [alt(50, 60)])]).rows
  expect(row.points.map((p) => p.side)).toEqual(['high', 'in']); expect(row.mixed).toBe(true)
})
it('keeps the first and the five latest when there are many, and still counts them all', () => {
  const s = summarise(Array.from({ length: 9 }, (_, i) => report(`r${i}`, `2025-0${i + 1}-01`, [alt(i === 2 ? 99 : 30)])))
  expect(s.columns.map((c) => c.id)).toEqual(['r0', 'r4', 'r5', 'r6', 'r7', 'r8']); expect(s.left).toBe(3); expect(names(s.recovered)).toEqual(['alt'])
})
it('never leaves out an urgent value that sits inside a mistyped range', () => {
  const s = summarise([report('a', '2025-01-01', [alt(900, 5000)])])
  expect(names(s.off)).toEqual(['alt']); expect(s.off[0].urgent).toBe(true)
})
it('counts what the person left out, and how much of it was out of range', () => {
  const s = without(summarise(SAMPLE_REPORTS), ['alt', 'sodium', 'not-in-any-report'])
  expect([s.rows.length, s.off.length, s.hidden, s.hiddenOff]).toEqual([26, 9, 2, 1])
  expect(without(summarise(SAMPLE_REPORTS), []).hidden).toBe(0)
})
it('copes with no reports', () => expect(summarise([])).toEqual({ columns: [], left: 0, rows: [], off: [], recovered: [] }))
