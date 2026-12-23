import { describe, expect, it } from 'vitest'
import { SAMPLE_REPORTS } from '../data/sampleReports'
import type { Report } from '../types'
import { differences, makeBackup, mergeBackup, movement, movementText, readReport, restore, revise } from './history'

const alt = (value: number) => [{ parameterId: 'alt', value, range: { high: 45 } }]
const first: Report = { id: 'a', savedAt: 't1', date: '2026-01-05', lab: '', results: alt(52), pdf: 'x.pdf' }

describe('versions', () => {
  it('keeps the previous version when a report is edited', () => {
    const second = revise(first, { date: '2026-01-05', lab: 'City', results: alt(92) }, 't2')
    expect(second).toMatchObject({ id: 'a', savedAt: 't2', lab: 'City', pdf: 'x.pdf', versions: [{ savedAt: 't1', results: alt(52) }] })
    expect(differences(second.versions![0], second)).toEqual(['Lab blank → City', 'ALT 52 → 92'])
  })
  it('adds nothing when nothing changed', () => expect(revise(first, { date: first.date, lab: '', results: alt(52) }, 't2')).toBe(first))
  it('restores without losing the newer version', () => {
    const second = revise(first, { date: '2026-01-05', lab: '', results: alt(92) }, 't2')
    const back = restore(second, 0, 't3')
    expect(back.results).toEqual(alt(52)); expect(back.savedAt).toBe('t3')
    expect(back.versions!.map((v) => v.results[0].value)).toEqual([92])
    expect(restore(back, 0, 't4').results).toEqual(alt(92))
  })
  it('ignores a version that does not exist', () => expect(restore(first, 3, 't')).toBe(first))
})

describe('reading saved data', () => {
  it('reads reports saved before versions existed', () => expect(readReport({ id: 'a', date: '2026-01-05', lab: 'L', results: alt(40) })).toMatchObject({ id: 'a', results: alt(40) }))
  it.each([[null], ['x'], [{}], [{ id: 'a', date: '2026-02-31', results: alt(40) }], [{ id: 'a', date: '2026-01-05', results: [] }], [{ id: 'a', date: '2026-01-05', results: [{ parameterId: 'alt', value: '40', range: { high: 45 } }] }], [{ id: 'a', date: '2026-01-05', results: [{ parameterId: 'nope', value: 4, range: { high: 45 } }] }]])('rejects bad data %#', (x) => expect(readReport(x)).toBeUndefined())
})

describe('backup', () => {
  it('round trips with versions', () => {
    const second = revise(first, { date: '2026-01-05', lab: '', results: alt(92) }, '2026-01-06T00:00:00Z')
    const got = mergeBackup(makeBackup([second], 'now'), [])!
    expect(got.added).toBe(1); expect(got.reports[0].versions).toHaveLength(1); expect(got.reports[0].pdf).toBeUndefined()
  })
  it('never overwrites what is already here', () => {
    const got = mergeBackup(makeBackup([{ ...first, results: alt(99) }, { ...first, id: 'b' }], 'now'), [first])!
    expect(got).toMatchObject({ added: 1, skipped: 1 }); expect(got.reports.find((r) => r.id === 'a')).toBe(first)
  })
  it.each(['', '{}', '{"app":"other","reports":[]}', '[]'])('refuses %s', (t) => expect(mergeBackup(t, [])).toBeUndefined())
})

it('counts what moved between reports', () => {
  expect(movementText(movement(SAMPLE_REPORTS[2], SAMPLE_REPORTS[0]))).toBe('5 got worse, 2 improved')
  expect(movementText(movement(SAMPLE_REPORTS[0]))).toBe('No clear changes')
})
