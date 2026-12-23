export type OrganId = 'thyroid' | 'heart' | 'liver' | 'pancreas' | 'kidneys' | 'blood' | 'bones'
export type Sex = 'female' | 'male'
export interface Person { id: string; name: string; /** Chooses the 3D body and typical ranges. Unset until the person picks. */ sex?: Sex }
export type PanelId = 'liver' | 'kidney' | 'blood' | 'lipids' | 'sugar' | 'thyroid' | 'vitamins'
export type Status = 'normal' | 'borderline' | 'discuss' | 'prompt'

/** Reference range printed on the lab report. Either end may be absent ("< 200"). */
export interface Range { low?: number; high?: number }

export interface Parameter {
  id: string
  name: string
  /** What it is, in two or three everyday words. */
  plain: string
  /** Other names labs print for the same test. Also what PDF extraction will match on. */
  aliases: string[]
  unit: string
  panel: PanelId
  /** First entry is the main organ; the test is listed under all of them. */
  organs: OrganId[]
  typicalRange: Range
  /** Used instead of `typicalRange` for women, where they clearly differ. */
  typicalFemale?: Range
  what: string
  high: string
  low: string
  /** Values outside these are almost certainly a typing or reading mistake. */
  plausible: [number, number]
  rules: {
    /** Above range up to (not including) this value is borderline. Default: 10% over. */
    discussAt?: number
    /** Below range down to (not including) this value is borderline. Default: 10% under. */
    discussBelow?: number
    promptAt?: number
    promptBelow?: number
    /** A low (or high) result on its own is not flagged. */
    ignoreLow?: boolean
    ignoreHigh?: boolean
    /** Percent change smaller than this is treated as ordinary variation. */
    variation: number
  }
}

export interface Result { parameterId: string; value: number; range: Range }
/** What a report said at one point in time. */
export interface Version { /** When it was saved, ISO time. Missing on reports from older app versions. */ savedAt?: string; /** YYYY-MM-DD */ date: string; lab: string; results: Result[] }
export interface Report extends Version {
  id: string
  /** Whose report it is. Missing on reports from before profiles existed, which belong to the first person. */
  person?: string
  /** Name of the original PDF, when a copy is kept on this device. */
  pdf?: string
  /** Earlier versions, newest first. */
  versions?: Version[]
}
