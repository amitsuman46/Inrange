import { useEffect, useRef, useState } from 'react'
import { assess, worst } from '../lib/assess'
import { longDate } from '../lib/format'
import type { Report } from '../types'
import { Icon } from './Icon'
import { STATUS_TEXT, StatusGlyph } from './StatusMark'

const STEP_MS = 2400

/** Pick a report by date. The body and results change with it. Play runs through them from first to last. */
export function Timeline({ reports, current, onPick }: { reports: Report[]; current: string; onPick: (id: string) => void }) {
  const [playing, setPlaying] = useState(false)
  const row = useRef<HTMLDivElement>(null), pick = useRef(onPick)
  pick.current = onPick
  const at = reports.findIndex((r) => r.id === current)

  useEffect(() => {
    if (!playing) return
    if (at >= reports.length - 1) { setPlaying(false); return }
    const t = setTimeout(() => pick.current(reports[at + 1].id), STEP_MS)
    return () => clearTimeout(t)
  }, [playing, at, reports])
  useEffect(() => {
    const el = row.current?.querySelector<HTMLElement>('[aria-pressed=true]')
    if (el) row.current!.scrollTo({ left: el.offsetLeft - row.current!.clientWidth / 2 + el.offsetWidth / 2, behavior: 'smooth' })
  }, [current])

  function toggle() {
    if (playing) return setPlaying(false)
    onPick(reports[0].id); setPlaying(true)
  }
  return (
    <div className="timebar">
      {reports.length > 1 && <button className="play" id="timelapse" onClick={toggle} aria-label={playing ? 'Pause' : 'Play your reports over time'} title={playing ? 'Pause' : 'Play your reports over time'}><Icon name={playing ? 'pause' : 'play'} size={18} /></button>}
      <div className="dates" role="group" aria-label="Report date" ref={row}>
        {reports.map((r) => {
          const status = worst(assess(r)) ?? 'normal'
          return <button key={r.id} aria-pressed={r.id === current} onClick={() => { setPlaying(false); onPick(r.id) }}>
            <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><StatusGlyph status={status} /></svg>{longDate(r.date)}<span className="sr">, {STATUS_TEXT[status]}</span></button>
        })}
      </div>
    </div>
  )
}
