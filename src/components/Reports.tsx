import { useRef, useState, type ReactNode } from 'react'
import { PARAMETERS } from '../data/parameters'
import { assess, statusOf } from '../lib/assess'
import { longDate, rangeText } from '../lib/format'
import { differences, movement, movementText } from '../lib/history'
import { link } from '../lib/route'
import type { Parameter, Report, Result } from '../types'
import { Icon } from './Icon'
import { StatusBar } from './StatusBar'
import { STATUS_TEXT, StatusGlyph } from './StatusMark'

const when = (iso?: string) => (iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'time not recorded')

interface Props {
  reports: Report[]; title: string; sample: boolean; currentId: string
  onView: (id: string) => void; onDelete: (r: Report) => void; onRestore: (r: Report, index: number) => void
  onPdf: (r: Report) => void; onBackup: () => void; onImport: (f: File) => void
  /** Offer to install the app. */ install?: ReactNode
}

export function Reports({ reports, title, sample, currentId, onView, onDelete, onRestore, onPdf, onBackup, onImport, install }: Props) {
  const [openId, setOpenId] = useState<string>()
  const file = useRef<HTMLInputElement>(null)
  return (
    <main className="page">
      <header className="page-head">
        <div><h1 tabIndex={-1}>{title}</h1></div>
        <div className="head-actions">
          {reports.length > 0 && <a className="button primary" id="doctor" href={link({ page: 'doctor' })}><Icon name="reports" /> Make a doctor report</a>}
          <input ref={file} id="import" type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onImport(f) }} />
          <button onClick={() => file.current?.click()}>Restore backup</button>
          {!sample && <button id="backup" onClick={onBackup}>Download backup</button>}
        </div>
      </header>
      {install}

      {!reports.length && <p className="card empty">No reports yet. Add one, or restore a backup.</p>}
      <ol className="timeline">{[...reports].reverse().map((r) => {
        const at = reports.indexOf(r), before = reports[at - 1], versions = r.versions ?? [], open = openId === r.id
        return (
          <li key={r.id} className={r.id === currentId ? 'now' : ''}>
            <div className="when"><h2>{longDate(r.date)}</h2><p>{[r.lab, `${r.results.length} ${r.results.length === 1 ? 'test' : 'tests'}`].filter(Boolean).join(', ')}</p>{r.id === currentId && <p className="viewing">Viewing now</p>}</div>
            <div className="what card">
              <StatusBar items={assess(r)} />
              <p>{before ? <>Since {longDate(before.date)}: <b>{movementText(movement(r, before))}</b></> : 'Your first report, used as the baseline'}</p>
              <div className="acts">
                <button className="primary" onClick={() => onView(r.id)}>Open</button>
                {r.pdf && <button onClick={() => onPdf(r)}>Original PDF</button>}
                {!sample && <><a className="button" href={link({ page: 'edit', id: r.id })}>Edit</a><button onClick={() => onDelete(r)} aria-label={`Delete report from ${longDate(r.date)}`}>Delete</button></>}
                {versions.length > 0 && <button className="versions-toggle" aria-expanded={open} onClick={() => setOpenId(open ? undefined : r.id)}>{versions.length} earlier {versions.length === 1 ? 'version' : 'versions'}</button>}
              </div>
              {open && <ol className="versions">
                <li><b>Current version</b><small>Saved {when(r.savedAt)}</small><p>{differences(versions[0], r).join(', ')}</p></li>
                {versions.map((v, i) => {
                  const older = versions[i + 1], diff = older && differences(older, v)
                  return <li key={`${v.savedAt}-${i}`}><b>{older ? `Version ${versions.length - i}` : 'First saved version'}</b><small>Saved {when(v.savedAt)}</small>
                    <p>{diff ? diff.join(', ') : `${v.results.length} tests, dated ${longDate(v.date)}`}</p><button onClick={() => onRestore(r, i)}>Restore this version</button></li>
                })}
              </ol>}
            </div>
          </li>
        )
      })}</ol>

      {reports.length > 0 && <section aria-labelledby="matrix-title"><h2 id="matrix-title">Every result over time</h2><Matrix reports={reports} onView={onView} /></section>}
      {!sample && reports.length > 0 && <p className="muted">Reports live only in this browser. Clearing browser data erases them, so download a backup now and then. The backup is not encrypted and leaves out PDF copies and what you typed for the doctor.</p>}
    </main>
  )
}

function Matrix({ reports, onView }: { reports: Report[]; onView: (id: string) => void }) {
  const [all, setAll] = useState(false)
  const rows = PARAMETERS.map((p) => ({ p, cells: reports.map((r) => r.results.find((x) => x.parameterId === p.id)) })).filter(({ cells }) => cells.some(Boolean))
  const off = rows.filter(({ p, cells }) => cells.some((c) => c && statusOf(p, c) !== 'normal'))
  const shown = all || !off.length ? rows : off
  return <>
    {off.length > 0 && off.length < rows.length && <div className="seg" role="group" aria-label="Show tests">
      <button aria-pressed={!all} onClick={() => setAll(false)}>Ever out of range <small>{off.length}</small></button><button id="matrix-all" aria-pressed={all} onClick={() => setAll(true)}>All tests <small>{rows.length}</small></button></div>}
    <div className="scroll" tabIndex={0} role="region" aria-label="Results by report date">
      <table className="matrix">
        <thead><tr><th scope="col">Test</th>{reports.map((r) => <th scope="col" key={r.id}><button onClick={() => onView(r.id)}>{longDate(r.date)}</button></th>)}<th scope="col">Trend</th><th scope="col">Latest range</th></tr></thead>
        <tbody>{shown.map(({ p, cells }) => {
          const last = [...cells].reverse().find(Boolean)!
          return <tr key={p.id}><th scope="row">{p.name}<small>{p.plain}, {p.unit}</small></th>
            {cells.map((c, i) => <td key={reports[i].id}>{c ? <Cell p={p} c={c} /> : <span className="muted" aria-label="Not tested">–</span>}</td>)}
            <td><Spark cells={cells} /></td><td>{rangeText(last.range)}</td></tr>
        })}</tbody>
      </table>
    </div>
  </>
}
function Cell({ p, c }: { p: Parameter; c: Result }) {
  const status = statusOf(p, c)
  return <span className={`cell${status === 'normal' ? '' : ` off ${status}`}`}>{c.value}{status !== 'normal' && <><svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true"><StatusGlyph status={status} /></svg><span className="sr">{STATUS_TEXT[status]}</span></>}</span>
}
/** Shape of the change only. The numbers are in the same row. */
function Spark({ cells }: { cells: (Result | undefined)[] }) {
  const pts = cells.flatMap((c, i) => (c ? [[i, c.value]] : []))
  if (pts.length < 2) return null
  const v = pts.map((q) => q[1]), min = Math.min(...v), span = Math.max(...v) - min
  const xy = pts.map(([i, n]) => [4 + (i / (cells.length - 1)) * 64, span ? 20 - ((n - min) / span) * 16 : 12])
  return <svg className="spark" width="72" height="24" aria-hidden="true"><polyline points={xy.map((q) => q.join()).join(' ')} /><circle cx={xy.at(-1)![0]} cy={xy.at(-1)![1]} r="3" /></svg>
}
