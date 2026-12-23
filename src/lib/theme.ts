export type Theme = 'light' | 'dark'
const KEY = 'human-anatomy.theme.v1'
const system = (): Theme => (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')

export const currentTheme = (): Theme => (document.documentElement.dataset.theme as Theme | undefined) ?? system()
export function restoreTheme() {
  try { const t = localStorage.getItem(KEY); if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t } catch { /* follow the device */ }
}
/** Switches the theme. Choosing what the device already uses goes back to following it. */
export function switchTheme(): Theme {
  const next: Theme = currentTheme() === 'dark' ? 'light' : 'dark', follow = next === system()
  if (follow) delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = next
  try { if (follow) localStorage.removeItem(KEY); else localStorage.setItem(KEY, next) } catch { /* lasts until reload */ }
  return next
}
