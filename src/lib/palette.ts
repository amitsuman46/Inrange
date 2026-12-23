export interface Entry { id: string; group: string; name: string; hint?: string; /** Other names to match. */ words?: string[]; run: () => void }

/** Best match first. Every typed word must appear somewhere; names that start with the text win. */
export function search(entries: Entry[], query: string): Entry[] {
  const q = query.trim().toLowerCase()
  if (!q) return entries
  const parts = q.split(/\s+/)
  const score = (e: Entry) => {
    const names = [e.name, ...(e.words ?? [])].map((n) => n.toLowerCase())
    if (!parts.every((p) => [...names, e.group.toLowerCase()].some((n) => n.includes(p)))) return 0
    return names[0] === q ? 5 : names.includes(q) ? 4 : names[0].startsWith(q) ? 3 : names.some((n) => n.startsWith(q)) ? 2 : 1
  }
  return entries.map((e) => [e, score(e)] as const).filter(([, s]) => s).sort((a, b) => b[1] - a[1]).map(([e]) => e)
}
