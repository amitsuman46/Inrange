import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ORGANS, ORGAN_IDS, PARAMETERS } from '../data/parameters'
import { STATUS_RANK, advise, forOrgan, worst, type Assessed } from '../lib/assess'
import { movementText } from '../lib/history'
import { link } from '../lib/route'
import { tourStops } from '../lib/tour'
import type { OrganId, Sex, Status } from '../types'
import { BodyMap } from './BodyMap'
import { Fallback } from './Fallback'
import { Icon } from './Icon'
import { StatusBar, Ticks } from './StatusBar'
import { Tour } from './Tour'
import { STATUS_TEXT, StatusMark } from './StatusMark'

const Body3D = lazy(() => import('./Body3D'))

interface Props {
  items: Assessed[]; title: string; sex: Sex; /** Date of the report being compared with. */ compared?: string
  organ?: OrganId; /** `step` marks a move made by the tour, which stays out of the browser history. */ onOrgan: (o?: OrganId, step?: boolean) => void; row: (item: Assessed) => ReactNode
  timeline?: ReactNode; /** Replaces the panel when there are no reports yet. */ welcome?: ReactNode
  /** Changes each time the tour is asked for from elsewhere. */ startTour?: object; onTourStarted: () => void
}

export function Explorer({ items, title, sex, compared, organ, onOrgan, row, timeline, welcome, startTour, onTourStarted }: Props) {
  const [flat, setFlat] = useState(false)
  const [hover, setHover] = useState<OrganId>()
  const [touring, setTouring] = useState<number>()
  const fail = useCallback(() => setFlat(true), [])
  const bySeverity = (a: Assessed, b: Assessed) => STATUS_RANK[b.status] - STATUS_RANK[a.status]
  const statuses = Object.fromEntries(ORGAN_IDS.map((o) => [o, worst(forOrgan(items, o))])) as Partial<Record<OrganId, Status>>
  const off = (o: OrganId) => forOrgan(items, o).filter((i) => i.status !== 'normal').length
  const weight = (o: OrganId) => (statuses[o] ? STATUS_RANK[statuses[o]] * 100 + off(o) : -1)
  // Most important first, so the list and the Next button start where attention is needed.
  const order = [...ORGAN_IDS].sort((a, b) => weight(b) - weight(a))
  const tour = order.filter((o) => statuses[o])
  const stops = useMemo(() => tourStops(items, order), [items]) // eslint-disable-line react-hooks/exhaustive-deps
  const at = touring === undefined ? undefined : stops[touring]
  const goTo = (n: number) => { setTouring(n); if (stops[n].organ !== organ) onOrgan(stops[n].organ, true) }
  const begin = useRef(goTo)
  begin.current = goTo
  useEffect(() => { if (startTour && items.length) { begin.current(0); onTourStarted() } }, [startTour]) // eslint-disable-line react-hooks/exhaustive-deps
  // Choosing an area or a report by hand takes over from the tour.
  const root = useRef<HTMLElement>(null), running = !!at
  // On a phone the button that starts the tour is well below the body.
  useEffect(() => { if (running) root.current?.scrollIntoView({ block: 'start' }) }, [running])
  const wanted = useRef(at)
  wanted.current = at
  useEffect(() => { if (wanted.current && wanted.current.organ !== organ) setTouring(undefined) }, [organ])
  const shownItems = useRef(items)
  useEffect(() => { if (shownItems.current !== items) { shownItems.current = items; setTouring(undefined) } }, [items])
  useEffect(() => { setHover(undefined) }, [organ])
  const step = organ ? tour.indexOf(organ) : -1
  const list = organ ? forOrgan(items, organ).sort(bySeverity) : []
  const advice = advise(items)
  const organAdvice = organ && advice.find((a) => a.key === organ)
  const urgent = advice.find((a) => a.key === 'urgent')
  const moved = (t: 'better' | 'worse') => items.filter((i) => i.change?.trend === t).length
  const drawing = <BodyMap statuses={statuses} selected={organ} onSelect={onOrgan} />
  const summary = (o: OrganId) => { const n = forOrgan(items, o).length; return !n ? 'Not in this report' : off(o) ? `${off(o)} of ${n} out of range` : n === 1 ? 'In range' : `All ${n} in range` }

  return (
    <main className="explorer" ref={root}>
      <div className="stage-wrap night">
        {flat ? drawing : <Fallback to={drawing}><Suspense fallback={<div className="stage"><div className="loading" role="status"><strong>Loading the 3D body</strong></div></div>}>
          <Body3D key={sex} sex={sex} statuses={statuses} organ={organ} results={list} hover={hover} onHover={setHover} touring={!!at} onSelect={onOrgan} onFail={fail} />
        </Suspense></Fallback>}
        {at ? <Tour stops={stops} step={touring!} onStep={goTo} onEnd={() => setTouring(undefined)} /> : timeline}
      </div>

      <section className="panel" aria-live={at ? 'off' : 'polite'} key={organ ?? 'all'}>
        {welcome && !organ ? welcome : !organ ? <>
          <h1 tabIndex={-1}>{title}</h1>
          <StatusBar items={items} />
          {compared && <p className="since">Since {compared}: <b>{movementText({ worse: moved('worse'), better: moved('better') })}</b></p>}
          {urgent && <div className="callout"><b>{urgent.title}</b><p>{urgent.text}</p><p className="tests">{urgent.tests.join(', ')}</p></div>}
 {!at && <button className="tour-start" id="tour" onClick={() => goTo(0)}><span className="tour-play"><Icon name="play" size={18} /></span><span><b>Walk me through it</b><small>A guided tour of your results, area by area</small></span></button>}
          <ul className="areas" aria-label="Body areas">{order.map((o) => <li key={o}>
            <button id={`organ-${o}`} className={hover === o ? 'hot' : undefined} onClick={() => onOrgan(o)} onPointerEnter={() => setHover(o)} onPointerLeave={() => setHover(undefined)} onFocus={() => setHover(o)} onBlur={() => setHover(undefined)}>{statuses[o] ? <StatusMark status={statuses[o]} label={false} /> : <span className="none" />}
              <span><b>{ORGANS[o].name}</b><small>{summary(o)}</small></span><Ticks items={forOrgan(items, o)} /><Icon name="right" size={18} /></button></li>)}</ul>
          <a className="button primary wide" href={link({ page: 'results' })}>See what to do next</a>
          <a className="button wide doctor-link" href={link({ page: 'doctor' })}><Icon name="reports" /> Make a doctor report</a>
        </> : <>
          <div className="crumb"><button className="plain" id="organ-all" onClick={() => onOrgan(undefined)}><Icon name="left" size={18} /> All areas</button>
            {step >= 0 && <span>{step + 1} of {tour.length}</span>}</div>
          <h1 tabIndex={-1}>{ORGANS[organ].name}</h1>
          <p>{ORGANS[organ].role}</p>
          {organAdvice && <div className="callout"><StatusMark status={organAdvice.status} /><b>{organAdvice.title.split(': ')[1].replace(/^b/, 'B')}</b><p>{organAdvice.text}</p></div>}
          {list.length ? <ul className="results">{list.map((i) => row(i))}</ul> : <>
            <p className="muted">{welcome ? 'Add a report to see your own results here. These tests check this area:' : 'This report has no tests for this area. These are the ones that check it:'}</p>
            <ul className="checks">{PARAMETERS.filter((p) => p.organs.includes(organ)).map((p) => <li key={p.id}><b>{p.name}</b>, {p.plain.toLowerCase()}<small>{p.what}</small></li>)}</ul>
            <a className="button primary wide" href={link({ page: 'add' })}>Add a report</a></>}
          {step >= 0 && <div className="steps">
            <button disabled={step === 0} onClick={() => onOrgan(tour[step - 1])}><Icon name="left" size={18} /> Back</button>
            <button className="primary" id="next" onClick={() => onOrgan(tour[step + 1])}>{step + 1 < tour.length ? <>Next: {ORGANS[tour[step + 1]].name} <Icon name="right" size={18} /></> : 'Back to all areas'}</button>
          </div>}
          {statuses[organ] && <span className="sr">{STATUS_TEXT[statuses[organ]]}</span>}
        </>}
      </section>
    </main>
  )
}
