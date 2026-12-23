import { expect, it } from 'vitest'
import { PARAMETERS } from '../data/parameters'
import { PAGES, homeTags, landing, render, sitemap } from './render'

const site = 'https://example.com', html = PAGES.map((p) => [p.path, render(p, { site, styles: '' })] as const)
it('has one page for each test, and no two alike', () => {
  expect(PAGES).toHaveLength(PARAMETERS.length + 3)
  for (const key of ['path', 'title', 'description', 'heading'] as const) expect(new Set(PAGES.map((p) => p[key])).size).toBe(PAGES.length)
})
it('keeps titles and descriptions short enough to show in search results', () => {
  for (const p of PAGES) { expect(p.title.length, p.title).toBeLessThanOrEqual(75); expect(p.description.length, p.description).toBeLessThanOrEqual(200) }
})
it('gives every page one heading, a notice and its own address', () => {
  for (const [path, page] of html) { expect(page.match(/<h1/g), path).toHaveLength(1); expect(page).toContain('not medical advice'); expect(page).toContain(`<link rel="canonical" href="${site}${path}" />`) }
})
it('has no broken links between pages', () => {
  const paths = new Set(['/', ...PAGES.map((p) => p.path)])
  for (const [from, page] of [...html, ['/', landing()] as const]) for (const [, to] of page.matchAll(/<a [^>]*href="(\/[^"#]*)"/g)) expect(paths.has(to), `${from} links to ${to}`).toBe(true)
})
it('writes structured data that parses', () => {
  for (const page of [homeTags(site), ...html.map((h) => h[1])]) for (const [, json] of page.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)) expect(() => JSON.parse(json)).not.toThrow()
})
it('never guesses the address of the site', () => { const page = render(PAGES[0], { styles: '' }); expect(page).not.toMatch(/canonical|og:url|undefined/); expect(homeTags()).not.toContain('undefined') })
it('lists every page in the sitemap', () => expect(sitemap(site).match(/<loc>/g)).toHaveLength(PAGES.length + 1))
it('puts the landing page in plain HTML', () => { expect(landing()).toContain('See your blood test report on your body'); expect(landing()).toContain('/tests/sgpt-alt/'); expect(landing().match(/<h1/g)).toHaveLength(1) })
