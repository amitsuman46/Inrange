import type { TextItem } from 'pdfjs-dist/types/src/display/api'

export const MAX_MB = 20
const MAX_PAGES = 60
export type PdfProblem = 'not-pdf' | 'too-big' | 'too-long' | 'password' | 'wrong-password' | 'scanned' | 'unreadable'
export class PdfError extends Error { constructor(public problem: PdfProblem) { super(problem) } }

export interface Piece { text: string; x: number; y: number; width: number; size: number }

/** Rebuilds table rows from loose text pieces. Wide gaps become " | " so columns stay apart. */
export function toLines(pieces: Piece[]): string[] {
  const rows: { y: number; size: number; pieces: Piece[] }[] = []
  for (const piece of pieces.filter((p) => p.text.trim()).sort((a, b) => a.y - b.y)) {
    const row = rows[rows.length - 1]
    if (row && Math.abs(piece.y - row.y) < Math.max(row.size, piece.size) * 0.45) row.pieces.push(piece)
    else rows.push({ y: piece.y, size: piece.size, pieces: [piece] })
  }
  return rows.map(({ pieces }) => {
    pieces.sort((a, b) => a.x - b.x)
    return pieces.reduce((line, p, i) => {
      if (!i) return p.text.trim()
      const prev = pieces[i - 1]
      const gap = p.x - (prev.x + prev.width)
      const spaced = /\s$/.test(prev.text) || /^\s/.test(p.text)
      return line + (gap > p.size * 0.9 ? ' | ' : gap > p.size * 0.15 || spaced ? ' ' : '') + p.text.trim()
    }, '')
  })
}

/** Runs entirely in the browser. The file is never sent anywhere. */
export async function readPdf(file: File, password?: string): Promise<{ lines: string[]; emptyPages: number[] }> {
  if (file.size > MAX_MB * 1024 * 1024) throw new PdfError('too-big')
  const data = new Uint8Array(await file.arrayBuffer())
  if (!new TextDecoder('latin1').decode(data.subarray(0, 1024)).includes('%PDF-')) throw new PdfError('not-pdf')
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')])
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const task = pdfjs.getDocument({ data, password })
  try {
    const doc = await task.promise
    if (doc.numPages > MAX_PAGES) throw new PdfError('too-long')
    const lines: string[] = [], emptyPages: number[] = []
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n)
      const view = page.getViewport({ scale: 1 })
      const { items } = await page.getTextContent()
      const pieces = items.filter((i): i is TextItem => 'str' in i).map((i) => {
        const t = pdfjs.Util.transform(view.transform, i.transform)
        return { text: i.str, x: t[4], y: t[5], width: i.width, size: Math.hypot(t[2], t[3]) || i.height || 10 }
      })
      if (pieces.reduce((sum, p) => sum + p.text.trim().length, 0) < 30) emptyPages.push(n)
      lines.push(...toLines(pieces))
    }
    if (emptyPages.length === doc.numPages) throw new PdfError('scanned')
    return { lines, emptyPages }
  } catch (e) {
    if (e instanceof PdfError) throw e
    if (e instanceof Error && e.name === 'PasswordException') throw new PdfError(password ? 'wrong-password' : 'password')
    throw new PdfError('unreadable')
  } finally {
    void task.destroy()
  }
}
