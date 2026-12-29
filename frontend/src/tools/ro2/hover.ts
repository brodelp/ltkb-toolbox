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

/** A number as plain decimal digits. `String(1e-7)` is `"1e-7"` and
 * `String(1e21)` is `"1e+21"`, the exponent form RO-42 rejects; a user can type
 * either, so the digits are moved into place by hand. Anything `String` already
 * writes without an exponent is returned as it is. */
export function plainNumber(n: number): string {
  const text = String(n)
  const m = /^(-?)(\d+)(?:\.(\d+))?e([+-]\d+)$/.exec(text)
  if (!m) return text
  const [, sign, whole, fraction = '', exponent] = m
  const digits = whole + fraction
  const point = whole.length + Number(exponent) // where the decimal point falls
  if (point <= 0) return `${sign}0.${'0'.repeat(-point)}${digits}`
  if (point >= digits.length) {
    return `${sign}${digits}${'0'.repeat(point - digits.length)}`
  }
  return `${sign}${digits.slice(0, point)}.${digits.slice(point)}`
}

/** The tooltip text, `<name>(DD=<dose> mg, logP=<logp>)` (RO-41). The values are
 * the raw ones, as plain decimals: no rounding, no padding, no exponent, no
 * locale (RO-42). It has one caller, `hoverAt`: the tooltip is shown to a
 * pointer only. Nothing on the plot is focusable (the canvases are
 * `aria-hidden`), so there is no keyboard route to this text (RO-44, a
 * Should). The table carries the same values, in its own cells, for keyboard
 * and screen-reader users. A caller that shows this text builds it here. */
export function tooltipText(name: string, dose: number, logP: number): string {
  return `${name}(DD=${plainNumber(dose)} mg, logP=${plainNumber(logP)})`
}

/**
 * The hover for a pointer at (px, py), or null when no drug is found (RO-40).
 * `drawnUserIndexes` maps `findDrugAt`'s drawn-list index to the state index
 * (see `drawnUserDrugs`), so the name and raw values come from the right drug.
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
