import type { Assessed } from './assess'
import { rangeText } from './format'

export interface Message { role: 'user' | 'assistant'; content: string }

/** What OpenAI sees about each result. No name, lab, date or file is included. */
export function describeResults(items: Assessed[]): string[] {
  const label = { normal: 'Normal', borderline: 'Borderline', discuss: 'Discuss with a doctor', prompt: 'Seek care promptly' }
  return items.map(({ parameter: p, result: r, status, side, change }) =>
    `${p.name} (${p.aliases[0]}): ${r.value} ${p.unit}, lab range ${rangeText(r.range)}, ${side === 'in' ? 'in range' : side}, marked "${label[status]}"${change ? `, earlier ${change.from}` : ''}`)
}

/** A fixed check that does not depend on the AI answering, or answering well. */
export const soundsUrgent = (text: string) =>
  /chest (pain|tight|pressure)|(can'?t|cannot|can not|trouble|difficulty|hard to|struggling to) breath|short(ness)? of breath|faint(ed|ing)|passed out|unconscious|seizure|stroke|cough(ing)? (up )?blood|vomit(ing)? blood|heavy bleeding|won'?t stop bleeding|overdos|took too many|suicid|kill myself|end my life|(hurt|harm)(ing)? myself|self[- ]harm|(throat|tongue|face|lips) (is |are )?swell|swollen (throat|tongue|face|lips)|anaphyla/i.test(text.replace(/’/g, "'"))

export function starterQuestions(items: Assessed[]): string[] {
  if (!items.length) return ['Can medicines change blood test results?', 'How do I prepare for a blood test?', 'What does an LFT check?']
  const off = items.filter((i) => i.status !== 'normal')
  const main = off.find((i) => i.status === 'prompt') ?? off.find((i) => i.status === 'discuss') ?? off[0]
  return main
    ? [`Can a medicine cause my ${main.side} ${main.parameter.name}?`, `What should I ask my doctor about my ${main.parameter.name}?`, 'Which of my results matter most?']
    : ['What do my results say overall?', 'Can medicines change blood test results?', 'When should I test again?']
}
export const questionFor = ({ parameter: p, side }: Assessed) =>
  side === 'in' ? `What does my ${p.name} result mean?` : `Can a medicine cause my ${side} ${p.name}? I take `

export type ChatProblem = 'no-key' | 'bad-key' | 'no-credit' | 'bad-model' | 'busy' | 'cut-short' | 'upstream' | 'bad-request' | 'sign-in' | 'daily' | 'no-accounts' | 'not-set-up'

/** Streams a reply. Calls `onText` with each new piece. */
export async function ask(messages: Message[], results: string[], token: string, signal: AbortSignal, onText: (t: string) => void): Promise<ChatProblem | undefined> {
  const res = await fetch('/api/chat', { method: 'POST', signal, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ messages, results }) })
  if (!res.ok || !res.body) return ((await res.json().catch(() => ({}))) as { error?: ChatProblem }).error ?? 'upstream'
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = '', done = false, problem: ChatProblem | undefined
  for (;;) {
    const { value, done: ended } = await reader.read()
    if (ended) break
    buffer += value
    const lines = buffer.split('\n'); buffer = lines.pop()!
    for (const line of lines) {
      const part = JSON.parse(line) as { text?: string; error?: ChatProblem; done?: boolean }
      if (part.text) onText(part.text)
      if (part.error) problem = part.error
      if (part.done) done = true
    }
  }
  return problem ?? (done ? undefined : 'cut-short')
}
