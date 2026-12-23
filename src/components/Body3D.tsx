import { useEffect, useRef, useState, type ButtonHTMLAttributes } from 'react'
import { BodyScene, type Layer, type Layers } from '../body/BodyScene'
import { ORGANS } from '../data/parameters'
import { levelText, type Assessed } from '../lib/assess'
import { rangeText } from '../lib/format'
import type { OrganId, Sex, Status } from '../types'
import { Count } from './Count'
import { Icon, type IconName } from './Icon'
import { STATUS_COLOR, StatusGlyph } from './StatusMark'

const LAYERS: [Layer | 'labels', string][] = [['skin', 'Body surface'], ['skeleton', 'Skeleton'], ['organs', 'Organs'], ['blood', 'Blood flow'], ['labels', 'Labels']]
/** Where labels sit in the stage (percent) and which point of the organ they touch (-1 to 1). */
const ORGAN_TAGS: Record<OrganId, { side: 'l' | 'r'; top: number; at: [number, number] }> = {
  thyroid: { side: 'r', top: 22, at: [0.5, 0] }, heart: { side: 'r', top: 36, at: [0.4, 0] }, pancreas: { side: 'r', top: 50, at: [0.6, 0.2] },
  liver: { side: 'l', top: 36, at: [-0.5, 0] }, kidneys: { side: 'l', top: 50, at: [-0.7, -0.3] }, blood: { side: 'l', top: 22, at: [-0.47, 0.145] },
  bones: { side: 'r', top: 64, at: [0.4, -0.62] },
}
const RESULT_TAGS: { side: 'l' | 'r'; top: number; at: [number, number] }[] = [
  { side: 'l', top: 20, at: [-0.6, 0.35] }, { side: 'r', top: 36, at: [0.6, 0.15] }, { side: 'l', top: 62, at: [-0.55, -0.4] },
]

/** Organs whose shape does not fill its box need their own points. */
const SHAPED: Partial<Record<OrganId, [number, number][]>> = {
  pancreas: [[-0.15, 0.15], [0.5, 0.6], [-0.7, -0.5]], blood: [[-0.47, 0.145], [0.47, 0.145], [-0.72, -0.2]], bones: [[0, 0.1], [0.45, -0.62], [-0.45, -0.62]],
}

interface Props { sex: Sex; statuses: Partial<Record<OrganId, Status>>; organ?: OrganId; results: Assessed[]; /** Organ under the mouse, here or in the list. */ hover?: OrganId; onHover: (o?: OrganId) => void; /** The guided tour is running. */ touring: boolean; /** No tools and no dragging, for use as an illustration. */ bare?: boolean; onSelect: (o: OrganId) => void; onFail: () => void }

export default function Body3D({ sex, statuses, organ, results, hover, onHover, touring, bare, onSelect, onFail }: Props) {
  const stage = useRef<HTMLDivElement>(null), lines = useRef<SVGSVGElement>(null), scene = useRef<BodyScene>(undefined)
  const [progress, setProgress] = useState(0)
  const [ready, setReady] = useState(false)
  const [menu, setMenu] = useState(false)
  const [isolate, setIsolate] = useState(false)
  const [labels, setLabels] = useState(true)
  const [layers, setLayers] = useState<Layers>({ skin: true, skeleton: true, organs: true, blood: true })
  const pick = useRef(onSelect), fail = useRef(onFail), point = useRef(onHover)
  pick.current = onSelect; fail.current = onFail; point.current = onHover

  useEffect(() => {
    let gone = false, body: BodyScene | undefined
    try { body = new BodyScene(stage.current!, sex) } catch { fail.current(); return }
    scene.current = body
    body.onPick = (o) => pick.current(o)
    body.onHover = (o) => point.current(o)
    body.load((p) => !gone && setProgress(p)).then(() => !gone && setReady(true), (e) => { if (!gone) { console.error(e); fail.current() } })
    return () => { gone = true; body.dispose(); scene.current = undefined }
  }, [sex])
  useEffect(() => { if (!organ) setIsolate(false) }, [organ])
  useEffect(() => { if (ready) scene.current?.setView({ organ, layers, isolate: isolate && !!organ, drift: touring }) }, [ready, organ, layers, isolate, touring])
  useEffect(() => { scene.current?.highlight(hover) }, [ready, hover])
  useEffect(() => {
    if (ready) scene.current?.setStatus(Object.fromEntries(Object.entries(statuses).filter(([, s]) => s !== 'normal').map(([o, s]) => [o, STATUS_COLOR[s]])))
  }, [ready, statuses])

  const tags = organ
    ? results.slice(0, 3).map((r, i) => ({ key: r.parameter.id, organ, ...RESULT_TAGS[i], at: SHAPED[organ]?.[i] ?? RESULT_TAGS[i].at, result: r }))
    : (Object.keys(ORGAN_TAGS) as OrganId[]).map((o) => ({ key: o, organ: o, ...ORGAN_TAGS[o], result: undefined }))
  const tagKey = tags.map((t) => t.key).join()

  // Leader lines follow the model every frame, so they are moved directly instead of through React.
  useEffect(() => {
    const body = scene.current, svg = lines.current
    if (!ready || !body || !svg || !labels) return
    let ends: { x: number; y: number }[] = []
    // Labels are centred on `top` with a transform, so offsetTop is already their middle.
    const measure = () => {
      ends = tags.map((t) => {
        const el = stage.current!.querySelector<HTMLElement>(`[data-tag="${t.key}"]`)
        return el ? { x: t.side === 'l' ? el.offsetLeft + el.offsetWidth : el.offsetLeft, y: el.offsetTop } : { x: 0, y: 0 }
      })
    }
    const ro = new ResizeObserver(measure); ro.observe(stage.current!); measure()
    body.onFrame = () => tags.forEach((t, i) => {
      const p = body.anchor(t.organ, ...t.at), g = svg.children[i]
      if (!p || !g) return
      const e = ends[i], bend = e.x + (t.side === 'l' ? 22 : -22)
      g.children[0].setAttribute('points', `${e.x},${e.y} ${bend},${e.y} ${p.x},${p.y}`)
      g.children[1].setAttribute('cx', String(p.x)); g.children[1].setAttribute('cy', String(p.y))
    })
    return () => { ro.disconnect(); body.onFrame = undefined }
  }, [ready, labels, tagKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const visible = (Object.keys(layers) as Layer[]).filter((l) => layers[l])
  const tool = (icon: IconName, name: string, onClick: () => void, rest: ButtonHTMLAttributes<HTMLButtonElement> = {}) => <button aria-label={name} title={name} onClick={onClick} {...rest}><Icon name={icon} /></button>
  return (
    <div className={`stage${bare ? ' bare' : ''}`} ref={stage}>
      {!ready && <div className="loading" role="status"><strong>Loading the 3D body</strong><progress value={progress || undefined} /></div>}
      {ready && labels && <>
        <svg className="leaders" ref={lines} aria-hidden="true">{tags.map((t) => <g key={t.key}><polyline /><circle r="3.5" /></g>)}</svg>
        {tags.map((t) => t.result
          ? <div key={t.key} data-tag={t.key} className={`tag3 ${t.side}`} style={{ top: `${t.top}%` }} aria-hidden="true">
              <small>{t.result.parameter.name}</small>
              <span><b><Count value={t.result.result.value} /></b> {t.result.parameter.unit}</span>
              <small>Range {rangeText(t.result.result.range)}</small>
              <span className="state"><svg width="13" height="13" viewBox="0 0 16 16"><StatusGlyph status={t.result.status} /></svg>{levelText(t.result)}</span>
            </div>
          : <button key={t.key} data-tag={t.key} className={`tag3 name ${t.side}${hover === t.organ ? ' hot' : ''}`} onPointerEnter={() => onHover(t.organ)} onPointerLeave={() => onHover(undefined)} style={{ top: `${t.top}%` }} tabIndex={-1} aria-hidden="true" onClick={() => onSelect(t.organ)}>
              {statuses[t.organ] && <svg width="15" height="15" viewBox="0 0 16 16"><StatusGlyph status={statuses[t.organ]!} /></svg>}{ORGANS[t.organ].name}
            </button>)}
      </>}
      {ready && !bare && <div className="tools" role="toolbar" aria-label="3D view">
        {tool('plus', 'Zoom in', () => scene.current?.zoom(0.8))}{tool('minus', 'Zoom out', () => scene.current?.zoom(1.25))}
        {tool('turn', 'Turn the body', () => scene.current?.turn(Math.PI / 4))}
        {organ ? tool('isolate', 'Show only this area', () => setIsolate(!isolate), { 'aria-pressed': isolate }) : tool('full', 'Show the full body', () => scene.current?.wholeBody())}
        {tool('reset', 'Reset the view', () => scene.current?.reset())}
        {tool('layers', 'Choose layers', () => setMenu(!menu), { id: 'layers', 'aria-expanded': menu })}
        {menu && <fieldset className="layers"><legend className="sr">Show layers</legend>
          {LAYERS.map(([id, name]) => {
            const on = id === 'labels' ? labels : layers[id]
            return <label key={id}><input type="checkbox" checked={on} disabled={id !== 'labels' && on && visible.length === 1}
              onChange={() => (id === 'labels' ? setLabels(!on) : setLayers({ ...layers, [id]: !on }))} />{name}</label>
          })}
        </fieldset>}
      </div>}
    </div>
  )
}
