import { PARAMETERS } from '../data/parameters'
import type { Parameter, Range, Sex } from '../types'
import { today } from './format'

/**
 * Finds known tests in the text lines of a lab report.
 * Strict on purpose: a missed test is typed in by hand, but a wrong match could mislead.
 * Everything found here must still be confirmed by the person before it is saved.
 */
export interface Reading { parameterId: string; value: number; range?: Range; source: string; notes: string[] }
export interface ParsedReport { date?: string; /** As printed on the report. Shown for checking, never saved. */ name?: string; sex?: Sex; readings: Reading[] }

interface Convert { by: number; plus?: number }
interface Reader {
  /** The label must contain every word of at least one of these sets. */
  must: string[][]
  /** Other words the label may contain. Any word outside these and NOISE rejects the line. */
  also?: string[]
  /** First match wins. A plain unit has no conversion. */
  units: [RegExp, Convert?][]
}

const words = (s: string) => s.split(' ')
const MG: [RegExp] = [/mgs?\s*(\/\s*dl|%)/]
const ENZYME: Reader['units'] = [[/\bi?u\s*\/\s*l\b/]]
const SALT: Reader['units'] = [[/\bm(mol|eq)s?\s*\/\s*l(it)?/]]
const FAT: Reader['units'] = [MG, [/mmol\s*\/\s*l/, { by: 38.67 }]]
const PER_UL = /(cells|\/)\s*(cu\.?\s*mm|cmm|ul|mm\^?3|microl)/
const KILO = /kilo\/|thou|\bk\/ul/

const READERS: Record<string, Reader> = {
  alt: { must: [['alt'], ['sgpt'], ['alanine']], also: words('alt sgpt alanine aminotransferase transaminase amino'), units: ENZYME },
  ast: { must: [['ast'], ['sgot'], ['aspartate']], also: words('ast sgot aspartate aminotransferase transaminase amino'), units: ENZYME },
  ggt: { must: [['ggt'], ['ggtp'], ['gamma'], ['gammaglutamyl']], also: words('ggt ggtp gamma gt glutamyl gammaglutamyl transferase transpeptidase'), units: ENZYME },
  alp: { must: [['alp'], ['alkaline', 'phosphatase']], also: words('alp alkaline phosphatase'), units: ENZYME },
  bilirubin: { must: [['bilirubin', 'total']], units: [MG, [/umol\s*\/\s*l/, { by: 0.05848 }]] },
  albumin: { must: [['albumin']], units: [[/(?<![a-z])g(m|ms)?\s*(\/\s*dl|%)/], [/(?<![a-z])g(m|ms)?\s*\/\s*l\b/, { by: 0.1 }]] },
  creatinine: { must: [['creatinine']], units: [MG, [/umol\s*\/\s*l/, { by: 1 / 88.4 }]] },
  egfr: { must: [['egfr'], ['gfr'], ['glomerular', 'filtration', 'rate']], also: words('egfr gfr estimated est glomerular filtration rate ckdepi mdrd'), units: [[/ml\s*\/\s*min/]] },
  urea: { must: [['urea']], units: [MG, [/mmol\s*\/\s*l/, { by: 6.006 }]] },
  'uric-acid': { must: [['uric', 'acid'], ['urate']], units: [MG, [/umol\s*\/\s*l/, { by: 0.01681 }]] },
  sodium: { must: [['sodium']], also: ['na'], units: SALT },
  potassium: { must: [['potassium']], also: ['k'], units: SALT },
  haemoglobin: { must: [['hb'], ['hgb'], ['haemoglobin'], ['hemoglobin']], also: words('hb hgb haemoglobin hemoglobin'), units: [[/(?<![a-z])g(m|ms)?\s*(\/\s*dl|%)/], [/(?<![a-z])g(m|ms)?\s*\/\s*l\b/, { by: 0.1 }]] },
  wbc: { must: [['wbc'], ['tlc'], ['total', 'leucocyte'], ['total', 'leukocyte'], ['white', 'blood']], also: words('wbc tlc total leucocyte leucocytes leukocyte leukocytes white cell cells count'), units: [[KILO], [PER_UL, { by: 0.001 }]] },
  platelets: { must: [['platelet'], ['platelets'], ['plt']], also: words('platelet platelets plt count total'), units: [[KILO], [/lakh|lac\b|lacs/, { by: 100 }], [PER_UL, { by: 0.001 }]] },
  mcv: { must: [['mcv'], ['mean', 'corpuscular', 'volume'], ['mean', 'cell', 'volume']], also: words('mcv mean corpuscular cell volume'), units: [[/\bfl\b|femto|cu\.?\s*micron/]] },
  cholesterol: { must: [['cholesterol']], also: ['total'], units: FAT },
  ldl: { must: [['ldl']], also: words('cholesterol c low density lipoprotein direct'), units: FAT },
  hdl: { must: [['hdl']], also: words('cholesterol c high density lipoprotein direct'), units: FAT },
  triglycerides: { must: [['triglycerides'], ['triglyceride']], also: ['tg'], units: [MG, [/mmol\s*\/\s*l/, { by: 88.57 }]] },
  glucose: { must: [['fasting', 'glucose'], ['fasting', 'sugar'], ['fbs'], ['fbg']], also: words('fasting glucose sugar fbs fbg f'), units: [MG, [/mmol\s*\/\s*l/, { by: 18.016 }]] },
  hba1c: { must: [['hba1c'], ['a1c'], ['glycated'], ['glycosylated']], also: words('hba1c a1c hb glycated glycosylated haemoglobin hemoglobin'), units: [[/%/], [/mmol\s*\/\s*mol/, { by: 0.09148, plus: 2.152 }]] },
  tsh: { must: [['tsh'], ['thyroid', 'stimulating', 'hormone']], also: words('tsh thyroid stimulating hormone ultrasensitive ultra sensitive 3rd 4th generation'), units: [[/uiu\s*\/\s*ml|miu\s*\/\s*l\b|uu\s*\/\s*ml/]] },
  ft4: { must: [['ft4'], ['free', 't4'], ['free', 'thyroxine']], also: words('ft4 free t4 thyroxine'), units: [[/ng\s*\/\s*dl/], [/pmol\s*\/\s*l/, { by: 0.07769 }], [/pg\s*\/\s*ml/, { by: 0.1 }]] },
  'vitamin-d': { must: [['vitamin', 'd'], ['hydroxy', 'd3'], ['hydroxyvitamin', 'd']], also: words('vitamin hydroxy hydroxyvitamin d d3 total cholecalciferol'), units: [[/ng\s*\/\s*ml/], [/nmol\s*\/\s*l/, { by: 0.4006 }]] },
  calcium: { must: [['calcium']], also: ['total', 'ca'], units: [MG, [/mmol\s*\/\s*l/, { by: 4.008 }]] },
  b12: { must: [['b12'], ['cyanocobalamin'], ['cobalamin']], also: words('vitamin b12 cyanocobalamin cobalamin total'), units: [[/pg\s*\/\s*ml|ng\s*\/\s*l\b/], [/pmol\s*\/\s*l/, { by: 1.355 }]] },
  ferritin: { must: [['ferritin']], units: [[/ng\s*\/\s*ml|ug\s*\/\s*l\b/]] },
}
/** Blood urea nitrogen is the same test on another scale. */
const BUN: Reader = { must: [['bun'], ['urea', 'nitrogen']], also: ['nitrogen', 'bun'], units: [[/mgs?\s*(\/\s*dl|%)/, { by: 2.14 }]] }

/** Specimen, method, flag and unit words that say nothing about which test it is. */
const NOISE = new Set(words('s serum plasma blood whole edta fluoride level levels test result value method calculated computed direct photometry photometric colorimetric spectrophotometry enzymatic kinetic ifcc uv jaffe hplc clia cmia eclia ecliac ise hexokinase god pod urease uricase biuret bcg h l high low mg mgs dl ml g gm gms u iu l'))
/** If any of these appear near the name, it is a different test. */
const OTHER_TEST = /\b(ratio|non|vldl|urine|urinary|micro\w*|indirect|random|prandial|pp|average|conjugated|unconjugated|globulin|distribution|clearance|estimated average)\b/

const NUM = String.raw`\d[\d,]*(?:\.\d+)?|\.\d+`
const BAND = /^\W*(desirable|normal|optimal|male|female|men|women|adults?|non[- ]?diabetic|reference|up\s*to|[<>]|\d[\d.,]*\s*-\s*\d)/
const NOT_NORMAL = /(border\w*|high|low|pre-?\s?diabet\w*|(?<!non[- ]?)\bdiabet\w*|deficien\w*|risk|poor|above optimal|elevated|abnormal|action)[^|\d<>]*$/

export function clean(line: string): string {
  return line
    .replace(/³/g, '^3').replace(/⁹/g, '^9').replace(/²/g, '^2').normalize('NFKC').toLowerCase()
    .replace(/[‐-―−]/g, '-').replace(/[μµ]/g, 'u').replace(/≤/g, '<=').replace(/≥/g, '>=')
    .replace(/(?:(?<![\d.])|x\s*)10\s*[\^*]?\s*[39]\s*\/\s*/g, ' kilo/')
    .replace(/\/?\s*1\.73\s*(m\s*\^?\s*2|sq\.?\s*m\w*)?/g, ' ')
    .replace(/ckd[\s-]*epi\W{0,3}(20\d\d\b)?/g, 'ckdepi ')
    .replace(/\b25\s*[-(]*\s*(?:oh\b|(?=hydroxy))[ -]*/g, (m) => (/oh/.test(m) ? 'hydroxy ' : '')).replace(/\bb[\s-]+12\b/g, 'b12')
    .replace(/\b(?:[a-z]\.){2,}[a-z]?/g, (m) => m.replace(/\./g, ''))
    .replace(/^\s*\d{1,2}[.)]\s+/, '')
}

function toNumber(raw: string): number | undefined {
  const s = raw.replace(/,+$/, '')
  if (s.includes(',') && !/^\d{1,3}(,\d{2,3})*,\d{3}(\.\d+)?$/.test(s)) return undefined
  return Number(s.replace(/,/g, ''))
}

const matches = (label: string, r: Reader) => {
  const list = label.split(/[^a-z0-9]+/).filter((w) => w && !/^\d+$/.test(w))
  const allowed = new Set([...r.must.flat(), ...(r.also ?? [])])
  return r.must.some((set) => set.every((w) => list.includes(w))) && list.every((w) => allowed.has(w) || NOISE.has(w))
}

function identify(label: string): { p: Parameter; reader: Reader; bun?: boolean } | undefined {
  const find = (text: string) => {
    if (matches(text, BUN)) return { p: PARAMETERS.find((p) => p.id === 'urea')!, reader: BUN, bun: true }
    const p = PARAMETERS.find((p) => matches(text, READERS[p.id]))
    return p && { p, reader: READERS[p.id] }
  }
  // Some labs print the method in its own column between the name and the value.
  return find(label) ?? (OTHER_TEST.test(label) ? undefined : find(label.split('|')[0]))
}

interface Token { raw: string; sign: string; at: number; end: number }

function tokens(line: string): Token[] {
  const re = new RegExp(String.raw`(?<![\w.^])(<=|>=|<|>)?\s*(${NUM})(?!\d|\.\d|st\b|nd\b|rd\b|th\b)`, 'g')
  return [...line.matchAll(re)].map((m) => ({ raw: m[2], sign: m[1] ?? '', at: m.index, end: m.index + m[0].length }))
    // "May 24" above or below an older result is a date, not a value.
    .filter((t) => !/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s.'-]*$/.test(line.slice(0, t.at)))
    .filter((t) => { const before = line.slice(0, t.at); return before.split('(').length <= before.split(')').length })
}

function pickValue(line: string, list: Token[]): Token | undefined {
  const plain = list.filter((t) => !t.sign
    && !/^\s*(-|to\b)\s*\d/.test(line.slice(t.end)) && !/\d\s*(-|to)\s*$/.test(line.slice(0, t.at))
    && !/(up\s*to|less than|more than|below|above|under|over)\s*:?\s*$/.test(line.slice(0, t.at)))
  return plain[0] ?? list.find((t) => t.sign && /\|\s*$/.test(line.slice(0, t.at)))
}

/** The first range that is not labelled as borderline, high or similar. */
export function findRange(text: string, p: Parameter): Range | undefined {
  const re = new RegExp(String.raw`(?<![\d./-])(${NUM})\s*(?:-|to)\s*(${NUM})(?![\d/]|-\d)|(<=?|>=?|up\s*to|less than|below|more than|above)\s*:?\s*(${NUM})`, 'g')
  for (const m of text.matchAll(re)) {
    if (NOT_NORMAL.test(text.slice(0, m.index))) continue
    const a = toNumber(m[1] ?? m[4]), b = m[2] ? toNumber(m[2]) : undefined
    if (a === undefined || (m[2] && b === undefined)) continue
    if (b !== undefined) { if (a < b) return a === 0 ? { high: b } : { low: a, high: b }; continue }
    const isLow = /^(>|more|above)/.test(m[3])
    // "HDL < 40" is a warning band, not the healthy range.
    if (isLow ? p.rules.ignoreLow : p.rules.ignoreHigh) continue
    return isLow ? { low: a } : { high: a }
  }
  return undefined
}

function rangeFor(text: string, p: Parameter, sex?: 'male' | 'female'): { range?: Range; note?: string } {
  const missing = 'No range found. A typical adult range is filled in, so check it.'
  if (!/\b(fe)?male\b|\b(wo)?men\b/.test(text)) {
    const range = findRange(text, p)
    return range ? { range } : { note: missing }
  }
  if (!sex) return { note: 'The range differs for men and women. Enter the one that applies.' }
  const start = text.search(sex === 'male' ? /\b(male|men)\b/ : /\b(female|women)\b/)
  const rest = start < 0 ? '' : text.slice(start).replace(/^\w+/, '')
  const range = findRange(rest.split(/\b(?:fe)?male\b|\b(?:wo)?men\b/)[0], p)
  return range ? { range } : { note: missing }
}

const tidy = (n: number) => Number(n.toPrecision(3))

function convert(line: string, reader: Reader): Convert | undefined | 'unknown' {
  const hit = reader.units.map(([re, c]) => ({ at: line.search(re), c })).filter((u) => u.at >= 0)
  return hit.length ? hit[0].c : 'unknown'
}

export function parseReport(source: string[], person?: Sex): ParsedReport {
  const lines = source.map(clean)
  const sexHit = lines.map((l) => l.match(/\b(?:sex|gender)\b.{0,40}?\b(male|female|m|f)\b/)).find(Boolean)
  const printed = sexHit ? (sexHit[1].startsWith('m') ? 'male' as const : 'female' as const) : undefined
  const sex = printed ?? person
  const found = new Map<string, Reading & { bun?: boolean }>()
  let urine = false

  lines.forEach((line, i) => {
    const list = tokens(line)
    if (!list.length) {
      if (/\burine\b/.test(line)) urine = true
      else if (/\b(profile|function|h(a)?emat\w*|h(a)?emogram|lipid|liver|kidney|renal|thyroid|blood|serum|biochem\w*)\b/.test(line)) urine = false
      return
    }
    if (urine) return
    const value = pickValue(line, list)
    if (!value) return
    const hit = identify(line.slice(0, list[0].at))
    if (!hit) return
    // Skip sentences such as "HbA1c 6.5% or above suggests diabetes".
    const after = line.slice(value.end)
    if (!line.includes('|') && (after.match(/[a-z]{3,}/g) ?? []).length > 4) return
    const number = toNumber(value.raw)
    if (number === undefined || number <= 0) return
    const { p, reader, bun } = hit

    let text = `${line.slice(list[0].at, Math.max(list[0].at, value.at))} | ${after}`
    for (let j = i + 1; j < Math.min(i + 5, lines.length) && BAND.test(lines[j]); j++) text += ` | ${lines[j]}`
    const { range, note } = rangeFor(text, p, sex)
    if (value.sign && !range) return

    const notes = note ? [note] : []
    if (value.sign) notes.push(`The report says ${value.sign} ${value.raw}, not an exact number.`)
    let c = convert(line, reader)
    // Some labs print the unit on the line below, under the range.
    const below = lines[i + 1] ?? ''
    if (c === 'unknown' && !tokens(below).some((t) => identify(below.slice(0, t.at)))) c = convert(below, reader)
    const apply = (n: number) => (c && c !== 'unknown' ? tidy(n * c.by + (c.plus ?? 0)) : n)
    if (c === 'unknown') notes.push(`Unit not recognised. This should be in ${p.unit}.`)
    else if (c) notes.push(`Converted from ${value.raw} to ${p.unit}${bun ? ' (the report shows BUN)' : ''}.`)

    const reading = {
      parameterId: p.id, value: apply(number), bun, notes, source: source[i],
      range: range && { ...(range.low !== undefined && { low: apply(range.low) }), ...(range.high !== undefined && { high: apply(range.high) }) },
    }
    const first = found.get(p.id)
    if (!first || (first.bun && !bun)) found.set(p.id, reading)
    else if (!bun && first.value !== reading.value) {
      const text = 'This test appears more than once with different values. The first is used.'
      if (!first.notes.includes(text)) first.notes.push(text)
    }
  })
  return { date: findDate(lines), name: findName(source), sex: printed, readings: [...found.values()].map(({ bun: _, ...r }) => r) }
}

function findName(source: string[]): string | undefined {
  for (const line of source.slice(0, 40)) {
    const m = line.match(/\b(?:patient(?:'s)?\s*)?name\s*(?:\|\s*)?[:|]\s*(?:\|\s*)?([\p{L}][\p{L}.' ]{1,60})/iu)
    if (m && !/\b(test|lab|doctor|hospital|ref)/i.test(line.slice(0, m.index! + 8))) return m[1].trim()
  }
  return undefined
}

const MONTHS = words('jan feb mar apr may jun jul aug sep oct nov dec')
function dateIn(text: string): string | undefined {
  const iso = (y: number, m: number, d: number) => {
    if (y < 100) y += 2000
    const t = new Date(y, m - 1, d)
    const s = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    return t.getMonth() === m - 1 && t.getDate() === d && y > 1990 && s <= today() ? s : undefined
  }
  let m = text.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (m) return iso(+m[1], +m[2], +m[3])
  m = text.match(/\b(\d{1,2})(?:st|nd|rd|th)?[\s/.-]*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s/.,-]*(\d{4}|\d{2})\b/)
  if (m) return iso(+m[3], MONTHS.indexOf(m[2]) + 1, +m[1])
  m = text.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*(\d{1,2}),?\s+(\d{4})\b/)
  if (m) return iso(+m[3], MONTHS.indexOf(m[1]) + 1, +m[2])
  // Day first, as labs outside the US print it.
  m = text.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/)
  return m ? iso(+m[3], +m[2], +m[1]) ?? iso(+m[3], +m[1], +m[2]) : undefined
}

/** Prefers the day the sample was taken over the day the report was printed. */
function findDate(lines: string[]): string | undefined {
  for (const key of [/collect\w*|sample (date|drawn)|drawn/, /receiv\w*|regist\w*/, /report\w*|\bdate\b/]) {
    for (let i = 0; i < lines.length; i++) {
      const at = lines[i].search(key)
      if (at < 0 || /birth|dob/.test(lines[i].slice(at))) continue
      const date = dateIn(lines[i].slice(at)) ?? (lines[i + 1] && !/birth|dob/.test(lines[i + 1]) ? dateIn(lines[i + 1]) : undefined)
      if (date) return date
    }
  }
  return undefined
}
