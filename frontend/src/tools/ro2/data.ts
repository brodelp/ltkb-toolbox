/**
 * The RO2 dataset: classes, plotted coordinates and counts (RO-01, RO-04 to
 * RO-08, design D4).
 *
 * `buildRo2Data` is a pure function of the parsed dataset. `fetchRo2Drugs` is
 * the only part that touches the network, kept apart so the rules can be
 * tested without one.
 */

/** One record of the dataset file, as served by `GET /api/ro2/drugs`. */
export interface RawDrug {
  LTKBID: number
  LTKBID1: string
  Name: string
  /** Daily dose in mg. */
  DOSE: number
  /** The logP. */
  ALOGP: number
  /** DILI concern, for example `vMost-DILI-Concern`. */
  vDILI?: string | null
  RM?: string
}

export interface RawDataset {
  Drugs: RawDrug[]
}

/** The number the dataset uses for "not available" (RO-01). */
export const MISSING = -99999

/** Fixed axis ranges, inclusive (RO-07, design D4). x is log10(dose in mg). */
export const X_RANGE = [-3, 5.8] as const
export const Y_RANGE = [-10, 10] as const

/** Default thresholds: dose 100 mg, logP 3. */
export const DEFAULT_THRESHOLD_DOSE = 100
export const DEFAULT_THRESHOLD_LOGP = 3

export type Ro2Class = 'most' | 'no'

/** A drug that is drawn: its own fields travel with its coordinates (RO-06). */
export interface PlottedDrug {
  id: number
  ltkbId: string
  name: string
  cls: Ro2Class
  /** Raw dose in mg, kept for display. */
  dose: number
  /** Raw logP, kept for display. */
  logP: number
  /** log10(dose). */
  x: number
  /** logP. */
  y: number
}

export type ExclusionReason =
  | 'missingDose'
  | 'missingLogP'
  | 'doseOutOfRange'
  | 'logPOutOfRange'
  | 'unclassified'

export interface ExcludedDrug {
  id: number
  name: string
  reason: ExclusionReason
}

/**
 * Counts for RO-08. The five reasons are disjoint: each excluded drug has
 * exactly one, taken in the order of the fields below, so
 * `plotted` plus the reasons add up to `total`.
 */
export interface Ro2Counts {
  total: number
  plotted: number
  /** Dose is the -99999 sentinel. */
  missingDose: number
  /** Dose present, logP is the sentinel. */
  missingLogP: number
  /** Dose present and logP present, but log10(dose) is not finite or outside its range. */
  doseOutOfRange: number
  /** Dose and logP present, logP outside its range. */
  logPOutOfRange: number
  /** Valid coordinates but a DILI value in neither class. */
  unclassified: number
  /** Every drug in its class, drawn or not (RO-01). */
  byClass: Record<Ro2Class, number>
}

export interface Ro2Data {
  /** The drawable drugs, in dataset order. */
  plotted: PlottedDrug[]
  excluded: ExcludedDrug[]
  counts: Ro2Counts
}

/** Classifies a DILI concern value by case-insensitive substring (RO-04). */
export function classifyDili(
  value: string | null | undefined,
): Ro2Class | null {
  if (typeof value !== 'string') return null
  const v = value.toUpperCase()
  if (v.includes('MOST-DILI')) return 'most'
  if (v.includes('NO-DILI')) return 'no'
  return null
}

function inRange(v: number, [lo, hi]: readonly [number, number]): boolean {
  return Number.isFinite(v) && v >= lo && v <= hi
}

/**
 * Turns the parsed dataset into classes, plotted points and counts.
 *
 * The sentinel is tested explicitly before any arithmetic (RO-01). A drug is
 * drawable only when x and y are finite and inside the inclusive axis ranges
 * (RO-07).
 */
export function buildRo2Data(drugs: readonly RawDrug[]): Ro2Data {
  const plotted: PlottedDrug[] = []
  const excluded: ExcludedDrug[] = []
  const counts: Ro2Counts = {
    total: drugs.length,
    plotted: 0,
    missingDose: 0,
    missingLogP: 0,
    doseOutOfRange: 0,
    logPOutOfRange: 0,
    unclassified: 0,
    byClass: { most: 0, no: 0 },
  }

  for (const d of drugs) {
    const cls = classifyDili(d.vDILI)
    if (cls) counts.byClass[cls] += 1

    let reason: ExclusionReason | null = null
    let x = NaN
    if (d.DOSE === MISSING) reason = 'missingDose'
    else if (d.ALOGP === MISSING) reason = 'missingLogP'
    else {
      x = Math.log10(d.DOSE)
      if (!inRange(x, X_RANGE)) reason = 'doseOutOfRange'
      else if (!inRange(d.ALOGP, Y_RANGE)) reason = 'logPOutOfRange'
      else if (!cls) reason = 'unclassified'
    }

    if (reason || !cls) {
      const why = reason ?? 'unclassified'
      counts[why] += 1
      excluded.push({ id: d.LTKBID, name: d.Name, reason: why })
      continue
    }
    plotted.push({
      id: d.LTKBID,
      ltkbId: d.LTKBID1,
      name: d.Name,
      cls,
      dose: d.DOSE,
      logP: d.ALOGP,
      x,
      y: d.ALOGP,
    })
  }
  counts.plotted = plotted.length
  return { plotted, excluded, counts }
}

/**
 * True when a point is inside the high-risk region: at or beyond both
 * thresholds. Compared in plotted space, so the plot and the table agree
 * (design D4); `log10(100)` is exactly 2, so a dose of 100 is inside.
 */
export function inRegion(
  p: { x: number; y: number },
  thresholdDose: number,
  thresholdLogP: number,
): boolean {
  return p.x >= Math.log10(thresholdDose) && p.y >= thresholdLogP
}

export interface QuadrantCounts {
  upperRight: number
  upperLeft: number
  lowerRight: number
  lowerLeft: number
}

/**
 * Counts plotted drugs per class and quadrant for the given thresholds.
 * Right means dose >= threshold, upper means logP >= threshold.
 */
export function countQuadrants(
  plotted: readonly { x: number; y: number; cls: Ro2Class }[],
  thresholdDose: number,
  thresholdLogP: number,
): Record<Ro2Class, QuadrantCounts> {
  const zero = (): QuadrantCounts => ({
    upperRight: 0,
    upperLeft: 0,
    lowerRight: 0,
    lowerLeft: 0,
  })
  const out = { most: zero(), no: zero() }
  const tx = Math.log10(thresholdDose)
  for (const p of plotted) {
    const right = p.x >= tx
    const upper = p.y >= thresholdLogP
    const key = upper
      ? right
        ? 'upperRight'
        : 'upperLeft'
      : right
        ? 'lowerRight'
        : 'lowerLeft'
    out[p.cls][key] += 1
  }
  return out
}

/** Fetches the dataset from the backend. */
export async function fetchRo2Drugs(): Promise<RawDrug[]> {
  const response = await fetch('/api/ro2/drugs')
  if (!response.ok) throw new Error(`drugs request failed: ${response.status}`)
  const body = (await response.json()) as RawDataset
  if (!body || !Array.isArray(body.Drugs))
    throw new Error('drugs response has no Drugs list')
  return body.Drugs
}
