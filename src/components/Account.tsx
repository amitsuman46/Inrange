import { useEffect, useRef, useState } from 'react'
import type { Account, Saving } from '../lib/account'
import { Icon } from './Icon'
import { initials } from './People'

const STATE: Record<Saving, string> = {
  saved: 'Everything is saved to your account.',
  saving: 'Saving…',
  offline: 'You are offline. Changes are kept here and saved when you are back.',
  'not-set-up': 'Online saving is not set up yet. Your reports are safe on this device.',
  full: 'This browser has no room for the reports in your account.',
  failed: 'Could not save to your account. Your reports are safe on this device. It will try again.',
}
const Google = () => <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.700 1.200 9.200 3.600l6.900-6.900C35.900 2.400 30.500 0 24 0 14.600 0 6.500 5.400 2.600 13.200l8 6.200C12.400 13.700 17.700 9.500 24 9.500z" /><path fill="#4285F4" d="M47 24.600c0-1.600-.1-3.100-.4-4.600H24v9h12.900c-.6 3-2.300 5.500-4.800 7.200l7.700 6C44.400 38 47 31.800 47 24.600z" /><path fill="#FBBC05" d="M10.500 28.600a14.500 14.500 0 0 1 0-9.200l-8-6.200a24 24 0 0 0 0 21.600z" /><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.500-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-8 6.200C6.500 42.600 14.600 48 24 48z" /></svg>

export const AccountButton = ({ account: { user, on, saving }, onOpen }: { account: Account; onOpen: () => void }) => user
  ? <button className="plain round account" id="account" onClick={onOpen} aria-label={`Account, ${user.email}`} title={user.email}><span className="avatar">{initials(user.name)}</span>{(!on || (saving !== 'saved' && saving !== 'saving')) && <i />}</button>
  : <button className="sign-in" id="account" onClick={onOpen}>Sign in</button>

export function AccountDialog({ account: a, open, count, onClose, tell }: { account: Account; open: boolean; count: number; onClose: () => void; tell: (text: string, bad?: boolean) => void }) {
  const box = useRef<HTMLDialogElement>(null)
  const [step, setStep] = useState<'main' | 'out' | 'delete'>('main'), [busy, setBusy] = useState(false)
  useEffect(() => { if (open) { setStep('main'); setBusy(false); if (!box.current?.open) box.current?.showModal() } else box.current?.close() }, [open])
  const here = count === 1 ? '1 report' : `${count} reports`
  async function run(work: () => Promise<boolean>, good: string, bad: string) {
    setBusy(true)
    const ok = await work()
    setBusy(false)
    if (good || !ok) tell(ok ? good : bad, !ok)
    if (ok && good) onClose()
  }
  const out = (clear: boolean) => run(() => a.signOut(clear), clear ? 'Signed out. Your reports were removed from this device and are still in your account.' : 'Signed out.', 'Not everything is saved to your account yet, so nothing was removed. Check your connection and try again.')
  const title = step === 'out' ? 'Sign out' : step === 'delete' ? 'Delete your account?' : !a.user ? 'Sign in to InRange' : a.on || a.taken ? 'Your account' : 'Save your reports to your account?'
  return (
    <dialog ref={box} className="dialog" aria-labelledby="account-title" onClose={onClose} onClick={(e) => { if (e.target === box.current) onClose() }}>
      <div className="dialog-in account-in">
        <header><h2 id="account-title">{title}</h2><button className="plain" aria-label="Close" onClick={onClose}><Icon name="close" /></button></header>
        {!a.user ? <>
          <p>Keep your reports safe if you lose this device, and see them on your other devices.</p>
          <button className="google" id="google" disabled={busy} onClick={() => void run(a.signIn, '', 'Could not reach Google sign-in. Check your connection and try again.')}><Google /> Continue with Google</button>
          <p className="muted">You do not need an account to use InRange. Signing in does not upload anything. We ask you first.</p>
        </> : step === 'out' ? <>
          <p>Should your reports stay on this device? On a shared computer, remove them.</p>
          <p className="muted">Original PDF copies are only kept on this device, so removing deletes them for good. The numbers stay in your account.</p>
          <div className="acts"><button className="primary" id="out-clear" disabled={busy} onClick={() => void out(true)}>Remove and sign out</button><button id="out-keep" disabled={busy} onClick={() => void out(false)}>Keep and sign out</button></div>
        </> : step === 'delete' ? <>
          <p>This deletes your account and everything saved in it. It cannot be undone.</p>
          <p className="muted">Reports on this device stay here. Remove them on the Reports page if you want them gone too.</p>
          <div className="acts"><button className="danger-fill" id="delete-yes" disabled={busy} onClick={() => void run(a.remove, 'Your account and everything saved in it were deleted.', 'Your account could not be deleted. Please try again.')}>Delete my account</button><button disabled={busy} onClick={() => setStep('main')}>Back</button></div>
        </> : <>
          <p className="account-who"><span className="avatar">{initials(a.user.name)}</span><span><b>{a.user.name}</b><small>{a.user.email}</small></span></p>
          {a.taken ? <p>The reports on this device belong to a different account, so they are not mixed with yours. To use this account here, sign out, sign in with the other one, and choose “Remove and sign out”.</p>
            : a.on ? <p role="status" id="saving">{STATE[a.saving]}</p>
            : <>
              <p>{count ? `The ${here} on this device will be copied to your account, along with ` : 'Reports you add will be copied to your account, along with '}the names of the people and your notes for the doctor.</p>
              <p className="muted">They are stored online with Supabase. Only you can open them in the app, but the people who run InRange could reach the database. PDF copies stay on this device. You can delete it all at any time.</p>
              <div className="acts"><button className="primary" id="save-on" onClick={a.turnOn}>Save to my account</button><button onClick={onClose}>Not now</button></div>
            </>}
          <div className="acts quiet"><button className="plain" id="sign-out" disabled={busy} onClick={() => (a.on ? setStep('out') : void out(false))}>Sign out</button><button className="plain danger" id="delete-account" onClick={() => setStep('delete')}>Delete account</button></div>
        </>}
      </div>
    </dialog>
  )
}
