import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ORGAN_IDS, PARAMETERS } from '../data/parameters'
import { SAMPLE_REPORTS } from '../data/sampleReports'
import { assess, forOrgan, worst } from '../lib/assess'
import { summarise } from '../lib/doctor'
import { longDate } from '../lib/format'
import { link } from '../lib/route'
import type { Theme } from '../lib/theme'
import { EMPTY_VISIT, questionsToAsk } from '../lib/visit'
import type { OrganId, Status } from '../types'
import { BodyMap } from './BodyMap'
import { DoctorSheet } from './DoctorSheet'
import { Fallback } from './Fallback'
import { NAME } from '../seo/site'
import { Icon } from './Icon'
import { Logo } from './Logo'
import { ResultRow } from './ResultRow'

const Body3D = lazy(() => import('./Body3D'))
const LAST = SAMPLE_REPORTS.length - 1, STEP_MS = 1900
const latest = assess(SAMPLE_REPORTS[LAST], SAMPLE_REPORTS[0]), alt = latest.find((i) => i.parameter.id === 'alt')!

/** What the body shows beside each part of the story. `play` runs through the sample reports. */
const SCENES: { organ?: OrganId; play?: boolean }[] = [{}, { organ: 'liver' }, { organ: 'liver', play: true }, { organ: 'thyroid', play: true }, {}]
const nothing = () => {}

interface Props { theme: Theme; onTheme: () => void; /** Opens the app with sample data. */ onDemo: (page: 'body' | 'doctor') => void; hasReports: boolean; /** Missing when already signed in, or when accounts are not set up. */ onSignIn?: () => void }

/** The first page a new visitor sees. Everything on it is the real app, shown with sample data. */
export function Landing({ theme, onTheme, onDemo, hasReports, onSignIn }: Props) {
  const [scene, setScene] = useState(0)
  const [at, setAt] = useState(LAST)
  const [flat, setFlat] = useState(false)
  const [open, setOpen] = useState(true)
  const story = useRef<HTMLDivElement>(null)
  const fail = useCallback(() => setFlat(true), [])
  const { organ, play } = SCENES[scene]

  useEffect(() => {
    // The part crossing a line decides what the body shows. On phones the body covers the top half, so the line sits lower.
    const line = innerWidth > 820 ? 60 : 82
    const io = new IntersectionObserver((seen) => { for (const e of seen) if (e.isIntersecting) setScene(Number((e.target as HTMLElement).dataset.scene)) }, { rootMargin: `-${line}% 0px -${99 - line}% 0px` })
    story.current!.querySelectorAll('[data-scene]').forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [])
  useEffect(() => {
    if (!play || matchMedia('(prefers-reduced-motion: reduce)').matches) { setAt(LAST); return }
    setAt(0)
    const timers = SAMPLE_REPORTS.slice(1).map((_, i) => setTimeout(() => setAt(i + 1), STEP_MS * (i + 1)))
    return () => timers.forEach(clearTimeout)
  }, [scene, play])

  const items = useMemo(() => assess(SAMPLE_REPORTS[at], SAMPLE_REPORTS[0]), [at])
  const statuses = useMemo(() => Object.fromEntries(ORGAN_IDS.map((o) => [o, worst(forOrgan(items, o))])) as Partial<Record<OrganId, Status>>, [items])
  const summary = useMemo(() => summarise(SAMPLE_REPORTS), [])
  const drawing = <BodyMap statuses={statuses} selected={organ} onSelect={nothing} />
  const start = <a className="button primary big-button" href={link({ page: hasReports ? 'body' : 'add' })}>{hasReports ? 'Open my results' : 'Add your blood test'}</a>

  return (
    <div className="app landing">
      <main>
        <div className="night land-dark">
          <header className="land-top"><b className="land-name"><Logo size={34} />{NAME}</b><button className="plain round" onClick={onTheme} aria-label={`Use ${theme === 'dark' ? 'light' : 'dark'} theme`}><Icon name={theme === 'dark' ? 'sun' : 'moon'} /></button>{onSignIn && <button className="plain" id="land-sign-in" onClick={onSignIn}>Sign in</button>}<a className="button" href={link({ page: 'body' })}>Open the app</a></header>
          <div className="story" ref={story}>
            <div className="story-text">
              <section data-scene="0" className="land-hero">
                <h1 tabIndex={-1}>See your blood test report on your body</h1>
                <p>InRange reads your lab report and shows what each number means, where it belongs, and whether it is getting better.</p>
                <div className="land-cta">{start}<button className="big-button" id="land-demo" onClick={() => onDemo('body')}>Try it with sample data</button></div>
                <small>No account needed. Your reports stay on this device unless you choose to save them online.</small>
              </section>
              <section data-scene="1"><h2>A code becomes a place</h2><p>On paper it says “SGPT 92”. Here your liver lights up, with your number, the normal range, and the common reasons it rises.</p></section>
              <section data-scene="2"><h2>One result becomes a story</h2><p>41, then 63, then 92. Three reports in a drawer look unrelated. Side by side, you can see something has been climbing for a year.</p></section>
              <section data-scene="3"><h2>Good news shows up too</h2><p>This thyroid result started at 8.4, out of range. A year later it is 3.1, and back where it should be.</p></section>
              <section data-scene="4"><h2>Then, what to do about it</h2><p>You see which results can wait for a check-up, which deserve an appointment, and what to ask when you get there. Fixed rules decide this, not AI, so the same result always gets the same answer.</p></section>
            </div>
            <div className="story-stage" aria-hidden="true">
              {flat ? drawing : <Fallback to={drawing}><Suspense fallback={<div className="stage" />}>
                <Body3D sex="male" statuses={statuses} organ={organ} results={organ ? forOrgan(items, organ) : []} onHover={nothing} touring bare onSelect={nothing} onFail={fail} /></Suspense></Fallback>}
              <p className="story-dates">{play ? SAMPLE_REPORTS.map((r, i) => <span key={r.id} className={i === at ? 'now' : ''}>{longDate(r.date)}</span>) : <span>Sample data, not a real person</span>}</p>
            </div>
          </div>
        </div>

        <section className="land-vision">
          <h2>Everyone should be able to read their own blood test</h2>
          <div><p>Lab reports are written by labs, for doctors. You get a page of abbreviations, maybe a letter H beside one of them, and a gap until someone explains it. Many people fill that gap with worry or a search engine.</p>
            <p>We think the person whose blood it is should understand it first. Not to replace the doctor, but to walk in knowing what to ask.</p></div>
        </section>

        <section className="land-turn" aria-label="The same result, before and after">
          <div className="lab-paper"><p>What the lab sends</p>
            <table><thead><tr><th>Investigation</th><th>Observed</th><th>Unit</th><th>Ref. interval</th></tr></thead>
              <tbody><tr><td>SGPT (ALT)</td><td>92 H</td><td>U/L</td><td>&lt; 45</td></tr><tr><td>SGOT (AST)</td><td>62 H</td><td>U/L</td><td>&lt; 40</td></tr><tr><td>GGTP</td><td>87 H</td><td>U/L</td><td>&lt; 55</td></tr></tbody></table></div>
          <div className="card"><p className="muted">What you see here</p><ul className="results"><ResultRow item={alt} reports={SAMPLE_REPORTS} baseline={SAMPLE_REPORTS[0]} inline open={open} onToggle={() => setOpen(!open)} /></ul></div>
        </section>

        <section className="land-why">
          <h2>When it helps</h2>
          <dl>
            <div><dt>You just got a report</dt><dd>Drop in the PDF and check the numbers it found. It reads {PARAMETERS.length} common tests, from cholesterol and sugar to liver, kidney, thyroid and vitamins.</dd></div>
            <div><dt>You test every few months</dt><dd>Each new report is compared with the earlier ones, even from different labs. Small shifts are normal, so only a clear change is called better or worse.</dd></div>
            <div><dt>You look after your family</dt><dd>Keep a separate profile for each person, so a parent’s results never mix with yours.</dd></div>
            <div><dt>Your doctor has ten minutes</dt><dd>Hand over one short summary instead of a folder.</dd></div>
          </dl>
        </section>

        <section className="land-doctor">
          <div><h2>One summary for your doctor</h2>
            <p>All your reports become a page or two: what is out of range now, how it moved, what recovered, the medicines you take and the questions you want to ask. Print it or save it as a PDF.</p>
            <button id="land-doctor" onClick={() => onDemo('doctor')}>See a sample summary</button></div>
          <div className="land-sheet" aria-hidden="true"><DoctorSheet summary={summary} show="off" hidden={[]} about={{ ...EMPTY_VISIT.about, age: '42' }} name="Sample person" sex="male" questions={questionsToAsk(latest, EMPTY_VISIT)} full={false} sample picture /></div>
        </section>

        <section className="land-trust">
          <div><h2>Your results stay yours</h2>
            <ul><li>Reports, profiles and PDFs are kept in this browser, on this device. You do not need an account.</li><li>If you sign in, you can choose to save your reports online too, and delete them whenever you want.</li><li>PDFs are read on your device and never uploaded.</li><li>Ask AI needs you to sign in. It asks you first, then sends your question and, if you allow it, your test values to OpenAI. The app never adds your name or lab.</li></ul></div>
          <div><h2>What it is not</h2>
            <ul><li>Not a diagnosis, and not a replacement for a doctor.</li><li>Not finished. This is a prototype, and its limits and explanations have not been reviewed by a doctor yet.</li><li>Not for emergencies. If you feel unwell, get medical help whatever the numbers say.</li></ul></div>
        </section>

        <section className="land-faq"><h2>Common questions</h2>
          <dl>
            <div><dt>Is this an AI blood test report analyser?</dt><dd>Partly. Fixed rules decide what is high, low or normal, so the answer never changes from one day to the next. AI is only used if you choose to ask a question. <a href="/ai-blood-test-report-analyser/">How the two differ</a></dd></div>
            <div><dt>Which reports can it read?</dt><dd>PDF reports from any lab, as long as they contain real text and are not a scan or photo. You check every number before it is saved, and you can type results in by hand.</dd></div>
            <div><dt>What do H and L mean on a blood test report?</dt><dd>Above or below the range the lab printed. A result just outside is common and often settles. <a href="/how-to-read-a-blood-test-report/">How to read a blood test report</a></dd></div>
            <div><dt>Can it replace my doctor?</dt><dd>No. It helps you understand the report and prepare for the visit.</dd></div>
          </dl></section>
        <section className="land-tests"><h2>Look up a test</h2><p>Normal ranges and what high or low can mean. <a href="/tests/">See all tests</a></p>
          <ul>{[['sgpt-alt', 'SGPT (ALT)'], ['sgot-ast', 'SGOT (AST)'], ['creatinine', 'Creatinine'], ['haemoglobin', 'Haemoglobin'], ['total-cholesterol', 'Cholesterol'], ['triglycerides', 'Triglycerides'], ['hba1c', 'HbA1c'], ['fasting-blood-sugar', 'Fasting blood sugar'], ['tsh', 'TSH'], ['vitamin-d', 'Vitamin D'], ['vitamin-b12', 'Vitamin B12'], ['uric-acid', 'Uric acid']].map(([to, name]) => <li key={to}><a href={`/tests/${to}/`}>{name}</a></li>)}</ul></section>

        <section className="land-end night"><h2>Your next report can make sense the day you get it</h2><div className="land-cta">{start}<button className="big-button" onClick={() => onDemo('body')}>Try it with sample data</button></div></section>
      </main>
      <footer className="land-foot"><p>Prototype, not medical advice. <a href={link({ page: 'about' })}>About, privacy and credits</a></p></footer>
    </div>
  )
}
