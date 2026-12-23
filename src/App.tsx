import { useEffect, useMemo, useRef, useState } from 'react'
import { About } from './components/About'
import { AccountButton, AccountDialog } from './components/Account'
import { AddReport } from './components/AddReport'
import { Chat } from './components/Chat'
import { Doctor } from './components/Doctor'
import { DoctorSheet } from './components/DoctorSheet'
import { Explorer } from './components/Explorer'
import { Icon, type IconName } from './components/Icon'
import { Palette } from './components/Palette'
import { InstallCard } from './components/InstallCard'
import { Landing } from './components/Landing'
import { Logo } from './components/Logo'
import { PeopleDialog, SexPicker, initials } from './components/People'
import { ReportForm } from './components/ReportForm'
import { Reports } from './components/Reports'
import { ResultRow } from './components/ResultRow'
import { Results } from './components/Results'
import { Timeline } from './components/Timeline'
import { SAMPLE_REPORTS } from './data/sampleReports'
import { canSignIn, readLocal, recordRemovals, useAccount } from './lib/account'
import { assess, byDate, levelText, type Assessed } from './lib/assess'
import { questionFor } from './lib/chat'
import { summarise, type Show } from './lib/doctor'
import { getPdf, keepPdf, tidyPdfs } from './lib/files'
import { longDate, today } from './lib/format'
import { makeBackup, mergeBackup, movement, movementText, restore, revise } from './lib/history'
import type { Entry } from './lib/palette'
import { go, link, setUnsaved, swap, useRoute } from './lib/route'
import { currentTheme, switchTheme } from './lib/theme'
import { EMPTY_VISIT, VISIT_KEY, loadVisits, questionsToAsk, saveVisits, type Visit } from './lib/visit'
import { ORGANS, ORGAN_IDS } from './data/parameters'
import { install, useInstall, useOffline } from './lib/pwa'
import { PEOPLE_KEY, belongsTo, loadPeople, mergePeople, savePeople, type People } from './lib/people'
import { KEY, loadReports, saveReports } from './lib/storage'
import { NAME, TITLE } from './seo/site'
import type { Person, Report, Status } from './types'

function headline(items: Assessed[]): string {
  const count = (s: Status) => items.filter((i) => i.status === s).length
  const say = (n: number, one: string, many: string) => `${n} ${n === 1 ? `result ${one}` : `results ${many}`}`
  if (count('prompt')) return `${say(count('prompt'), 'needs', 'need')} prompt medical care`
  if (count('discuss')) return `${say(count('discuss'), 'is', 'are')} worth discussing with a doctor`
  if (count('borderline')) return `${say(count('borderline'), 'is', 'are')} borderline, the rest are in range`
  return 'Every result is in range'
}
interface Notice { text: string; undo?: () => void; bad?: boolean; /** Stays until answered. */ update?: () => void }
const TITLES = { home: 'What this app is for', body: 'Body', results: 'Results', reports: 'Reports', doctor: 'Doctor report', add: 'Add a report', edit: 'Edit report', about: 'About and privacy' }
const readDemo = () => { try { return sessionStorage.getItem('demo') === 'yes' } catch { return false } }
const ids = (list: Report[]) => list.filter((r) => r.pdf).map((r) => r.id)

export function App() {
  const route = useRoute()
  const [own, setOwn] = useState(loadReports)
  const [people, setPeople] = useState(loadPeople)
  const [choosing, setChoosing] = useState(false)
  const [demo, setDemoState] = useState(readDemo)
  const [currentId, setCurrentId] = useState<string>()
  const [baselineId, setBaselineId] = useState<string>()
  const [openId, setOpenId] = useState<string>()
  const [chat, setChat] = useState(false)
  const [draft, setDraft] = useState<{ text: string }>()
  const [notice, setNotice] = useState<Notice>()
  const [finding, setFinding] = useState(false)
  const [theme, setTheme] = useState(currentTheme)
  const [visits, setVisits] = useState(loadVisits)
  const [sampleVisit, setSampleVisit] = useState(EMPTY_VISIT)
  const [skipped, setSkipped] = useState<string[]>([])
  const [show, setShow] = useState<Show>('all')
  const [hiddenTests, setHiddenTests] = useState<string[]>([])
  const [full, setFull] = useState(true)
  const [startTour, setStartTour] = useState<object>()
  const latest = useRef(own)
  latest.current = own
  const installing = useInstall()
  const [accountOpen, setAccountOpen] = useState(false)
  const stored = useMemo(() => ({ own, people, visits }), [own, people, visits])
  const tell = (text: string, bad?: boolean) => setNotice({ text, bad })
  const account = useAccount(stored, (next) => {
    latest.current = next.reports
    setOwn(next.reports); setPeople(next.people); setVisits(next.visits)
    void tidyPdfs(ids(next.reports)).catch(() => {})
  }, tell, () => setAccountOpen(true))

  const person = people.list.find((p) => p.id === people.active)!
  const mine = useMemo(() => own.filter((r) => belongsTo(r, person.id)), [own, person.id])
  const isSample = demo && !mine.length
  const reports = isSample ? SAMPLE_REPORTS : mine
  const current: Report | undefined = reports.find((r) => r.id === currentId) ?? reports[reports.length - 1]
  const earlier = current ? reports.slice(0, reports.indexOf(current)) : []
  const baseline = earlier.find((r) => r.id === baselineId) ?? earlier[0]
  const items = useMemo(() => (current ? assess(current, baseline) : []), [current, baseline])
  const editing = route.page === 'edit' ? mine.find((r) => r.id === route.id) : undefined
  const form = route.page === 'add' || !!editing
  // People who already have reports skip the introduction, unless they ask for it.
  const page = (route.page === 'edit' && !editing) || (route.page === 'home' && route.auto && (own.length > 0 || demo)) ? 'body' : route.page
  const body = page === 'body'
  const first = useRef(true)
  useOffline(page !== 'home', (update) => setNotice({ text: 'A new version of InRange is ready.', update }))

  useEffect(() => {
    document.title = page === 'home' ? TITLE : `${TITLES[page]} | ${NAME}`
    window.scrollTo(0, 0); setOpenId(undefined)
    // Tells screen readers a new page opened, without stealing focus on first load.
    if (!first.current) document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true })
    first.current = false
  }, [page])
  useEffect(() => {
    // Keeps two open tabs in step, so one never saves over the other's reports.
    const sync = (e: StorageEvent) => { if (e.key === KEY || e.key === null) setOwn(loadReports()); if (e.key === PEOPLE_KEY || e.key === null) setPeople(loadPeople()); if (e.key === VISIT_KEY || e.key === null) setVisits(loadVisits()) }
    const keys = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'k' || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || document.querySelector('dialog[open]')) return
      e.preventDefault(); setFinding(true)
    }
    const device = matchMedia('(prefers-color-scheme: dark)'), follow = () => setTheme(currentTheme())
    addEventListener('storage', sync); addEventListener('keydown', keys); device.addEventListener('change', follow)
    void tidyPdfs(ids(latest.current)).catch(() => {})
    return () => { removeEventListener('storage', sync); removeEventListener('keydown', keys); device.removeEventListener('change', follow) }
  }, [])
  useEffect(() => {
    // Browsers suggest the page title as the name of a saved PDF.
    let title = ''
    const before = () => { title = document.title; document.title = `Blood test summary ${today()}` }, after = () => { document.title = title }
    addEventListener('beforeprint', before); addEventListener('afterprint', after)
    return () => { removeEventListener('beforeprint', before); removeEventListener('afterprint', after) }
  }, [])
  useEffect(() => {
    if (!notice || notice.update) return
    const t = setTimeout(() => { setNotice(undefined); void tidyPdfs(ids(latest.current)).catch(() => {}) }, notice.undo ? 12000 : 7000)
    return () => clearTimeout(t)
  }, [notice])

  function setDemo(on: boolean) { try { sessionStorage.setItem('demo', on ? 'yes' : 'no') } catch { /* only lasts until reload */ } setDemoState(on); setCurrentId(undefined); setBaselineId(undefined) }
  function changePeople(next: People) { const before = readLocal(); setPeople(next); if (savePeople(next)) recordRemovals(before); else setNotice({ text: 'Your browser blocked saving this profile.', bad: true }) }
  function pickPerson(active: string) { setSkipped([]); setHiddenTests([]); changePeople({ ...people, active }); setCurrentId(undefined); setBaselineId(undefined); setOpenId(undefined) }
  function savePerson(p: Person) {
    const isNew = !people.list.some((x) => x.id === p.id)
    changePeople({ list: isNew ? [...people.list, p] : people.list.map((x) => (x.id === p.id ? p : x)), active: isNew ? p.id : people.active })
    if (isNew) { setCurrentId(undefined); setBaselineId(undefined) }
  }
  function removePerson(p: Person) {
    const list = people.list.filter((x) => x.id !== p.id)
    store(own.filter((r) => !belongsTo(r, p.id)), { text: `${p.name} and their reports were removed.` })
    changePeople({ list, active: people.active === p.id ? list[0].id : people.active })
    const before = readLocal(), { [p.id]: _, ...rest } = before.visits
    setVisits(rest); if (saveVisits(rest)) recordRemovals(before)
  }
  function store(next: Report[], done: Notice) {
    const list = byDate(next), before = readLocal()
    setOwn(list); latest.current = list
    const saved = saveReports(list)
    if (saved) recordRemovals(before)
    setNotice(saved ? done : { text: 'Your browser blocked saving, so this will be lost when you close the page. Download a backup.', bad: true })
  }
  async function save(report: Report, pdf?: File) {
    setUnsaved(false)
    const now = new Date().toISOString(), old = own.find((r) => r.id === report.id)
    let next = old ? revise(old, report, now) : { ...report, person: person.id, savedAt: now }, warning = ''
    if (pdf) await keepPdf(next.id, pdf).then(() => { next = { ...next, pdf: pdf.name } }, () => { warning = ' The PDF copy could not be kept.' })
    const list = byDate([...latest.current.filter((r) => r.id !== next.id), next]), his = list.filter((r) => belongsTo(r, person.id)), before = his[his.indexOf(next) - 1]
    if (old && next === old) setNotice({ text: 'Nothing was changed.' })
    else store(list, { text: (old ? 'Changes saved. The earlier version is kept under Reports.' : before ? `Report saved. Since ${longDate(before.date)}: ${movementText(movement(next, before))}.` : 'Report saved as your baseline.') + warning })
    setCurrentId(next.id); setBaselineId(undefined)
    go(old ? { page: 'reports' } : { page: 'body' })
  }
  function remove(report: Report) {
    store(own.filter((r) => r.id !== report.id), { text: `Report from ${longDate(report.date)} deleted.`, undo: () => store([...latest.current.filter((r) => r.id !== report.id), report], { text: 'Report brought back.' }) })
  }
  async function openPdf(report: Report) {
    const tab = window.open('', '_blank')
    const file = await getPdf(report.id).catch(() => undefined)
    if (!file) { tab?.close(); return setNotice({ text: 'The PDF copy is no longer on this device.', bad: true }) }
    const url = URL.createObjectURL(new Blob([file], { type: 'application/pdf' }))
    if (tab) tab.location.href = url
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }
  function backup() {
    const url = URL.createObjectURL(new Blob([makeBackup(own, new Date().toISOString(), people.list)], { type: 'application/json' }))
    Object.assign(document.createElement('a'), { href: url, download: `inrange-backup-${today()}.json` }).click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }
  async function bringIn(file: File) {
    const got = file.size < 10_000_000 ? mergeBackup(await file.text(), latest.current) : undefined
    if (!got) return setNotice({ text: 'That file is not an InRange backup.', bad: true })
    const left = got.skipped ? ` ${got.skipped} already here or not readable, so left out.` : ''
    if (!got.added) return setNotice({ text: `Nothing new to add.${left}` })
    const merged = mergePeople(people, got.people, got.reports)
    changePeople(merged.people)
    store(merged.reports, { text: `${got.added} ${got.added === 1 ? 'report' : 'reports'} added.${left}` })
  }

  const visit = isSample ? sampleVisit : visits[person.id] ?? EMPTY_VISIT
  function changeVisit(v: Visit) {
    if (isSample) return setSampleVisit(v)
    const next = { ...loadVisits(), [person.id]: v }
    setVisits(next)
    if (!saveVisits(next)) setNotice({ text: 'Your browser blocked saving these questions.', bad: true })
  }
  // The doctor report covers every report, whichever one is on screen.
  const kept = reports.filter((r) => !skipped.includes(r.id)), covered = kept.length ? kept : reports
  const asked = useMemo(() => (covered.length ? assess(covered[covered.length - 1], covered.length > 1 ? covered[0] : undefined) : []), [reports, skipped]) // eslint-disable-line react-hooks/exhaustive-deps
  const summary = useMemo(() => summarise(covered), [reports, skipped]) // eslint-disable-line react-hooks/exhaustive-deps
  const known = isSample ? 'Sample person' : person.name === 'Me' ? '' : person.name
  const sheet = <DoctorSheet summary={summary} show={show} hidden={hiddenTests} about={visit.about} name={visit.about.name.trim() || known} sex={isSample ? 'male' : person.sex} questions={questionsToAsk(asked, visit)} full={full} sample={isSample} />
  const flip = () => setTheme(switchTheme())
  const askAbout = (text: string) => { setDraft({ text }); setChat(true) }
  const row = (i: Assessed) => (
    <ResultRow key={i.parameter.id} item={i} reports={reports} baseline={baseline} inline open={openId === i.parameter.id}
      onToggle={() => setOpenId(openId === i.parameter.id ? undefined : i.parameter.id)} onAsk={() => askAbout(questionFor(i))} />
  )
  const who = person.name === 'Me' ? 'Your' : `${person.name}’s`
  const nav = (to: 'body' | 'results' | 'reports' | 'about', name: string, icon: IconName) => <a id={`tab-${to}`} href={link({ page: to })} aria-current={page === to ? 'page' : undefined}><Icon name={icon} size={24} />{name}</a>
  const pick = (id: string) => { setCurrentId(id); setBaselineId(undefined) }
  const entries: Entry[] = !finding ? [] : [
    ...(current ? [{ id: 'tour', group: 'Action', name: 'Walk me through my results', words: ['guided tour', 'play'], run: () => { go({ page: 'body' }); setStartTour({}) } }] : []),
    ...items.map((i) => ({ id: `test-${i.parameter.id}`, group: 'Test', name: i.parameter.name, words: [i.parameter.plain, ...i.parameter.aliases], hint: `${i.result.value} ${i.parameter.unit}, ${levelText(i).toLowerCase()}`, run: () => go({ page: 'results', test: i.parameter.id }) })),
    ...ORGAN_IDS.map((o) => ({ id: `area-${o}`, group: 'Body area', name: ORGANS[o].name, run: () => go({ page: 'body', organ: o }) })),
    ...[...reports].reverse().map((r) => ({ id: `report-${r.id}`, group: 'Report', name: longDate(r.date), hint: r.lab, run: () => { pick(r.id); go({ page: 'body' }) } })),
    ...(['results', 'reports', 'about', 'home'] as const).map((p) => ({ id: `page-${p}`, group: 'Page', name: TITLES[p], run: () => go({ page: p }) })),
    { id: 'add', group: 'Action', name: 'Add a report', words: ['upload pdf', 'new'], run: () => go({ page: 'add' }) },
    ...(current ? [{ id: 'doctor', group: 'Action', name: 'Make a doctor report', words: ['print', 'pdf summary', 'share'], run: () => go({ page: 'doctor' }) }] : []),
    ...(!form ? [{ id: 'ask', group: 'Action', name: 'Ask AI', words: ['chat question'], run: () => setChat(true) }] : []),
    ...(canSignIn ? [{ id: 'account', group: 'Action', name: account.user ? 'Your account' : 'Sign in', words: ['login google sync backup sign out'], run: () => setAccountOpen(true) }] : []),
    ...(installing === 'ready' || installing === 'ios' ? [{ id: 'install', group: 'Action', name: 'Install the app', words: ['home screen offline pwa download'], run: () => (installing === 'ready' ? void install() : go({ page: 'about' })) }] : []),
    { id: 'people', group: 'Action', name: 'Switch person', words: ['profile family'], run: () => setChoosing(true) },
    { id: 'theme', group: 'Action', name: `Use ${theme === 'dark' ? 'light' : 'dark'} theme`, words: ['appearance mode'], run: flip },
  ]
  const picks = current && (
    <p className="picks">Report from <select id="current" aria-label="Report" value={current.id} onChange={(e) => pick(e.target.value)}>
      {[...reports].reverse().map((r, i) => <option key={r.id} value={r.id}>{longDate(r.date)}{i === 0 ? ' (latest)' : ''}</option>)}</select>
    {baseline && <> compared with <select id="baseline" aria-label="Compare with" value={baseline.id} onChange={(e) => setBaselineId(e.target.value)}>
      {earlier.map((r, i) => <option key={r.id} value={r.id}>{longDate(r.date)}{i === 0 ? ' (first)' : i === earlier.length - 1 ? ' (previous)' : ''}</option>)}</select></>}</p>
  )
  const welcome = !current && (
    <div className="welcome">
      <h1 tabIndex={-1}>{person.name === 'Me' ? 'See your blood test on your body' : `No reports for ${person.name} yet`}</h1>
      <ol><li><b>Add a lab report</b><span>Upload the PDF, or type in the numbers.</span></li><li><b>See what stands out</b><span>Each result is shown on the body and explained in plain words.</span></li><li><b>Follow it over time</b><span>Add the next report to see what got better or worse.</span></li></ol>
      <div className="choose"><p>Body to show</p><SexPicker value={person.sex} onChange={(sex) => savePerson({ ...person, sex })} /></div>
      <a className="button primary wide" href={link({ page: 'add' })}>Add {person.name === 'Me' ? 'your first' : 'a'} report</a>
      <button className="wide" id="demo" onClick={() => setDemo(true)}>Look around with sample data</button>
      <p className="muted">{account.on ? 'Reports are saved to your account.' : 'Reports stay on this device.'} This is a prototype and not medical advice. <a href={link({ page: 'about' })}>About and privacy</a></p>
    </div>
  )

  const dialog = canSignIn && <AccountDialog account={account} open={accountOpen} count={own.length} onClose={() => setAccountOpen(false)} tell={tell} />
  const toast = (
    <div className="toast-area" role="status">{notice && <div className={`toast${notice.bad ? ' bad' : ''}`}><p>{notice.text}</p>
      {notice.update && <button id="update" onClick={notice.update}>Update</button>}
      {notice.undo && <button id="undo" onClick={notice.undo}>Undo</button>}<button aria-label="Dismiss" onClick={() => setNotice(undefined)}><Icon name="close" size={18} /></button></div>}</div>
  )

  if (page === 'home') return <><Landing theme={theme} onTheme={flip} hasReports={own.length > 0} onDemo={(to) => { setDemo(true); go({ page: to }) }} onSignIn={canSignIn && !account.user ? () => setAccountOpen(true) : undefined} />{dialog}{toast}<Palette open={finding} entries={entries} onClose={() => setFinding(false)} /></>
  return (
    <>
      <div className={`shell${chat && !form ? ' docked' : ''}`}>
        <nav className="rail night" aria-label="Main">
          <a className="brand" href={link({ page: 'home' })} aria-label="InRange, home"><Logo /></a>
          {nav('body', 'Body', 'body')}{nav('results', 'Results', 'results')}{nav('reports', 'Reports', 'reports')}
          <button id="ask" aria-expanded={chat && !form} disabled={form} onClick={() => setChat(!chat)}><Icon name="ask" size={24} />Ask AI</button>
          {nav('about', 'About', 'about')}
        </nav>
        <div className={`app${body ? ' fixed' : ''}`}>
          <header className={`top${body ? ' night' : ''}`}>
            <button className="plain person" id="person" onClick={() => setChoosing(true)}><span className="avatar">{isSample ? 'S' : initials(person.name)}</span><span>{isSample ? 'Sample person' : person.name}</span><Icon name="down" size={16} /></button>
            {isSample && <span className="demo-note">Sample data, not a real person. <button className="plain" id="demo-off" onClick={() => setDemo(false)}>Exit</button></span>}
            <div className="top-end"><button className="find" id="find" onClick={() => setFinding(true)}><Icon name="search" size={18} /><span>Search</span><kbd>{/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K'}</kbd></button>
            <button className="plain round" id="theme" onClick={flip} aria-label={`Use ${theme === 'dark' ? 'light' : 'dark'} theme`} title={`Use ${theme === 'dark' ? 'light' : 'dark'} theme`}><Icon name={theme === 'dark' ? 'sun' : 'moon'} /></button>
            {canSignIn && !form && <AccountButton account={account} onOpen={() => setAccountOpen(true)} />}
            {!form && <a className="button primary" id="add" href={link({ page: 'add' })}><Icon name="plus" size={18} /> <span className="add-text">Add<span className="extra"> report</span></span></a>}</div>
          </header>
          {page === 'add' ? <AddReport key={person.id} person={person} onPerson={savePerson} onSwitch={() => setChoosing(true)} reports={mine} onSave={save} onCancel={() => go({ page: 'body' })} />
            : editing ? <ReportForm key={editing.id} person={person} editing={editing} onSave={(r) => void save(r)} onCancel={() => go({ page: 'reports' })} />
            : page === 'about' ? <About accounts={canSignIn} theme={theme} onTheme={flip} saved={account.on} />
            : page === 'results' ? (current ? <Results key={current.id} items={items} title={headline(items)} picks={picks} reports={reports} baseline={baseline} onAsk={askAbout}
                test={route.page === 'results' ? route.test : undefined} onTest={(test) => swap({ page: 'results', test })} visit={visit} onVisit={changeVisit} />
              : <main className="page"><h1 tabIndex={-1}>{who} results</h1><div className="card empty"><p>Results appear here once you add a report.</p><a className="button primary" href={link({ page: 'add' })}>Add a report</a></div></main>)
            : page === 'doctor' ? (current ? <Doctor reports={reports} skipped={skipped} onSkipped={setSkipped} rows={summary.rows} show={show} onShow={setShow} hidden={hiddenTests} onHidden={setHiddenTests} full={full} onFull={setFull} name={known} items={asked} visit={visit} onVisit={changeVisit}>{sheet}</Doctor>
              : <main className="page"><h1 tabIndex={-1}>Report for your doctor</h1><div className="card empty"><p>Add a blood test first. Every report you add is combined into one summary.</p><a className="button primary" href={link({ page: 'add' })}>Add a report</a></div></main>)
            : page === 'reports' ? <Reports install={!isSample && mine.length > 0 && <InstallCard once saved={account.on} />} reports={reports} title={isSample ? 'Sample reports' : `${who} reports`} sample={isSample} currentId={current?.id ?? ''} onView={(id) => { pick(id); go({ page: 'body' }) }}
                onDelete={remove} onRestore={(r, i) => store(own.map((x) => (x.id === r.id ? restore(r, i, new Date().toISOString()) : x)), { text: 'Earlier version restored. The one it replaced is kept.' })}
                onPdf={(r) => void openPdf(r)} onBackup={backup} onImport={(f) => void bringIn(f)} />
            : <Explorer items={items} title={headline(items)} sex={isSample ? 'male' : person.sex ?? 'female'} compared={baseline && longDate(baseline.date)} organ={route.page === 'body' ? route.organ : undefined}
                onOrgan={(organ, step) => { setOpenId(undefined); (step ? swap : go)({ page: 'body', organ }) }} startTour={startTour} onTourStarted={() => setStartTour(undefined)} row={row} welcome={welcome || undefined}
                timeline={current && <Timeline reports={reports} current={current.id} onPick={pick} />} />}
          {!body && page !== 'about' && <footer><p>Prototype, not medical advice. <a href={link({ page: 'about' })}>About and privacy</a></p></footer>}
        </div>
      </div>
      {/* A new key clears the conversation when the person signs out or changes. */}
      <Chat key={account.user?.id ?? 'nobody'} open={chat && !form} onClose={() => setChat(false)} items={items} sample={isSample} draft={draft} signedIn={!!account.user} onSignIn={() => (canSignIn ? setAccountOpen(true) : tell('Sign-in is not set up yet.', true))} token={account.token} />
      <PeopleDialog open={choosing} people={people.list} active={person.id} count={(id) => own.filter((r) => belongsTo(r, id)).length} onClose={() => setChoosing(false)}
        onPick={(id) => { setDemo(false); pickPerson(id) }} onSave={savePerson} onRemove={removePerson} />
      {dialog}{toast}
      {current && <div className="print" aria-hidden="true">{sheet}</div>}
      <Palette open={finding} entries={entries} onClose={() => setFinding(false)} />
    </>
  )
}
