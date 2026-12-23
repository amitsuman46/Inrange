import { useEffect, useRef, useState, type ReactNode } from 'react'
import { PANELS } from '../data/parameters'
import { STATUS_RANK, advise, levelText, type Assessed } from '../lib/assess'
import { questionFor } from '../lib/chat'
import { link } from '../lib/route'
import type { Report } from '../types'
import type { Visit } from '../lib/visit'
import { Icon } from './Icon'
import { RangeMap } from './RangeMap'
import { ResultDetail, ResultRow } from './ResultRow'
import { StatusMark } from './StatusMark'
import { VisitList } from './VisitList'

type Filter = 'attention' | 'changed' | 'all'
interface Props { items: Assessed[]; title: string; picks: ReactNode; reports: Report[]; baseline?: Report; onAsk: (text: string) => void; /** Test shown in detail, from the address. */ test?: string; onTest: (id?: string) => void; visit: Visit; onVisit: (v: Visit) => void }

export function Results({ items, title, picks, reports, baseline, onAsk, test: openId, onTest: setOpenId, visit, onVisit }: Props) {
  const [picked, setPicked] = useState<Filter>()
  const [query, setQuery] = useState('')
  const [wide, setWide] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { const ro = new ResizeObserver(([e]) => setWide(e.contentRect.width > 940)); ro.observe(box.current!); return () => ro.disconnect() }, [])

  const tests: Record<Filter, (i: Assessed) => boolean> = {
    attention: (i) => i.status !== 'normal',
    changed: (i) => i.change?.trend === 'better' || i.change?.trend === 'worse',
    all: () => true,
  }
  const count = (f: Filter) => items.filter(tests[f]).length
  const filter = picked ?? (count('attention') ? 'attention' : 'all')
  const q = query.trim().toLowerCase()
  // A search looks through everything, so a match is never hidden by the filter.
  const shown = items.filter(({ parameter: p, ...i }) => (q ? [p.name, p.plain, ...p.aliases].some((n) => n.toLowerCase().includes(q)) : tests[filter]({ parameter: p, ...i })))
  const groups = PANELS.map((p) => ({ ...p, list: shown.filter((i) => i.parameter.panel === p.id) })).filter((p) => p.list.length)
  const advice = advise(items)
  // A test opened from the map or the search must be in the list, whatever is filtered.
  const hidden = !!openId && !shown.some((i) => i.parameter.id === openId)
  const [seen, setSeen] = useState<string>()
  if (openId !== seen) { setSeen(openId); if (hidden) { setPicked('all'); setQuery('') } }
  const list = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!openId) return
    // One frame later, after the page has settled and scrolled to its top.
    const id = requestAnimationFrame(() => {
      const row = list.current?.querySelector('.result.open .row'), r = row?.getBoundingClientRect()
      if (r && (r.top < 0 || r.bottom > innerHeight - 80)) row!.scrollIntoView({ block: 'center' })
    })
    return () => cancelAnimationFrame(id)
  }, [openId])
  // With room for a details pane, it always shows something: the most serious result first.
  const open = shown.find((i) => i.parameter.id === openId) ?? (wide ? [...shown].sort((a, b) => STATUS_RANK[b.status] - STATUS_RANK[a.status])[0] : undefined)
  const props = (i: Assessed) => ({ item: i, reports, baseline, onAsk: () => onAsk(questionFor(i)) })

  return (
    <main className="page" ref={box}>
      <header className="page-head"><div><h1 tabIndex={-1}>{title}</h1>{picks}</div><a className="button primary" id="doctor" href={link({ page: 'doctor' })}><Icon name="reports" /> Make a doctor report</a></header>

      <section aria-labelledby="next-title">
        <h2 id="next-title">What to do next</h2>
        {advice.length ? <ul className="advice">{advice.map((a) => (
          <li key={a.key} className="card"><StatusMark status={a.status} /><h3>{a.title}</h3><p>{a.text}</p><p className="tests">{a.tests.join(', ')}</p></li>
        ))}</ul> : <p className="card">Nothing here needs action. Keep this report to compare with your next one.</p>}
      </section>

      <section aria-labelledby="map-title"><h2 id="map-title">Where every result sits</h2><RangeMap items={items} openId={openId} onOpen={setOpenId} /></section>

      <section aria-labelledby="list-title" ref={list}>
        <div className="list-head">
          <h2 id="list-title">Results</h2>
          <div className="seg" role="group" aria-label="Show">
            {([['attention', 'Out of range'], ['changed', 'Changed'], ['all', 'All']] as const).map(([f, name]) => (
              <button key={f} id={`show-${f}`} aria-pressed={!q && f === filter} disabled={f === 'changed' && !baseline} onClick={() => { setPicked(f); setQuery('') }}>{name} <small>{count(f)}</small></button>
            ))}
          </div>
          <input id="search" type="search" placeholder="Find a test, such as SGPT" aria-label="Find a test" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        {groups.length ? <div className={wide ? 'split' : undefined}>
          <div className="card list">{groups.map((p) => <div key={p.id}><h3>{p.name}</h3><ul className="results">{p.list.map((i) =>
            <ResultRow key={i.parameter.id} {...props(i)} inline={!wide} open={open === i} onToggle={() => setOpenId(open === i && !wide ? undefined : i.parameter.id)} />)}</ul></div>)}</div>
          {wide && open && <aside className="card pane" aria-live="polite" aria-label="About this result"><p className="muted">{open.parameter.plain}</p><h3>{open.parameter.name}</h3>
            <p className="big"><b>{open.result.value}</b> {open.parameter.unit} <span>{levelText(open)}</span></p><ResultDetail key={open.parameter.id} {...props(open)} /></aside>}
        </div> : <p className="card empty">{q ? `No test in this report matches “${query.trim()}”.` : filter === 'changed' ? 'No result moved clearly towards or away from its range. Small shifts are normal and are left out.' : 'Everything is in range.'}</p>}
      </section>

      <section aria-labelledby="visit-title"><h2 id="visit-title">Questions for your doctor</h2><VisitList items={items} visit={visit} onChange={onVisit} /></section>
    </main>
  )
}
