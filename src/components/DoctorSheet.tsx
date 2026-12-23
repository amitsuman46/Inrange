import { PANELS } from '../data/parameters'
import { flag, moved, without, type Point, type Row, type Show, type Summary } from '../lib/doctor'
import { longDate, rangeText, today } from '../lib/format'
import type { About } from '../lib/visit'
import type { Sex } from '../types'

export interface SheetProps { summary: Summary; show: Show; /** Tests left out when `show` is 'pick'. */ hidden: string[]; about: About; name: string; sex?: Sex; questions: string[]; full: boolean; sample: boolean; /** Shown inside another page, so its title is not a page heading. */ picture?: boolean }

const Value = ({ point: p }: { point: Point }) => <span className={p.side === 'in' ? undefined : 'flagged'}>{p.value}{p.side !== 'in' && <> {flag(p.side)}</>}</span>
/** The other name labs print, unless it only repeats the first. */
const other = ({ name, aliases }: Row['parameter']) => { const n = name.toLowerCase(), o = aliases[0].toLowerCase(); return n.includes(o) || o.includes(n) ? '' : aliases[0] }
const change = (row: Row, since: 'first' | 'previous') => {
  const m = moved(row, since)
  return m ? `${m.percent > 0 ? '+' : m.percent < 0 ? '−' : ''}${Math.abs(m.percent)}%` : '–'
}
/** Course of one test with its range shaded. The numbers are printed in the same row. */
function Course({ row: { points, latest: { range } } }: { row: Row }) {
  if (points.length < 2) return <>One result</>
  const all = [...points.map((p) => p.value), ...[range.low, range.high].filter((n) => n !== undefined)]
  const min = Math.min(...all), span = Math.max(...all) - min || 1, y = (v: number) => 25 - ((v - min) / span) * 22
  const x = (i: number) => 4 + (i / (points.length - 1)) * 82
  const top = range.high === undefined ? 0 : y(range.high), end = range.low === undefined ? 28 : y(range.low)
  return <svg width="90" height="28" viewBox="0 0 90 28" aria-hidden="true"><rect className="zone" width="90" y={top} height={Math.max(1, end - top)} /><polyline points={points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')} /><circle cx={x(points.length - 1)} cy={y(points[points.length - 1].value)} r="3" /></svg>
}

function Tests({ rows, several, lastDate }: { rows: Row[]; several: boolean; lastDate: string }) {
  return (
    <table className="sheet-tests">
      <thead><tr><th>Test</th><th>Latest</th><th>Lab range</th>{several && <><th>Since previous</th><th>Since first</th><th>Course</th></>}</tr></thead>
      <tbody>{rows.map((r) => <tr key={r.parameter.id}><th scope="row">{r.parameter.name} <small>{other(r.parameter)}</small></th><td><Value point={r.latest} /> <small>{r.parameter.unit}{r.latest.date !== lastDate && `, on ${longDate(r.latest.date)}`}</small></td><td>{rangeText(r.latest.range)}</td>
        {several && <><td>{change(r, 'previous')}</td><td>{change(r, 'first')}</td><td><Course row={r} /></td></>}</tr>)}</tbody>
    </table>
  )
}

/** What the doctor gets. The same sheet is previewed on screen and printed. */
export function DoctorSheet({ summary, show, hidden: unticked, about, name, sex, questions, full, sample, picture }: SheetProps) {
  const Title = picture ? 'p' : 'h1'
  const { columns, left, rows, off, recovered, hidden, hiddenOff } = without(summary, show === 'pick' ? unticked : [])
  const inRange = rows.filter((r) => !off.includes(r))
  const first = columns[0], last = columns[columns.length - 1]
  if (!first) return null
  const labs = [...new Set(columns.map((r) => r.lab).filter(Boolean))], total = columns.length + left
  const several = total > 1, mixed = rows.some((r) => r.mixed), urgent = off.filter((r) => r.urgent)
  const facts: [string, string][] = [['Medicines and supplements', about.medicines], ['Known conditions and allergies', about.conditions], ['Symptoms or concerns', about.symptoms]]
  return (
    <article className="sheet">
      <header>
        <div><Title className="sheet-title">Blood test summary</Title><p>{several ? `${total} reports, ${longDate(first.date)} to ${longDate(last.date)}` : `Report of ${longDate(first.date)}`}{labs.length > 0 && `. ${labs.join(', ')}`}</p></div>
        <p>Prepared {longDate(today())}</p>
      </header>
      {sample && <p className="sheet-sample">SAMPLE DATA. Not a real person.</p>}
      <dl className="sheet-who"><div><dt>Name</dt><dd>{name || <i className="blank" />}</dd></div><div><dt>Age</dt><dd>{about.age || <i className="blank" />}</dd></div><div><dt>Sex</dt><dd>{sex ? (sex === 'female' ? 'Female' : 'Male') : <i className="blank" />}</dd></div></dl>

      <section>
        <h2>Out of range now ({off.length} of {rows.length} tests)</h2>
        {urgent.length > 0 && <p className="sheet-urgent"><b>Far outside usual limits:</b> {urgent.map((r) => `${r.parameter.name} ${r.latest.value} ${r.parameter.unit}`).join('; ')}</p>}
        {hidden > 0 && <p className="sheet-left-out"><b>The patient left out {hidden} {hidden === 1 ? 'test' : 'tests'} from this summary{hiddenOff > 0 && `, ${hiddenOff} of them out of range`}.</b></p>}
        {off.length ? <Tests rows={off} several={several} lastDate={last.date} /> : <p>None. The most recent result of every test shown here is inside its lab range.</p>}
      </section>
      {recovered.length > 0 && <section><h2>Back in range</h2><p>{recovered.map((r) => {
        const worst = [...r.points].reverse().find((p) => p.side !== 'in')!
        return `${r.parameter.name} ${worst.value} ${flag(worst.side)} (${longDate(worst.date)}), now ${r.latest.value} ${r.parameter.unit}`
      }).join('; ')}.</p></section>}

      <section className="sheet-facts">{facts.map(([title, text]) => <div key={title}><h2>{title}</h2>{text.trim() ? <p>{text.trim()}</p> : <i className="blank" />}</div>)}</section>
      {questions.length > 0 && <section><h2>Questions from the patient</h2><ol>{questions.map((q) => <li key={q}>{q}</li>)}</ol></section>}

      {show !== 'off' && inRange.length > 0 && <section className="sheet-in"><h2>In range now ({inRange.length} of {rows.length} tests)</h2><Tests rows={inRange} several={several} lastDate={last.date} /></section>}
      {full && <section className={show === 'off' && rows.length > 12 ? 'sheet-next' : undefined}>
        <h2>All results by date</h2>
        <table className="sheet-all">
          <thead><tr><th>Test</th>{columns.map((r) => <th key={r.id}>{longDate(r.date)}</th>)}<th>Unit</th><th>Latest range</th></tr></thead>
          {PANELS.map((panel) => ({ ...panel, list: rows.filter((r) => r.parameter.panel === panel.id) })).filter((p) => p.list.length).map((panel) => <tbody key={panel.id}>
            <tr className="sheet-panel"><th scope="rowgroup" colSpan={columns.length + 3}>{panel.name}</th></tr>
            {panel.list.map((r) => <tr key={r.parameter.id}><th scope="row">{r.parameter.name}{r.mixed && ' *'}</th>{r.cells.map((c, i) => <td key={columns[i].id}>{c ? <Value point={c} /> : '–'}</td>)}<td>{r.parameter.unit}</td><td>{rangeText(r.latest.range)}</td></tr>)}
          </tbody>)}
        </table>
        {left > 0 && <p>Shows the first report and the {columns.length - 1} most recent. {left} in between {left === 1 ? 'is' : 'are'} left out of this table but counted above.</p>}
      </section>}
      <footer><p>H and L: above or below the range printed on that same report. {mixed && full && '* Range differed between reports, so values may not compare directly. '}{mixed && !full && 'Some lab ranges differed between reports. '}Not a lab document or a diagnosis. The patient entered or confirmed these numbers in the InRange app. Please check them against the original reports.</p></footer>
    </article>
  )
}
