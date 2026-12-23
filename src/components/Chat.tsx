import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Icon } from './Icon'
import { StatusMark } from './StatusMark'
import type { Assessed } from '../lib/assess'
import type { Status } from '../types'
import { ask, describeResults, soundsUrgent, starterQuestions, type ChatProblem, type Message } from '../lib/chat'

const PROBLEM: Record<ChatProblem, string> = {
  'no-key': 'The assistant is not set up yet. Add an OpenAI key to the .env file in the project folder.',
  'bad-key': 'OpenAI did not accept the key. Check OPENAI_API_KEY in the .env file.',
  'no-credit': 'The OpenAI account has no credit left. Add credit in its billing settings.',
  'bad-model': 'This OpenAI account cannot use the chosen model. Change OPENAI_MODEL in the .env file.',
  busy: 'Too many questions at once. Wait a minute and try again.',
  'cut-short': 'The answer stopped early, so it may be incomplete. Try again.',
  upstream: 'The assistant could not be reached. Check your connection and try again.',
  'sign-in': 'Your sign-in has ended. Sign in again to ask.',
  daily: 'You have used all your questions for today. You can ask more tomorrow.',
  'no-accounts': 'Ask AI needs sign-in, which is not set up yet. Add the Supabase settings to the .env file.',
  'not-set-up': 'Ask AI is not set up yet. Run supabase/setup.sql in the Supabase SQL Editor.',
  'bad-request': 'That question could not be sent. Try making it shorter.',
}
const LEVELS: Status[] = ['prompt', 'discuss', 'borderline']
const CONSENT = 'human-anatomy.chat-consent.v1'
const remembered = () => { try { return localStorage.getItem(CONSENT) === 'yes' } catch { return false } }

/** Shows **bold** and "- " lists. Everything else stays plain text, so a reply can never inject markup. */
function Rich({ text }: { text: string }) {
  const bold = (s: string) => s.split(/(\*\*[^*]+\*\*)/).map((p, i) => (/^\*\*.+\*\*$/.test(p) ? <b key={i}>{p.slice(2, -2)}</b> : p))
  const out: ReactNode[] = []; let list: string[] = []
  const flush = () => { if (list.length) out.push(<ul key={out.length}>{list.map((l, i) => <li key={i}>{bold(l)}</li>)}</ul>); list = [] }
  for (const line of text.split('\n')) {
    const item = line.match(/^\s*[-*•]\s+(.*)/)
    if (item) list.push(item[1]); else { flush(); if (line.trim()) out.push(<p key={out.length}>{bold(line)}</p>) }
  }
  flush()
  return <>{out}</>
}

interface Props { open: boolean; onClose: () => void; items: Assessed[]; sample: boolean; draft?: { text: string }; signedIn: boolean; onSignIn: () => void; token: () => Promise<string | undefined> }

export function Chat({ open, onClose, items, sample, draft, signedIn, onSignIn, token }: Props) {
  const [agreed, setAgreed] = useState(remembered)
  const [share, setShare] = useState(true)
  const [ready, setReady] = useState<boolean | 'offline'>()
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [live, setLive] = useState<string>()
  const [problem, setProblem] = useState('')
  const [urgent, setUrgent] = useState(false)
  const stop = useRef<AbortController>(undefined), box = useRef<HTMLTextAreaElement>(null), log = useRef<HTMLDivElement>(null)

  useEffect(() => { if (draft) setInput(draft.text) }, [draft])
  useEffect(() => {
    if (!open) return
    fetch('/api/chat').then((r) => r.json()).then((r) => setReady(!!r.ready), () => setReady('offline'))
    const el = box.current
    // On a phone the keyboard would cover the suggestions, so it only opens when there is something to finish typing.
    if (el && (draft || matchMedia('(hover: hover)').matches)) { el.focus(); el.setSelectionRange(el.value.length, el.value.length) }
  }, [open, agreed, draft, signedIn])
  useEffect(() => { log.current?.scrollTo(0, log.current.scrollHeight) }, [messages, live, problem])
  useEffect(() => () => stop.current?.abort(), [])

  async function send(question: string) {
    const text = question.trim()
    if (!text || live !== undefined) return
    const next: Message[] = [...messages, { role: 'user', content: text }]
    setMessages(next); setInput(''); setProblem(''); setLive(''); setUrgent(soundsUrgent(text))
    const control = new AbortController(); stop.current = control
    let reply = '', failed: ChatProblem | undefined
    try {
      const pass = await token()
      failed = pass ? await ask(next, share ? describeResults(items) : [], pass, control.signal, (t) => { reply += t; setLive(reply) }) : 'sign-in'
    }
    catch { if (!control.signal.aborted) failed = 'upstream' }
    if (stop.current !== control) return // the chat was cleared meanwhile
    if (reply) setMessages([...next, { role: 'assistant', content: reply }])
    else { setMessages(messages); setInput(text) } // keep the question so it can be sent again
    if (failed) setProblem(PROBLEM[failed])
    setLive(undefined)
  }
  function clear() { stop.current?.abort(); stop.current = undefined; setMessages([]); setLive(undefined); setProblem(''); setUrgent(false) }
  function agree() { try { localStorage.setItem(CONSENT, 'yes') } catch { /* asked again next time */ } setAgreed(true) }
  const submit = (e: FormEvent) => { e.preventDefault(); void send(input) }

  const off = LEVELS.flatMap((l) => items.filter((i) => i.status === l)).slice(0, 4)
  const seeing = sample ? 'Sample data, an invented person' : !items.length ? 'No report added yet' : share ? `Can see your ${items.length} results` : 'Cannot see your results'

  return (
    <aside className="chat" hidden={!open} aria-label="Ask about your results" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <header className="chat-top"><div><h2>Ask about your results</h2>{signedIn && agreed && <p className={!sample && share && items.length ? 'on' : ''}>{seeing}</p>}</div>
        {messages.length > 0 && <button className="plain" onClick={clear}>Clear</button>}<button className="plain round" id="chat-close" aria-label="Close" onClick={onClose}><Icon name="close" /></button></header>
      {!signedIn ? <div className="chat-log chat-gate">
        <h3>Have a question about a number?</h3>
        <p>Ask what a result means, or whether a medicine could be affecting it.</p>
        <figure><figcaption>Example</figcaption>
          <div className="msg user"><p>Can a medicine raise my ALT?</p></div>
          <div className="msg assistant"><p><b>Some can.</b> Certain painkillers, antibiotics and cholesterol medicines are known causes. Tell me what you take, and I can say if it is one of them.</p></div></figure>
        <button className="primary" id="chat-sign-in" onClick={onSignIn}>Sign in to ask</button>
        <p className="muted">Everything else works without an account. Signing in does not upload your reports.</p>
      </div> : !agreed ? <div className="chat-log chat-gate">
        <h3>Before you start</h3>
        <p>Answers come from OpenAI, an outside company. This is what it gets when you ask.</p>
        <div className="sends"><h4>Sent</h4>
          <ul><li><Icon name="check" size={18} />Your question and this chat, including any medicines you mention</li><li><Icon name="check" size={18} />The test values, lab ranges and flags on screen, if you allow it</li></ul>
          <h4>Not sent</h4>
          <ul className="no"><li><Icon name="close" size={18} />Your name, lab, test dates or PDF. Avoid typing names or ID numbers yourself.</li></ul></div>
        <p className="muted">OpenAI says it does not train on this data by default, and may keep it for up to 30 days to check for misuse.</p>
        <p><b>It can be wrong.</b> It does not replace a doctor or pharmacist.</p>
        <button className="primary" id="agree" onClick={agree}>I agree, continue</button>
      </div> : <>
        <div className="chat-log" ref={log} aria-live="polite" aria-busy={live !== undefined}>
          {ready === false && <p className="notice">Ask AI is not set up yet.</p>}
          {ready === 'offline' && <p className="notice">Ask AI needs a connection. Your results still work without one.</p>}
          {!messages.length && <div className="chat-start">
            <h3>What would you like to understand?</h3>
            {off.length > 0 && <ul className="about-mine" aria-label="Your results to ask about">{off.map((i) => <li key={i.parameter.id}><button onClick={() => void send(`What does my ${i.side === 'in' ? '' : `${i.side} `}${i.parameter.name} result mean, and what can cause it?`)}>
              <StatusMark status={i.status} label={false} /><span><b>{i.parameter.name}</b><small>{i.parameter.plain}</small></span><span className="value">{i.result.value} <small>{i.parameter.unit}</small></span></button></li>)}</ul>}
            <ul className="starters">{starterQuestions(items).map((q) => <li key={q}><button onClick={() => void send(q)}>{q}<Icon name="right" size={16} /></button></li>)}</ul></div>}
          {messages.map((m, i) => <div key={i} className={`msg ${m.role}`}><span className="sr">{m.role === 'user' ? 'You' : 'Assistant'}: </span><Rich text={m.content} /></div>)}
          {live !== undefined && <div className="msg assistant">{live ? <Rich text={live} /> : <p className="thinking"><svg width="30" height="22" viewBox="0 0 30 22" aria-hidden="true"><path d="M7 2H2v18h5M23 2h5v18h-5" fill="none" stroke="currentColor" strokeWidth="2.600" strokeLinecap="round" strokeLinejoin="round" /><circle cx="15" cy="11" r="3.400" fill="currentColor" /></svg>{share && items.length ? 'Looking at your results' : 'Thinking'}</p>}</div>}
          {urgent && <p className="urgent" role="alert"><b>This could be an emergency.</b> Call your local emergency number now (112 in India and Europe, 911 in the US), or go to the nearest hospital. Do not wait for an answer here.</p>}
          {problem && <p className="chat-problem" role="alert">{problem}</p>}
        </div>
        <form className="chat-ask" onSubmit={submit}>
          <div className="ask-box">
            <label className="sr" htmlFor="chat-input">Your question</label>
            <textarea id="chat-input" ref={box} rows={2} maxLength={2000} value={input} placeholder="I take amoxicillin. Could it raise my ALP?"
              onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(input) } }} />
            <div><label className="switch" hidden={!items.length}><input type="checkbox" role="switch" id="chat-share" checked={share} onChange={(e) => setShare(e.target.checked)} /><i />Share my results</label>
              {live !== undefined ? <button type="button" className="round" id="chat-stop" aria-label="Stop" onClick={() => stop.current?.abort()}><Icon name="stop" /></button> : <button className="primary round" id="chat-send" aria-label="Ask" disabled={!input.trim()}><Icon name="send" /></button>}</div>
          </div>
          <small>AI can be wrong. Do not stop or change a medicine without asking your doctor.</small>
        </form>
      </>}
    </aside>
  )
}
