import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Landing } from '../components/Landing'
import { Logo } from '../components/Logo'
import { ORGANS, PANELS, PARAMETERS } from '../data/parameters'
import { rangeText } from '../lib/format'
import type { Parameter } from '../types'
import { DESCRIPTION, NAME, TITLE } from './site'

/**
 * Pages that search engines and people can read without running the app. Built from the same data as the app,
 * so they never say something different. See scripts/prerender.mjs.
 */
export interface Page { path: string; title: string; description: string; heading: string; trail: [string, string][]; body: ReactNode }

const slugs: Record<string, string> = { alt: 'sgpt-alt', ast: 'sgot-ast', wbc: 'white-blood-cells', ft4: 'free-t4', b12: 'vitamin-b12', urea: 'blood-urea', glucose: 'fasting-blood-sugar', cholesterol: 'total-cholesterol', ldl: 'ldl-cholesterol', hdl: 'hdl-cholesterol' }
export const testPath = (p: Parameter) => `/tests/${slugs[p.id] ?? p.id}/`
/** The name people search for first. Many reports print SGPT, not ALT. */
const known = (p: Parameter) => (p.id === 'alt' ? 'SGPT (ALT)' : p.id === 'ast' ? 'SGOT (AST)' : p.id === 'tsh' || p.id === 'mcv' || p.id === 'egfr' ? `${p.name} (${p.aliases[0].toLowerCase()})` : p.name)
const ranges = (p: Parameter): [string, string][] => (p.typicalFemale ? [['Men', rangeText(p.typicalRange)], ['Women', rangeText(p.typicalFemale)]] : [['Adults', rangeText(p.typicalRange)]])

const Start = ({ text }: { text: string }) => <aside className="guide-start"><div><h2>{text}</h2><p>Add your report and see each result on a 3D body, in plain words. It is read on your device, and no account is needed.</p></div><a className="button primary" href="/#/add">Add your blood test</a></aside>
const Notice = () => <p className="guide-note">General information for adults, not medical advice. It has not yet been reviewed by a doctor. Ranges differ between labs, and change with age and pregnancy, so use the one printed on your report. If you feel unwell, get medical help whatever the numbers say.</p>

function testPage(p: Parameter): Page {
  const name = known(p), panel = PANELS.find((x) => x.id === p.panel)!, related = PARAMETERS.filter((x) => x.panel === p.panel && x !== p)
  const others = p.aliases.filter((a) => !name.toLowerCase().includes(a.toLowerCase()))
  const range = ranges(p).map(([who, text]) => `${who === 'Adults' ? '' : `${who.toLowerCase()} `}${text} ${p.unit}`).join(', ')
  return {
    path: testPath(p), heading: `${name} blood test: normal range, high and low`, title: `${name} test: normal range, high and low meaning`,
    description: `What ${name} shows on a blood test report. Typical normal range: ${range}. What a high or low result can mean, in plain words.`,
    trail: [['/tests/', 'Blood tests'], [testPath(p), name]],
    body: <>
      <p className="guide-lead">{p.what}{others.length > 0 && ` Your report may also call it ${others.join(' or ')}.`}</p>
      <h2>Normal range for {name}</h2>
      <table><thead><tr><th scope="col">Who</th><th scope="col">Typical range</th></tr></thead><tbody>{ranges(p).map(([who, text]) => <tr key={who}><td>{who}</td><td><b>{text}</b> {p.unit}</td></tr>)}</tbody></table>
      <p>Labs use different machines and methods, so their ranges differ a little. The range beside your own result is the one to compare with.</p>
      <h2>What a high {name} can mean</h2><p>{p.high}</p>
      <h2>What a low {name} can mean</h2><p>{p.low}</p>
      <h2>Which part of the body it tells you about</h2>
      <ul>{p.organs.map((o) => <li key={o}><b>{ORGANS[o].name}.</b> {ORGANS[o].role}</li>)}</ul>
      <h2>Look at the change, not only the number</h2>
      <p>Results move a little from day to day even when nothing is wrong. For {name}, {NAME} treats a shift of less than about {p.rules.variation}% as ordinary variation. One result just outside the range is common, and a repeat test often settles it.</p>
      <h2>Tests read together with it</h2>
      <p>{name} is part of the group called {panel.name}.</p>
      <ul className="guide-links">{related.map((r) => <li key={r.id}><a href={testPath(r)}>{known(r)}</a></li>)}</ul>
      <Start text={`See your own ${p.name} result explained`} />
    </>,
  }
}

const index: Page = {
  path: '/tests/', heading: 'Blood tests explained, one by one', title: 'Blood test normal ranges and meanings, A to Z of your report',
  description: `Normal ranges and plain-word meanings for ${PARAMETERS.length} common blood tests: LFT, KFT, CBC, cholesterol, blood sugar, thyroid and vitamins.`, trail: [['/tests/', 'Blood tests']],
  body: <><p className="guide-lead">Find the name on your report. Each page says what the test shows, its typical range, and what a high or low result can mean.</p>
    {PANELS.map((panel) => <section key={panel.id}><h2>{panel.name}</h2><table><thead><tr><th scope="col">Test</th><th scope="col">What it is</th><th scope="col">Typical range</th></tr></thead>
      <tbody>{PARAMETERS.filter((p) => p.panel === panel.id).map((p) => <tr key={p.id}><td><a href={testPath(p)}>{known(p)}</a></td><td>{p.plain}</td><td>{ranges(p).map(([who, text]) => (who === 'Adults' ? text : `${who}: ${text}`)).join('. ')} {p.unit}</td></tr>)}</tbody></table></section>)}
    <Start text="Have a report in front of you?" /></>,
}
const reading: Page = {
  path: '/how-to-read-a-blood-test-report/', heading: 'How to read a blood test report', title: 'How to read a blood test report, step by step',
  description: 'Understand your blood test report in six steps: names, units, reference ranges, H and L flags, groups of tests, and changes over time.', trail: [['/how-to-read-a-blood-test-report/', 'How to read a report']],
  body: <><p className="guide-lead">Almost every lab report has the same four columns: the test, your result, its unit, and a reference range. Once you know what they do, most of the page makes sense.</p>
    <h2>1. Check that it is your report</h2><p>Look at the name, age, sex and the date the sample was taken. Age and sex matter because some ranges depend on them.</p>
    <h2>2. Find the test and its other names</h2><p>The same test can have several names. <a href="/tests/sgpt-alt/">SGPT and ALT</a> are one test, and so are <a href="/tests/white-blood-cells/">WBC and TLC</a>. The <a href="/tests/">list of tests</a> shows the names labs use.</p>
    <h2>3. Read the result with its unit</h2><p>A number means nothing without its unit. Labs in different countries report the same test in different units, so never compare two numbers until the units match.</p>
    <h2>4. Compare it with the reference range</h2><p>The range usually covers about 95 out of 100 healthy people. That means a healthy person can have a result outside it, and the more tests you take, the more likely one is slightly off. H or L beside a result only means above or below that range.</p>
    <h2>5. Look at groups, not single numbers</h2><p>Tests are done in groups because they explain each other. Doctors read liver enzymes together, and read <a href="/tests/calcium/">calcium</a> alongside <a href="/tests/albumin/">albumin</a>. Several results off in one group say more than one result alone.</p>
    <h2>6. Compare with your earlier reports</h2><p>A result that is normal but climbing can matter more than one that has been slightly high for years. Keep old reports, and put the numbers side by side.</p>
    <h2>When to contact a doctor</h2><p>If the lab or your report marks a result as critical, contact a doctor the same day. For a result clearly outside its range, book an appointment. If it is only just outside, mention it at your next visit. And if you feel unwell, get help whatever the report says.</p>
    <h2>What can change a result</h2><ul><li>Eating before a test that needs fasting, such as <a href="/tests/fasting-blood-sugar/">fasting blood sugar</a> or <a href="/tests/triglycerides/">triglycerides</a></li><li>Hard exercise in the days before</li><li>Not drinking enough water</li><li>Medicines and supplements, so tell your doctor about all of them</li></ul>
    <Start text="Let InRange line it all up for you" /></>,
}
const ai: Page = {
  path: '/ai-blood-test-report-analyser/', heading: 'AI blood test report analyser: what it can and cannot do', title: 'AI blood test report analyser: how it works and its limits',
  description: 'What an AI blood test report analyser does well, where it goes wrong, and how InRange uses fixed rules for flags and AI only for your questions.', trail: [['/ai-blood-test-report-analyser/', 'AI report analyser']],
  body: <><p className="guide-lead">An AI report analyser turns a lab report into plain words. That is useful, but it helps to know which part should be left to AI and which should not.</p>
    <h2>What AI does well</h2><ul><li>Explaining a medical word in everyday language</li><li>Answering a follow-up question, such as whether a medicine is known to affect a test</li><li>Helping you prepare questions for a doctor</li></ul>
    <h2>Where it goes wrong</h2><ul><li>It can misread a number, a unit or a decimal point</li><li>It can sound certain when it is wrong</li><li>It can answer the same question differently each time</li><li>It does not know your history, your symptoms or your examination</li></ul>
    <h2>How {NAME} does it</h2>
    <table><thead><tr><th scope="col">Step</th><th scope="col">Done by</th></tr></thead><tbody><tr><td>Reading the PDF</td><td>Code on your device. You confirm every number before it is saved.</td></tr><tr><td>High, low or normal</td><td>Fixed rules and the range on your report. Never AI.</td></tr><tr><td>What got better or worse</td><td>Fixed rules that ignore small, ordinary shifts</td></tr><tr><td>Your own questions</td><td>AI, only if you choose to ask</td></tr></tbody></table>
    <p>So the same result always gets the same answer. The AI part is optional, and it can be wrong, so check anything important with a doctor or pharmacist.</p>
    <h2>What to check before you upload a report anywhere</h2><ul><li>Is the file sent to a server, or read on your device?</li><li>Is it kept, and can you delete it?</li><li>Does it show you the numbers it read, so you can correct them?</li><li>Does it say what it cannot do?</li></ul>
    <p>{NAME} reads PDFs on your device and stores reports in your browser. If you use Ask AI, your question and, if you allow it, your test values go to OpenAI.</p>
    <Start text="Try it with your own report" /></>,
}
export const PAGES: Page[] = [index, reading, ai, ...PARAMETERS.map(testPage)]

const nothing = () => {}
/** The landing page as text, for the first moment before the app starts and for readers that never start it. */
export const landing = () => renderToStaticMarkup(<Landing theme="light" onTheme={nothing} onDemo={nothing} hasReports={false} />)

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
const data = (x: object) => `<script type="application/ld+json">${JSON.stringify(x).replace(/</g, '\\u003c')}</script>`

/** Tags that need the full address of the site. Without one they are left out, as a wrong address is worse than none. */
export function headTags({ path, title, description }: Pick<Page, 'path' | 'title' | 'description'>, site?: string): string {
  return [
    `<meta property="og:type" content="website" />`, `<meta property="og:site_name" content="${NAME}" />`, `<meta property="og:title" content="${escape(title)}" />`, `<meta property="og:description" content="${escape(description)}" />`,
    ...(site ? [`<link rel="canonical" href="${site}${path}" />`, `<meta property="og:url" content="${site}${path}" />`, `<meta property="og:image" content="${site}/og.png" />`, `<meta property="og:image:width" content="1200" />`, `<meta property="og:image:height" content="630" />`, `<meta property="og:image:alt" content="A 3D human body with organs labelled by blood test result" />`, `<meta name="twitter:card" content="summary_large_image" />`] : []),
  ].join('\n    ')
}
export const homeTags = (site?: string) => [headTags({ path: '/', title: TITLE, description: DESCRIPTION }, site),
  ...(site ? [data({ '@context': 'https://schema.org', '@graph': [
    { '@type': 'WebSite', '@id': `${site}/#website`, name: NAME, url: `${site}/`, description: DESCRIPTION },
    { '@type': 'WebApplication', name: NAME, url: `${site}/`, description: DESCRIPTION, applicationCategory: 'HealthApplication', operatingSystem: 'Any', browserRequirements: 'Requires JavaScript', image: `${site}/og.png` },
  ] })] : [])].join('\n    ')

/** A whole page. `styles` holds the stylesheet tags of the app. */
export function render(page: Page, { site, styles }: { site?: string; styles: string }): string {
  const body = renderToStaticMarkup(
    <div className="app guide-app">
      <header className="guide-top"><a className="guide-home" href="/"><Logo size={32} />{NAME}</a><nav aria-label="Main"><a href="/tests/">Blood tests</a><a href="/how-to-read-a-blood-test-report/">How to read a report</a></nav><a className="button" href="/#/body">Open the app</a></header>
      <main className="guide">
        <nav aria-label="Breadcrumb" className="guide-trail"><a href="/">Home</a>{page.trail.map(([path, name], i) => <span key={path}> / {i < page.trail.length - 1 ? <a href={path}>{name}</a> : name}</span>)}</nav>
        <h1>{page.heading}</h1>{page.body}<Notice />
      </main>
      <footer><p><a href="/tests/">All blood tests</a> · <a href="/how-to-read-a-blood-test-report/">How to read a report</a> · <a href="/ai-blood-test-report-analyser/">AI report analyser</a> · <a href="/#/about">About and privacy</a></p></footer>
    </div>)
  const trail = site && data({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [['/', 'Home'], ...page.trail].map(([path, name], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${site}${path}` })) })
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escape(page.title)} | ${NAME}</title>
    <meta name="description" content="${escape(page.description)}" />
    <link rel="icon" href="/icon.svg" type="image/svg+xml" />
    <link rel="apple-touch-icon" href="/icon-180.png" />
    ${headTags(page, site)}
    ${trail || ''}
    ${styles}
  </head>
  <body>${body}</body>
</html>
`
}
export const sitemap = (site: string) => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${['/', ...PAGES.map((p) => p.path)].map((path) => `  <url><loc>${site}${path}</loc></url>`).join('\n')}
</urlset>
`
