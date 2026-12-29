import { describe, expect, it } from 'vitest'
import type { PlottedDrug, Ro2Class } from './data'
import { createStubContext, type Call } from './context-stub'
import {
  CLASS_SHAPE,
  LEGEND_ENTRIES,
  createTransform,
  drawBase,
  drawClassPoints,
  drawLegend,
  drawUserDrugs,
} from './plot'

const t = createTransform({ width: 800, height: 600, dpr: 2 })

const drug = (
  id: number,
  cls: Ro2Class,
  x: number,
  y: number,
): PlottedDrug => ({
  id,
  ltkbId: `LT${id}`,
  name: `d${id}`,
  cls,
  dose: 10 ** x,
  logP: y,
  x,
  y,
})
// Dataset order deliberately puts No-DILI first, so grouping by class is real.
const NO_A = drug(1, 'no', 1, -4)
const MOST_A = drug(2, 'most', 3, 5)
const NO_B = drug(3, 'no', -1, 7)
const MOST_B = drug(4, 'most', 4, -6)
const POINTS = [NO_A, MOST_A, NO_B, MOST_B]
const USER = { x: 2.5, y: 1 }

const at = (p: { x: number; y: number }) => t.toPixel(p.x, p.y)
const ops = (calls: Call[], op: string) => calls.filter((c) => c.op === op)
const idx = (calls: Call[], pred: (c: Call) => boolean) => calls.findIndex(pred)

const arcAt = (calls: Call[], p: { x: number; y: number }) =>
  idx(calls, (c) => {
    const { px, py } = at(p)
    return c.op === 'arc' && c.args[0] === px && c.args[1] === py
  })
const rectAt = (calls: Call[], p: { x: number; y: number }) =>
  idx(calls, (c) => {
    const { px, py } = at(p)
    return (
      c.op === 'rect' &&
      (c.args[0] as number) + (c.args[2] as number) / 2 === px &&
      (c.args[1] as number) + (c.args[3] as number) / 2 === py
    )
  })
describe('drawClassPoints', () => {
  it('draws each Most-DILI point as a filled, outlined circle and nothing else', () => {
    const { ctx, calls } = createStubContext()
    drawClassPoints(ctx, t, POINTS, 'most')
    expect(ops(calls, 'arc')).toHaveLength(2)
    expect(ops(calls, 'fill')).toHaveLength(2)
    expect(ops(calls, 'stroke')).toHaveLength(2)
    expect(ops(calls, 'rect')).toHaveLength(0)
    expect(arcAt(calls, MOST_A)).toBeGreaterThan(-1)
    expect(arcAt(calls, MOST_B)).toBeGreaterThan(-1)
    // Each marker is begin, arc, fill, stroke in that order.
    const seq = calls.filter((c) =>
      ['beginPath', 'arc', 'fill', 'stroke'].includes(c.op),
    )
    expect(seq.map((c) => c.op)).toEqual([
      'beginPath',
      'arc',
      'fill',
      'stroke',
      'beginPath',
      'arc',
      'fill',
      'stroke',
    ])
  })

  it('draws each No-DILI point as a filled, outlined square and nothing else', () => {
    const { ctx, calls } = createStubContext()
    drawClassPoints(ctx, t, POINTS, 'no')
    expect(ops(calls, 'rect')).toHaveLength(2)
    expect(ops(calls, 'fill')).toHaveLength(2)
    expect(ops(calls, 'stroke')).toHaveLength(2)
    expect(ops(calls, 'arc')).toHaveLength(0)
    expect(rectAt(calls, NO_A)).toBeGreaterThan(-1)
    expect(rectAt(calls, NO_B)).toBeGreaterThan(-1)
  })

  it('never joins drugs: no moveTo or lineTo at all (RO-19)', () => {
    const { ctx, calls } = createStubContext()
    drawClassPoints(ctx, t, POINTS, 'most')
    drawClassPoints(ctx, t, POINTS, 'no')
    expect(ops(calls, 'moveTo')).toHaveLength(0)
    expect(ops(calls, 'lineTo')).toHaveLength(0)
  })

  it('gives the classes different shapes, not only different colours (RO-20)', () => {
    expect(CLASS_SHAPE.most).not.toBe(CLASS_SHAPE.no)
  })

  it('outlines every marker in a colour different from its fill (RO-21)', () => {
    const { ctx, calls } = createStubContext()
    drawClassPoints(ctx, t, [MOST_A], 'most')
    const fillStyle = calls.find((c) => c.name === 'fillStyle')!.args[0]
    const strokeStyle = calls.find((c) => c.name === 'strokeStyle')!.args[0]
    const lineWidth = calls.find((c) => c.name === 'lineWidth')!.args[0]
    expect(strokeStyle).not.toBe(fillStyle)
    expect(lineWidth as number).toBeGreaterThan(0)
    // Styles are set before the fill and stroke they govern.
    const fillAt = idx(calls, (c) => c.op === 'fill')
    const strokeAt = idx(calls, (c) => c.op === 'stroke')
    expect(idx(calls, (c) => c.name === 'fillStyle')).toBeLessThan(fillAt)
    expect(idx(calls, (c) => c.name === 'strokeStyle')).toBeLessThan(strokeAt)
    expect(fillAt).toBeLessThan(strokeAt)
  })

  it('restores the context so styles do not leak', () => {
    const { ctx, calls } = createStubContext()
    drawClassPoints(ctx, t, POINTS, 'most')
    expect(calls[0].op).toBe('save')
    expect(calls[calls.length - 1].op).toBe('restore')
  })
})

/** Nesting depth of save/restore at each style set, and at the end. */
function styleDepths(calls: Call[]) {
  let depth = 0
  let min = 0
  const atSet: number[] = []
  for (const c of calls) {
    if (c.op === 'save') depth++
    else if (c.op === 'restore') min = Math.min(min, --depth)
    else if (c.op === 'set') atSet.push(depth)
  }
  return { end: depth, min, atSet }
}

describe('style leaks', () => {
  it('drawMarker brackets its own styles: every set sits inside a marker-level save', () => {
    const { ctx, calls } = createStubContext()
    drawClassPoints(ctx, t, POINTS, 'most')
    const { end, min, atSet } = styleDepths(calls)
    expect([end, min]).toEqual([0, 0])
    // Depth 1 is drawClassPoints' own bracket; a marker's sets must be deeper.
    expect(atSet.length).toBeGreaterThan(0)
    expect(Math.min(...atSet)).toBeGreaterThanOrEqual(2)
  })

  it('drawUserDrugs is bracketed and balanced', () => {
    const { ctx, calls } = createStubContext()
    drawUserDrugs(ctx, t, [USER])
    expect(calls[0].op).toBe('save')
    expect(calls[calls.length - 1].op).toBe('restore')
    const { end, min, atSet } = styleDepths(calls)
    expect([end, min]).toEqual([0, 0])
    expect(Math.min(...atSet)).toBeGreaterThanOrEqual(2)
  })

  it('drawLegend is bracketed and balanced, markers included', () => {
    const { ctx, calls } = createStubContext()
    drawLegend(ctx, t)
    expect(calls[0].op).toBe('save')
    expect(calls[calls.length - 1].op).toBe('restore')
    const { end, min } = styleDepths(calls)
    expect([end, min]).toEqual([0, 0])
  })
})

describe('drawUserDrugs', () => {
  it('draws a closed four-sided diamond, filled and outlined', () => {
    const { ctx, calls } = createStubContext()
    drawUserDrugs(ctx, t, [USER])
    expect(ops(calls, 'moveTo')).toHaveLength(1)
    expect(ops(calls, 'lineTo')).toHaveLength(3)
    expect(ops(calls, 'closePath')).toHaveLength(1)
    expect(ops(calls, 'fill')).toHaveLength(1)
    expect(ops(calls, 'stroke')).toHaveLength(1)
    expect(ops(calls, 'arc')).toHaveLength(0)
    expect(ops(calls, 'rect')).toHaveLength(0)
    const { px, py } = at(USER)
    const xs = [...ops(calls, 'moveTo'), ...ops(calls, 'lineTo')].map(
      (c) => c.args[0] as number,
    )
    expect(Math.min(...xs)).toBeLessThan(px)
    expect(Math.max(...xs)).toBeGreaterThan(px)
    expect(ops(calls, 'moveTo')[0].args).toEqual([px, expect.any(Number)])
    expect(ops(calls, 'moveTo')[0].args[1]).toBeLessThan(py)
  })

  it('draws nothing for no user drugs', () => {
    const { ctx, calls } = createStubContext()
    drawUserDrugs(ctx, t, [])
    expect(ops(calls, 'fill')).toHaveLength(0)
    expect(ops(calls, 'stroke')).toHaveLength(0)
  })
})

describe('drawLegend', () => {
  it('lists the two entries as exact strings, Most-DILI above No-DILI (RO-22)', () => {
    const { ctx, calls } = createStubContext()
    drawLegend(ctx, t)
    const texts = ops(calls, 'fillText')
    expect(texts.map((c) => c.args[0])).toEqual([
      'Most-DILI Concern',
      'No-DILI Concern',
    ])
    expect(LEGEND_ENTRIES.map((e) => e.label)).toEqual([
      'Most-DILI Concern',
      'No-DILI Concern',
    ])
    expect(texts[0].args[2] as number).toBeLessThan(texts[1].args[2] as number)
    // One column: both labels start at the same x.
    expect(texts[0].args[1]).toBe(texts[1].args[1])
    // Inside the grid.
    for (const c of texts) {
      expect(c.args[1] as number).toBeGreaterThan(t.grid.left)
      expect(c.args[2] as number).toBeGreaterThan(t.grid.top)
    }
  })

  it('gives each entry a marker of its own class shape, and no other drawing', () => {
    const { ctx, calls } = createStubContext()
    drawLegend(ctx, t)
    expect(ops(calls, 'arc')).toHaveLength(1) // Most-DILI circle
    expect(ops(calls, 'rect')).toHaveLength(1) // No-DILI square
    expect(ops(calls, 'fill')).toHaveLength(2)
    expect(ops(calls, 'stroke')).toHaveLength(2)
    // The circle sits on the first row, the square on the second.
    const arcY = ops(calls, 'arc')[0].args[1] as number
    const r = ops(calls, 'rect')[0].args
    const rectY = (r[1] as number) + (r[3] as number) / 2
    expect(arcY).toBeLessThan(rectY)
    const [a, b] = ops(calls, 'fillText')
    expect(arcY).toBe(a.args[2])
    expect(rectY).toBe(b.args[2])
    // Inert and transparent: no background rect, no lines.
    expect(ops(calls, 'fillRect')).toHaveLength(0)
    expect(ops(calls, 'moveTo')).toHaveLength(0)
  })
})

describe('drawBase layer order (RO-09)', () => {
  const scene = {
    thresholdX: 2,
    thresholdY: 3,
    points: POINTS,
    userDrugs: [USER],
  }

  it('draws Most-DILI, then No-DILI, then user drugs, then the region, then the legend', () => {
    const { ctx, calls } = createStubContext()
    drawBase(ctx, t, scene)
    const mostA = arcAt(calls, MOST_A)
    const mostB = arcAt(calls, MOST_B)
    const noA = rectAt(calls, NO_A)
    const noB = rectAt(calls, NO_B)
    const user = idx(calls, (c) => c.op === 'closePath')
    const region = idx(calls, (c) => c.op === 'fillRect')
    const legendMost = idx(calls, (c) => c.args[0] === 'Most-DILI Concern')
    const legendNo = idx(calls, (c) => c.args[0] === 'No-DILI Concern')
    for (const m of [mostA, mostB]) {
      for (const n of [noA, noB]) expect(m).toBeLessThan(n)
    }
    for (const n of [noA, noB]) expect(n).toBeLessThan(user)
    expect(user).toBeLessThan(region)
    expect(region).toBeLessThan(legendMost)
    expect(legendMost).toBeLessThan(legendNo)
    // Points come after the axes' text; the region is the only fillRect.
    expect(ops(calls, 'fillRect')).toHaveLength(1)
    expect(Math.min(mostA, mostB)).toBeGreaterThan(
      idx(calls, (c) => c.op === 'fillText'),
    )
  })

  it('fills one marker per drug plus two legend markers, and nothing else', () => {
    const { ctx, calls } = createStubContext()
    drawBase(ctx, t, scene)
    // 4 dataset points + 1 user drug + 2 legend markers.
    expect(ops(calls, 'fill')).toHaveLength(7)
    expect(ops(calls, 'closePath')).toHaveLength(1)
  })

  it('draws no lines from one drug to another (RO-19)', () => {
    const withDrugs = createStubContext()
    drawBase(withDrugs.ctx, t, scene)
    const frame = createStubContext()
    drawBase(frame.ctx, t, { ...scene, points: [], userDrugs: [] })
    // The frame alone: a grid line per tick (9 X, 11 Y), 2 thresholds, and the
    // axes polyline (one moveTo, two lineTo).
    expect(ops(frame.calls, 'moveTo')).toHaveLength(9 + 11 + 2 + 1)
    expect(ops(frame.calls, 'lineTo')).toHaveLength(9 + 11 + 2 + 2)
    // Four dataset points and one user drug add exactly the diamond's path
    // (one moveTo, three lineTo): circles and squares use arc and rect, and no
    // drug is joined to another.
    expect(ops(withDrugs.calls, 'moveTo')).toHaveLength(
      ops(frame.calls, 'moveTo').length + 1,
    )
    expect(ops(withDrugs.calls, 'lineTo')).toHaveLength(
      ops(frame.calls, 'lineTo').length + 3,
    )
  })

  it('draws nothing but the frame when there are no drugs', () => {
    const { ctx, calls } = createStubContext()
    drawBase(ctx, t, { ...scene, points: [], userDrugs: [] })
    expect(ops(calls, 'fill')).toHaveLength(2) // the legend markers only
  })
})
