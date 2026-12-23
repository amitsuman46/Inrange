import { expect, it } from 'vitest'
import { SAMPLE_REPORTS } from '../data/sampleReports'
import { assess } from './assess'
import { describeResults, questionFor, soundsUrgent, starterQuestions } from './chat'

const items = assess(SAMPLE_REPORTS[2], SAMPLE_REPORTS[0])
it('shares results without dates, lab or ids', () => {
  const sent = describeResults(items).join('\n')
  expect(sent).toContain('ALT (SGPT): 92 U/L, lab range up to 45, high, marked "Discuss with a doctor", earlier 41')
  expect(sent).not.toMatch(/2025|2026|Sample lab|sample-/)
})
it('writes questions about the flagged results', () => {
  expect(starterQuestions(items)[0]).toBe('Can a medicine cause my high ALT?')
  expect(questionFor(items.find((i) => i.parameter.id === 'hdl')!)).toBe('Can a medicine cause my low HDL cholesterol? I take ')
})
it.each(['I have chest pain', 'I can’t breathe', 'she took too many tablets', 'I want to kill myself', 'my lips are swelling'])('treats "%s" as urgent', (t) => expect(soundsUrgent(t)).toBe(true))
it.each(['Is my ALP high because of my medicine?', 'What is a stone?', 'I breathe fine'])('does not treat "%s" as urgent', (t) => expect(soundsUrgent(t)).toBe(false))
