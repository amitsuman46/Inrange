import { describe, expect, it } from 'vitest'
import type { Report } from '../types'
import { apply, collect, noteRemoved, plan, print, type Local, type Row, type SyncState } from './sync'
import { EMPTY_VISIT } from './visit'

const report = (id: string, value = 40, savedAt = '2026-01-01T00:00:00.000Z', more: Partial<Report> = {}): Report => ({ id, person: 'me', savedAt, date: '2026-01-01', lab: 'Lab', results: [{ parameterId: 'alt', value, range: { high: 45 } }], ...more })
const local = (reports: Report[] = [], more: Partial<Local> = {}): Local => ({ reports, people: { list: [{ id: 'me', name: 'Me' }], active: 'me' }, visits: {}, ...more })
const fresh = (): SyncState => ({ owner: 'u', base: {}, removed: [] })

/** A tiny account that several devices share, following the same steps as the app. */
class Device {
  state = fresh()
  constructor(public data: Local, public cloud: Map<string, Row>) {}
  sync() {
    const p = plan(this.data, [...this.cloud.values()].map((r) => JSON.parse(JSON.stringify(r)) as Row), this.state)
    this.data = apply(this.data, p.pull); this.state = { ...this.state, base: p.base }
    for (const r of p.push) { const k = `${r.kind}:${r.id}`; this.cloud.set(k, r); if (r.data === null) { delete this.state.base[k]; this.state.removed = this.state.removed.filter((x) => x !== k) } else this.state.base[k] = print(r.data) }
    return p
  }
  change(next: Local) { this.state = noteRemoved(this.data, next, this.state); this.data = next }
  values() { return Object.fromEntries(this.data.reports.map((r) => [r.id, r.results[0].value])) }
}
const pair = (a: Local, b: Local = local()) => { const cloud = new Map<string, Row>(); return [new Device(a, cloud), new Device(b, cloud), cloud] as const }

describe('sync', () => {
  it('copies reports to a new device and then settles', () => {
    const [a, b] = pair(local([report('1'), report('2', 50)]))
    a.sync(); b.sync()
    expect(b.values()).toEqual({ 1: 40, 2: 50 })
    for (const d of [a, b, a]) { const p = d.sync(); expect(p.push).toEqual([]); expect(p.pull.size).toBe(0) }
  })
  it('ignores the order the database returns keys in', () => expect(print({ a: 1, b: { c: 2, d: undefined } })).toBe(print({ b: { c: 2 }, a: 1 })))
  it('sends an edit, and brings it in elsewhere', () => {
    const [a, b] = pair(local([report('1')])); a.sync(); b.sync()
    b.change(local([report('1', 99, '2026-02-01T00:00:00.000Z')])); b.sync(); a.sync()
    expect(a.values()).toEqual({ 1: 99 })
  })
  it('deletes everywhere, and erases the data online', () => {
    const [a, b, cloud] = pair(local([report('1'), report('2')])); a.sync(); b.sync()
    a.change(local([report('2')])); a.sync(); b.sync()
    expect(b.values()).toEqual({ 2: 40 }); expect(cloud.get('report:1')!.data).toBeNull()
    a.sync(); expect(a.values()).toEqual({ 2: 40 })
  })
  it('brings a deleted report back after undo', () => {
    const [a, b] = pair(local([report('1')])); a.sync(); b.sync()
    a.change(local()); a.sync(); a.change(local([report('1')])); a.sync(); b.sync()
    expect(b.values()).toEqual({ 1: 40 })
  })
  it('never treats missing data as deleted', () => {
    const [a, , cloud] = pair(local([report('1')])); a.sync()
    a.data = local() // storage was damaged, the person did not delete anything
    const p = a.sync()
    expect(p.push).toEqual([]); expect(a.values()).toEqual({ 1: 40 }); expect(cloud.get('report:1')!.data).not.toBeNull()
  })
  it('keeps an edit made while another device deleted the report', () => {
    const [a, b] = pair(local([report('1')])); a.sync(); b.sync()
    a.change(local()); b.change(local([report('1', 77, '2026-03-01T00:00:00.000Z')])); a.sync(); b.sync(); a.sync()
    expect(a.values()).toEqual({ 1: 77 }); expect(b.values()).toEqual({ 1: 77 })
  })
  it('keeps both sides when two devices edit the same report', () => {
    const [a, b] = pair(local([report('1')])); a.sync(); b.sync()
    a.change(local([report('1', 60, '2026-02-01T00:00:00.000Z')])); b.change(local([report('1', 70, '2026-03-01T00:00:00.000Z')]))
    a.sync(); b.sync(); a.sync()
    expect(a.values()).toEqual({ 1: 70 }); expect(a.data.reports[0].versions!.map((v) => v.results[0].value)).toEqual([60])
    expect(a.sync().push).toEqual([]); expect(b.sync().push).toEqual([])
  })
  it('keeps the PDF name on the device that has the file', () => {
    const [a, b, cloud] = pair(local([report('1', 40, undefined, { pdf: 'mine.pdf' })])); a.sync(); b.sync()
    expect(JSON.stringify([...cloud.values()])).not.toContain('mine.pdf'); expect(b.data.reports[0].pdf).toBeUndefined()
    b.change(local([report('1', 41, '2026-02-01T00:00:00.000Z')])); b.sync(); a.sync()
    expect(a.data.reports[0]).toMatchObject({ pdf: 'mine.pdf', results: [{ value: 41 }] })
  })
  it('does not add the empty profile of a new device', () => {
    const asha = { list: [{ id: 'x', name: 'Asha', sex: 'female' as const }], active: 'x' }
    const [a, b, cloud] = pair(local([report('1', 40, undefined, { person: 'x' })], { people: asha })); a.sync(); b.sync()
    expect(b.data.people).toEqual(asha); expect([...cloud.keys()].sort()).toEqual(['person:x', 'report:1'])
  })
  it('never hides a report whose person was deleted elsewhere', () => {
    const two = { list: [{ id: 'me', name: 'Me' }, { id: 'x', name: 'Asha' }], active: 'me' }
    const [a, b] = pair(local([report('1')], { people: two })); a.sync(); b.sync()
    a.change(local([report('1')])); a.sync()
    b.change({ ...b.data, reports: [...b.data.reports, report('2', 40, undefined, { person: 'x' })] }); b.sync()
    for (const r of b.data.reports) expect(b.data.people.list.map((p) => p.id)).toContain(r.person)
  })
  it('joins notes for the doctor from two devices', () => {
    const v = (own: string[], medicines: string) => ({ me: { ...EMPTY_VISIT, own, about: { ...EMPTY_VISIT.about, medicines } } })
    const [a, b] = pair(local([], { visits: v(['one'], 'Iron') }), local([], { visits: v(['two'], '') })); a.sync(); b.sync(); a.sync()
    expect(a.data.visits.me).toMatchObject({ own: ['one', 'two'], about: { medicines: 'Iron' } }); expect(a.data.visits).toEqual(b.data.visits)
  })
  it('clears notes everywhere', () => {
    const [a, b] = pair(local([], { visits: { me: { ...EMPTY_VISIT, own: ['one'] } } })); a.sync(); b.sync()
    a.change({ ...a.data, visits: { me: EMPTY_VISIT } }); a.sync(); b.sync()
    expect(b.data.visits.me.own).toEqual([])
  })
  it('leaves data it cannot read alone', () => {
    const p = plan(local([report('1')]), [{ kind: 'report', id: '1', data: { from: 'a newer app' } }], fresh())
    expect(p.push.filter((r) => r.kind === 'report')).toEqual([]); expect(p.pull.size).toBe(0)
  })
  it('sends nothing from an unused device', () => expect(collect(local()).size).toBe(0))
})
