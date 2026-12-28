import { describe, expect, it } from 'vitest'
import { createStubContext } from './context-stub'
import type { PlottedDrug } from './data'
import { createRenderer } from './renderer'

/** A controllable requestAnimationFrame: nothing runs until `step()`. */
function fakeFrames() {
  let next = 1
  const queue = new Map<number, () => void>()
  return {
    request: (cb: () => void) => {
      const id = next++
      queue.set(id, cb)
      return id
    },
    cancel: (id: number) => {
      queue.delete(id)
    },
    pending: () => queue.size,
    step() {
      const run = [...queue.values()]
      queue.clear()
      run.forEach((cb) => cb())
    },
  }
}

const drug: PlottedDrug = {
  id: 1,
  ltkbId: 'LT1',
  name: 'd',
  cls: 'most',
  dose: 10,
  logP: 2,
  x: 1,
  y: 2,
}
const scene = { thresholdX: 2, thresholdY: 3, points: [drug], userDrugs: [] }

function setup(size = { width: 800, height: 600, dpr: 2 }) {
  const frames = fakeFrames()
  const base = createStubContext()
  const overlay = createStubContext()
  const r = createRenderer({
    base: base.ctx,
    overlay: overlay.ctx,
    requestFrame: frames.request,
    cancelFrame: frames.cancel,
  })
  r.resize(size)
  r.setScene(scene)
  frames.step()
  return { r, frames, base, overlay }
}

describe('createRenderer', () => {
  it('paints both layers on the first frame, base with the dpr transform and a clear', () => {
    const { base, overlay } = setup()
    const first = base.calls.slice(0, 2)
    expect(first[0]).toEqual({ op: 'setTransform', args: [2, 0, 0, 2, 0, 0] })
    expect(first[1]).toEqual({ op: 'clearRect', args: [0, 0, 800, 600] })
    expect(base.calls.some((c) => c.op === 'fillText')).toBe(true)
    // The overlay is cleared at the same transform, with nothing drawn on it.
    expect(overlay.calls.map((c) => c.op)).toEqual([
      'setTransform',
      'clearRect',
    ])
  })

  it('paints nothing until a frame fires', () => {
    const frames = fakeFrames()
    const base = createStubContext()
    const overlay = createStubContext()
    const r = createRenderer({
      base: base.ctx,
      overlay: overlay.ctx,
      requestFrame: frames.request,
      cancelFrame: frames.cancel,
    })
    r.resize({ width: 800, height: 600, dpr: 1 })
    r.setScene(scene)
    expect(base.calls).toHaveLength(0)
    expect(frames.pending()).toBe(1)
  })

  it('a pointer move repaints the overlay and not the base (RO-10)', () => {
    const { r, frames, base, overlay } = setup()
    base.clear()
    overlay.clear()
    r.setOverlay({ crosshair: { px: 300, py: 250 }, rings: [] })
    frames.step()
    expect(base.calls).toHaveLength(0)
    const ops = overlay.calls.map((c) => c.op)
    expect(ops).toContain('clearRect')
    expect(ops).toContain('stroke')
  })

  it('clears the overlay before drawing the next crosshair', () => {
    const { r, frames, overlay } = setup()
    overlay.clear()
    r.setOverlay({ crosshair: { px: 300, py: 250 }, rings: [] })
    frames.step()
    const clear = overlay.calls.findIndex((c) => c.op === 'clearRect')
    const draw = overlay.calls.findIndex((c) => c.op === 'stroke')
    expect(clear).toBeGreaterThan(-1)
    expect(clear).toBeLessThan(draw)
    expect(overlay.calls[clear].args).toEqual([0, 0, 800, 600])
  })

  it('coalesces several moves in one frame into one repaint', () => {
    const { r, frames, overlay } = setup()
    overlay.clear()
    r.setOverlay({ crosshair: { px: 100, py: 100 }, rings: [] })
    r.setOverlay({ crosshair: { px: 200, py: 150 }, rings: [] })
    r.setOverlay({ crosshair: { px: 300, py: 250 }, rings: [] })
    expect(frames.pending()).toBe(1)
    expect(overlay.calls).toHaveLength(0)
    frames.step()
    expect(overlay.calls.filter((c) => c.op === 'clearRect')).toHaveLength(1)
    // Only the latest position was drawn.
    const verticals = overlay.calls
      .filter((c) => c.op === 'moveTo')
      .map((c) => c.args[0])
    expect(verticals).toContain(300)
    expect(verticals).not.toContain(100)
    expect(verticals).not.toContain(200)
    // Nothing further is scheduled.
    expect(frames.pending()).toBe(0)
  })

  it('does not repaint the base when the same scene is set again', () => {
    const { r, frames, base } = setup()
    base.clear()
    r.setScene({ ...scene })
    r.resize({ width: 800, height: 600, dpr: 2 })
    expect(frames.pending()).toBe(0)
    frames.step()
    expect(base.calls).toHaveLength(0)
  })

  it('repaints the base, and only the base, when the scene changes', () => {
    const { r, frames, base, overlay } = setup()
    base.clear()
    overlay.clear()
    r.setScene({ ...scene, thresholdX: 1 })
    frames.step()
    expect(base.calls.some((c) => c.op === 'fillRect')).toBe(true)
    expect(overlay.calls).toHaveLength(0)
  })

  it('repaints both layers on resize, at the new size', () => {
    const { r, frames, base, overlay } = setup()
    base.clear()
    overlay.clear()
    r.resize({ width: 400, height: 300, dpr: 1 })
    frames.step()
    expect(base.calls[0].args).toEqual([1, 0, 0, 1, 0, 0])
    expect(base.calls[1].args).toEqual([0, 0, 400, 300])
    expect(overlay.calls[1].args).toEqual([0, 0, 400, 300])
  })

  it('exposes the transform for hit-testing, null while too small', () => {
    const { r } = setup()
    expect(r.getTransform()?.grid.right).toBe(800 - 16)
    r.resize({ width: 50, height: 600, dpr: 1 })
    expect(r.getTransform()).toBeNull()
  })

  it.each([
    ['too narrow', { width: 72, height: 600, dpr: 1 }],
    ['too short', { width: 800, height: 64, dpr: 1 }],
    ['zero by zero', { width: 0, height: 0, dpr: 1 }],
    ['not a number', { width: NaN, height: 600, dpr: 1 }],
  ])('draws nothing in a container that is %s', (_, size) => {
    const { r, frames, base, overlay } = setup(size)
    r.setOverlay({
      crosshair: { px: 10, py: 10 },
      rings: [{ x: 1, y: 2, kind: 'no' }],
    })
    frames.step()
    for (const { calls } of [base, overlay]) {
      for (const op of ['moveTo', 'lineTo', 'arc', 'rect', 'stroke', 'fill']) {
        expect(calls.filter((c) => c.op === op)).toHaveLength(0)
      }
      expect(calls.filter((c) => c.op === 'fillText')).toHaveLength(0)
      expect(calls.filter((c) => c.op === 'fillRect')).toHaveLength(0)
    }
  })

  it('recovers when a collapsed container grows', () => {
    const { r, frames, base } = setup({ width: 0, height: 0, dpr: 1 })
    r.resize({ width: 800, height: 600, dpr: 1 })
    frames.step()
    expect(base.calls.some((c) => c.op === 'fillText')).toBe(true)
  })

  it('draws nothing from a frame that was cancelled by destroy', () => {
    const { r, frames, base, overlay } = setup()
    base.clear()
    overlay.clear()
    r.setOverlay({ crosshair: { px: 300, py: 250 }, rings: [] })
    r.destroy()
    frames.step()
    expect(overlay.calls).toHaveLength(0)
    r.setOverlay({ crosshair: null, rings: [] })
    expect(frames.pending()).toBe(0)
  })
})
