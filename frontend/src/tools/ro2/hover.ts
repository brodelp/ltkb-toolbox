/**
 * What hovering the plot shows (RO-39 to RO-43, RO-45, RO-46). Pure: it reads
 * the geometry and returns the ring and the tooltip, so the page only has to
 * convert the pointer to pixels and hold the result. Hover is transient view
 * state, not part of the reducer's model.
 */
import { findDrugAt, type BaseScene, type Ring, type Transform } from './plot'
import type { UserDrug } from './reducer'

/** What is shown for the drug under the pointer. `anchor` is the data point in
 * CSS pixels on the plot (RO-43), never the pointer. */
export interface Hover {
  ring: Ring
  text: string
  anchor: { px: number; py: number }
}

/** The tooltip text, `<name>(DD=<dose> mg, logP=<logp>)` (RO-41). The values are
 * the raw ones, written by the language's own number-to-text conversion: no
 * rounding, no padding, no locale (RO-42). Anything that shows a drug's text,
 * including a keyboard route (RO-44), builds it here. */
export function tooltipText(name: string, dose: number, logP: number): string {
  return `${name}(DD=${dose} mg, logP=${logP})`
}

/**
 * The hover for a pointer at (px, py), or null when no drug is found (RO-40).
 * `drawnUserIndexes` maps `findDrugAt`'s drawn-list index to the state index
 * (see `userDrugIndexes`), so the name and raw values come from the right drug.
 */
export function hoverAt(
  t: Transform,
  scene: Pick<BaseScene, 'points' | 'userDrugs'>,
  userDrugs: readonly UserDrug[],
  drawnUserIndexes: readonly number[],
  px: number,
  py: number,
): Hover | null {
  const hit = findDrugAt(t, scene, px, py)
  if (!hit) return null
  if (hit.kind === 'dataset') {
    const d = hit.drug
    return {
      ring: { x: d.x, y: d.y, kind: d.cls },
      text: tooltipText(d.name, d.dose, d.logP),
      anchor: t.toPixel(d.x, d.y),
    }
  }
  const d = userDrugs[drawnUserIndexes[hit.index]]
  if (!d) return null
  return {
    ring: { x: d.x, y: d.y, kind: 'user' },
    text: tooltipText(d.name, d.dose, d.logP),
    anchor: t.toPixel(d.x, d.y),
  }
}
