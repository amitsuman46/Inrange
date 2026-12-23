import { useEffect, useRef, useState, type FormEvent } from 'react'
import { parseReport, type ParsedReport } from '../lib/parseReport'
import { MAX_MB, PdfError, readPdf, type PdfProblem } from '../lib/pdfText'
import type { Person, Report } from '../types'
import { Icon } from './Icon'
import { SexPicker } from './People'
import { ReportForm } from './ReportForm'

const PROBLEM: Record<PdfProblem, string> = {
  'not-pdf': 'That file is not a PDF. Choose the PDF your lab sent you.',
  'too-big': `That file is over ${MAX_MB} MB. Try the original PDF from your lab.`,
  'too-long': 'That PDF has too many pages to be a single lab report.',
  password: '', 'wrong-password': 'That password did not open the file. Try again.',
  scanned: 'This PDF is a scan or photo, so there is no text to read. Type the numbers in instead.',
  unreadable: 'This PDF could not be opened. It may be damaged. Try downloading it again.',
}
export interface Draft extends ParsedReport { file: File; fileName: string; fileUrl: string; emptyPages: number[] }
interface Props { person: Person; onPerson: (p: Person) => void; onSwitch: () => void; reports: Report[]; onSave: (r: Report, pdf?: File) => void; onCancel: () => void }

export function AddReport({ person, onPerson, onSwitch, reports, onSave, onCancel }: Props) {
  const [draft, setDraft] = useState<Draft>()
  const [manual, setManual] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [locked, setLocked] = useState<File>()
  const [password, setPassword] = useState('')
  const [over, setOver] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus(); window.scrollTo(0, 0) }, [])

  async function open(file: File | undefined, pass?: string) {
    if (!file || busy) return
    setBusy(true); setMessage('')
    if (!pass) { setLocked(undefined); setPassword('') }
    try {
      const { lines, emptyPages } = await readPdf(file, pass)
      const parsed = parseReport(lines, person.sex)
      if (parsed.readings.length) setDraft({ ...parsed, emptyPages, file, fileName: file.name, fileUrl: URL.createObjectURL(file) })
      else setMessage('The PDF opened, but none of the supported tests were recognised. Type the numbers in instead.')
    } catch (e) {
      const problem = e instanceof PdfError ? e.problem : 'unreadable'
      if (problem === 'password' || problem === 'wrong-password') setLocked(file)
      setMessage(PROBLEM[problem])
    } finally {
      setBusy(false)
    }
  }
  function restart() {
    if (draft) URL.revokeObjectURL(draft.fileUrl)
    setDraft(undefined); setManual(false); setLocked(undefined); setPassword(''); setMessage('')
  }
  const unlock = (e: FormEvent) => { e.preventDefault(); if (password) void open(locked, password) }

  if (draft || manual) {
    return <ReportForm person={person} draft={draft} previous={reports[reports.length - 1]} takenDates={reports.map((r) => r.date)} onSave={(r, keep) => onSave(r, keep ? draft?.file : undefined)} onCancel={restart} cancelText="Back" />
  }
  return (
    <section className="page form">
      <h1 ref={heading} tabIndex={-1}>Add a report</h1>
      <div className="card who"><p>This report is for <b>{person.name === 'Me' ? 'me' : person.name}</b> <button className="plain" onClick={onSwitch}>Change</button></p>
        <div><p>{person.sex ? 'Body and typical ranges' : 'Choose one to continue. It sets the 3D body and typical ranges.'}</p><SexPicker value={person.sex} onChange={(sex) => onPerson({ ...person, sex })} /></div></div>
      {person.sex && <>
      <label className={`drop${over ? ' over' : ''}`} aria-busy={busy}
        onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void open(e.dataTransfer.files[0]) }}>
        <input id="pdf" type="file" accept="application/pdf,.pdf" disabled={busy}
          onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; void open(file) }} />
        <Icon name="upload" size={34} /><strong>{busy ? 'Reading your report…' : 'Choose a PDF'}</strong>
        <span>{busy ? 'This takes a few seconds.' : 'or drop it here. It is read on this device and never uploaded.'}</span>
      </label>
      <p role="alert" className="error">{message}</p>
      {locked && (
        <form className="unlock" onSubmit={unlock}>
          <label htmlFor="pdf-password"><b>{locked.name}</b> is locked. Enter its password. Labs often explain it in the email or message that came with the report.</label>
          <input id="pdf-password" type="password" autoComplete="off" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} />
          <button className="primary" disabled={busy}>Open</button>
        </form>
      )}
      </>}
      <div className="actions"><button id="manual" disabled={!person.sex} onClick={() => setManual(true)}>Type the numbers in instead</button><button onClick={onCancel}>Cancel</button></div>
    </section>
  )
}
