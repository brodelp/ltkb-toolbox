import { describe, expect, it } from 'vitest'
import type { PlottedDrug } from './data'
import { clickActions, drawnUserDrugs } from './click'
import { createTransform } from './plot'
import { initialState, reducer, type Action, type State } from './reducer'

const T = createTransform({ width: 800, height: 500, dpr: 1 })

const dataset = (id: number, dose: number, logP: number): PlottedDrug => ({
  id,
  ltkbId: `LT${id}`,
  name: `drug${id}`,
  cls: 'most',
  dose,
  logP,
  x: Math.log10(dose),
  y: logP,
})
const points = [dataset(1, 500, 4), dataset(2, 10, 1)]

const run = (s: State, ...actions: Action[]) => actions.reduce(reducer, s)
const add = (s: State, dose: string, logP: string) =>
  run(
    s,
    { type: 'input', field: 'dose', value: dose },
    { type: 'input', field: 'logP', value: logP },
    { type: 'go' },
  )

/** The actions a click at a pixel produces, for a state. */
function clickAt(state: State, px: number, py: number) {
  const { drawn, indexes } = drawnUserDrugs(state.userDrugs)
  return clickActions(T, { points, userDrugs: drawn }, indexes, px, py)
}
const pixelOf = (dose: number, logP: number) =>
  T.toPixel(Math.log10(dose), logP)

describe('clickActions (RO-32, RO-33, RO-35, RO-47)', () => {
  it('turns an empty spot of the grid into a threshold click at its data position', () => {
    const { px, py } = pixelOf(250, 1.4)
    const [action, ...rest] = clickAt(initialState, px + 0.37, py)
    const at = T.toData(px + 0.37, py)
    expect(rest).toEqual([])
    expect(action).toEqual({ type: 'click', x: at.x, y: at.y })
  })

  it('does nothing outside the grid, on a margin or an axis label (RO-33)', () => {
    expect(clickAt(initialState, 10, 10)).toEqual([])
    expect(clickAt(initialState, 400, 490)).toEqual([])
    expect(clickAt(initialState, T.grid.left - 1, 200)).toEqual([])
    expect(clickAt(initialState, T.grid.right + 1, 200)).toEqual([])
    expect(clickAt(initialState, 400, T.grid.top - 1)).toEqual([])
    expect(clickAt(initialState, 400, T.grid.bottom + 1)).toEqual([])
  })

  it('does nothing outside the grid even within pick distance of a point on its edge', () => {
    const edge = [dataset(9, 0.001, 0)] // x = -3, on the left edge
    const [p] = [T.toPixel(edge[0].x, edge[0].y)]
    const actions = clickActions(
      T,
      { points: edge, userDrugs: [] },
      [],
      p.px - 4,
      p.py,
    )
    expect(actions).toEqual([])
  })

  it('makes a ring, and only a ring, when a dataset point is clicked (RO-35)', () => {
    const { px, py } = pixelOf(500, 4)
    expect(clickAt(initialState, px + 3, py - 3)).toEqual([
      { type: 'ring', ref: { kind: 'dataset', id: 1 } },
    ])
  })

  it('makes a ring, and only a ring, when a user drug is clicked', () => {
    const s = add(initialState, '30', '-2')
    const { px, py } = pixelOf(30, -2)
    expect(clickAt(s, px, py)).toEqual([
      { type: 'ring', ref: { kind: 'user', index: 0 } },
    ])
  })

  it('refers to a user drug by its place in the state, not in the drawn list', () => {
    let s = add(initialState, '0.0001', '2') // not plotted: index 0, not drawn
    s = add(s, '30', '-2') // plotted: index 1, first drawn
    const { px, py } = pixelOf(30, -2)
    expect(clickAt(s, px, py)).toEqual([
      { type: 'ring', ref: { kind: 'user', index: 1 } },
    ])
  })
})

describe('drawnUserDrugs', () => {
  it('returns the drawn drugs and the state index of each, in drawn order', () => {
    let s = add(initialState, '0.0001', '2')
    s = add(s, '30', '-2')
    s = add(s, '500', '50')
    s = add(s, '40', '1')
    const { drawn, indexes } = drawnUserDrugs(s.userDrugs)
    expect(indexes).toEqual([1, 3])
    expect(drawn).toEqual([s.userDrugs[1], s.userDrugs[3]])
  })
})
