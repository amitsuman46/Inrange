import { useState, type FormEvent } from 'react'
import type { Assessed } from '../lib/assess'
import { MAX_LENGTH, MAX_OWN, questionsToAsk, suggestedQuestions, type Visit } from '../lib/visit'
import { Icon } from './Icon'

/** Questions to bring to a doctor. Ticked ones are printed with the summary. */
export function VisitList({ items, visit, onChange }: { items: Assessed[]; visit: Visit; onChange: (v: Visit) => void }) {
  const [text, setText] = useState('')
  const [copied, setCopied] = useState<string>()
  const add = (e: FormEvent) => {
    e.preventDefault()
    const q = text.trim()
    if (!q) return
    if (!visit.own.includes(q)) onChange({ ...visit, own: [...visit.own, q] })
    setText('')
  }
  const toggle = (q: string) => onChange({ ...visit, skip: visit.skip.includes(q) ? visit.skip.filter((s) => s !== q) : [...visit.skip, q] })
  const asking = questionsToAsk(items, visit)
  const copy = () => navigator.clipboard.writeText(asking.map((q, i) => `${i + 1}. ${q}`).join('\n')).then(() => setCopied('Copied'), () => setCopied('Could not copy'))
  return (
    <div className="card visit">
      <ul>
        {suggestedQuestions(items).map((q) => <li key={q}><label><input type="checkbox" checked={!visit.skip.includes(q)} onChange={() => toggle(q)} /><span>{q}</span></label></li>)}
        {visit.own.map((q) => <li key={`own-${q}`} className="own"><span>{q}</span><button className="plain" aria-label={`Remove: ${q}`} title="Remove" onClick={() => onChange({ ...visit, own: visit.own.filter((o) => o !== q) })}><Icon name="close" size={18} /></button></li>)}
      </ul>
      <form onSubmit={add}>
        <input id="visit-own" aria-label="Your own question" placeholder="Add your own question or symptom" maxLength={MAX_LENGTH} value={text} onChange={(e) => setText(e.target.value)} disabled={visit.own.length >= MAX_OWN} />
        <button disabled={!text.trim()}>Add</button>
      </form>
      <div className="visit-foot"><p className="muted">{asking.length} {asking.length === 1 ? 'question' : 'questions'} will be on the doctor report.</p>
        <button className="plain" disabled={!asking.length} onClick={() => void copy()} onBlur={() => setCopied(undefined)}><Icon name="copy" size={18} /><span role="status">{copied ?? 'Copy list'}</span></button></div>
    </div>
  )
}
