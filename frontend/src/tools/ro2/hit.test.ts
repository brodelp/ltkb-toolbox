import { describe, expect, it } from 'vitest'
import type { PlottedDrug, Ro2Class } from './data'
import { PICK_DISTANCE, createTransform, findDrugAt } from './plot'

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
const scene = (
  points: PlottedDrug[],
  userDrugs: { x: number; y: number }[] = [],
) => ({ thresholdX: 2, thresholdY: 3, points, userDrugs })
const at = (p: { x: number; y: number }) => t.toPixel(p.x, p.y)

describe('findDrugAt', () => {
  it('picks 10 screen pixels by default', () => {
    expect(PICK_DISTANCE).toBe(10)
  })

  it('finds the drug whose point is 5 px away (RO-37)', () => {
    const a = drug(1, 'no', 1, 2)
    const b = drug(2, 'most', 3, -5)
    const { px, py } = at(a)
    const hit = findDrugAt(t, scene([b, a]), px + 3, py + 4)
    expect(hit).toEqual({ kind: 'dataset', drug: a })
    expect(hit?.kind === 'dataset' && hit.drug).toBe(a)
  })

  it('finds nothing when the nearest point is 30 px away (RO-37)', () => {
    const a = drug(1, 'no', 1, 2)
    const { px, py } = at(a)
    expect(findDrugAt(t, scene([a]), px + 18, py + 24)).toBeNull()
  })

  it('finds a point just inside the pick distance and not one just outside', () => {
    const a = drug(1, 'most', 1, 2)
    const { px, py } = at(a)
    expect(findDrugAt(t, scene([a]), px + 9.9, py)).not.toBeNull()
    expect(findDrugAt(t, scene([a]), px + 10.1, py)).toBeNull()
    expect(findDrugAt(t, scene([a]), px, py - 9.9)).not.toBeNull()
    expect(findDrugAt(t, scene([a]), px, py - 10.1)).toBeNull()
  })

  it('finds a point at exactly the pick distance (the bound is inclusive)', () => {
    // The probe is derived from the point's actual pixel. That pixel lies in
    // [256, 512), where adding 10 is exact in floating point, so the distance
    // is exactly PICK_DISTANCE and not a rounding error either side of it.
    const pos = t.toData(300, 200)
    const a = drug(1, 'no', pos.x, pos.y)
    const { px, py } = at(a)
    expect(px).toBeGreaterThanOrEqual(256)
    expect(px + PICK_DISTANCE).toBeLessThan(512)
    expect(findDrugAt(t, scene([a]), px + PICK_DISTANCE, py)).not.toBeNull()
    expect(findDrugAt(t, scene([a]), px + PICK_DISTANCE + 0.01, py)).toBeNull()
  })

  it('measures distance in screen pixels, not data units', () => {
    const a = drug(1, 'no', 1, 2)
    const { px, py } = at(a)
    // The same 0.15 data units: about 12 px along x (a miss), about 4 px
    // along y (a hit).
    const dx = at({ x: a.x + 0.15, y: a.y }).px - px
    const dy = Math.abs(at({ x: a.x, y: a.y + 0.15 }).py - py)
    expect(dx).toBeGreaterThan(PICK_DISTANCE)
    expect(dy).toBeLessThan(PICK_DISTANCE)
    expect(findDrugAt(t, scene([a]), px + dx, py)).toBeNull()
    expect(findDrugAt(t, scene([a]), px, py - dy)).not.toBeNull()
  })

  it('returns the nearest of several points in range, whatever the order', () => {
    const near = drug(1, 'no', 1, 2)
    const { px, py } = at(near)
    const farPos = t.toData(px + 6, py)
    const far = drug(2, 'no', farPos.x, farPos.y)
    for (const list of [
      [far, near],
      [near, far],
    ]) {
      expect(findDrugAt(t, scene(list), px + 1, py)).toEqual({
        kind: 'dataset',
        drug: near,
      })
    }
  })

  it('finds a user drug and says which one (index into userDrugs)', () => {
    const u0 = { x: -1, y: -1 }
    const u1 = { x: 2, y: 4 }
    const { px, py } = at(u1)
    expect(findDrugAt(t, scene([], [u0, u1]), px, py + 2)).toEqual({
      kind: 'user',
      index: 1,
      drug: u1,
    })
  })

  describe('ties (RO-38)', () => {
    it('a user drug beats a Most-DILI drug at the same position', () => {
      const most = drug(1, 'most', 2.5, 1)
      const user = { x: 2.5, y: 1 }
      const { px, py } = at(most)
      const hit = findDrugAt(t, scene([most], [user]), px, py)
      expect(hit).toEqual({ kind: 'user', index: 0, drug: user })
    })

    it('a user drug beats a No-DILI drug at the same position', () => {
      const no = drug(1, 'no', 2.5, 1)
      const user = { x: 2.5, y: 1 }
      const { px, py } = at(no)
      expect(findDrugAt(t, scene([no], [user]), px, py)?.kind).toBe('user')
    })

    for (const [label, build] of [
      ['most listed first', (n: PlottedDrug, m: PlottedDrug) => [m, n]],
      ['no listed first', (n: PlottedDrug, m: PlottedDrug) => [n, m]],
    ] as const) {
      it(`a No-DILI drug beats a Most-DILI drug (${label})`, () => {
        const no = drug(1, 'no', 2.5, 1)
        const most = drug(2, 'most', 2.5, 1)
        const { px, py } = at(no)
        const hit = findDrugAt(t, scene(build(no, most)), px, py)
        expect(hit).toEqual({ kind: 'dataset', drug: no })
      })
    }

    it('a nearer Most-DILI drug still beats a farther user drug', () => {
      const most = drug(1, 'most', 2.5, 1)
      const user = { x: 2.5, y: 1.2 }
      const { px, py } = at(most)
      const hit = findDrugAt(t, scene([most], [user]), px, py)
      expect(hit).toEqual({ kind: 'dataset', drug: most })
    })
  })

  describe('only drawable points are found (RO-01, RO-07)', () => {
    it('never finds a point outside the axis ranges or with a missing value', () => {
      const out = drug(1, 'no', 6, 0) // x beyond 5.8
      const bad = drug(2, 'most', NaN, 2)
      const low = drug(3, 'most', 1, -11)
      const sentinel = drug(4, 'no', -99999, 2)
      const userOut = { x: 0, y: 11 }
      for (const p of [out, bad, low, sentinel]) {
        for (const [px, py] of [
          [t.toPixel(p.x, p.y).px, t.toPixel(p.x, p.y).py],
          [t.grid.right + 1, t.grid.top + 5],
          [t.grid.left - 1, t.grid.top + 5],
          [t.grid.left + 5, t.grid.bottom + 5],
          [t.grid.left + 5, t.grid.top - 5],
        ]) {
          expect(findDrugAt(t, scene([p], [userOut]), px, py)).toBeNull()
        }
      }
    })

    // Each probe is its own test so that each can be shown to fail on its own.
    it('never finds a user drug far above the grid, pointer on it', () => {
      const u = { x: 0, y: 11 }
      const p = at(u)
      expect(t.inGrid(p.px, p.py)).toBe(false)
      expect(findDrugAt(t, scene([], [u]), p.px, p.py)).toBeNull()
    })

    it('never finds a user drug just above the grid, pointer inside the grid edge', () => {
      const u = { x: 0, y: 10.2 }
      const p = at(u)
      const edge = at({ x: 0, y: 10 })
      expect(t.inGrid(p.px, p.py)).toBe(false)
      expect(t.inGrid(edge.px, edge.py)).toBe(true)
      // The pointer is inside the pick distance of the drug; only the grid
      // check keeps it from being found.
      expect(Math.hypot(p.px - edge.px, p.py - edge.py)).toBeLessThan(
        PICK_DISTANCE,
      )
      expect(findDrugAt(t, scene([], [u]), edge.px, edge.py)).toBeNull()
    })

    it('never finds a user drug just beyond the right bound, pointer on the bound', () => {
      const u = { x: 5.9, y: 0 }
      const p = at(u)
      const edge = at({ x: 5.8, y: 0 })
      expect(t.inGrid(p.px, p.py)).toBe(false)
      expect(t.inGrid(edge.px, edge.py)).toBe(true)
      expect(Math.hypot(p.px - edge.px, p.py - edge.py)).toBeLessThan(
        PICK_DISTANCE,
      )
      expect(findDrugAt(t, scene([], [u]), edge.px, edge.py)).toBeNull()
    })

    it.each([
      ['x', { x: NaN, y: 0 }],
      ['y', { x: 0, y: NaN }],
    ])('never finds a user drug whose %s is NaN', (_axis, u) => {
      for (const [px, py] of [
        [0, 0],
        [t.grid.left + 5, t.grid.top + 5],
        [t.grid.right, t.grid.bottom],
      ]) {
        expect(findDrugAt(t, scene([], [u]), px, py)).toBeNull()
      }
    })

    it('does find a point on the inclusive axis bound', () => {
      const edge = drug(1, 'no', -3, 0)
      const { px, py } = at(edge)
      expect(findDrugAt(t, scene([edge]), px, py)).toEqual({
        kind: 'dataset',
        drug: edge,
      })
    })
  })

  // Documents the invariant rather than testing it: threshold lines are not in
  // the scene's candidate lists at all, so no regression could make this fail.
  it('never finds a threshold line (RO-37)', () => {
    const { px, py } = at({ x: 2, y: 3 })
    expect(findDrugAt(t, scene([]), px, py)).toBeNull()
    expect(findDrugAt(t, scene([drug(1, 'no', 4, -6)]), px, py)).toBeNull()
  })

  it('finds nothing in an empty scene', () => {
    expect(findDrugAt(t, scene([]), 100, 100)).toBeNull()
  })
})
