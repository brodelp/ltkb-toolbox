import { describe, expect, it } from 'vitest'
import { DEFAULT_THRESHOLD_DOSE, DEFAULT_THRESHOLD_LOGP } from './data'
import { createStubContext, type Call } from './context-stub'
import {
  createTransform,
  drawBase,
  drawGrid,
  drawRegion,
  drawThresholdLines,
} from './plot'

// 800 x 600 at dpr 2: grid left 56, right 784, top 16, bottom 552
// (728 wide, 536 high). X spans 8.8 units, Y spans 20 units.
const t = createTransform({ width: 800, height: 600, dpr: 2 })
const DEFAULT_X = Math.log10(DEFAULT_THRESHOLD_DOSE) // exactly 2
const DEFAULT_Y = DEFAULT_THRESHOLD_LOGP

const lines = (calls: Call[]) => {
  const out: { from: number[]; to: number[] }[] = []
  calls.forEach((c, i) => {
    const n = calls[i + 1]
    if (c.op === 'moveTo' && n?.op === 'lineTo') {
      out.push({ from: c.args as number[], to: n.args as number[] })
    }
  })
  return out
}
const rects = (calls: Call[]) =>
  calls.filter((c) => c.op === 'fillRect').map((c) => c.args as number[])

describe('drawThresholdLines', () => {
  it('draws the vertical line full height at x=2 and the horizontal full width at logP 3 (RO-17)', () => {
    const { ctx, calls } = createStubContext()
    drawThresholdLines(ctx, t, DEFAULT_X, DEFAULT_Y)
    const [v, h] = lines(calls)
    // px = 56 + 5/8.8 * 728 ; py = 16 + 7/20 * 536 = 203.6
    expect(v.from[0]).toBeCloseTo(469.6364, 3)
    expect(v.to[0]).toBeCloseTo(469.6364, 3)
    expect([v.from[1], v.to[1]]).toEqual([16, 552])
    expect([h.from[0], h.to[0]]).toEqual([56, 784])
    expect(h.from[1]).toBeCloseTo(203.6, 6)
    expect(h.to[1]).toBeCloseTo(203.6, 6)
    expect(lines(calls)).toHaveLength(2)
  })

  it('is dashed and restores the context so later layers are solid', () => {
    const { ctx, calls } = createStubContext()
    drawThresholdLines(ctx, t, DEFAULT_X, DEFAULT_Y)
    const ops = calls.map((c) => c.op)
    const dash = calls.findIndex((c) => c.op === 'setLineDash')
    expect(dash).toBeGreaterThanOrEqual(0)
    expect((calls[dash].args[0] as number[]).length).toBeGreaterThan(0)
    // Each line is stroked, and only after its own lineTo.
    const strokes = ops.flatMap((o, i) => (o === 'stroke' ? [i] : []))
    expect(strokes).toHaveLength(2)
    expect(strokes[0]).toBeGreaterThan(dash)
    expect(ops[strokes[0] - 1]).toBe('lineTo')
    expect(ops[strokes[1] - 1]).toBe('lineTo')
    expect(calls[strokes[0] - 1].args[0]).toBeCloseTo(469.6364, 3) // vertical
    expect(calls[strokes[1] - 1].args[1]).toBeCloseTo(203.6, 6) // horizontal
    expect(ops[ops.length - 1]).toBe('restore')
    expect(ops.indexOf('save')).toBeLessThan(dash)
  })

  it('keeps lines on the grid when a threshold is beyond the axis ranges', () => {
    const { ctx, calls } = createStubContext()
    drawThresholdLines(ctx, t, 9, -20)
    const [v, h] = lines(calls)
    expect(v.from[0]).toBe(784)
    expect(h.from[1]).toBe(552)
  })
})

describe('drawRegion', () => {
  it('fills the upper-right rectangle for the default thresholds (RO-24)', () => {
    const { ctx, calls } = createStubContext()
    drawRegion(ctx, t, DEFAULT_X, DEFAULT_Y)
    const r = rects(calls)
    expect(r).toHaveLength(1)
    // x: 469.6364 -> 784 (width 314.3636); y: 16 -> 203.6 (height 187.6)
    expect(r[0][0]).toBeCloseTo(469.6364, 3)
    expect(r[0][1]).toBe(16)
    expect(r[0][2]).toBeCloseTo(314.3636, 3)
    expect(r[0][3]).toBeCloseTo(187.6, 6)
  })

  it('is translucent', () => {
    const { ctx, calls } = createStubContext()
    drawRegion(ctx, t, DEFAULT_X, DEFAULT_Y)
    const ops = calls.map((c) => c.op)
    const fillIdx = calls.findIndex(
      (c) => c.op === 'set' && c.name === 'fillStyle',
    )
    expect(String(calls[fillIdx].args[0])).toMatch(/^rgba\(.*,\s*0?\.\d+\)$/)
    // The translucent style is set before the rect, inside save/restore.
    expect(ops.indexOf('save')).toBeLessThan(fillIdx)
    expect(fillIdx).toBeLessThan(ops.indexOf('fillRect'))
    expect(ops.indexOf('fillRect')).toBeLessThan(ops.indexOf('restore'))
  })

  it('covers the whole grid when thresholds lie below the ranges (RO-26)', () => {
    const { ctx, calls } = createStubContext()
    drawRegion(ctx, t, -10, -50)
    expect(rects(calls)).toEqual([[56, 16, 728, 536]])
  })

  it('collapses to the top-right corner when thresholds lie above the ranges, never outside the grid (RO-26)', () => {
    const { ctx, calls } = createStubContext()
    drawRegion(ctx, t, 9, 30)
    expect(rects(calls)).toEqual([[784, 16, 0, 0]])
  })

  it('clamps each threshold independently', () => {
    const { ctx, calls } = createStubContext()
    // x below range (left edge), logP 1 -> py = 16 + 9/20*536 = 257.2
    drawRegion(ctx, t, -5, 1)
    const [r] = rects(calls)
    expect(r[0]).toBe(56)
    expect(r[1]).toBe(16)
    expect(r[2]).toBe(728)
    expect(r[3]).toBeCloseTo(241.2, 6)
  })
})

describe('drawBase layer order (RO-09)', () => {
  it('draws the threshold lines straight after the grid, before the axes', () => {
    const { ctx, calls } = createStubContext()
    drawBase(ctx, t, {
      thresholdX: DEFAULT_X,
      thresholdY: DEFAULT_Y,
      points: [],
      userDrugs: [],
    })
    const g = createStubContext()
    drawGrid(g.ctx, t)
    const dash = calls.findIndex((c) => c.op === 'setLineDash')
    expect(dash).toBeGreaterThan(g.calls.length) // dashing begins right after the grid
    expect(calls.slice(0, g.calls.length)).toEqual(g.calls)
    expect(calls[g.calls.length].op).toBe('save')
  })

  it('draws the region after the points and before the legend, which is last (RO-09, RO-23)', () => {
    const { ctx, calls } = createStubContext()
    const mostPoint = {
      id: 1,
      ltkbId: 'LT1',
      name: 'm',
      cls: 'most' as const,
      dose: 10,
      logP: 5,
      x: 1,
      y: 5,
    }
    drawBase(ctx, t, {
      thresholdX: DEFAULT_X,
      thresholdY: DEFAULT_Y,
      points: [mostPoint],
      userDrugs: [{ x: 3, y: 6 }],
    })
    const ops = calls.map((c) => c.op)
    const region = ops.indexOf('fillRect')
    expect(calls.filter((c) => c.op === 'fillRect')).toHaveLength(1)
    // Everything drawn as data (every fill of a marker, bar the legend's two) is before the region.
    const fills = ops.flatMap((o, i) => (o === 'fill' ? [i] : []))
    expect(fills).toHaveLength(4) // point, user drug, two legend markers
    expect(fills[0]).toBeLessThan(region)
    expect(fills[1]).toBeLessThan(region)
    expect(fills[2]).toBeGreaterThan(region)
    expect(fills[3]).toBeGreaterThan(region)
    // After the region only the legend is drawn: its two labels are the last text.
    const texts = calls.flatMap((c, i) => (c.op === 'fillText' ? [i] : []))
    const after = texts.filter((i) => i > region).map((i) => calls[i].args[0])
    expect(after).toEqual(['Most-DILI Concern', 'No-DILI Concern'])
    // The axes' text is all before the region.
    expect(texts.filter((i) => i < region)).toHaveLength(texts.length - 2)
    expect(ops.lastIndexOf('fillText')).toBeGreaterThan(region)
  })
})
