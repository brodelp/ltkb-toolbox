import { describe, expect, it } from 'vitest'
import { X_RANGE, Y_RANGE } from './data'
import { createStubContext } from './context-stub'
import { MARGIN, createTransform, type Ctx2D } from './plot'

// A known size: 800 x 600 CSS pixels at device pixel ratio 2.
// Margins are left 56, right 16, top 16, bottom 48, so the grid is
//   x: 56 .. 784 (728 wide)    y: 16 .. 552 (536 high)
const SIZE = { width: 800, height: 600, dpr: 2 }

describe('createTransform', () => {
  const t = createTransform(SIZE)

  it('reports the grid bounds from the margins', () => {
    expect(MARGIN).toEqual({ left: 56, right: 16, top: 16, bottom: 48 })
    expect(t.grid).toEqual({ left: 56, right: 784, top: 16, bottom: 552 })
  })

  it('sizes the canvas backing store by the device pixel ratio', () => {
    expect(t.pixelWidth).toBe(1600)
    expect(t.pixelHeight).toBe(1200)
  })

  it('maps the range corners onto the grid corners (y grows upward)', () => {
    expect(t.toPixel(X_RANGE[0], Y_RANGE[1])).toEqual({ px: 56, py: 16 })
    expect(t.toPixel(X_RANGE[1], Y_RANGE[0])).toEqual({ px: 784, py: 552 })
  })

  it('maps x = 2 to 469.636... and y = 3 to 203.6', () => {
    // x: 56 + (2 - -3) / 8.8 * 728 = 56 + 413.6363...
    expect(t.toPixel(2, 0).px).toBeCloseTo(469.6364, 3)
    // y: 16 + (10 - 3) / 20 * 536 = 16 + 187.6
    expect(t.toPixel(0, 3).py).toBeCloseTo(203.6, 6)
  })

  it('round-trips data -> pixel -> data', () => {
    for (const [x, y] of [
      [-3, -10],
      [5.8, 10],
      [2, 3],
      [0.37, -4.2],
    ]) {
      const { px, py } = t.toPixel(x, y)
      const back = t.toData(px, py)
      expect(back.x).toBeCloseTo(x, 9)
      expect(back.y).toBeCloseTo(y, 9)
    }
  })

  it('tells the grid from the margins, bounds inclusive', () => {
    expect(t.inGrid(56, 16)).toBe(true)
    expect(t.inGrid(784, 552)).toBe(true)
    expect(t.inGrid(55.9, 100)).toBe(false) // y-axis labels
    expect(t.inGrid(100, 552.1)).toBe(false) // x-axis labels
    expect(t.inGrid(790, 100)).toBe(false)
  })
})

describe('drawing context stub', () => {
  it('records each call in order, with property sets', () => {
    const { ctx, calls } = createStubContext()
    ctx.strokeStyle = '#000'
    ctx.beginPath()
    ctx.moveTo(1, 2)
    ctx.lineTo(3, 4)
    ctx.stroke()
    ctx.fillText('hi', 5, 6)
    expect(calls).toEqual([
      { op: 'set', name: 'strokeStyle', args: ['#000'] },
      { op: 'beginPath', args: [] },
      { op: 'moveTo', args: [1, 2] },
      { op: 'lineTo', args: [3, 4] },
      { op: 'stroke', args: [] },
      { op: 'fillText', args: ['hi', 5, 6] },
    ])
  })
})

// Compile-time guard (checked by `tsc -b`, not by Vitest): a real canvas
// context must satisfy Ctx2D, so plot.ts can be handed one unchanged.
export const realContextSatisfiesCtx2D = (
  real: CanvasRenderingContext2D,
): Ctx2D => real
