import { expect, it } from 'vitest'
import { SAMPLE_REPORTS } from '../data/sampleReports'
import { assess } from './assess'
import { EMPTY_VISIT, questionsToAsk, readVisits, suggestedQuestions } from './visit'

const items = assess(SAMPLE_REPORTS[2], SAMPLE_REPORTS[0])
it('asks about what is flagged and what got worse', () => {
  const list = suggestedQuestions(items)
  expect(list).toContain('What could explain my ALT, AST and GGT results, and do I need more tests?')
  expect(list.some((q) => q.includes('got worse since my earlier report'))).toBe(true)
})
it('asks only about the next test when all is well', () =>
  expect(suggestedQuestions(items.filter((i) => i.status === 'normal' && !i.change?.trend.match(/worse/)))).toEqual(['When should I have my next blood test?']))
it('leaves out skipped questions and adds own ones last', () => {
  const [first, ...rest] = suggestedQuestions(items)
  expect(questionsToAsk(items, { ...EMPTY_VISIT, skip: [first], own: ['Can I exercise?'] })).toEqual([...rest, 'Can I exercise?'])
})
it.each([null, 'nope', '[]', '3', '{"me":null}', '{"me":{"own":[1," "],"skip":"x"}}'])('survives bad saved data: %s', (raw) =>
  expect(Object.values(readVisits(raw)).every((v) => !v.own.length && !v.skip.length)).toBe(true))
it('reads the details for the doctor, and fills in what older data lacks', () => {
  expect(readVisits('{"me":{"skip":[],"own":[]}}').me).toEqual(EMPTY_VISIT)
  expect(readVisits('{"me":{"about":{"age":"42","medicines":7}}}').me.about).toEqual({ ...EMPTY_VISIT.about, age: '42' })
})
