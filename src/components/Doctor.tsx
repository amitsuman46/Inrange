import type { ReactNode } from 'react'
import { PANELS } from '../data/parameters'
import type { Assessed } from '../lib/assess'
import { flag, type Row, type Show } from '../lib/doctor'
import { longDate } from '../lib/format'
import { MAX_LENGTH, type About, type Visit } from '../lib/visit'
import type { Report } from '../types'
import { Icon } from './Icon'
import { VisitList } from './VisitList'

interface Props {
  reports: Report[]; /** Reports left out of the summary. */ skipped: string[]; onSkipped: (ids: string[]) => void
  rows: Row[]; show: Show; onShow: (s: Show) => void; /** Tests left out by hand. */ hidden: string[]; onHidden: (ids: string[]) => void
  full: boolean; onFull: (on: boolean) => void; name: string; items: Assessed[]; visit: Visit; onVisit: (v: Visit) => void; children: ReactNode
}
const NOTES: [keyof About, string, string][] = [
  ['medicines', 'Medicines and supplements', 'Name, dose and how often'], ['conditions', 'Known conditions and allergies', 'Example: diabetes since 2019, penicillin allergy'], ['symptoms', 'Symptoms or concerns', 'What you feel, and since when'],
]

/** Builds one summary out of several reports, to print or save as a PDF. */
export function Doctor({ reports, skipped, onSkipped, rows, show, onShow, hidden, onHidden, full, onFull, name, items, visit, onVisit, children }: Props) {
  const about = visit.about, set = (key: keyof About, text: string) => onVisit({ ...visit, about: { ...about, [key]: text } })
  const used = reports.filter((r) => !skipped.includes(r.id)).length
  const shown = rows.filter((r) => !hidden.includes(r.parameter.id)).length
  const groups = PANELS.map((p) => ({ ...p, list: rows.filter((r) => r.parameter.panel === p.id) })).filter((p) => p.list.length)
  return (
    <main className="page">
      <header className="page-head"><div><h1 tabIndex={-1}>Report for your doctor</h1><p className="lead">All your blood tests on one short summary, so your doctor does not have to go through each report.</p></div>
        <button className="primary" id="print" onClick={() => print()}><Icon name="print" /> Print or save as PDF</button></header>
      <div className="doctor">
        <div className="doctor-form">
          <fieldset className="card"><legend className="sr">Reports to include</legend><h2 aria-hidden="true">Reports to include</h2>
            {[...reports].reverse().map((r) => { const on = !skipped.includes(r.id); return <label key={r.id}><input type="checkbox" checked={on} disabled={on && used === 1} onChange={() => onSkipped(on ? [...skipped, r.id] : skipped.filter((id) => id !== r.id))} /><span><b>{longDate(r.date)}</b> <small>{[r.lab, `${r.results.length} ${r.results.length === 1 ? 'test' : 'tests'}`].filter(Boolean).join(', ')}</small></span></label> })}
          </fieldset>
          <fieldset className="card"><legend className="sr">Tests to show</legend><h2 aria-hidden="true">Tests to show</h2>
            <div className="seg" role="group" aria-label="Tests to show">{([['all', 'All'], ['off', 'Out of range'], ['pick', 'Choose']] as const).map(([id, text]) => <button type="button" key={id} id={`tests-${id}`} aria-pressed={show === id} onClick={() => onShow(id)}>{text}</button>)}</div>
            <p className="muted">{show === 'all' ? `All ${rows.length} tests from your reports, normal ones too.` : show === 'off' ? 'Only results outside the lab range get a trend.' : `${shown} of ${rows.length} chosen. The report tells the doctor if you leave tests out.`}</p>
            {show === 'pick' && <div className="doctor-tests">{groups.map((g) => <div key={g.id} role="group" aria-label={g.name}><h3>{g.name}</h3>
              {g.list.map(({ parameter: p, latest }) => { const on = !hidden.includes(p.id); return <label key={p.id}><input type="checkbox" checked={on} disabled={on && shown === 1} onChange={() => onHidden(on ? [...hidden, p.id] : hidden.filter((id) => id !== p.id))} /><span>{p.name}</span><small>{latest.value} {p.unit}{latest.side !== 'in' && <b> {flag(latest.side)}</b>}</small></label> })}</div>)}
              {hidden.length > 0 && <button type="button" className="plain" onClick={() => onHidden([])}>Tick all tests</button>}</div>}
            <label className="doctor-full"><input type="checkbox" id="doctor-full" checked={full} onChange={(e) => onFull(e.target.checked)} /><span><b>Add the table of all results</b> <small>Every test, side by side by date</small></span></label>
          </fieldset>
          <section className="card"><h2>About you</h2><p className="muted">Optional. Anything left blank prints as a line to fill in by hand.</p>
            <div className="doctor-id"><label>Name<input id="doctor-name" maxLength={80} placeholder={name} value={about.name} onChange={(e) => set('name', e.target.value)} /></label>
              <label>Age<input id="doctor-age" inputMode="numeric" maxLength={3} value={about.age} onChange={(e) => set('age', e.target.value.replace(/\D/g, ''))} /></label></div>
            {NOTES.map(([key, title, hint]) => <label key={key}>{title}<textarea id={`doctor-${key}`} rows={2} maxLength={MAX_LENGTH * 2} placeholder={hint} value={about[key]} onChange={(e) => set(key, e.target.value)} /></label>)}
          </section>
          <section><h2>Questions to ask</h2><VisitList items={items} visit={visit} onChange={onVisit} /></section>
        </div>
        <section className="doctor-preview" aria-label="Preview" tabIndex={0}>{children}</section>
      </div>
    </main>
  )
}
