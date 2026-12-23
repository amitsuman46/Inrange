import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { search, type Entry } from '../lib/palette'
import { Icon } from './Icon'

/** Search everything from the keyboard. */
export function Palette({ open, entries, onClose }: { open: boolean; entries: Entry[]; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (open) box.current?.showModal(); else box.current?.close() }, [open])
  return (
    <dialog ref={box} className="dialog palette" aria-label="Search" onClose={onClose} onClick={(e) => { if (e.target === box.current) box.current.close() }}>
      {open && <Finder entries={entries} close={() => box.current?.close()} />}
    </dialog>
  )
}

/** Exists only while the dialog is open, so every search starts empty. */
function Finder({ entries, close }: { entries: Entry[]; close: () => void }) {
  const list = useRef<HTMLUListElement>(null)
  const [query, setQuery] = useState('')
  const [at, setAt] = useState(0)
  const found = search(entries, query)
  useEffect(() => { list.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }) }, [at, query])
  // Close first: a closing dialog gives focus back, which must not undo focus moved by the action.
  const run = (e?: Entry) => { if (e) { close(); e.run() } }
  const keys = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (found.length) setAt((at + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length) }
    if (e.key === 'Enter') { e.preventDefault(); run(found[at]) }
  }
  return (
      <div className="palette-in">
        <div className="palette-top"><Icon name="search" size={22} />
          <input id="palette" autoFocus role="combobox" aria-expanded="true" aria-controls="palette-list" aria-activedescendant={found[at] && `pal-${found[at].id}`} aria-label="Search tests, areas and actions" autoComplete="off" spellCheck={false}
            placeholder="Search tests, areas and actions" value={query} onChange={(e) => { setQuery(e.target.value); setAt(0) }} onKeyDown={keys} />
          <button className="plain" aria-label="Close" onClick={close}><Icon name="close" /></button></div>
        <ul id="palette-list" role="listbox" aria-label="Matches" ref={list}>{found.map((e, i) => (
          <li key={e.id} id={`pal-${e.id}`} role="option" aria-selected={i === at} onPointerMove={() => { if (i !== at) setAt(i) }} onClick={() => run(e)}>
            <span>{e.name}</span>{e.hint && <small>{e.hint}</small>}<small className="palette-group">{e.group}</small></li>
        ))}</ul>
        {!found.length && <p className="muted palette-none" role="status">Nothing matches “{query.trim()}”.</p>}
      </div>
  )
}
