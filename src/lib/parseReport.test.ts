import { describe, expect, it } from 'vitest'
import { PARAMETERS } from '../data/parameters'
import { parseReport } from './parseReport'
import { toLines } from './pdfText'

const one = (...lines: string[]) => parseReport(lines).readings[0]
const ids = (...lines: string[]) => parseReport(lines).readings.map((r) => r.parameterId)

describe('names', () => {
  it.each([
    ['SGPT (ALT) | 92 | U/L | 0 - 45', 'alt', 92], ['Alanine Aminotransferase (ALT/SGPT), Serum | 92 | U/L | < 45', 'alt', 92],
    ['S.G.O.T. | 62 | IU/L | Up to 40', 'ast', 62], ['S.Creatinine | 0.99 | mg/dL | 0.7-1.3', 'creatinine', 0.99],
    ['HDL Cholesterol - Direct | 38 | mg/dL | > 40', 'hdl', 38], ['1. Hemoglobin (Hb) | 14.5 | g/dL | 13.0 - 17.0', 'haemoglobin', 14.5],
    ['Glucose, Fasting, Plasma | 112 | mg/dL | 70 - 99', 'glucose', 112], ['HbA1c (Glycosylated Hemoglobin) | HPLC | 6.1 | % | < 5.7', 'hba1c', 6.1],
    ['TOTAL CHOLESTEROL | PHOTOMETRY | 219 | mg/dL | < 200', 'cholesterol', 219], ['eGFR (CKD-EPI 2021) | 95 | mL/min/1.73 m2 | >= 90', 'egfr', 95],
    ['T4, Free | 1.2 | ng/dL | 0.8 - 1.8', 'ft4', 1.2], ['SGPT H 92 U/L 0-45', 'alt', 92], ['Potassium (K+) | 3.5 - 5.1 | mmol/L | 4.2', 'potassium', 4.2],
    ['25-OH Vitamin D (Total) | 18.4 | ng/mL | 30 - 100', 'vitamin-d', 18.4], ['Vitamin D, 25 Hydroxy | 18.4 | ng/mL | 30 - 100', 'vitamin-d', 18.4], ['Vitamin D3 (25-OH) | 18.4 | ng/mL | 30 - 100', 'vitamin-d', 18.4],
    ['Vitamin B 12 | 342 | pg/mL | 211 - 911', 'b12', 342], ['Calcium, Total, Serum | 9.4 | mg/dL | 8.6 - 10.3', 'calcium', 9.4], ['Ferritin | 96 | ng/mL | 30 - 400', 'ferritin', 96],
  ])('%s', (line, id, value) => expect(one(line)).toMatchObject({ parameterId: id, value }))

  it.each([
    'LDL / HDL Ratio | 3.5 | Ratio | 2.5-3.5', 'Non-HDL Cholesterol | 181 | mg/dL | < 130', 'VLDL Cholesterol | 47 | mg/dL | < 30',
    'Bilirubin Direct | 0.2 | mg/dL | 0 - 0.3', 'Albumin/Globulin Ratio | 1.5 | Ratio | 1-2', 'Mean Corpuscular Hemoglobin (MCH) | 29 | pg | 27-32',
    'Mean Platelet Volume | 9 | fL | 7-11', 'Glucose, Post Prandial | 150 | mg/dL | < 140', 'Urine Creatinine | 90 | mg/dL | 20-320',
    'Estimated Average Glucose | 128 | mg/dL', 'SGOT/SGPT Ratio | 0.7 | Ratio | < 1', 'Cholesterol/HDL Ratio | 5.7 | Ratio | < 5',
    'HbA1c 6.5% or above suggests diabetes and needs a repeat test', 'T4, Total | 8 | ug/dL | 5-12', 'Albumin | Urine | 30 | mg/L | < 20', 'Ionized Calcium | 1.2 | mmol/L | 1.1-1.3', 'Vitamin D2 | 4 | ng/mL',
  ])('ignores %s', (line) => expect(ids(line)).toEqual([]))

  it('ignores a urine section', () => expect(ids('URINE ROUTINE', 'Albumin | 10 | mg/dL', 'Renal function test', 'Urea | 28 | mg/dL | 15-43')).toEqual(['urea']))
  it('can read every supported test by its own name', () => {
    for (const p of PARAMETERS) expect(ids(`${p.name} | ${p.plausible[0] * 2} | x | 1 - 2`), p.name).toEqual([p.id])
  })
})

describe('units', () => {
  it.each([
    ['Platelet Count | 2.45 | lakh/cumm | 1.5 - 4.1', 245, { low: 150, high: 410 }],
    ['Platelet Count | 2,45,000 | /cumm | 1,50,000 - 4,10,000', 245, { low: 150, high: 410 }],
    ['Platelet Count | 245 | 10^3/µL | 150 - 410', 245, { low: 150, high: 410 }],
    ['WBC | 7.1 | x10³/µL | 4 - 11', 7.1, { low: 4, high: 11 }],
    ['Total Leucocyte Count | 7100 | cells/cu.mm | 4000 - 11000', 7.1, { low: 4, high: 11 }],
    ['Hemoglobin | 145 | g/L | 130 - 170', 14.5, { low: 13, high: 17 }],
    ['Blood Urea Nitrogen (BUN) | 14 | mg/dL | 7 - 20', 30, { low: 15, high: 42.8 }],
    ['HbA1c | 43 | mmol/mol | 20 - 38', 6.09, { low: 3.98, high: 5.63 }],
  ])('%s', (line, value, range) => expect(one(line)).toMatchObject({ value, range }))
  it('finds a unit printed under the range, beside older results', () => {
    const [hb, mcv] = parseReport(['Hemoglobin (Hb) | 15.7 | 13 - 17 | 14.9 | 15.4', 'Cyanide-free SLS method | g/dL | Apr 26 | May 24', 'Mean Corpuscular Volume | 85.4 | 83 - 101 | 87.0 | 87.6', '(MCV) | fL | Apr 26 | May 24']).readings
    expect(hb).toMatchObject({ value: 15.7, range: { low: 13, high: 17 }, notes: [] })
    expect(mcv).toMatchObject({ value: 85.4, range: { low: 83, high: 101 }, notes: [] })
  })
  it('does not borrow a unit from the next test', () => expect(one('Creatinine | 0.9 | 0.7 - 1.3', 'Urea | 28 | mg/dL | 15 - 43').notes.join()).toContain('Unit not recognised'))
  it('says so when the unit is unknown', () => expect(one('Creatinine | 0.9 | zz | 0.7 - 1.3').notes.join()).toContain('Unit not recognised'))
  it('prefers urea over BUN', () => expect(one('BUN | 13 | mg/dL | 7 - 20', 'Urea | 28 | mg/dL | 15 - 43').value).toBe(28))
  it('does not guess at a decimal comma', () => expect(ids('Potassium | 4,3 | mmol/L | 3.5 - 5.1')).toEqual([]))
})

describe('ranges', () => {
  it('skips warning bands', () => {
    expect(one('HDL Cholesterol | 38 | mg/dL | Low: < 40 High: > 60').range).toBeUndefined()
    expect(one('Total Cholesterol | 219 | mg/dL | Desirable: < 200', 'Borderline: 200 - 239', 'High: >= 240').range).toEqual({ high: 200 })
    expect(one('HbA1c | 6.1 | % | Prediabetes: 5.7 - 6.4 Non-diabetic: 4.0 - 5.6').range).toEqual({ low: 4, high: 5.6 })
  })
  it('reads ranges printed underneath', () => expect(one('LDL Cholesterol | 133 | mg/dL', 'Optimal: < 100').range).toEqual({ high: 100 }))
  it('does not borrow the next test’s range', () => expect(one('Bilirubin Total | 0.8 | mg/dL', 'Bilirubin Direct | 0.2 | mg/dL | 0 - 0.3').range).toBeUndefined())
  it('uses the range for the patient’s sex', () => {
    const row = 'Hemoglobin | 12.5 | g/dL | Male: 13 - 17 Female: 12 - 15'
    expect(one('Age/Sex: 34 Y / F', row).range).toEqual({ low: 12, high: 15 })
    expect(one('Age/Gender | 34 Years / Male', row).range).toEqual({ low: 13, high: 17 })
    expect(one(row).range).toBeUndefined()
    expect(parseReport([row], 'female').readings[0].range).toEqual({ low: 12, high: 15 })
  })
  it('flags results that are not exact', () => expect(one('TSH | < 0.005 | µIU/mL | 0.4 - 4.5')).toMatchObject({ value: 0.005, range: { low: 0.4, high: 4.5 } }))
  it('reports conflicting repeats', () => expect(one('ALT | 40 | U/L | < 45', 'ALT | 50 | U/L | < 45').notes.join()).toContain('more than once'))
})

it('finds who the report is for', () => {
  expect(parseReport(['Patient Name: Asha R. Verma | Age/Sex: 34 Y / F'])).toMatchObject({ name: 'Asha R. Verma', sex: 'female' })
  expect(parseReport(['Name | : | Test Person'])).toMatchObject({ name: 'Test Person' })
  expect(parseReport(['Test Name | Value | Unit']).name).toBeUndefined()
})

describe('date', () => {
  it.each([
    ['Collected: 05/03/2026 08:10 AM', '2026-03-05'], ['Sample Collected On | 13-Dec-2025', '2025-12-13'],
    ['Collection Date: 2026-02-01', '2026-02-01'], ['Report date: Feb 3, 2026', '2026-02-03'],
    ['Date of birth: 01/02/1990', undefined], ['No dates', undefined],
  ])('%s', (line, date) => expect(parseReport([line]).date).toBe(date))
  it('prefers collection to reporting', () => expect(parseReport(['Reported: 07/03/2026', 'Collected: 05/03/2026']).date).toBe('2026-03-05'))
})

it('rebuilds table rows from loose pieces', () => {
  const at = (text: string, x: number, y: number) => ({ text, x, y, width: text.length * 5, size: 10 })
  expect(toLines([at('45', 200, 30.5), at('SGPT', 10, 30), at('(ALT)', 33, 30), at('AST', 10, 50)])).toEqual(['SGPT (ALT) | 45', 'AST'])
})
