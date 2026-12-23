/** Keeps original PDFs in this browser (IndexedDB), separate from the numbers. */
const open = () => new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open('human-anatomy', 1)
  r.onupgradeneeded = () => r.result.createObjectStore('pdfs')
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error)
})
async function run<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((ok, no) => {
      const t = db.transaction('pdfs', mode), r = work(t.objectStore('pdfs'))
      t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error)
    })
  } finally { db.close() }
}
export const keepPdf = (id: string, file: Blob) => run('readwrite', (s) => s.put(file, id))
export const getPdf = (id: string) => run<Blob | undefined>('readonly', (s) => s.get(id))
/** Removes copies whose report is gone. */
export async function tidyPdfs(keep: string[]) {
  for (const id of await run('readonly', (s) => s.getAllKeys())) if (!keep.includes(String(id))) await run('readwrite', (s) => s.delete(id))
}
