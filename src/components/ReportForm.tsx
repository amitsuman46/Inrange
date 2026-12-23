import { useEffect, useRef, useState, type FormEvent } from 'react'
import { PANELS, PARAMETERS, typicalFor } from '../data/parameters'
import { checkEntry } from '../lib/assess'
import { today } from '../lib/format'
import { setUnsaved } from '../lib/route'
import type { PanelId, Parameter, Person, Report } from '../types'
import type { Draft } from './AddReport'

type Row = { value: string; low: string; high: string }
interface Props {
  person: Person
  editing?: Report; draft?: Draft; previous?: Report; takenDates?: string[]
  onSave: (r: Report, keepPdf: boolean) => void; onCancel: () => void; cancelText?: string
}

export function ReportForm({ person, editing, draft, previous, takenDates = [], onSave, onCancel, cancelText = 'Cancel' }: Props) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [date, setDate] = useState(draft ? draft.date ?? '' : editing?.date ?? today())
  const [lab, setLab] = useState(editing?.lab ?? '')
  const [rows, setRows] = useState<Record<string, Row>>(() => Object.fromEntries(PARAMETERS.map((p) => {
    const find = (r?: Report) => r?.results.find((x) => x.parameterId === p.id)
    const read = draft?.readings.find((x) => x.parameterId === p.id)
    const mine = read ?? find(editing)
    // A test read from a PDF never borrows an older range: its note says a typical one was used.
    const range = mine ? mine.range ?? typicalFor(p, person.sex) : find(previous)?.range ?? typicalFor(p, person.sex)
    return [p.id, { value: mine ? String(mine.value) : '', low: String(range.low ?? ''), high: String(range.high ?? '') }]
  })))
  // Sections with values start open. On a blank form, so does the first one.
  const [opened, setOpened] = useState(() => new Set(PANELS.filter((x, i) => (!draft && !editing && !i) || PARAMETERS.some((p) => p.panel === x.id && rows[p.id].value)).map((x) => x.id)))
  const toggle = (id: PanelId, on: boolean) => setOpened((s) => { if (s.has(id) === on) return s; const n = new Set(s); if (on) n.add(id); else n.delete(id); return n })
  const [message, setMessage] = useState('')
  const [keepPdf, setKeepPdf] = useState(true)
  const dirty = useRef(false)
  const touch = () => { dirty.current = true; setUnsaved(true) }
  const cancel = () => {
    if (dirty.current && !confirm('Leave without saving? The numbers you entered will be lost.')) return
    setUnsaved(false); onCancel()
  }
  const [confirming, setConfirming] = useState(false)
  useEffect(() => { heading.current?.focus(); window.scrollTo(0, 0); return () => setUnsaved(false) }, [])

  const checks = new Map(PARAMETERS.map((p) => { const r = rows[p.id]; return [p.id, checkEntry(p, r.value, r.low, r.high)] }))
  const set = (id: string, patch: Partial<Row>) => {
    setRows((all) => ({ ...all, [id]: { ...all[id], ...patch } }))
    setConfirming(false); setMessage(''); touch()
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    const list = [...checks.values()]
    const results = list.flatMap((c) => (c.result ? [c.result] : []))
    const errors = list.filter((c) => c.error).length
    if (errors) PARAMETERS.forEach((p) => { if (checks.get(p.id)!.error) toggle(p.panel, true) })
    if (errors) return setMessage(`Fix ${errors} ${errors === 1 ? 'row' : 'rows'} marked in red first.`)
    if (!results.length) return setMessage('Enter at least one result.')
    const odd = list.filter((c) => c.warning).length
    if (odd && !confirming) {
      setConfirming(true)
      return setMessage(`${odd} ${odd === 1 ? 'value looks' : 'values look'} very unusual. Compare with your report, then save again if correct.`)
    }
    onSave({ id: editing?.id ?? crypto.randomUUID(), date, lab: lab.trim(), results }, keepPdf)
  }

  const readings = new Map(draft?.readings.map((r) => [r.parameterId, r]))
  const entry = (p: Parameter) => {
    const { error, warning } = checks.get(p.id)!
    const note = error ?? warning
    const read = readings.get(p.id)
    return (
      <div className="entry" key={p.id}>
        <label htmlFor={`v-${p.id}`}><b>{p.name}</b> <small>{p.plain}, in {p.unit}. Also called {p.aliases[0]}</small></label>
        <input id={`v-${p.id}`} inputMode="decimal" value={rows[p.id].value} aria-invalid={!!error} aria-describedby={`n-${p.id} s-${p.id}`} onChange={(e) => set(p.id, { value: e.target.value })} />
        <input id={`l-${p.id}`} inputMode="decimal" aria-label={`${p.name} range from`} value={rows[p.id].low} onChange={(e) => set(p.id, { low: e.target.value })} />
        <input id={`h-${p.id}`} inputMode="decimal" aria-label={`${p.name} range to`} value={rows[p.id].high} onChange={(e) => set(p.id, { high: e.target.value })} />
        {note && <p id={`n-${p.id}`} className={error ? 'note error' : 'note'}>{note}</p>}
        {read && <div id={`s-${p.id}`} className="source">
          {read.notes.map((n) => <p key={n} className="check">{n}</p>)}
          <p>In the PDF: <q>{read.source.replaceAll(' | ', '   ')}</q></p>
        </div>}
      </div>
    )
  }
  const panels = (keep: (p: Parameter) => boolean) => PANELS.map((panel: { id: PanelId; name: string }) => {
    const list = PARAMETERS.filter((p) => p.panel === panel.id && keep(p))
    return list.length > 0 && (
      <details className="card group" key={panel.id} open={opened.has(panel.id)} onToggle={(e) => toggle(panel.id, e.currentTarget.open)}>
        <summary><h2>{panel.name}</h2><small>{list.filter((p) => rows[p.id].value.trim()).length} of {list.length} filled in</small></summary>
        <div className="entry head" aria-hidden="true"><span>Test</span><span>Your result</span><span>Range from</span><span>Range to</span></div>
        {list.map(entry)}
      </details>
    )
  })
  const unsure = draft?.readings.filter((r) => r.notes.length).length ?? 0
  const missing = PARAMETERS.length - readings.size

  return (
    <form className="page form" onSubmit={submit}>
      <h1 ref={heading} tabIndex={-1}>{draft ? 'Check what we read' : editing ? 'Edit report' : 'Type in a report'}</h1>
      {draft ? <>
        <p className="lead">Found {draft.readings.length} {draft.readings.length === 1 ? 'test' : 'tests'} in <a href={draft.fileUrl} target="_blank" rel="noreferrer">{draft.fileName}</a>. Compare each one with the PDF and correct anything that is wrong.</p>
        {unsure > 0 && <p className="notice"><b>{unsure} {unsure === 1 ? 'needs' : 'need'} a closer look.</b> {unsure === 1 ? 'It has' : 'They have'} a note underneath.</p>}
        {draft.emptyPages.length > 0 && <p className="notice"><b>Could not read page {draft.emptyPages.join(', ')}.</b> {draft.emptyPages.length === 1 ? 'It has' : 'They have'} little or no text and may be scanned. Add any tests from there by hand.</p>}
      </> : <p className="lead">Copy the numbers from your report and leave out any test you did not take.{editing && ' The version you have now is kept, so you can go back to it.'}</p>}
      {draft?.name && <p className="notice"><b>The PDF is for “{draft.name}”.</b> You are adding it to {person.name === 'Me' ? 'your own reports' : `${person.name}’s reports`}. Go back if that is the wrong person.</p>}
      {draft?.sex && person.sex && draft.sex !== person.sex && <p className="notice bad"><b>Check whose report this is.</b> The PDF says {draft.sex}, but this profile is {person.sex}.</p>}
      <div className="fields">
        <label>Test date<input id="date" type="date" required max={today()} value={date} onChange={(e) => { setDate(e.target.value); touch() }} /></label>
        <label>Lab name (optional)<input id="lab" value={lab} maxLength={80} onChange={(e) => { setLab(e.target.value); touch() }} /></label>
      </div>
      {draft && <p className="muted">{draft.date ? 'Check that this is the day the sample was taken.' : 'No date was found in the PDF. Enter the day the sample was taken.'}</p>}
      {takenDates.includes(date) && <p className="notice"><b>You already have a report from this date.</b> Saving will add a second one.</p>}
      {!draft && <p className="notice"><b>Check the ranges too.</b> They are filled in with {previous || editing ? 'your last ranges or ' : ''}typical adult values. Labs differ, and some ranges depend on age and sex, so change them to match your report.</p>}
      {panels((p) => !draft || readings.has(p.id))}
      {draft && missing > 0 && <details className="rest" open={[...checks].some(([id, c]) => c.error && !readings.has(id)) || undefined}>
        <summary>{missing} supported {missing === 1 ? 'test' : 'tests'} not found in the PDF</summary>
        <p className="muted">If your report has any of these, add them here. The ranges are typical or from your last report, so check them.</p>
        {panels((p) => !readings.has(p.id))}
      </details>}
      {draft && <label className="keep"><input id="keep-pdf" type="checkbox" checked={keepPdf} onChange={(e) => setKeepPdf(e.target.checked)} /><span><b>Keep a copy of the PDF on this device</b><small>So you can open the original later. Turn this off on a shared computer.</small></span></label>}
      <div className="actions sticky">
        <p role="alert">{message}</p>
        <button type="button" onClick={cancel}>{cancelText}</button>
        <button className="primary">{confirming ? 'The values are right, save' : draft ? 'I checked these, save' : 'Save report'}</button>
      </div>
    </form>
  )
}
