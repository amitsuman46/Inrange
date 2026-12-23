import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { PANELS } from '../data/parameters'
import { STATUS_RANK, levelText, type Assessed } from '../lib/assess'
import { rangeText } from '../lib/format'
import { lanes, position } from '../lib/rangeMap'
import { StatusGlyph } from './StatusMark'

const SIZE = 18, LANE = 20

/** The marks are too small and close for a fingertip, so a tap near one counts. Keyboard and screen readers use the marks themselves. */
function nearest(e: MouseEvent<HTMLElement>) {
  if ((e.target as Element).closest('.rm-dot')) return
  let best: HTMLElement | undefined, far = 32
  for (const dot of e.currentTarget.querySelectorAll<HTMLElement>('.rm-dot')) {
    const r = dot.getBoundingClientRect(), d = Math.hypot(r.x + r.width / 2 - e.clientX, r.y + r.height / 2 - e.clientY)
    if (d < far) { far = d; best = dot }
  }
  best?.click()
}

/** Every test in the report on one strip, so the outliers show at a glance. */
export function RangeMap({ items, openId, onOpen }: { items: Assessed[]; openId?: string; onOpen: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(600)
  const [tip, setTip] = useState<string>()
  useEffect(() => { const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width)); ro.observe(box.current!); return () => ro.disconnect() }, [])
  const rows = PANELS.map((p) => ({ ...p, list: items.filter((i) => i.parameter.panel === p.id) })).filter((p) => p.list.length)
  return (
    <div className="card rangemap">
      <div className="rm-row rm-head" aria-hidden="true"><span /><div ref={box} className="rm-zones"><span>Below range</span><span>In range</span><span>Above range</span></div></div>
      {rows.map((row) => {
        const at = row.list.map((i) => position(i.result)), lane = lanes(at, ((SIZE + 3) / width) * 100), count = Math.max(...lane) + 1
        return (
          <div className="rm-row" key={row.id} role="group" aria-label={row.name}>
            <span className="rm-name">{row.name}</span>
            <div className="rm-strip" style={{ height: count * LANE + 14 }} onClick={(e) => nearest(e)}>
              <i />
              {row.list.map((i, n) => {
                const id = i.parameter.id, y = (lane[n] - (count - 1) / 2) * LANE
                return (
                  <button key={id} className="rm-dot" aria-pressed={openId === id} style={{ left: `clamp(11px, ${at[n]}%, calc(100% - 11px))`, top: `calc(50% + ${y}px)`, zIndex: 1 + STATUS_RANK[i.status] }}
                    aria-label={`${i.parameter.name}, ${i.result.value} ${i.parameter.unit}, ${levelText(i)}`} onClick={() => onOpen(id)}
                    onPointerEnter={() => setTip(id)} onPointerLeave={() => setTip(undefined)} onFocus={() => setTip(id)} onBlur={() => setTip(undefined)}>
                    <svg width={SIZE} height={SIZE} viewBox="0 0 16 16" aria-hidden="true"><StatusGlyph status={i.status} /></svg>
                    {tip === id && <span className={`tip${at[n] < 20 ? ' start' : at[n] > 80 ? ' end' : ''}`} aria-hidden="true"><b>{i.parameter.name}: {i.result.value} {i.parameter.unit}</b><br />{levelText(i)}, range {rangeText(i.result.range)}</span>}
                  </button>
                )
              })}
            </div>
          </div>
        )
      })}
      <p className="muted">Each mark is one test, placed against its own range from your report. The right edge means double the upper limit or more, the left edge half the lower limit or less. Distance alone does not show how serious a result is; the shape and colour do.</p>
    </div>
  )
}
