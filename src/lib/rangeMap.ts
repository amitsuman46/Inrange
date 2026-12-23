import type { Range } from '../types'

/** The strip has three equal-meaning zones for every test: below, in and above its own lab range. */
export const ZONES = { low: 25, high: 75 }
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

/**
 * Places a result on a shared 0 to 100 strip, so tests with different units can be read together.
 * In range always lands from 25 to 75. Outside, the distance is how far past the limit it is:
 * the right edge means double the upper limit or more, the left edge means half the lower limit or less.
 */
export function position({ value, range: { low, high } }: { value: number; range: Range }): number {
  if (high !== undefined && value > high) return ZONES.high + clamp(value / high - 1, 0, 1) * 25
  if (low !== undefined && value < low) return ZONES.low - clamp((1 - value / low) / 0.5, 0, 1) * 25
  if (low !== undefined && high !== undefined) return ZONES.low + ((value - low) / (high - low)) * 50
  if (high !== undefined) return ZONES.low + (value / high) * 50
  return ZONES.high - clamp(low! / value, 0, 1) * 50 // "40 or more": the limit is the left edge, higher values move right
}

/** Moves marks that would overlap onto extra lanes. Lane 0 is used first. */
export function lanes(at: number[], gap: number): number[] {
  const ends: number[] = [], out = new Array<number>(at.length)
  for (const i of at.map((_, n) => n).sort((a, b) => at[a] - at[b])) {
    let lane = ends.findIndex((end) => at[i] - end >= gap)
    if (lane < 0) lane = ends.length
    ends[lane] = at[i]; out[i] = lane
  }
  return out
}
