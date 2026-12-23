import { expect, it } from 'vitest'
import { ORGAN_IDS } from '../data/parameters'
import { SAMPLE_REPORTS } from '../data/sampleReports'
import { assess } from './assess'
import { localVoice, tourStops } from './tour'

const items = assess(SAMPLE_REPORTS[2], SAMPLE_REPORTS[0])
it('visits every tested area between an opening and a closing', () => {
  const stops = tourStops(items, ORGAN_IDS)
  expect(stops.map((s) => s.organ)).toEqual([undefined, ...ORGAN_IDS, undefined])
  expect(stops[0].text).toContain('28 tests. 18 are in range and 10 are not')
  expect(stops.find((s) => s.organ === 'liver')!.text).toContain('Out of range: ALT (high, 92), AST (high, 62) and GGT (high, 87). ALT, AST and GGT got worse')
  expect(stops.at(-1)!.text).toContain('general physician')
})
it('counts what it leaves out', () => expect(tourStops(items, ORGAN_IDS).find((s) => s.organ === 'heart')!.text).toContain('LDL cholesterol (slightly high, 133) and 1 more. Triglycerides got worse'))
it('leaves out areas with no tests', () => {
  expect(tourStops(items.filter((i) => i.parameter.id === 'tsh'), ORGAN_IDS).map((s) => s.organ)).toEqual([undefined, 'thyroid', undefined])
})
it('puts urgent results first in the closing', () => {
  const urgent = assess({ ...SAMPLE_REPORTS[0], results: [{ parameterId: 'alt', value: 900, range: { high: 45 } }] })
  expect(tourStops(urgent, ORGAN_IDS).at(-1)!.text).toMatch(/^Contact a doctor today about ALT\./)
})
it('never picks a voice that sends text off the device', () => {
  const voice = (name: string, localService: boolean, lang = 'en-GB', isDefault = false) => ({ name, localService, lang, default: isDefault }) as SpeechSynthesisVoice
  expect(localVoice([voice('cloud', false, 'en-US', true)])).toBeUndefined()
  expect(localVoice([voice('cloud', false, 'en-US', true), voice('french', true, 'fr-FR'), voice('here', true)])?.name).toBe('here')
})
