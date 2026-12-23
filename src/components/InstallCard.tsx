import { useState } from 'react'
import { install, useInstall } from '../lib/pwa'
import { Icon } from './Icon'

const HIDDEN = 'human-anatomy.install-hidden.v1'
const wasHidden = () => { try { return localStorage.getItem(HIDDEN) === 'yes' } catch { return false } }

/** `once` is for places where it should go away for good after "Not now". */
export function InstallCard({ once, saved }: { once?: boolean; /** Reports are in an account, so they will show up in the installed app. */ saved: boolean }) {
  const state = useInstall(), [hidden, setHidden] = useState(() => !!once && wasHidden()), [steps, setSteps] = useState(false)
  if (hidden || state === 'installed' || (state === 'none' && once)) return null
  const hide = () => { try { localStorage.setItem(HIDDEN, 'yes') } catch { /* shown again next time */ } setHidden(true) }
  return (
    <section className="card install" id="install-card">
      <img src="/icon-192.png" alt="" width={52} height={52} />
      <div><h2>Keep InRange on your home screen</h2>
        <p>It opens like an app, and shows your results without a connection.</p>
        {state === 'none' && <p className="muted">Open the menu of your browser and choose “Install” or “Add to Home screen”.</p>}
        {steps && <><ol><li>Tap the Share button <Icon name="upload" size={18} /> in Safari.</li><li>Choose “Add to Home Screen”.</li><li>Tap “Add”.</li></ol>
          {!saved && <p className="muted">On iPhone and iPad, reports added in Safari do not move into the installed app. Save them to your account first, or download a backup from the Reports page and restore it there.</p>}</>}
        <div className="acts">{state === 'ready' && <button className="primary" id="install" onClick={() => void install()}>Install</button>}
          {state === 'ios' && !steps && <button className="primary" id="install-how" onClick={() => setSteps(true)}>Show me how</button>}
          {once && <button className="plain" onClick={hide}>Not now</button>}</div></div>
    </section>
  )
}
