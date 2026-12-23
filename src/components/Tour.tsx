import { useEffect, useRef, useState } from 'react'
import { localVoice, readingTime, type Stop } from '../lib/tour'
import { Icon } from './Icon'

const speech = typeof speechSynthesis === 'undefined' ? undefined : speechSynthesis

/** Caption and controls of the guided tour. It moves on by itself until paused. */
export function Tour({ stops, step, onStep, onEnd }: { stops: Stop[]; step: number; onStep: (n: number) => void; onEnd: () => void }) {
  const [playing, setPlaying] = useState(true)
  const [sound, setSound] = useState(false)
  const [voice, setVoice] = useState(() => speech && localVoice(speech.getVoices()))
  const next = useRef<() => void>(undefined), play = useRef<HTMLButtonElement>(null)
  const stop = stops[step], last = step === stops.length - 1
  next.current = () => (last ? setPlaying(false) : onStep(step + 1))

  useEffect(() => { play.current?.focus({ preventScroll: true }) }, [])
  useEffect(() => {
    // Browsers load the list of voices a moment after the page.
    const load = () => setVoice(speech && localVoice(speech.getVoices()))
    speech?.addEventListener?.('voiceschanged', load)
    return () => speech?.removeEventListener?.('voiceschanged', load)
  }, [])
  useEffect(() => {
    if (!playing) return
    const spoken = sound && speech && voice
    let done = false
    const advance = () => { if (!done) { done = true; next.current?.() } }
    let pause: ReturnType<typeof setTimeout> | undefined
    if (spoken) {
      const words = new SpeechSynthesisUtterance(`${stop.title}. ${stop.text}`)
      words.voice = voice; words.lang = voice.lang; words.rate = 0.98
      words.onend = () => { pause = setTimeout(advance, 700) }
      speech.speak(words)
    }
    // With sound on this is only a safety net, for browsers that never report the end of speech.
    const timer = setTimeout(advance, readingTime(stop.text) * (spoken ? 2.5 : 1))
    return () => { done = true; clearTimeout(timer); clearTimeout(pause); speech?.cancel() }
  }, [playing, sound, voice, stop.title, stop.text])

  return (
    <section className="tour" aria-label="Guided tour" onKeyDown={(e) => { if (e.key === 'Escape') onEnd() }}>
      <ol className="tour-steps" aria-hidden="true">{stops.map((s, i) => <li key={i} className={i < step ? 'done' : i === step ? 'now' : ''}><button tabIndex={-1} title={s.title} onClick={() => onStep(i)} /></li>)}</ol>
      <div className="tour-text" aria-live="polite" key={step}><h2>{stop.title}</h2><p>{stop.text}</p></div>
      <div className="tour-controls">
        <button aria-label="Previous stop" title="Previous" disabled={!step} onClick={() => onStep(step - 1)}><Icon name="left" /></button>
        <button ref={play} className="primary" onClick={() => (last && !playing ? (onStep(0), setPlaying(true)) : setPlaying(!playing))}><Icon name={playing ? 'pause' : 'play'} size={18} />{playing ? 'Pause' : last ? 'Play again' : 'Play'}</button>
        <button aria-label="Next stop" title="Next" disabled={last} onClick={() => onStep(step + 1)}><Icon name="right" /></button>
        <span className="tour-count">{step + 1} of {stops.length}</span>
        {voice && <button aria-pressed={sound} onClick={() => setSound(!sound)}><Icon name={sound ? 'sound' : 'mute'} size={18} />Read aloud</button>}
        <button onClick={onEnd}>End tour</button>
      </div>
    </section>
  )
}
