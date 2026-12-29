import { describe, expect, it } from 'vitest'
import { createStubContext, type Call } from './context-stub'
import {
  createTransform,
  drawClassPoints,
  drawCrosshair,
  drawOverlay,
  drawRing,
  drawThresholdLines,
  drawUserDrugs,
} from './plot'

const t = createTransform({ width: 800, height: 600, dpr: 2 })
const ops = (calls: Call[], op: string) => calls.filter((c) => c.op === op)
const sets = (calls: Call[], name: string) =>
  calls.filter((c) => c.op === 'set' && c.name === name).map((c) => c.args[0])

const POINT = { x: 1, y: 2 }
const { px, py } = t.toPixel(POINT.x, POINT.y)

describe('drawCrosshair (RO-27)', () => {
  const at = { px: 300, py: 250 }

  it('draws one vertical and one horizontal line, each across the full grid', () => {
    const { ctx, calls } = createStubContext()
    drawCrosshair(ctx, t, at)
    expect(ops(calls, 'moveTo').map((c) => c.args)).toEqual([
      [at.px, t.grid.top],
      [t.grid.left, at.py],
    ])
    expect(ops(calls, 'lineTo').map((c) => c.args)).toEqual([
      [at.px, t.grid.bottom],
      [t.grid.right, at.py],
    ])
    expect(ops(calls, 'stroke')).toHaveLength(2)
    expect(ops(calls, 'fill')).toHaveLength(0)
  })

  it('is solid and not dashed, and says so explicitly', () => {
    const { ctx, calls } = createStubContext()
    drawCrosshair(ctx, t, at)
    const dashes = ops(calls, 'setLineDash').map((c) => c.args[0])
    expect(dashes).toEqual([[]])
    // The dash is set before the first stroke it governs.
    const dashAt = calls.findIndex((c) => c.op === 'setLineDash')
    const strokeAt = calls.findIndex((c) => c.op === 'stroke')
    expect(dashAt).toBeLessThan(strokeAt)
  })

  it('differs from the dashed threshold lines by more than colour', () => {
    const cross = createStubContext()
    drawCrosshair(cross.ctx, t, at)
    const thr = createStubContext()
    drawThresholdLines(thr.ctx, t, 0, 0)
    const thrDash = ops(thr.calls, 'setLineDash')[0].args[0] as number[]
    const crossDash = ops(cross.calls, 'setLineDash')[0].args[0] as number[]
    expect(thrDash.length).toBeGreaterThan(0)
    expect(crossDash).toHaveLength(0)
    expect(sets(cross.calls, 'lineWidth')[0]).not.toBe(
      sets(thr.calls, 'lineWidth')[0],
    )
    expect(sets(cross.calls, 'strokeStyle')[0]).not.toBe(
      sets(thr.calls, 'strokeStyle')[0],
    )
  })

  it('is bracketed by save and restore so its styles do not leak', () => {
    const { ctx, calls } = createStubContext()
    drawCrosshair(ctx, t, at)
    expect(calls[0].op).toBe('save')
    expect(calls[calls.length - 1].op).toBe('restore')
  })
})

describe('drawRing (RO-45)', () => {
  const ringCalls = (kind: 'most' | 'no' | 'user') => {
    const { ctx, calls } = createStubContext()
    drawRing(ctx, t, { ...POINT, kind })
    return calls
  }
  const markerCalls = (kind: 'most' | 'no' | 'user') => {
    const { ctx, calls } = createStubContext()
    if (kind === 'user') drawUserDrugs(ctx, t, [POINT])
    else drawClassPoints(ctx, t, [{ ...fakeDrug, ...POINT, cls: kind }], kind)
    return calls
  }
  const fakeDrug = {
    id: 1,
    ltkbId: 'LT1',
    name: 'd',
    cls: 'most' as const,
    dose: 10,
    logP: 2,
    x: 1,
    y: 2,
  }

  it.each(['most', 'no', 'user'] as const)(
    'is an outline only for %s: stroked, never filled',
    (kind) => {
      const calls = ringCalls(kind)
      expect(ops(calls, 'stroke')).toHaveLength(1)
      expect(ops(calls, 'fill')).toHaveLength(0)
      expect(ops(calls, 'fillRect')).toHaveLength(0)
      expect(ops(calls, 'fillText')).toHaveLength(0)
    },
  )

  it('is a circle, centred on the point and larger, for a Most-DILI point', () => {
    const ring = ops(ringCalls('most'), 'arc')[0].args
    const marker = ops(markerCalls('most'), 'arc')[0].args
    expect(ring.slice(0, 2)).toEqual([px, py])
    expect(ring[2] as number).toBeGreaterThan(marker[2] as number)
  })

  it('is a square, centred on the point and larger, for a No-DILI point', () => {
    const ring = ops(ringCalls('no'), 'rect')[0].args as number[]
    const marker = ops(markerCalls('no'), 'rect')[0].args as number[]
    expect(ring[0] + ring[2] / 2).toBe(px)
    expect(ring[1] + ring[3] / 2).toBe(py)
    expect(ring[2]).toBeGreaterThan(marker[2])
    expect(ring[3]).toBeGreaterThan(marker[3])
  })

  it('is a diamond, centred on the point and larger, for a user drug', () => {
    const corners = (calls: Call[]) =>
      [...ops(calls, 'moveTo'), ...ops(calls, 'lineTo')].map(
        (c) => c.args as number[],
      )
    const ringCorners = corners(ringCalls('user'))
    const markerCorners = corners(markerCalls('user'))
    expect(ringCorners).toHaveLength(4)
    expect(ops(ringCalls('user'), 'closePath')).toHaveLength(1)
    const top = (cs: number[][]) => Math.min(...cs.map((c) => c[1]))
    const bottom = (cs: number[][]) => Math.max(...cs.map((c) => c[1]))
    expect((top(ringCorners) + bottom(ringCorners)) / 2).toBe(py)
    const left = Math.min(...ringCorners.map((c) => c[0]))
    const right = Math.max(...ringCorners.map((c) => c[0]))
    expect((left + right) / 2).toBe(px)
    expect(bottom(ringCorners) - top(ringCorners)).toBeGreaterThan(
      bottom(markerCorners) - top(markerCorners),
    )
  })

  it.each(['most', 'no', 'user'] as const)(
    'matches the class colour of its marker for %s',
    (kind) => {
      const ring = sets(ringCalls(kind), 'strokeStyle')[0]
      const markerFill = sets(markerCalls(kind), 'fillStyle')[0]
      expect(ring).toBe(markerFill)
    },
  )

  it('is bracketed by save and restore', () => {
    const calls = ringCalls('most')
    expect(calls[0].op).toBe('save')
    expect(calls[calls.length - 1].op).toBe('restore')
  })
})

describe('drawOverlay', () => {
  it('draws rings first, then the crosshair on top', () => {
    const { ctx, calls } = createStubContext()
    drawOverlay(ctx, t, {
      crosshair: { px: 300, py: 250 },
      rings: [{ ...POINT, kind: 'most' }],
    })
    const arc = calls.findIndex((c) => c.op === 'arc')
    const vertical = calls.findIndex(
      (c) => c.op === 'moveTo' && c.args[0] === 300,
    )
    expect(arc).toBeGreaterThan(-1)
    expect(arc).toBeLessThan(vertical)
  })

  it('draws no crosshair when there is none', () => {
    const { ctx, calls } = createStubContext()
    drawOverlay(ctx, t, { crosshair: null, rings: [] })
    expect(calls).toHaveLength(0)
  })

  it('draws the base never: no text, no region, no fill', () => {
    const { ctx, calls } = createStubContext()
    drawOverlay(ctx, t, {
      crosshair: { px: 300, py: 250 },
      rings: [{ ...POINT, kind: 'no' }],
    })
    for (const op of ['fill', 'fillRect', 'fillText', 'clearRect']) {
      expect(ops(calls, op)).toHaveLength(0)
    }
  })
})
