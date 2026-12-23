import { describe, expect, it } from 'vitest'
import { PARAMETERS, PARAMETER_BY_ID } from '../data/parameters'
import { SAMPLE_REPORTS } from '../data/sampleReports'
import type { Range, Report } from '../types'
import { advise, assess, checkEntry, compare, statusOf } from './assess'

const p = (id: string) => PARAMETER_BY_ID.get(id)!
const status = (id: string, value: number, range: Range = p(id).typicalRange) => statusOf(p(id), { value, range })
const trend = (id: string, from: number, to: number) => {
  const r = (value: number) => ({ parameterId: id, value, range: p(id).typicalRange })
  return compare(p(id), r(to), r(from)).trend
}
const report = (values: Record<string, number>): Report => ({
  id: 'x', date: '2026-01-01', lab: '',
  results: Object.entries(values).map(([parameterId, value]) => ({ parameterId, value, range: p(parameterId).typicalRange })),
})

describe('statusOf', () => {
  it.each([
    ['hba1c', 5.6, 'normal'], ['hba1c', 5.7, 'borderline'], ['hba1c', 6.4, 'borderline'], ['hba1c', 6.5, 'discuss'],
    ['glucose', 125, 'borderline'], ['glucose', 126, 'discuss'], ['glucose', 50, 'prompt'],
    ['potassium', 5.3, 'borderline'], ['potassium', 6, 'prompt'], ['potassium', 2.7, 'prompt'],
    ['haemoglobin', 12.5, 'borderline'], ['haemoglobin', 11, 'discuss'], ['haemoglobin', 6.9, 'prompt'],
    ['egfr', 75, 'borderline'], ['egfr', 59, 'discuss'], ['egfr', 120, 'normal'],
    ['hdl', 90, 'normal'], ['hdl', 29, 'discuss'], ['creatinine', 0.5, 'normal'],
  ] as const)('%s %d is %s', (id, value, expected) => expect(status(id, value)).toBe(expected))

  it('uses the range printed by the lab', () => {
    expect(status('haemoglobin', 12.5, { low: 12, high: 15 })).toBe('normal')
  })
  it('keeps urgent limits even if the typed range is too wide', () => {
    expect(status('potassium', 6.5, { low: 3, high: 9 })).toBe('prompt')
  })
  it('has ordered thresholds for every parameter', () => {
    for (const [id, t, r] of PARAMETERS.flatMap((x) => [x.typicalRange, ...(x.typicalFemale ? [x.typicalFemale] : [])].map((range) => [x.id, range, x.rules] as const))) {
      const order = [r.promptBelow, r.discussBelow, t.low, t.high, r.discussAt, r.promptAt].filter((n) => n !== undefined)
      expect(order, id).toEqual([...order].sort((a, b) => a - b))
    }
  })
})

describe('compare', () => {
  it('treats small shifts as steady, even across the limit', () => expect(trend('alt', 44, 47)).toBe('steady'))
  it('detects worsening', () => expect(trend('alt', 41, 92)).toBe('worse'))
  it('detects improvement', () => expect(trend('tsh', 8.4, 3.1)).toBe('better'))
  it('does not judge movement inside the range', () => expect(trend('tsh', 1, 3)).toBe('moved'))
  it('understands that falling eGFR is worse', () => expect(trend('egfr', 85, 55)).toBe('worse'))
})

describe('advise', () => {
  const keys = (v: Record<string, number>) => advise(assess(report(v))).map((a) => a.key)
  it('is empty when all is normal', () => expect(keys({ alt: 20, tsh: 2 })).toEqual([]))
  it('puts urgent results first', () => expect(keys({ alt: 92, potassium: 6.4 })).toEqual(['urgent', 'liver']))
  it('names a specialist only for a pattern', () => {
    expect(advise(assess(report({ alt: 92 })))[0].text).not.toContain('hepatologist')
    expect(advise(assess(report({ alt: 92, ggt: 60 })))[0].text).toContain('hepatologist')
  })
  it('covers every flagged result exactly once', () => {
    const items = assess(SAMPLE_REPORTS[2], SAMPLE_REPORTS[0])
    const listed = advise(items).flatMap((a) => a.tests)
    expect(listed.sort()).toEqual(items.filter((i) => i.status !== 'normal').map((i) => i.parameter.name).sort())
  })
})

describe('checkEntry', () => {
  it('skips blank rows', () => expect(checkEntry(p('alt'), '', '', '45')).toEqual({}))
  it('rejects bad input', () => {
    expect(checkEntry(p('alt'), 'abc', '', '45').error).toBeTruthy()
    expect(checkEntry(p('alt'), '40', '50', '45').error).toBeTruthy()
    expect(checkEntry(p('alt'), '40', '', '').error).toBeTruthy()
  })
  it('warns about a slipped decimal point', () => expect(checkEntry(p('potassium'), '43', '3.5', '5.1').warning).toBeTruthy())
})
