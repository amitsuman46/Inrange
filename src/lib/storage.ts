import type { Report } from '../types'
import { byDate } from './assess'
import { readReport } from './history'

export const KEY = 'human-anatomy.reports.v1'

export function loadReports(): Report[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    if (!Array.isArray(raw)) return []
    return byDate(raw.flatMap((r) => readReport(r) ?? []))
  } catch {
    return []
  }
}

/** Returns false when the browser refuses to store (private mode, quota). */
export function saveReports(reports: Report[]): boolean {
  try {
    if (reports.length) localStorage.setItem(KEY, JSON.stringify(reports))
    else localStorage.removeItem(KEY)
    return true
  } catch {
    return false
  }
}
