import { expect, it } from 'vitest'
import { search, type Entry } from './palette'

const make = (name: string, words: string[] = [], group = 'Tests'): Entry => ({ id: name, group, name, words, run: () => {} })
const list = [make('Total bilirubin'), make('ALT', ['SGPT']), make('Salt note'), make('Liver', [], 'Body')]
const names = (q: string) => search(list, q).map((e) => e.name)
it('shows everything until something is typed', () => expect(names(' ')).toHaveLength(4))
it('puts an exact name above a partial one', () => expect(names('alt')).toEqual(['ALT', 'Salt note']))
it('finds other names and needs every word', () => { expect(names('sgpt')).toEqual(['ALT']); expect(names('total bili')).toEqual(['Total bilirubin']); expect(names('total liver')).toEqual([]) })
