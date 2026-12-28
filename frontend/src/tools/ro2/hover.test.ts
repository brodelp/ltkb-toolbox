import { describe, expect, it } from 'vitest'
import type { PlottedDrug } from './data'
import { hoverAt, tooltipText } from './hover'
import { drawnUserDrugs } from './click'
import { createTransform } from './plot'
import type { UserDrug } from './reducer'

const T = createTransform({ width: 800, height: 500, dpr: 1 })

const drug = (
  id: number,
  name: string,
  dose: number,
  logP: number,
): PlottedDrug => ({
  id,
  ltkbId: `LT${id}`,
  name,
  cls: 'most',
  dose,
  logP,
  x: Math.log10(dose),
  y: logP,
})
const user = (
  name: string,
  dose: number,
  logP: number,
  plotted = true,
): UserDrug => ({
  name,
  dose,
  logP,
  x: Math.log10(dose),
  y: logP,
  inRegion: false,
  plotted,
})

describe('tooltipText (RO-41, RO-42)', () => {
  it('writes name(DD=<dose> mg, logP=<logp>) with no space before the parenthesis', () => {
    expect(tooltipText('mitotane', 10000, 5.745)).toBe(
      'mitotane(DD=10000 mg, logP=5.745)',
    )
  })

  it('keeps -8.67 and 0.001 exactly as they are', () => {
    expect(tooltipText('a', 0.001, -8.67)).toBe('a(DD=0.001 mg, logP=-8.67)')
  })

  it('adds no trailing zeros and does not round', () => {
    expect(tooltipText('a', 12.5, 3)).toBe('a(DD=12.5 mg, logP=3)')
    expect(tooltipText('a', 0.123456789, 1.23456789)).toBe(
      'a(DD=0.123456789 mg, logP=1.23456789)',
    )
  })

  it('never writes an exponent, for a typed value too small or too large for the default text (RO-42)', () => {
    expect(tooltipText('a', 1e-7, -1e-7)).toBe(
      'a(DD=0.0000001 mg, logP=-0.0000001)',
    )
    expect(tooltipText('a', 1.5e-7, 2)).toBe('a(DD=0.00000015 mg, logP=2)')
    expect(tooltipText('a', 1e21, 0)).toBe(
      'a(DD=1000000000000000000000 mg, logP=0)',
    )
    expect(tooltipText('a', 1.2345e22, 0)).toBe(
      'a(DD=12345000000000000000000 mg, logP=0)',
    )
  })
})

describe('hoverAt', () => {
  const m = drug(1, 'mitotane', 10000, 5.745)
  const p = T.toPixel(m.x, m.y)

  it('finds a dataset drug, with its ring and the pixel of its point as anchor', () => {
    const h = hoverAt(T, { points: [m], userDrugs: [] }, [], [], p.px + 3, p.py)
    expect(h).toEqual({
      ring: { x: 4, y: 5.745, kind: 'most' },
      text: 'mitotane(DD=10000 mg, logP=5.745)',
      anchor: p,
    })
  })

  it('anchors to the data point, not the pointer', () => {
    const h = hoverAt(T, { points: [m], userDrugs: [] }, [], [], p.px + 5, p.py)
    expect(h?.anchor).toEqual(p)
  })

  it('finds nothing beyond the pick distance', () => {
    expect(
      hoverAt(T, { points: [m], userDrugs: [] }, [], [], p.px + 11, p.py),
    ).toBeNull()
  })

  it('maps a drawn user drug to the right state entry when an undrawn one precedes it', () => {
    const states = [user('hidden', 1e9, 0, false), user('mine', 50, -8.67)]
    const { drawn, indexes } = drawnUserDrugs(states)
    const at = T.toPixel(states[1].x, states[1].y)
    const h = hoverAt(
      T,
      { points: [], userDrugs: drawn },
      states,
      indexes,
      at.px,
      at.py,
    )
    expect(h?.text).toBe('mine(DD=50 mg, logP=-8.67)')
    expect(h?.ring).toEqual({ x: states[1].x, y: -8.67, kind: 'user' })
  })
})
