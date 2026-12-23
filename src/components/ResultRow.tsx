import { levelText, type Assessed, type Change } from '../lib/assess'
import { longDate, rangeText } from '../lib/format'
import type { Report, Result } from '../types'
import { STATUS_COLOR, STATUS_TEXT, StatusGlyph, StatusMark } from './StatusMark'
import { TrendChart } from './TrendChart'
import { Icon } from './Icon'

const TREND_TEXT = { better: 'Better', worse: 'Worse', moved: 'Changed, still in range', steady: 'About the same' }

export function ChangeText({ change }: { change: Change }) {
  const n = Math.round(change.percent)
  return <span className={`change ${change.trend}`}>{TREND_TEXT[change.trend]}{n !== 0 && `, ${n > 0 ? 'up' : 'down'} ${Math.abs(n)}%`}</span>
}

/** Where the value sits: the shaded part of the bar is the lab's range. */
function RangeBar({ value, range: { low, high }, color }: Result & { color: string }) {
  const [a, b] = low === undefined ? [0, 60] : high === undefined ? [40, 100] : [25, 75]
  const pos = low !== undefined && high !== undefined ? a + ((value - low) / (high - low)) * (b - a)
    : high !== undefined ? (value / high) * b : (value / low!) * a
  return (
    <span className="bar" aria-hidden="true">
      <i style={{ left: `${a}%`, width: `${b - a}%` }} />
      <b style={{ left: `${Math.min(98, Math.max(2, pos))}%`, background: color }} />
    </span>
  )
}

interface DetailProps { item: Assessed; reports: Report[]; baseline?: Report; /** No button is shown without it. */ onAsk?: () => void }

export function ResultDetail({ item: { parameter: p, result, status, side, change }, reports, baseline, onAsk }: DetailProps) {
  const cards = [['high', 'high', p.high], ['low', 'low', p.low]] as const
  // The side that applies comes first. The other one is there for reference.
  const order = side === 'low' ? [cards[1], cards[0]] : cards
  return (
    <div className="more">
      <p>{p.what}</p>
      {status !== 'normal' && <StatusMark status={status} />}
      {order.map(([id, word, text]) => <div key={id} className={side === id ? 'mine' : 'other'}><h4>{side === id ? `Why yours may be ${word}` : `If it were ${word}`}</h4><p>{text}</p></div>)}
      {change && baseline && <p>{longDate(baseline.date)}: {change.from}. Now: {result.value} {p.unit}. <ChangeText change={change} /></p>}
      <TrendChart parameter={p} reports={reports} />
      {onAsk && <button className="ask" onClick={onAsk}><Icon name="ask" size={18} />{side === 'in' ? 'Ask about this result' : 'Could a medicine cause this?'}</button>}
    </div>
  )
}

interface RowProps extends DetailProps { open: boolean; inline: boolean; onToggle: () => void }

export function ResultRow({ open, inline, onToggle, ...rest }: RowProps) {
  const { parameter: p, result, status, change } = rest.item
  return (
    <li className={open ? 'result open' : 'result'}>
      <button className="row" aria-expanded={inline ? open : undefined} aria-current={!inline && open ? 'true' : undefined} onClick={onToggle}>
        <span className="name"><b>{p.name}</b><small>{p.plain}</small></span>
        <span className="range"><RangeBar {...result} color={STATUS_COLOR[status]} /><small>Range {rangeText(result.range)}</small></span>
        <span className="value"><b>{result.value}</b> <small>{p.unit}</small></span>
        <span className="level"><span className="status"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><StatusGlyph status={status} /></svg>{levelText(rest.item)}</span>
          {status !== 'normal' && <span className="sr">, {STATUS_TEXT[status]}</span>}
          {change && (change.trend === 'better' || change.trend === 'worse') && <ChangeText change={change} />}</span>
        <Icon name={inline ? 'down' : 'right'} size={18} />
      </button>
      {open && inline && <ResultDetail {...rest} />}
    </li>
  )
}
