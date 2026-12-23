import type { Status } from '../types'
import { Icon } from './Icon'
import { InstallCard } from './InstallCard'
import { StatusMark } from './StatusMark'

const LEVELS: [Status, string, string][] = [
  ['normal', 'Normal', 'Inside the range on your report, or outside it in a direction that is usually harmless.'],
  ['borderline', 'Slightly high or low', 'Just outside the range. Common, and often settles by itself.'],
  ['discuss', 'High or low', 'Clearly outside the range. Book a doctor to talk about it.'],
  ['prompt', 'Very high or low', 'Far outside the usual limits. Contact a doctor today.'],
]
const A = ({ href, children }: { href: string; children: string }) => <a href={href} target="_blank" rel="noreferrer">{children}</a>

export const About = ({ accounts, theme, onTheme, saved }: { accounts: boolean; saved: boolean; theme: 'light' | 'dark'; onTheme: () => void }) => (
  <main className="page about">
    <h1 tabIndex={-1}>About and privacy</h1>
    <button className="about-theme" onClick={onTheme}><Icon name={theme === 'dark' ? 'sun' : 'moon'} /> Use {theme === 'dark' ? 'light' : 'dark'} theme</button>
    <InstallCard saved={saved} />
    <section className="card"><h2>This is a prototype, not medical advice</h2><p><a href="#/home">What this app is for</a></p><p>It does not diagnose. Its limits and explanations have not been reviewed by a doctor yet. If you feel unwell, contact a doctor whatever the results say.</p></section>
    <section className="card"><h2>What the levels mean</h2><ul className="levels">{LEVELS.map(([s, name, text]) => <li key={s}><StatusMark status={s} label={false} /><b>{name}</b><span>{text}</span></li>)}</ul>
      <p>Fixed rules decide these levels, not AI. The same result always gets the same answer.</p></section>
    <section className="card"><h2>Where your data goes</h2>
      <ul><li>Reports, profiles, PDF copies and what you type for the doctor report are kept in this browser on this device. They are not encrypted, so avoid shared computers.</li>
        <li>Clearing browser data erases them. Download a backup from the Reports page now and then. Backups leave out PDF copies and what you type for the doctor report.</li>
        {accounts && <><li>You do not need an account. If you sign in, Google tells us your name and email address, and nothing is uploaded until you choose “Save to my account”.</li>
          <li>After that, your reports, profiles and doctor notes are also stored online with Supabase, linked to your account. Other users cannot see them, but the people who run InRange could reach the database. PDF copies are never uploaded.</li>
          <li>You can delete your account and everything saved in it from the account button at the top.</li></>}
        <li>The guided tour can read results aloud. It only uses voices built into this device.</li>
        <li>Ask AI only works when you are signed in. It sends your question, this chat and, if you allow it, your test values to OpenAI. We keep a count of how many questions you ask each day, not the questions.{!accounts && ' Nothing else leaves your device.'}</li></ul></section>
    <section className="card"><h2>Credits</h2>
      <p>3D bodies adapted from the <A href="https://humanatlas.io/3d-reference-library">Human Reference Atlas</A> 3D Reference Organ Sets for United, Male and Female, v1.10 (<A href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</A>). Parts were merged, simplified, smoothed and compressed. The thyroid, ribs, arm bones and limb vessels are simplified drawings, not from the atlas.</p></section>
  </main>
)
