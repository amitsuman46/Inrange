import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { Person, Sex } from '../types'
import { Icon } from './Icon'

export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => [...w][0]?.toUpperCase()).join('')

export const SexPicker = ({ value, onChange }: { value?: Sex; onChange: (s: Sex) => void }) => (
  <div className="seg" role="group" aria-label="Body and typical ranges">
    {(['female', 'male'] as const).map((s) => <button type="button" key={s} id={`sex-${s}`} aria-pressed={value === s} onClick={() => onChange(s)}>{s === 'female' ? 'Female' : 'Male'}</button>)}
  </div>
)

interface Props { open: boolean; people: Person[]; active: string; count: (id: string) => number; onClose: () => void; onPick: (id: string) => void; onSave: (p: Person) => void; onRemove: (p: Person) => void }

export function PeopleDialog({ open, people, active, count, onClose, onPick, onSave, onRemove }: Props) {
  const box = useRef<HTMLDialogElement>(null)
  const [edit, setEdit] = useState<Person>()
  useEffect(() => { if (open) { setEdit(undefined); box.current?.showModal() } else box.current?.close() }, [open])
  const submit = (e: FormEvent) => { e.preventDefault(); if (edit?.name.trim() && edit.sex) { onSave({ ...edit, name: edit.name.trim() }); setEdit(undefined) } }
  const known = edit && people.some((p) => p.id === edit.id)
  return (
    <dialog ref={box} className="dialog" aria-labelledby="people-title" onClose={onClose} onClick={(e) => { if (e.target === box.current) onClose() }}>
      <div className="dialog-in">
        <header><h2 id="people-title">{edit ? (known ? 'Edit person' : 'Add a person') : 'Whose reports?'}</h2><button className="plain" aria-label="Close" onClick={onClose}><Icon name="close" /></button></header>
        {edit ? <form onSubmit={submit}>
          <label>Name<input id="person-name" autoFocus required maxLength={40} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></label>
          <div><p>Body and typical ranges</p><SexPicker value={edit.sex} onChange={(sex) => setEdit({ ...edit, sex })} /><p className="muted">Sets the 3D body and the ranges filled in when a report does not print its own.</p></div>
          <div className="acts">
            <button className="primary" id="person-save" disabled={!edit.name.trim() || !edit.sex}>Save</button><button type="button" onClick={() => setEdit(undefined)}>Back</button>
            {known && people.length > 1 && <button type="button" className="danger" onClick={() => { if (confirm(`Remove ${edit.name} and ${count(edit.id) === 1 ? 'their 1 report' : `their ${count(edit.id)} reports`}? This cannot be undone.`)) { onRemove(edit); setEdit(undefined) } }}>Remove</button>}
          </div>
        </form> : <>
          <ul className="people">{people.map((p) => <li key={p.id}>
            <button className="pick" aria-current={p.id === active || undefined} onClick={() => { onPick(p.id); onClose() }}><span className="avatar">{initials(p.name)}</span><span><b>{p.name}</b><small>{count(p.id)} {count(p.id) === 1 ? 'report' : 'reports'}{p.id === active ? ', showing now' : ''}</small></span></button>
            <button className="plain" aria-label={`Edit ${p.name}`} onClick={() => setEdit(p)}><Icon name="edit" /></button>
          </li>)}</ul>
          <button id="person-add" onClick={() => setEdit({ id: crypto.randomUUID(), name: '' })}><Icon name="plus" /> Add a person</button>
        </>}
      </div>
    </dialog>
  )
}
