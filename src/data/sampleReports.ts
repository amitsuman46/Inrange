import type { Report, Result } from '../types'
import { PARAMETER_BY_ID } from './parameters'

const build = (values: Record<string, number>): Result[] =>
  Object.entries(values).map(([parameterId, value]) => ({
    parameterId, value, range: PARAMETER_BY_ID.get(parameterId)!.typicalRange,
  }))

/** Invented results for an invented person. */
export const SAMPLE_REPORTS: Report[] = [
  { id: 'sample-1', date: '2025-12-12', lab: 'Sample lab', results: build({
    alt: 41, ast: 33, ggt: 46, alp: 84, bilirubin: 0.7, albumin: 4.5,
    creatinine: 0.96, egfr: 98, urea: 27, 'uric-acid': 6.6, sodium: 140, potassium: 4.3,
    haemoglobin: 14.6, wbc: 6.8, platelets: 248, mcv: 88,
    cholesterol: 196, ldl: 122, hdl: 43, triglycerides: 155, glucose: 98, hba1c: 5.6, tsh: 8.4, ft4: 0.9,
    'vitamin-d': 18, calcium: 9.2, b12: 342, ferritin: 96 }) },
  { id: 'sample-2', date: '2026-06-14', lab: 'Sample lab', results: build({
    alt: 63, ast: 44, ggt: 61, alp: 88, bilirubin: 0.8, albumin: 4.4,
    creatinine: 0.98, egfr: 96, urea: 29, 'uric-acid': 7, sodium: 139, potassium: 4.4,
    haemoglobin: 14.4, wbc: 7.1, platelets: 255, mcv: 88,
    cholesterol: 207, ldl: 127, hdl: 41, triglycerides: 194, glucose: 104, hba1c: 5.8, tsh: 5.6, ft4: 1.1,
    'vitamin-d': 25, calcium: 9.3, b12: 330, ferritin: 104 }) },
  { id: 'sample-3', date: '2026-12-13', lab: 'Sample lab', results: build({
    alt: 92, ast: 62, ggt: 87, alp: 91, bilirubin: 0.8, albumin: 4.4,
    creatinine: 0.99, egfr: 95, urea: 28, 'uric-acid': 7.5, sodium: 140, potassium: 4.2,
    haemoglobin: 14.5, wbc: 7, platelets: 241, mcv: 89,
    cholesterol: 219, ldl: 133, hdl: 38, triglycerides: 238, glucose: 112, hba1c: 6.1, tsh: 3.1, ft4: 1.2,
    'vitamin-d': 36, calcium: 9.5, b12: 351, ferritin: 110 }) },
]
