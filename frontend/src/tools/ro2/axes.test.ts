import { describe, expect, it } from 'vitest'
import { X_RANGE, Y_RANGE } from './data'
import { createStubContext, type Call } from './context-stub'
import {
  X_AXIS_TITLE,
  X_TICKS,
  Y_AXIS_TITLE,
  Y_TICKS,
  createTransform,
  drawAxes,
  drawBase,
  drawGrid,
  GRID_COLOR,
  AXIS_COLOR,
} from './plot'

const t = createTransform({ width: 800, height: 600, dpr: 2 })

// Every moveTo immediately followed by a lineTo is one straight line.
function lines(calls: Call[]) {
  const out: { from: [number, number]; to: [number, number] }[] = []
  calls.forEach((c, i) => {
    const n = calls[i + 1]
    if (c.op === 'moveTo' && n?.op === 'lineTo') {
      out.push({
        from: c.args as [number, number],
        to: n.args as [number, number],
      })
    }
  })
  return out
}

const texts = (calls: Call[]) =>
  calls.filter((c) => c.op === 'fillText').map((c) => c.args[0])

describe('axis constants', () => {
  it('has the X ticks of RO-13, with a blank label at 5', () => {
    expect(X_TICKS.map((k) => k.x)).toEqual([-3, -2, -1, 0, 1, 2, 3, 4, 5])
    expect(X_TICKS.map((k) => k.label)).toEqual([
      '0.001',
      '0.01',
      '0.1',
      '1.0',
      '10.0',
      '100.0',
      '1000.0',
      '10000.0',
      '',
    ])
  })

  it('has the Y ticks of RO-14: every 2 from -10 to 10, plain integers', () => {
    expect(Y_TICKS.map((k) => k.y)).toEqual([
      -10, -8, -6, -4, -2, 0, 2, 4, 6, 8, 10,
    ])
    expect(Y_TICKS.map((k) => k.label)).toEqual([
      '-10',
      '-8',
      '-6',
      '-4',
      '-2',
      '0',
      '2',
      '4',
      '6',
      '8',
      '10',
    ])
  })

  it('has the exact axis titles', () => {
    expect(X_AXIS_TITLE).toBe('daily dose (mg)')
    expect(Y_AXIS_TITLE).toBe('lipophilicity (measured by logP)')
  })
})

describe('drawGrid', () => {
  it('draws a vertical line at every X tick and a horizontal one at every Y tick', () => {
    const { ctx, calls } = createStubContext()
    drawGrid(ctx, t)
    const segs = lines(calls)
    for (const { x } of X_TICKS) {
      const px = t.toPixel(x, 0).px
      expect(
        segs.some(
          (s) =>
            s.from[0] === px &&
            s.to[0] === px &&
            s.from[1] === t.grid.top &&
            s.to[1] === t.grid.bottom,
        ),
      ).toBe(true)
    }
    for (const { y } of Y_TICKS) {
      const py = t.toPixel(0, y).py
      expect(
        segs.some(
          (s) =>
            s.from[1] === py &&
            s.to[1] === py &&
            s.from[0] === t.grid.left &&
            s.to[0] === t.grid.right,
        ),
      ).toBe(true)
    }
    expect(segs).toHaveLength(X_TICKS.length + Y_TICKS.length)
  })

  it('draws nothing but lines and their style', () => {
    const { ctx, calls } = createStubContext()
    drawGrid(ctx, t)
    expect(texts(calls)).toEqual([])
    expect(calls.some((c) => c.op === 'arc' || c.op === 'fillRect')).toBe(false)
  })
})

describe('drawAxes', () => {
  it('writes the X tick labels in order, including the blank one at 5', () => {
    const { ctx, calls } = createStubContext()
    drawAxes(ctx, t)
    expect(texts(calls).slice(0, 9)).toEqual([
      '0.001',
      '0.01',
      '0.1',
      '1.0',
      '10.0',
      '100.0',
      '1000.0',
      '10000.0',
      '',
    ])
  })

  it('writes the Y tick labels bottom to top after the X ones', () => {
    const { ctx, calls } = createStubContext()
    drawAxes(ctx, t)
    expect(texts(calls).slice(9, 20)).toEqual([
      '-10',
      '-8',
      '-6',
      '-4',
      '-2',
      '0',
      '2',
      '4',
      '6',
      '8',
      '10',
    ])
  })

  it('places each X label under its tick and each Y label left of its tick', () => {
    const { ctx, calls } = createStubContext()
    drawAxes(ctx, t)
    const fills = calls.filter((c) => c.op === 'fillText')
    X_TICKS.forEach((k, i) => {
      expect(fills[i].args[1]).toBe(t.toPixel(k.x, 0).px)
      expect(fills[i].args[2] as number).toBeGreaterThan(t.grid.bottom)
    })
    Y_TICKS.forEach((k, i) => {
      expect(fills[9 + i].args[2]).toBe(t.toPixel(0, k.y).py)
      expect(fills[9 + i].args[1] as number).toBeLessThan(t.grid.left)
    })
  })

  it('writes the X title once, centred under the grid', () => {
    const { ctx, calls } = createStubContext()
    drawAxes(ctx, t)
    const fills = calls.filter((c) => c.op === 'fillText')
    const title = fills.filter((c) => c.args[0] === X_AXIS_TITLE)
    expect(title).toHaveLength(1)
    expect(title[0].args[1]).toBe((t.grid.left + t.grid.right) / 2)
    expect(title[0].args[2] as number).toBeGreaterThan(t.grid.bottom)
  })

  it('writes the Y title rotated a quarter turn anticlockwise, so it reads bottom to top', () => {
    const { ctx, calls } = createStubContext()
    drawAxes(ctx, t)
    const i = calls.findIndex(
      (c) => c.op === 'fillText' && c.args[0] === Y_AXIS_TITLE,
    )
    expect(i).toBeGreaterThan(-1)
    const before = calls.slice(0, i).map((c) => c.op)
    expect(before.lastIndexOf('save')).toBeGreaterThan(
      before.lastIndexOf('restore'),
    )
    const rot = calls.slice(0, i).find((c) => c.op === 'rotate')
    expect(rot?.args).toEqual([-Math.PI / 2])
    const tr = calls.slice(0, i).find((c) => c.op === 'translate')
    // Anchored left of the tick labels, centred on the grid's height.
    expect(tr?.args[0] as number).toBeLessThan(t.grid.left - 20)
    expect(tr?.args[1]).toBe((t.grid.top + t.grid.bottom) / 2)
    expect(calls[i].args.slice(1)).toEqual([0, 0])
    expect(calls[i + 1].op).toBe('restore')
  })

  it('keeps every label and title inside the canvas', () => {
    const { ctx, calls } = createStubContext()
    drawAxes(ctx, t)
    for (const c of calls.filter((c) => c.op === 'translate')) {
      expect(c.args[0] as number).toBeGreaterThan(0)
    }
    for (const c of calls.filter((c) => c.op === 'fillText')) {
      if (c.args[0] === Y_AXIS_TITLE) continue
      expect(c.args[2] as number).toBeLessThan(t.height)
    }
  })
})

describe('drawing is real, not just geometry', () => {
  it('strokes every grid segment, with the grid colour set first', () => {
    const { ctx, calls } = createStubContext()
    drawGrid(ctx, t)
    expect(calls[0]).toEqual({
      op: 'set',
      name: 'strokeStyle',
      args: [GRID_COLOR],
    })
    calls.forEach((c, i) => {
      if (c.op === 'lineTo') expect(calls[i + 1].op).toBe('stroke')
    })
    expect(calls.filter((c) => c.op === 'stroke')).toHaveLength(
      X_TICKS.length + Y_TICKS.length,
    )
  })

  it('draws the axis line left,top -> left,bottom -> right,bottom and strokes it', () => {
    const { ctx, calls } = createStubContext()
    drawAxes(ctx, t)
    const i = calls.findIndex((c) => c.op === 'moveTo')
    const { left, right, top, bottom } = t.grid
    expect(calls.slice(i - 3, i + 4)).toEqual([
      { op: 'set', name: 'strokeStyle', args: [AXIS_COLOR] },
      { op: 'set', name: 'lineWidth', args: [1] },
      { op: 'beginPath', args: [] },
      { op: 'moveTo', args: [left, top] },
      { op: 'lineTo', args: [left, bottom] },
      { op: 'lineTo', args: [right, bottom] },
      { op: 'stroke', args: [] },
    ])
    // RO-12: the axis runs the full width to 5.8, past the last tick at 5.
    expect(right).toBe(t.toPixel(X_RANGE[1], 0).px)
    expect(right).toBeGreaterThan(t.toPixel(5, 0).px)
  })

  it('sets a fill colour and aligns the X labels centre/top, the Y labels right/middle', () => {
    const { ctx, calls } = createStubContext()
    drawAxes(ctx, t)
    const state: Record<string, unknown> = {}
    const seen: {
      text: unknown
      align: unknown
      base: unknown
      fill: unknown
    }[] = []
    for (const c of calls) {
      if (c.op === 'set') state[c.name as string] = c.args[0]
      if (c.op === 'fillText')
        seen.push({
          text: c.args[0],
          align: state.textAlign,
          base: state.textBaseline,
          fill: state.fillStyle,
        })
    }
    expect(seen).toHaveLength(X_TICKS.length + Y_TICKS.length + 2)
    for (const s of seen.slice(0, 9)) {
      expect([s.align, s.base]).toEqual(['center', 'top'])
    }
    for (const s of seen.slice(9, 20)) {
      expect([s.align, s.base]).toEqual(['right', 'middle'])
    }
    for (const s of seen) expect(typeof s.fill).toBe('string')
  })

  it('translates before it rotates, then writes the title at the origin', () => {
    const { ctx, calls } = createStubContext()
    drawAxes(ctx, t)
    const ops = calls.map((c) => c.op)
    expect(ops.indexOf('translate')).toBeGreaterThan(-1)
    expect(ops.indexOf('translate')).toBeLessThan(ops.indexOf('rotate'))
    expect(ops.indexOf('rotate')).toBeLessThan(
      calls.findIndex((c) => c.args[0] === Y_AXIS_TITLE),
    )
  })

  it('leaves the context state as it found it (save/restore balanced)', () => {
    const { ctx, calls } = createStubContext()
    drawAxes(ctx, t)
    let depth = 0
    for (const c of calls) {
      if (c.op === 'save') depth++
      if (c.op === 'restore') depth--
      expect(depth).toBeGreaterThanOrEqual(0)
    }
    expect(depth).toBe(0)
    expect(calls[0].op).toBe('save')
    expect(calls[calls.length - 1].op).toBe('restore')
  })
})

describe('drawBase layer order', () => {
  it('draws grid, then the two dashed threshold lines, then the axes (RO-09)', () => {
    const { ctx, calls } = createStubContext()
    drawBase(ctx, t, {
      thresholdX: 2,
      thresholdY: 3,
      points: [],
      userDrugs: [],
    })
    expect(calls[0]).toEqual({
      op: 'set',
      name: 'strokeStyle',
      args: [GRID_COLOR],
    })
    const axisStyle = calls.findIndex(
      (c) => c.op === 'set' && c.args[0] === AXIS_COLOR,
    )
    const before = calls.slice(0, axisStyle)
    // 20 grid strokes plus the 2 dashed threshold lines, exactly.
    expect(before.filter((c) => c.op === 'stroke')).toHaveLength(
      X_TICKS.length + Y_TICKS.length + 2,
    )
    // No label is written before the axes layer starts.
    expect(before.some((c) => c.op === 'fillText')).toBe(false)

    // The last grid line is the horizontal one at y = 10, along the top edge.
    const { left, right, top } = t.grid
    const lastGridMove = calls.findIndex(
      (c, k) =>
        c.op === 'moveTo' &&
        c.args[0] === left &&
        c.args[1] === top &&
        calls[k + 1].op === 'lineTo' &&
        calls[k + 1].args[0] === right,
    )
    expect(lastGridMove).toBeGreaterThan(-1)
    const lastGridStroke = calls.findIndex(
      (c, k) => k > lastGridMove && c.op === 'stroke',
    )
    // The dashed threshold lines come after it and before the axes.
    const dashed = calls
      .map((c, k) => ({ c, k }))
      .filter(
        ({ c }) => c.op === 'setLineDash' && (c.args[0] as number[]).length > 0,
      )
      .map(({ k }) => k)
    expect(dashed.length).toBeGreaterThan(0)
    for (const k of dashed) {
      expect(k).toBeGreaterThan(lastGridStroke)
      expect(k).toBeLessThan(axisStyle)
    }
    // And the axis path starts after the thresholds.
    const axisMove = calls.findIndex(
      (c, k) => k > axisStyle && c.op === 'moveTo',
    )
    expect(axisMove).toBeGreaterThan(axisStyle)
  })

  it('has tick constants that span the fixed ranges (RO-11)', () => {
    expect(X_TICKS[0].x).toBe(X_RANGE[0])
    expect(Y_TICKS[0].y).toBe(Y_RANGE[0])
    expect(Y_TICKS[Y_TICKS.length - 1].y).toBe(Y_RANGE[1])
  })
})
