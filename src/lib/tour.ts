import { ORGANS } from '../data/parameters'
import type { OrganId } from '../types'
import { inSentence, joined, sentenceStart } from './format'
import { STATUS_RANK, advise, forOrgan, levelText, type Assessed } from './assess'

export interface Stop { organ?: OrganId; title: string; text: string }

const listed = (names: string[]) => joined(names.map(inSentence))
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** The words of the guided tour. Built from the same fixed rules as the rest of the app, not by AI. */
export function tourStops(items: Assessed[], order: OrganId[]): Stop[] {
  const off = items.filter((i) => i.status !== 'normal')
  const advice = advise(items), urgent = advice.find((a) => a.key === 'urgent')
  const stops: Stop[] = [{
    title: 'Your results on your body',
    text: `This report has ${plural(items.length, 'test')}. ${off.length ? `${items.length - off.length} are in range and ${off.length} ${off.length === 1 ? 'is' : 'are'} not.` : 'Nothing is flagged.'} Let’s look at each area${off.length ? ', starting with the ones that need attention' : ''}.`,
  }]
  for (const organ of order) {
    const here = forOrgan(items, organ)
    if (!here.length) continue
    const flagged = here.filter((i) => i.status !== 'normal').sort((a, b) => STATUS_RANK[b.status] - STATUS_RANK[a.status])
    const shown = flagged.slice(0, 3).map((i) => `${inSentence(i.parameter.name)} (${levelText(i).toLowerCase()}, ${i.result.value})`)
    const more = flagged.length - shown.length
    const moved = (t: 'better' | 'worse') => here.filter((i) => i.change?.trend === t).map((i) => i.parameter.name)
    const worse = moved('worse'), better = moved('better')
    stops.push({ organ, title: ORGANS[organ].name, text: [
      ORGANS[organ].role,
      flagged.length ? `Out of range: ${more ? `${shown.join(', ')} and ${more} more` : joined(shown)}.` : here.length === 1 ? 'The one test here is in range.' : `All ${here.length} tests here are in range.`,
      worse.length && `${sentenceStart(listed(worse))} got worse since your earlier report.`,
      better.length && `${sentenceStart(listed(better))} improved.`,
    ].filter(Boolean).join(' ') })
  }
  stops.push({ title: 'What to do next', text: urgent ? `Contact a doctor today about ${listed(urgent.tests)}. ${urgent.text}`
    : advice.some((a) => a.status === 'discuss') ? 'Book a general physician to go through the results that are out of range. The Results page has questions you can bring.'
    : advice.length ? 'Mention the borderline results at your next check-up. A repeat test is the usual next step.'
    : 'Nothing here needs action. Keep this report to compare with your next one.' })
  return stops
}

/** How long a caption stays up when it is not read aloud. */
export const readingTime = (text: string) => Math.max(4500, text.split(/\s+/).length * 330)

/** Only voices that run on this device. Others send the text, which holds results, to an outside company. */
export function localVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  const usable = voices.filter((v) => v.localService && /^en\b/i.test(v.lang))
  return usable.find((v) => v.default) ?? usable[0]
}
