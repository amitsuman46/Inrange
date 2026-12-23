import type { Status } from '../types'

export const STATUS_TEXT: Record<Status, string> = {
  normal: 'Normal', borderline: 'Borderline', discuss: 'Discuss with a doctor', prompt: 'Seek care promptly',
}
export const STATUS_COLOR: Record<Status, string> = {
  normal: '#0aac23', borderline: '#fbb315', discuss: '#f18a59', prompt: '#dc3c3d',
}

/** Shape differs per status so meaning never depends on colour alone. Drawn in a 16x16 box. */
export function StatusGlyph({ status }: { status: Status }) {
  const fill = STATUS_COLOR[status]
  const ink = { stroke: status === 'prompt' || status === 'normal' ? '#fff' : '#10131a', strokeWidth: 1.8, strokeLinecap: 'round' as const, fill: 'none' }
  if (status === 'normal') return <g><circle cx="8" cy="8" r="7" fill={fill} /><path d="M5 8.2l2.1 2.1L11 6" {...ink} /></g>
  if (status === 'borderline') return <g><path d="M8 1.2L15.2 14.4H.8z" fill={fill} strokeLinejoin="round" /><path d="M8 6v4M8 12.2v.1" {...ink} /></g>
  if (status === 'discuss') return <g><path d="M8 .6L15.4 8 8 15.4.6 8z" fill={fill} /><path d="M8 4.5v4M8 11.2v.1" {...ink} /></g>
  return <g><path d="M5 1h6l4 4v6l-4 4H5l-4-4V5z" fill={fill} /><path d="M8 4v5M8 11.8v.1" {...ink} /></g>
}

export const StatusMark = ({ status, label = true }: { status: Status; label?: boolean }) => (
  <span className="status">
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><StatusGlyph status={status} /></svg>
    {label ? STATUS_TEXT[status] : <span className="sr">{STATUS_TEXT[status]}</span>}
  </span>
)
