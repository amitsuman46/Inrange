import { STATUS_RANK, type Assessed } from '../lib/assess'
import type { Status } from '../types'
import { STATUS_COLOR, STATUS_TEXT, StatusGlyph } from './StatusMark'

const ORDER: Status[] = ['prompt', 'discuss', 'borderline', 'normal']

/** One tick per test, most serious first. Decoration: the same facts are always in words beside it. */
export const Ticks = ({ items }: { items: Assessed[] }) => (
  <span className="ticks" aria-hidden="true">{[...items].sort((a, b) => STATUS_RANK[b.status] - STATUS_RANK[a.status]).map((i) => <i key={i.parameter.id} style={{ background: STATUS_COLOR[i.status] }} />)}</span>
)

/** Every result by level, with counts in words so colour is never the only cue. */
export function StatusBar({ items }: { items: Assessed[] }) {
  const counts = ORDER.map((s) => [s, items.filter((i) => i.status === s).length] as const).filter(([, n]) => n)
  return (
    <div className="mix">
      <Ticks items={items} />
      <ul>{counts.map(([s, n]) => <li key={s}><svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><StatusGlyph status={s} /></svg><b>{n}</b> {STATUS_TEXT[s].toLowerCase()}</li>)}</ul>
    </div>
  )
}
