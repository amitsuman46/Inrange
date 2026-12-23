import { expect, it } from 'vitest'
import type { Report } from '../types'
import { assess, levelText } from './assess'
import { belongsTo, mergePeople } from './people'

const r = (id: string, person?: string): Report => ({ id, person, date: '2026-01-01', lab: '', results: [{ parameterId: 'potassium', value: 6.5, range: { low: 3, high: 9 } }] })
it('keeps older reports with the first person', () => { expect(belongsTo(r('a'), 'me')).toBe(true); expect(belongsTo(r('a', 'x'), 'me')).toBe(false) })
it('brings in people from a backup without hiding any report', () => {
  const now = { list: [{ id: 'p1', name: 'Me' }], active: 'p1' }
  const got = mergePeople(now, [{ id: 'p2', name: 'Asha' }, { id: 'p3', name: 'No reports' }], [r('a', 'p2'), r('b', 'gone'), r('c')])
  expect(got.people.list.map((p) => p.id)).toEqual(['p1', 'p2'])
  expect(got.reports.map((x) => x.person)).toEqual(['p2', 'p1', 'p1'])
})
it('describes an urgent value correctly even when the typed range is too wide', () => expect(levelText(assess(r('a'))[0])).toBe('Very high'))
