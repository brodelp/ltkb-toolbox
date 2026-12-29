/**
 * What a click on the plot means, as reducer actions (RO-32 to RO-35, RO-47).
 * Pure: it reads the geometry and returns actions, so the page only has to
 * convert the pointer to pixels and dispatch.
 */
import type { Action, UserDrug } from './reducer'
import { findDrugAt, type BaseScene, type Transform } from './plot'

/** The user drugs that are drawn, and the state index of each, in drawn order.
 * `findDrugAt` numbers the drawn list; a ring refers to a drug's place in the
 * state, and the two differ once an undrawn (out-of-range) drug precedes a
 * drawn one. The page and its tests take both from here, so the filter lives
 * in one place. */
export function drawnUserDrugs(userDrugs: readonly UserDrug[]): {
  drawn: UserDrug[]
  indexes: number[]
} {
  const indexes = userDrugs.flatMap((d, i) => (d.plotted ? [i] : []))
  return { drawn: indexes.map((i) => userDrugs[i]), indexes }
}

/**
 * The actions for a click at (px, py), in CSS pixels on the canvas.
 *
 * - Outside the grid: nothing (RO-33). This is the only place that gate lives:
 *   `findDrugAt` is pure geometry and would still find a point near an edge.
 * - On a point within the pick distance: its ring becomes permanent, in either
 *   lock state, and nothing else (RO-47). The click is a selection, so the
 *   thresholds do not move even when the crosshair is unlocked (RO-35).
 * - On empty grid: a threshold click at the data position, unsnapped. The
 *   reducer ignores it while locked (RO-34), so the lock rule lives in one place.
 */
export function clickActions(
  t: Transform,
  scene: Pick<BaseScene, 'points' | 'userDrugs'>,
  drawnUserIndexes: readonly number[],
  px: number,
  py: number,
): Action[] {
  if (!t.inGrid(px, py)) return []
  const hit = findDrugAt(t, scene, px, py)
  if (hit) {
    return [
      {
        type: 'ring',
        ref:
          hit.kind === 'dataset'
            ? { kind: 'dataset', id: hit.drug.id }
            : { kind: 'user', index: drawnUserIndexes[hit.index] },
      },
    ]
  }
  const { x, y } = t.toData(px, py)
  return [{ type: 'click', x, y }]
}
