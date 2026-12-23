import type { ReactNode } from 'react'
import { ORGANS, ORGAN_IDS } from '../data/parameters'
import type { OrganId, Status } from '../types'
import { STATUS_COLOR, STATUS_TEXT, StatusGlyph } from './StatusMark'

// Right-hand half of the outline, from the crown down to the cut at mid-thigh. Mirrored for the left.
const HALF = `M300 22C330 22 345 44 343 74C342 98 332 118 320 128L321 152C326 166 352 170 378 180
C402 189 412 208 415 236C420 276 430 310 434 348C440 394 448 430 452 474L452 500L428 500C422 454 412 412 404 368
C398 334 392 300 386 272C384 320 374 350 374 384C376 420 392 446 394 500L394 600L304 600C304 560 303 530 300 512Z`

interface Shape { label: [number, number]; from: [number, number]; art: ReactNode }

/** Viewed from the front, so the liver (on the person's right) appears on the left. */
const SHAPES: Record<OrganId, Shape> = {
  thyroid: { label: [470, 110], from: [314, 154],
    art: <path d="M298 152C290 138 282 140 283 152C284 164 293 169 299 161H301C307 169 316 164 317 152C318 140 310 138 302 152Z" /> },
  heart: { label: [470, 190], from: [332, 248],
    art: <><path d="M296 214C282 220 280 244 292 262C302 278 318 288 330 290C344 276 346 246 336 228C328 214 310 208 296 214Z" />
      <path className="detail" d="M298 214C298 200 306 194 314 196C322 198 322 208 318 214M290 216L288 198M304 232C314 244 320 260 324 280" /></> },
  liver: { label: [130, 270], from: [250, 322],
    art: <><path d="M232 318C236 300 262 294 290 298C314 300 334 304 340 310C330 322 312 326 300 336C284 350 266 366 246 366C232 364 228 340 232 318Z" />
      <path className="detail" d="M300 300C298 314 296 324 290 342" /></> },
  pancreas: { label: [470, 330], from: [344, 366],
    art: <path d="M276 374C284 366 296 370 308 366C324 360 338 354 350 358C356 364 346 372 334 374C318 378 306 386 294 390C282 394 270 384 276 374Z" /> },
  kidneys: { label: [130, 385], from: [250, 404],
    art: <><path d="M252 382C238 382 234 404 240 420C244 432 258 434 262 424C264 416 256 412 257 404C258 396 264 392 262 386C260 383 256 382 252 382Z" />
      <path d="M348 378C362 378 366 400 360 416C356 428 342 430 338 420C336 412 344 408 343 400C342 392 336 388 338 382C340 379 344 378 348 378Z" /></> },
  blood: { label: [130, 500], from: [262, 520],
    art: <path className="vessel" d="M300 196V456C296 474 276 486 266 516L258 596M300 456C304 474 324 486 334 516L342 596M300 186C326 178 352 180 372 198C392 220 398 264 410 312C422 366 430 420 438 486M300 186C274 178 248 180 228 198C208 220 202 264 190 312C178 366 170 420 162 486M294 186C290 160 288 140 290 112M306 186C310 160 312 140 310 112" /> },
  bones: { label: [470, 440], from: [340, 478],
    art: <path d="M258 462C244 470 240 492 252 504C268 512 284 500 290 488C296 494 304 494 310 488C316 500 332 512 348 504C360 492 356 470 342 462C336 474 322 480 300 480C278 480 264 474 258 462Z" /> },
}
// Painted back to front.
const ORDER: OrganId[] = ['bones', 'blood', 'kidneys', 'pancreas', 'liver', 'heart', 'thyroid']

interface Props { statuses: Partial<Record<OrganId, Status>>; selected?: OrganId; onSelect: (o: OrganId) => void }

export function BodyMap({ statuses, selected, onSelect }: Props) {
  const color = (o: OrganId) => {
    const s = statuses[o]
    return !s ? '#54799b' : s === 'normal' ? '#b9d6ea' : STATUS_COLOR[s]
  }
  return (
    <div className="plate">
      {/* The buttons below do the same job for keyboard and screen-reader users. */}
      <svg viewBox="60 10 490 590" className="body" aria-hidden="true">
        <defs>
          <linearGradient id="skin" x1="0" x2="1"><stop offset="0" stopColor="#2f6a9c" /><stop offset="1" stopColor="#1b4f80" /></linearGradient>
          <clipPath id="outline"><path d={HALF} /><path d={HALF} transform="matrix(-1 0 0 1 600 0)" /></clipPath>
        </defs>
        <path d="M258 72C248 66 246 84 252 94C255 100 260 100 262 96ZM342 72C352 66 354 84 348 94C345 100 340 100 338 96Z" fill="#28618f" />
        <g clipPath="url(#outline)">
          <rect x="130" y="10" width="340" height="600" fill="url(#skin)" />
          <path d="M392 190C360 250 366 340 374 392C382 440 384 520 380 610H470V180Z" fill="#0b3a66" opacity=".28" />
          <g className="lines">
            <path d="M300 178C276 172 252 178 232 190M300 178C324 172 348 178 368 190" />
            <path d="M234 470C246 500 276 508 300 512C324 508 354 500 366 470" />
          </g>
          <g className="lungs">
            <path d="M286 200C262 198 240 232 236 290C252 298 274 292 288 290C294 262 292 226 286 200Z" />
            <path d="M314 200C338 198 360 232 364 296C352 304 340 300 334 294C348 270 342 232 314 214Z" />
          </g>
          <path className="lungs" d="M334 310C356 306 366 322 360 342C354 358 336 360 322 354C330 344 326 326 334 310Z" />
          <path className="gut" d="M248 474V442C248 430 352 430 352 442V474M264 452C284 446 316 446 336 452C344 460 320 466 300 464C276 462 258 470 270 478C290 486 320 478 334 486" />
        </g>
        {ORDER.map((o) => (
          <g key={o} className={`organ${o === selected ? ' on' : ''}`} style={{ color: color(o) }} onClick={() => onSelect(o)}>
            {SHAPES[o].art}
          </g>
        ))}
        {ORGAN_IDS.map((o) => {
          const { label: [x, y], from: [fx, fy] } = SHAPES[o]
          const s = statuses[o]
          const left = x < 300
          return (
            <g key={o} className={`tag${o === selected ? ' on' : ''}`} onClick={() => onSelect(o)}>
              <path d={`M${fx} ${fy}L${left ? x + 14 : x - 14} ${y + 6}`} />
              <circle cx={fx} cy={fy} r="3" />
              <rect x={left ? x - 70 : x - 14} y={y - 20} width="84" height="46" fill="transparent" />
              <text x={left ? x + 6 : x - 6} y={y + 2} textAnchor={left ? 'end' : 'start'}>{ORGANS[o].name}</text>
              {s && <g transform={`translate(${left ? x - 10 : x - 6} ${y + 9})`}><StatusGlyph status={s} /></g>}
            </g>
          )
        })}
      </svg>
      <div className="organs" role="group" aria-label="Choose an organ">
        {ORGAN_IDS.map((o) => (
          <button key={o} id={`organ-${o}`} aria-pressed={o === selected} onClick={() => onSelect(o)}>
            {statuses[o] && <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><StatusGlyph status={statuses[o]} /></svg>}
            {ORGANS[o].name}
            <span className="sr">, {statuses[o] ? STATUS_TEXT[statuses[o]] : 'not tested'}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
