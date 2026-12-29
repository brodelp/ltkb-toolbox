// @vitest-environment node
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_THRESHOLD_DOSE,
  DEFAULT_THRESHOLD_LOGP,
  MISSING,
  X_RANGE,
  Y_RANGE,
  buildRo2Data,
  describeCounts,
  classifyDili,
  inPlottedRange,
  inRegion,
  inRegionPlotted,
  sides,
  sidesPlotted,
  type Ro2Counts,
  type RawDrug,
} from './data'

function drug(over: Partial<RawDrug> = {}): RawDrug {
  return {
    LTKBID: 1,
    LTKBID1: 'LT00001',
    Name: 'test',
    DOSE: 100,
    ALOGP: 2.5,
    vDILI: 'vMost-DILI-Concern',
    RM: 'NA',
    ...over,
  }
}

describe('classifyDili (RO-04)', () => {
  it('recognises the two values', () => {
    expect(classifyDili('vMost-DILI-Concern')).toBe('most')
    expect(classifyDili('vNo-DILI-Concern')).toBe('no')
  })
  it('matches case-insensitively on a substring', () => {
    expect(classifyDili('xxmost-dili')).toBe('most')
    expect(classifyDili('NO-DILI')).toBe('no')
  })
  it('ignores anything else, including a missing value', () => {
    expect(classifyDili('Ambiguous-DILI-Concern')).toBeNull()
    expect(classifyDili(undefined)).toBeNull()
    expect(classifyDili(null)).toBeNull()
    expect(classifyDili('')).toBeNull()
  })
})

describe('buildRo2Data rules', () => {
  it('RO-05: plots at log10(dose) and logP, keeping raw values', () => {
    const { plotted } = buildRo2Data([
      drug({ Name: 'mitotane', DOSE: 10000, ALOGP: 5.745 }),
    ])
    expect(plotted).toHaveLength(1)
    expect(plotted[0]).toMatchObject({
      name: 'mitotane',
      x: 4,
      y: 5.745,
      dose: 10000,
      logP: 5.745,
    })
  })

  it('RO-01: a missing dose is not drawn but still counts in its class', () => {
    const d = buildRo2Data([drug({ DOSE: MISSING, ALOGP: 2.5 })])
    expect(d.plotted).toHaveLength(0)
    expect(d.counts.byClass.most).toBe(1)
    expect(d.counts.missingDose).toBe(1)
  })

  it('RO-01: a missing logP is not drawn', () => {
    const d = buildRo2Data([drug({ Name: 'ferumoxsil', ALOGP: MISSING })])
    expect(d.plotted).toHaveLength(0)
    expect(d.counts.missingLogP).toBe(1)
    expect(d.counts.byClass.most).toBe(1)
  })

  it('RO-01: the sentinel is tested before any arithmetic', () => {
    // log10(-99999) is NaN, which would also be skipped; the point is that it
    // is reported as "missing", not as an out-of-range value.
    const d = buildRo2Data([drug({ DOSE: MISSING })])
    expect(d.counts.missingDose).toBe(1)
    expect(d.counts.doseOutOfRange).toBe(0)
  })

  it('RO-04: unrecognised or missing DILI values are ignored', () => {
    const d = buildRo2Data([
      drug({ vDILI: 'Ambiguous-DILI-Concern' }),
      drug({ vDILI: undefined }),
    ])
    expect(d.plotted).toHaveLength(0)
    expect(d.counts.unclassified).toBe(2)
    expect(d.counts.byClass).toEqual({ most: 0, no: 0 })
  })

  it('RO-06: a point keeps its own fields after a skipped drug', () => {
    const d = buildRo2Data([
      drug({ LTKBID: 1, Name: 'skipped', DOSE: MISSING }),
      drug({ LTKBID: 2, Name: 'mitotane', DOSE: 10000, ALOGP: 5.745 }),
    ])
    expect(d.plotted).toHaveLength(1)
    expect(d.plotted[0].name).toBe('mitotane')
    expect(d.plotted[0].id).toBe(2)
  })

  it('RO-07: a logP outside the axis is skipped, not clamped', () => {
    const d = buildRo2Data([
      drug({ Name: 'sucralfate', ALOGP: 10.5 }),
      drug({ ALOGP: -10.5 }),
    ])
    expect(d.plotted).toHaveLength(0)
    expect(d.counts.logPOutOfRange).toBe(2)
  })

  it('RO-07: the bounds are inclusive', () => {
    const d = buildRo2Data([
      drug({ DOSE: 0.001, ALOGP: Y_RANGE[0] }),
      drug({ DOSE: 10 ** X_RANGE[1], ALOGP: Y_RANGE[1] }),
    ])
    expect(d.plotted).toHaveLength(2)
    expect(d.plotted[0].x).toBe(-3)
  })

  it('RO-07: a dose that gives a non-finite or out-of-range x is skipped', () => {
    const d = buildRo2Data([
      drug({ DOSE: 0 }),
      drug({ DOSE: -5 }),
      drug({ DOSE: 1e9 }),
      drug({ DOSE: 0.0001 }),
    ])
    expect(d.plotted).toHaveLength(0)
    expect(d.counts.doseOutOfRange).toBe(4)
  })

  it('exclusion reasons are disjoint and add up', () => {
    const d = buildRo2Data([
      drug(),
      drug({ DOSE: MISSING, ALOGP: MISSING }),
      drug({ ALOGP: MISSING }),
      drug({ ALOGP: 50 }),
      drug({ DOSE: 0 }),
      drug({ vDILI: 'x' }),
    ])
    const c = d.counts
    expect(c.total).toBe(6)
    expect(c.plotted).toBe(1)
    expect(c.missingDose).toBe(1)
    expect(c.missingLogP).toBe(1)
    expect(c.logPOutOfRange).toBe(1)
    expect(c.doseOutOfRange).toBe(1)
    expect(c.unclassified).toBe(1)
    expect(
      c.plotted +
        c.missingDose +
        c.missingLogP +
        c.doseOutOfRange +
        c.logPOutOfRange +
        c.unclassified,
    ).toBe(c.total)
  })
})

interface QuadrantCounts {
  upperRight: number
  upperLeft: number
  lowerRight: number
  lowerLeft: number
}

/** Test helper: counts per class and quadrant, built on the shipped `sides`. */
function countQuadrants(
  plotted: readonly { x: number; y: number; cls: 'most' | 'no' }[],
  thresholdDose: number,
  thresholdLogP: number,
): Record<'most' | 'no', QuadrantCounts> {
  const zero = (): QuadrantCounts => ({
    upperRight: 0,
    upperLeft: 0,
    lowerRight: 0,
    lowerLeft: 0,
  })
  const out = { most: zero(), no: zero() }
  for (const p of plotted) {
    const { right, upper } = sides(p, thresholdDose, thresholdLogP)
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

describe('inRegion', () => {
  const at = (dose: number, logP: number) => ({
    x: Math.log10(dose),
    y: logP,
  })
  it('counts a dose exactly at the threshold as inside', () => {
    expect(inRegion(at(100, 4), 100, 3)).toBe(true)
  })
  it('counts a logP exactly at the threshold as inside', () => {
    expect(inRegion(at(1000, 3), 100, 3)).toBe(true)
  })
  it('is outside on the low side of either threshold', () => {
    expect(inRegion(at(99, 4), 100, 3)).toBe(false)
    expect(inRegion(at(1000, 2.9), 100, 3)).toBe(false)
    expect(inRegion(at(99, 2.9), 100, 3)).toBe(false)
  })
  it('is inside well beyond both thresholds', () => {
    expect(inRegion(at(5000, 8), 100, 3)).toBe(true)
  })
})
describe('quadrant counts at moved thresholds', () => {
  const { plotted } = buildRo2Data([
    drug({ DOSE: 100, ALOGP: 4 }), // dose exactly at threshold: inside
    drug({ DOSE: 99, ALOGP: 4 }),
    drug({ DOSE: 1000, ALOGP: 1 }),
    drug({ DOSE: 1, ALOGP: 1 }),
  ])
  it('counts a dose at the threshold as inside', () => {
    const q = countQuadrants(plotted, 100, 3)
    expect(q.most).toEqual({
      upperRight: 1,
      upperLeft: 1,
      lowerRight: 1,
      lowerLeft: 1,
    })
  })
  it('follows moved thresholds', () => {
    const q = countQuadrants(plotted, 10, 0)
    expect(q.most.upperRight).toBe(3)
    expect(q.most.upperLeft).toBe(1)
  })
})

describe('the reference dataset', () => {
  const FILE = fileURLToPath(
    new URL('../../../../data/ro2.json', import.meta.url),
  )
  const raw = JSON.parse(readFileSync(FILE, 'utf8')) as { Drugs: RawDrug[] }
  const data = buildRo2Data(raw.Drugs)

  it('has 504 drugs of which 329 are plotted', () => {
    expect(data.counts.total).toBe(504)
    expect(data.counts.plotted).toBe(329)
    expect(data.plotted).toHaveLength(329)
  })

  it('plots 166 Most-DILI and 163 No-DILI', () => {
    const most = data.plotted.filter((p) => p.cls === 'most').length
    const no = data.plotted.filter((p) => p.cls === 'no').length
    expect(most).toBe(166)
    expect(no).toBe(163)
  })

  it('reproduces the section 2.6 quadrant counts at the defaults', () => {
    const q = countQuadrants(
      data.plotted,
      DEFAULT_THRESHOLD_DOSE,
      DEFAULT_THRESHOLD_LOGP,
    )
    expect(q.most).toEqual({
      upperRight: 71,
      upperLeft: 15,
      lowerRight: 64,
      lowerLeft: 16,
    })
    expect(q.no).toEqual({
      upperRight: 9,
      upperLeft: 47,
      lowerRight: 55,
      lowerLeft: 52,
    })
  })

  it('counts the 21 drugs at exactly 100 mg as inside the region', () => {
    const at100 = data.plotted.filter((p) => p.dose === 100)
    expect(at100).toHaveLength(21)
    for (const p of at100) expect(p.x).toBe(2)
    // With the logP threshold at the bottom of the axis, only the dose side matters.
    for (const p of at100) expect(inRegion(p, 100, Y_RANGE[0])).toBe(true)
    const inside = at100.filter((p) =>
      inRegion(p, DEFAULT_THRESHOLD_DOSE, Y_RANGE[0]),
    )
    expect(inside).toHaveLength(21)
  })

  it('still plots the drug at exactly x = -3', () => {
    const edge = data.plotted.filter((p) => p.x === -3)
    expect(edge).toHaveLength(1)
    expect(edge[0].dose).toBe(0.001)
  })

  it('accounts for the exclusions as three disjoint numbers', () => {
    expect(data.counts.missingDose).toBe(170)
    expect(data.counts.missingLogP).toBe(1)
    expect(data.counts.logPOutOfRange).toBe(4)
    expect(data.counts.doseOutOfRange).toBe(0)
    expect(data.counts.unclassified).toBe(0)
  })

  it('names the excluded drugs', () => {
    const names = (pick: (d: (typeof data.excluded)[number]) => boolean) =>
      data.excluded
        .filter(pick)
        .map((d) => d.name)
        .sort()
    expect(names((d) => d.reason === 'missingLogP')).toEqual(['ferumoxsil'])
    expect(names((d) => d.reason === 'logPOutOfRange')).toEqual([
      'colistimethate',
      'phytonadione',
      'secretin',
      'sucralfate',
    ])
  })

  it('counts every drug in its class, plotted or not', () => {
    expect(data.counts.byClass.most + data.counts.byClass.no).toBe(504)
  })
})

describe('plotted-space comparison (R21)', () => {
  it('compares against thresholdX directly, inclusive on both axes', () => {
    const p = { x: 2, y: 3 }
    expect(sidesPlotted(p, 2, 3)).toEqual({ right: true, upper: true })
    expect(sidesPlotted(p, 2.0000001, 3)).toEqual({ right: false, upper: true })
    expect(sidesPlotted(p, 2, 3.0000001)).toEqual({ right: true, upper: false })
    expect(inRegionPlotted(p, 2, 3)).toBe(true)
    expect(inRegionPlotted(p, 2.0000001, 3)).toBe(false)
  })

  it('is the same comparison the dose-taking entry points use', () => {
    for (const dose of [0.001, 1, 7, 100, 250, 99999]) {
      const p = { x: Math.log10(dose), y: 1 }
      expect(sidesPlotted(p, Math.log10(dose), 1)).toEqual(sides(p, dose, 1))
      expect(inRegionPlotted(p, Math.log10(dose), 1)).toBe(inRegion(p, dose, 1))
    }
  })
})

describe('inPlottedRange', () => {
  it('accepts both ends of both ranges (inclusive)', () => {
    expect(inPlottedRange(X_RANGE[0], Y_RANGE[0])).toBe(true)
    expect(inPlottedRange(X_RANGE[1], Y_RANGE[1])).toBe(true)
  })
  it('rejects just past either end, on either axis', () => {
    expect(inPlottedRange(X_RANGE[0] - 1e-9, 0)).toBe(false)
    expect(inPlottedRange(X_RANGE[1] + 1e-9, 0)).toBe(false)
    expect(inPlottedRange(0, Y_RANGE[0] - 1e-9)).toBe(false)
    expect(inPlottedRange(0, Y_RANGE[1] + 1e-9)).toBe(false)
  })
  it('rejects a value that is not finite', () => {
    expect(inPlottedRange(NaN, 0)).toBe(false)
    expect(inPlottedRange(-Infinity, 0)).toBe(false)
    expect(inPlottedRange(0, Infinity)).toBe(false)
  })
})

describe('describeCounts (RO-08)', () => {
  const counts = (over: Partial<Ro2Counts> = {}): Ro2Counts => ({
    total: 20,
    plotted: 20,
    missingDose: 0,
    missingLogP: 0,
    doseOutOfRange: 0,
    logPOutOfRange: 0,
    unclassified: 0,
    byClass: { most: 0, no: 0 },
    ...over,
  })

  it('states plotted out of total, and each reason that applies', () => {
    expect(
      describeCounts(
        counts({
          plotted: 9,
          total: 12,
          missingDose: 1,
          missingLogP: 1,
          logPOutOfRange: 1,
        }),
      ),
    ).toBe(
      '9 of 12 drugs are plotted. Of the rest, 1 has no daily dose, 1 has no logP, and 1 has a logP outside the plotted range.',
    )
  })

  it('reads every figure from the counts, not from fixed numbers', () => {
    const text = describeCounts(
      counts({ plotted: 7, total: 30, missingDose: 20, logPOutOfRange: 3 }),
    )
    expect(text).toBe(
      '7 of 30 drugs are plotted. Of the rest, 20 have no daily dose and 3 have a logP outside the plotted range.',
    )
  })

  it('names the other two reasons when they apply', () => {
    expect(
      describeCounts(
        counts({ plotted: 17, doseOutOfRange: 2, unclassified: 1 }),
      ),
    ).toBe(
      '17 of 20 drugs are plotted. Of the rest, 2 have a daily dose outside the plotted range and 1 has a DILI concern value in neither class.',
    )
  })

  it('says so plainly when nothing is left out, or there is nothing', () => {
    expect(describeCounts(counts())).toBe('All 20 drugs are plotted.')
    expect(describeCounts(counts({ total: 1, plotted: 1 }))).toBe(
      'The one drug in the dataset is plotted.',
    )
    expect(describeCounts(counts({ total: 0, plotted: 0 }))).toBe(
      'The dataset has no drugs.',
    )
  })

  it('states the reference dataset: 329 of 504, 170 / 1 / 4', () => {
    const file = fileURLToPath(
      new URL('../../../../data/ro2.json', import.meta.url),
    )
    const { Drugs } = JSON.parse(readFileSync(file, 'utf8')) as {
      Drugs: RawDrug[]
    }
    expect(describeCounts(buildRo2Data(Drugs).counts)).toBe(
      '329 of 504 drugs are plotted. Of the rest, 170 have no daily dose, 1 has no logP, and 4 have a logP outside the plotted range.',
    )
  })
})
