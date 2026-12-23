import { expect, it } from 'vitest'
import { lanes, position } from './rangeMap'

it.each([
  ['at the low limit', 40, { low: 40, high: 130 }, 25], ['at the high limit', 130, { low: 40, high: 130 }, 75], ['in the middle', 85, { low: 40, high: 130 }, 50],
  ['at an upper-only limit', 45, { high: 45 }, 75], ['at a lower-only limit', 40, { low: 40 }, 25],
  ['at double the limit', 90, { high: 45 }, 100], ['far above', 9000, { high: 45 }, 100], ['at half the limit', 20, { low: 40 }, 0], ['far below', 1, { low: 40, high: 130 }, 0],
])('places a result %s', (_, value, range, x) => expect(position({ value, range })).toBeCloseTo(x))
it('keeps every in-range value inside the middle zone', () => {
  for (const [value, range] of [[1, { high: 45 }], [500, { low: 40 }], [41, { low: 40, high: 130 }]] as const) {
    expect(position({ value, range })).toBeGreaterThanOrEqual(25); expect(position({ value, range })).toBeLessThanOrEqual(75)
  }
})
it('separates marks that would overlap', () => {
  expect(lanes([10, 50, 90], 5)).toEqual([0, 0, 0])
  expect(lanes([50, 51, 52, 60], 5)).toEqual([0, 1, 2, 0])
})
