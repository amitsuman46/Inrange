import type { Range } from '../types'

const local = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d) }
export const longDate = (iso: string) => local(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
export const time = (iso: string) => local(iso).getTime()
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
export const rangeText = ({ low, high }: Range) =>
  low !== undefined && high !== undefined ? `${low} to ${high}` : high !== undefined ? `up to ${high}` : `${low} or more`
/** A test name inside a sentence: "total cholesterol", but still "ALT", "HbA1c" and "Vitamin D". */
export const inSentence = (name: string) => (/^[A-Z][a-z]+( [a-z]+)*$/.test(name) ? name[0].toLowerCase() + name.slice(1) : name)
export const joined = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`)
export const sentenceStart = (s: string) => s.slice(0, 1).toUpperCase() + s.slice(1)
