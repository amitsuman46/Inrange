import { useEffect, useRef, useState } from 'react'
import { longDate, rangeText, time } from '../lib/format'
import { statusOf } from '../lib/assess'
import type { Parameter, Report } from '../types'
import { STATUS_COLOR, STATUS_TEXT } from './StatusMark'

const H = 190, PAD = { l: 46, r: 22, t: 16, b: 30 }

interface Props { parameter: Parameter; reports: Report[] }

export function TrendChart({ parameter: p, reports }: Props) {
  const count = reports.filter((r) => r.results.some((x) => x.parameterId === p.id)).length
  return count < 2 ? <p className="muted">One result so far. Your trend appears after the next report.</p> : <Chart parameter={p} reports={reports} />
}

function Chart({ parameter: p, reports }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(480)
  const [hover, setHover] = useState<number>()
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(240, e.contentRect.width)))
    ro.observe(box.current!)
    return () => ro.disconnect()
  }, [])

  const points = reports.flatMap((r) => {
    const result = r.results.find((x) => x.parameterId === p.id)
    return result ? [{ id: r.id, date: r.date, ...result, status: statusOf(p, result) }] : []
  })

  const { low, high } = points[points.length - 1].range
  const all = [...points.map((d) => d.value), ...[low, high].filter((n) => n !== undefined)]
  const min = Math.min(...all), max = Math.max(...all), gap = (max - min || max) * 0.15
  const y0 = Math.max(0, min - gap), y1 = max + gap
  const t0 = time(points[0].date), t1 = time(points[points.length - 1].date)
  const x = (d: string, i: number) => PAD.l + (t1 === t0 ? i / (points.length - 1) : (time(d) - t0) / (t1 - t0)) * (width - PAD.l - PAD.r)
  const y = (v: number) => PAD.t + (1 - (v - y0) / (y1 - y0)) * (H - PAD.t - PAD.b)
  const at = points.map((d, i) => ({ ...d, x: x(d.date, i), y: y(d.value) }))
  const nearest = (px: number) => at.reduce((b, d, i) => (Math.abs(d.x - px) < Math.abs(at[b].x - px) ? i : b), 0)
  const tip = hover === undefined ? undefined : at[hover]
  const last = at.length - 1

  return (
    <figure className="trend" ref={box}>
      <svg width={width} height={H} aria-hidden="true" onPointerLeave={() => setHover(undefined)}
        onPointerMove={(e) => setHover(nearest(e.clientX - e.currentTarget.getBoundingClientRect().left))}>
        <rect className="zone" x={PAD.l} width={width - PAD.l - PAD.r} y={high === undefined ? PAD.t : y(high)}
          height={(low === undefined ? H - PAD.b : y(low)) - (high === undefined ? PAD.t : y(high))} />
        {[low, high].map((n, i) => n !== undefined && (
          <g key={i}><line className="limit" x1={PAD.l} x2={width - PAD.r} y1={y(n)} y2={y(n)} />
            <text x={PAD.l - 8} y={y(n) + 4} textAnchor="end">{n}</text></g>
        ))}
        {tip && <line className="limit" x1={tip.x} x2={tip.x} y1={PAD.t} y2={H - PAD.b} />}
        <path className="line" d={`M${at.map((d) => `${d.x} ${d.y}`).join('L')}`} />
        {at.map((d, i) => <circle key={d.id} cx={d.x} cy={d.y} r={i === hover ? 7 : 5.5} fill={STATUS_COLOR[d.status]} className="dot" />)}
        <text className="now" x={at[last].x} y={at[last].y < PAD.t + 20 ? at[last].y + 24 : at[last].y - 13} textAnchor="end">{at[last].value}</text>
        {[0, last].map((i) => <text key={i} x={at[i].x} y={H - 8} textAnchor={i ? 'end' : 'start'}>{longDate(at[i].date)}</text>)}
      </svg>
      {tip && <div className="tip" style={{ left: Math.min(Math.max(tip.x, 80), width - 80), top: tip.y }}>
        <b>{tip.value} {p.unit}</b><br />{longDate(tip.date)}<br />{STATUS_TEXT[tip.status]}</div>}
      <figcaption>Shaded area: the range on your latest report, {rangeText({ low, high })} {p.unit}.</figcaption>
      <table>
        <thead><tr><th>Date</th><th>{p.name}</th><th>Lab range</th></tr></thead>
        <tbody>{points.map((d) => <tr key={d.id}><td>{longDate(d.date)}</td><td>{d.value}</td><td>{rangeText(d.range)}</td></tr>)}</tbody>
      </table>
    </figure>
  )
}
