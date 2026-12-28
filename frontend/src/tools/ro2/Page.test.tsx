import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RawDrug } from './data'
import type { BaseScene, OverlayScene, PlotSize } from './plot'
import { createTransform } from './plot'

// jsdom has no canvas, so the renderer module is replaced by a recorder: these
// tests assert what the page asked the renderer to draw, not pixels.
const fake = vi.hoisted(() => ({
  scenes: [] as BaseScene[],
  overlays: [] as OverlayScene[],
  sizes: [] as PlotSize[],
  destroyed: 0,
  created: 0,
}))

vi.mock('./renderer', async () => {
  const { createTransform } = await import('./plot')
  return {
    createRenderer: () => {
      fake.created += 1
      let transform: ReturnType<typeof createTransform> | null = null
      return {
        resize: (size: PlotSize) => {
          fake.sizes.push(size)
          transform = createTransform(size)
        },
        setScene: (s: BaseScene) => void fake.scenes.push(s),
        setOverlay: (s: OverlayScene) => void fake.overlays.push(s),
        getTransform: () => transform,
        destroy: () => void (fake.destroyed += 1),
      }
    },
  }
})

import Ro2Page from './Page'

const T = createTransform({ width: 800, height: 500, dpr: 1 })
const raw = (id: number, dose: number, logP: number): RawDrug => ({
  LTKBID: id,
  LTKBID1: `LT${id}`,
  Name: `drug${id}`,
  DOSE: dose,
  ALOGP: logP,
  vDILI: 'vMost-DILI-Concern',
})
const DRUGS = [raw(1, 500, 4), raw(2, 10, 1)]

let resolveFetch: (drugs: RawDrug[]) => void

beforeEach(() => {
  fake.scenes.length = fake.overlays.length = fake.sizes.length = 0
  fake.destroyed = fake.created = 0
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get: () => 800,
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    {} as never,
  )
  vi.stubGlobal(
    'fetch',
    vi.fn(
      () =>
        new Promise((resolve) => {
          resolveFetch = (Drugs) =>
            resolve({ ok: true, json: async () => ({ Drugs }) })
        }),
    ),
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth')
})

const lastScene = () => fake.scenes[fake.scenes.length - 1]
const lastOverlay = () => fake.overlays[fake.overlays.length - 1]

async function loaded(drugs: RawDrug[] = DRUGS) {
  const utils = render(<Ro2Page />)
  await act(async () => resolveFetch(drugs))
  const canvases = utils.container.querySelectorAll('canvas')
  return { ...utils, base: canvases[0], overlay: canvases[1] }
}
const toggle = () => screen.getByRole('button', { name: /^Move thresholds/ })
const move = (el: Element, px: number, py: number) =>
  fireEvent.mouseMove(el, { clientX: px, clientY: py })

describe('page and startup (RO-31)', () => {
  it('has the tool title and two canvases hidden from assistive technology', async () => {
    const { base, overlay } = await loaded()
    expect(
      screen.getByRole('heading', { level: 1, name: 'Rule-of-Two (RO2)' }),
    ).toBeInTheDocument()
    for (const c of [base, overlay])
      expect(c).toHaveAttribute('aria-hidden', 'true')
  })

  it('first shows only the threshold lines at the defaults, with no crosshair', () => {
    render(<Ro2Page />)
    expect(screen.getByRole('status')).toHaveTextContent(/loading/i)
    expect(lastScene()).toMatchObject({ thresholdX: 2, thresholdY: 3 })
    expect(lastScene().points).toHaveLength(0)
    expect(lastScene().userDrugs).toHaveLength(0)
    expect(lastOverlay().crosshair).toBeNull()
  })

  it('adds the points and locks the crosshair at the defaults once data arrives', async () => {
    await loaded()
    expect(lastScene().points.map((p) => p.name)).toEqual(['drug1', 'drug2'])
    expect(lastScene()).toMatchObject({ thresholdX: 2, thresholdY: 3 })
    const at = T.toPixel(2, 3)
    expect(lastOverlay().crosshair).toEqual({ px: at.px, py: at.py })
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('sizes the canvases from the container and the device pixel ratio', async () => {
    const { base, overlay } = await loaded()
    expect(fake.sizes.at(-1)).toEqual({ width: 800, height: 500, dpr: 1 })
    for (const c of [base, overlay]) {
      expect(c.width).toBe(800)
      expect(c.height).toBe(500)
      expect(c.style.width).toBe('800px')
      expect(c.style.height).toBe('500px')
    }
  })

  it('creates the renderer once and destroys it on unmount', async () => {
    const { unmount, overlay } = await loaded()
    await userEvent.click(toggle())
    move(overlay, 300, 200)
    expect(fake.created).toBe(1)
    unmount()
    expect(fake.destroyed).toBe(1)
  })
})

describe('locked crosshair (RO-28)', () => {
  it('ignores the pointer while locked', async () => {
    const { overlay } = await loaded()
    const at = T.toPixel(2, 3)
    move(overlay, 300, 200)
    move(overlay, 600, 100)
    expect(lastOverlay().crosshair).toEqual({ px: at.px, py: at.py })
    fireEvent.mouseLeave(overlay)
    expect(lastOverlay().crosshair).toEqual({ px: at.px, py: at.py })
  })
})

describe('unlocked crosshair (RO-29)', () => {
  it('follows the pointer, and hides when it leaves', async () => {
    const { overlay } = await loaded()
    await userEvent.click(toggle())
    move(overlay, 300, 200)
    expect(lastOverlay().crosshair).toEqual({ px: 300, py: 200 })
    move(overlay, 450, 120)
    expect(lastOverlay().crosshair).toEqual({ px: 450, py: 120 })
    fireEvent.mouseLeave(overlay)
    expect(lastOverlay().crosshair).toBeNull()
  })

  it('is clamped to the grid', async () => {
    const { overlay } = await loaded()
    await userEvent.click(toggle())
    move(overlay, 0, 0)
    expect(lastOverlay().crosshair).toEqual({ px: T.grid.left, py: T.grid.top })
    move(overlay, 5000, 5000)
    expect(lastOverlay().crosshair).toEqual({
      px: T.grid.right,
      py: T.grid.bottom,
    })
  })

  it('does not move the thresholds or repaint the base', async () => {
    const { overlay } = await loaded()
    await userEvent.click(toggle())
    const scene = lastScene()
    const count = fake.scenes.length
    move(overlay, 300, 200)
    move(overlay, 310, 210)
    expect(lastScene().points).toBe(scene.points)
    expect(lastScene().userDrugs).toBe(scene.userDrugs)
    expect(lastScene()).toMatchObject({ thresholdX: 2, thresholdY: 3 })
    // Any extra setScene calls must carry the same references (no repaint).
    for (const s of fake.scenes.slice(count - 1)) {
      expect(s.points).toBe(scene.points)
    }
  })
})

describe('"Move thresholds" control (RO-30)', () => {
  it('reports locked in aria-pressed and in its text', async () => {
    await loaded()
    expect(toggle()).toHaveAttribute('aria-pressed', 'false')
    expect(toggle()).toHaveTextContent('Move thresholds (locked)')
  })

  it('reports unlocked in aria-pressed and in its text after activation', async () => {
    await loaded()
    await userEvent.click(toggle())
    expect(toggle()).toHaveAttribute('aria-pressed', 'true')
    expect(toggle()).toHaveTextContent('Move thresholds (unlocked)')
  })

  it('does nothing when used while already unlocked', async () => {
    const { overlay } = await loaded()
    await userEvent.click(toggle())
    move(overlay, 300, 200)
    const scenes = fake.scenes.length
    const overlays = fake.overlays.length
    await userEvent.click(toggle())
    expect(toggle()).toHaveAttribute('aria-pressed', 'true')
    expect(toggle()).toHaveTextContent('Move thresholds (unlocked)')
    expect(fake.scenes.length).toBe(scenes)
    expect(fake.overlays.length).toBe(overlays)
    expect(lastOverlay().crosshair).toEqual({ px: 300, py: 200 })
  })

  it('can be activated from the keyboard', async () => {
    await loaded()
    const user = userEvent.setup()
    toggle().focus()
    await user.keyboard('{Enter}')
    expect(toggle()).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('clicking the plot (RO-32 to RO-35, RO-47)', () => {
  const click = (el: Element, px: number, py: number) =>
    fireEvent.click(el, { clientX: px, clientY: py })
  const open = async () => {
    const utils = await loaded()
    await userEvent.click(toggle())
    return utils
  }
  const ringsNow = () => lastOverlay().rings
  const pointOf = (id: number) => {
    const d = DRUGS.find((r) => r.LTKBID === id)!
    return T.toPixel(Math.log10(d.DOSE), d.ALOGP)
  }

  it('sets both thresholds to the clicked position, unsnapped, and locks there (RO-32)', async () => {
    const { overlay } = await open()
    const px = 313.3
    const py = 271.7 // empty grid, on no tick and near no point
    click(overlay, px, py)
    const at = T.toData(px, py)
    expect(lastScene().thresholdX).toBe(at.x)
    expect(lastScene().thresholdY).toBe(at.y)
    expect(lastScene().thresholdX).not.toBe(Math.round(at.x))
    expect(toggle()).toHaveAttribute('aria-pressed', 'false')
    expect(toggle()).toHaveTextContent('Move thresholds (locked)')
    const cross = lastOverlay().crosshair!
    expect(cross.px).toBeCloseTo(px, 9)
    expect(cross.py).toBeCloseTo(py, 9)
  })

  it('ignores clicks outside the grid and stays unlocked (RO-33)', async () => {
    const { overlay } = await open()
    const scene = lastScene()
    for (const [px, py] of [
      [10, 10], // the margin
      [400, 480], // the x axis labels
      [20, 250], // the y axis labels
      [T.grid.right + 5, 250],
    ]) {
      click(overlay, px, py)
    }
    expect(lastScene()).toBe(scene)
    expect(toggle()).toHaveAttribute('aria-pressed', 'true')
    expect(ringsNow()).toEqual([])
  })

  it('never moves the thresholds while locked, on empty grid or on a point (RO-34)', async () => {
    const { overlay } = await loaded()
    const scene = lastScene()
    click(overlay, 313.3, 271.7)
    expect(lastScene()).toBe(scene)
    const p = pointOf(1)
    click(overlay, p.px, p.py)
    expect(lastScene()).toBe(scene)
    expect(toggle()).toHaveAttribute('aria-pressed', 'false')
  })

  it('keeps the ring of a point clicked while locked (RO-47)', async () => {
    const { overlay } = await loaded()
    const p = pointOf(1)
    click(overlay, p.px, p.py)
    expect(ringsNow()).toEqual([{ x: Math.log10(500), y: 4, kind: 'most' }])
  })

  it('treats a click on a point as selection only: thresholds stay and it stays unlocked (RO-35)', async () => {
    const { overlay } = await open()
    const p = pointOf(2)
    click(overlay, p.px + 4, p.py - 4)
    expect(lastScene()).toMatchObject({ thresholdX: 2, thresholdY: 3 })
    expect(toggle()).toHaveAttribute('aria-pressed', 'true')
    expect(ringsNow()).toEqual([{ x: 1, y: 1, kind: 'most' }])
  })

  it('accumulates rings and keeps them when the pointer moves away (RO-47)', async () => {
    const { overlay } = await open()
    const a = pointOf(1)
    const b = pointOf(2)
    click(overlay, a.px, a.py)
    click(overlay, b.px, b.py)
    click(overlay, a.px, a.py) // again: no duplicate
    move(overlay, 700, 400)
    fireEvent.mouseLeave(overlay)
    expect(ringsNow()).toEqual([
      { x: Math.log10(500), y: 4, kind: 'most' },
      { x: 1, y: 1, kind: 'most' },
    ])
  })

  it('does not repaint the base layer for a ring', async () => {
    const { overlay } = await loaded()
    const scene = lastScene()
    const count = fake.scenes.length
    const p = pointOf(1)
    click(overlay, p.px, p.py)
    expect(fake.scenes.length).toBe(count)
    expect(lastScene()).toBe(scene)
  })
})

describe('hovering the plot (RO-39 to RO-43, RO-45, RO-46)', () => {
  const named = (id: number, name: string, dose: number, logP: number) => ({
    ...raw(id, dose, logP),
    Name: name,
  })
  const MITOTANE = named(10, 'mitotane', 10000, 5.745)
  const LOW = named(11, 'lowdrug', 0.001, -8.67)
  const EDGE = named(12, 'edgedrug', 630957, 9) // log10 about 5.8: the right edge
  const HOVER_DRUGS = [...DRUGS, MITOTANE, LOW, EDGE]
  const at = (r: RawDrug) => T.toPixel(Math.log10(r.DOSE), r.ALOGP)
  const ringsNow = () => lastOverlay().rings
  const tooltip = () => screen.queryByRole('tooltip')

  it('shows the ring and the tooltip for a drug within the pick distance (RO-39)', async () => {
    const { overlay } = await loaded(HOVER_DRUGS)
    const p = at(MITOTANE)
    move(overlay, p.px + 3, p.py - 4)
    expect(tooltip()).toHaveTextContent('mitotane(DD=10000 mg, logP=5.745)')
    expect(ringsNow()).toEqual([{ x: 4, y: 5.745, kind: 'most' }])
  })

  it('writes the tooltip text with no space before the parenthesis and the raw values (RO-41, RO-42)', async () => {
    const { overlay } = await loaded(HOVER_DRUGS)
    const low = at(LOW)
    move(overlay, low.px, low.py)
    expect(tooltip()?.textContent).toBe('lowdrug(DD=0.001 mg, logP=-8.67)')
    const p = at(MITOTANE)
    move(overlay, p.px, p.py)
    expect(tooltip()?.textContent).toBe('mitotane(DD=10000 mg, logP=5.745)')
  })

  it('withdraws the tooltip and the ring when no drug is found (RO-40)', async () => {
    const { overlay } = await loaded(HOVER_DRUGS)
    const p = at(MITOTANE)
    move(overlay, p.px, p.py)
    expect(tooltip()).toBeInTheDocument()
    move(overlay, p.px + 40, p.py + 40)
    expect(tooltip()).not.toBeInTheDocument()
    expect(ringsNow()).toEqual([])
  })

  it('withdraws both when the pointer leaves the plot (RO-40, RO-46)', async () => {
    const { overlay } = await loaded(HOVER_DRUGS)
    const p = at(MITOTANE)
    move(overlay, p.px, p.py)
    fireEvent.mouseLeave(overlay)
    expect(tooltip()).not.toBeInTheDocument()
    expect(ringsNow()).toEqual([])
  })

  it('withdraws the hover ring but keeps a permanent one on the same drug (RO-46, RO-47)', async () => {
    const { overlay } = await loaded(HOVER_DRUGS)
    const p = at(MITOTANE)
    fireEvent.click(overlay, { clientX: p.px, clientY: p.py })
    move(overlay, p.px, p.py)
    expect(ringsNow()).toHaveLength(2)
    fireEvent.mouseLeave(overlay)
    expect(ringsNow()).toEqual([{ x: 4, y: 5.745, kind: 'most' }])
  })

  it('adds the hover ring after the permanent rings, dropping none (RO-45)', async () => {
    const { overlay } = await loaded(HOVER_DRUGS)
    const a = at(DRUGS[0])
    fireEvent.click(overlay, { clientX: a.px, clientY: a.py })
    const p = at(MITOTANE)
    move(overlay, p.px, p.py)
    expect(ringsNow()).toEqual([
      { x: Math.log10(500), y: 4, kind: 'most' },
      { x: 4, y: 5.745, kind: 'most' },
    ])
  })

  it('works while the crosshair is locked, without moving it (RO-28)', async () => {
    const { overlay } = await loaded(HOVER_DRUGS)
    const cross = lastOverlay().crosshair
    const p = at(MITOTANE)
    move(overlay, p.px, p.py)
    expect(tooltip()).toBeInTheDocument()
    expect(lastOverlay().crosshair).toEqual(cross)
  })

  it('does not repaint the base layer for a hover', async () => {
    const { overlay } = await loaded(HOVER_DRUGS)
    const count = fake.scenes.length
    const p = at(MITOTANE)
    move(overlay, p.px, p.py)
    expect(fake.scenes.length).toBe(count)
  })

  describe('placement (RO-43)', () => {
    const SIZE = { w: 150, h: 20 }
    beforeEach(() => {
      Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
        configurable: true,
        get: () => SIZE.w,
      })
      Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
        configurable: true,
        get: () => SIZE.h,
      })
    })
    afterEach(() => {
      Reflect.deleteProperty(HTMLElement.prototype, 'offsetWidth')
      Reflect.deleteProperty(HTMLElement.prototype, 'offsetHeight')
    })
    const box = () => {
      const el = tooltip()!
      return { left: parseFloat(el.style.left), top: parseFloat(el.style.top) }
    }

    it('sits beside the data point, not the pointer', async () => {
      const { overlay } = await loaded(HOVER_DRUGS)
      const p = at(MITOTANE)
      move(overlay, p.px + 6, p.py + 6)
      const { left, top } = box()
      expect(left).toBeGreaterThan(p.px)
      expect(left).toBeLessThan(p.px + 20)
      expect(top + SIZE.h / 2).toBeCloseTo(p.py, 9)
    })

    it('flips to the left of a point at the right edge and stays inside the plot', async () => {
      const { overlay } = await loaded(HOVER_DRUGS)
      const p = at(EDGE)
      expect(p.px).toBeGreaterThan(800 - SIZE.w) // would overflow on the right
      move(overlay, p.px, p.py)
      const { left } = box()
      expect(left + SIZE.w).toBeLessThanOrEqual(p.px)
      expect(left).toBeGreaterThanOrEqual(0)
    })

    it('stays inside the plot at the left and top edges', async () => {
      const { overlay } = await loaded(HOVER_DRUGS)
      const p = at(LOW)
      move(overlay, p.px, p.py)
      const { left, top } = box()
      expect(left).toBeGreaterThanOrEqual(0)
      expect(top).toBeGreaterThanOrEqual(0)
      expect(top + SIZE.h).toBeLessThanOrEqual(500)
    })
  })
})

describe('typed thresholds (RO-36, RO-72)', () => {
  const doseField = () =>
    screen.getByRole('textbox', { name: 'Threshold daily dose (mg)' })
  const logPField = () =>
    screen.getByRole('textbox', { name: 'Threshold logP' })
  const apply = () => screen.getByRole('button', { name: 'Set thresholds' })
  const typeBoth = async (dose: string, logP: string) => {
    const user = userEvent.setup()
    await user.clear(doseField())
    if (dose) await user.type(doseField(), dose)
    await user.clear(logPField())
    if (logP) await user.type(logPField(), logP)
    return user
  }

  it('starts with the default thresholds in the fields', async () => {
    await loaded()
    expect(doseField()).toHaveValue('100')
    expect(logPField()).toHaveValue('3')
  })

  it('moves the thresholds in plotted space and re-locks the crosshair there (RO-36)', async () => {
    await loaded()
    const user = await typeBoth('250', '1.4')
    await user.click(toggle()) // unlocked first: applying must lock again
    await user.click(apply())
    expect(lastScene().thresholdX).toBe(Math.log10(250))
    expect(lastScene().thresholdY).toBe(1.4)
    const at = T.toPixel(Math.log10(250), 1.4)
    expect(lastOverlay().crosshair).toEqual({ px: at.px, py: at.py })
    expect(toggle()).toHaveAttribute('aria-pressed', 'false')
    expect(doseField()).toHaveValue('250')
    expect(logPField()).toHaveValue('1.4')
  })

  it('applies from the keyboard with Enter', async () => {
    await loaded()
    const user = await typeBoth('250', '1.4')
    await user.keyboard('{Enter}')
    expect(lastScene().thresholdX).toBe(Math.log10(250))
  })

  it.each([
    ['abc', 'a non-number'],
    ['0', 'zero'],
    ['-5', 'a negative number'],
    ['', 'nothing'],
  ])(
    'rejects a dose of %s (%s): message beside the dose, thresholds stay, text stays',
    async (bad) => {
      await loaded()
      const user = await typeBoth(bad, '1.4')
      const scene = lastScene()
      await user.click(apply())
      expect(lastScene()).toBe(scene)
      expect(lastScene()).toMatchObject({ thresholdX: 2, thresholdY: 3 })
      expect(doseField()).toHaveAccessibleDescription(
        'Threshold dose must be a number above zero.',
      )
      expect(doseField()).toHaveAttribute('aria-invalid', 'true')
      expect(logPField()).not.toHaveAttribute('aria-invalid')
      expect(doseField()).toHaveValue(bad)
      expect(logPField()).toHaveValue('1.4')
    },
  )

  it('rejects a non-numeric logP with its message beside the logP field only', async () => {
    await loaded()
    const user = await typeBoth('250', 'abc')
    await user.click(apply())
    expect(lastScene()).toMatchObject({ thresholdX: 2, thresholdY: 3 })
    expect(logPField()).toHaveAccessibleDescription(
      'Threshold logP must be a number.',
    )
    expect(doseField()).not.toHaveAttribute('aria-invalid')
    expect(doseField()).toHaveValue('250')
    expect(logPField()).toHaveValue('abc')
  })

  it('keeps the lock state, the rings and the crosshair on a rejection', async () => {
    const { overlay } = await loaded()
    const user = userEvent.setup()
    await user.click(toggle())
    const p = T.toPixel(Math.log10(500), 4)
    fireEvent.click(overlay, { clientX: p.px, clientY: p.py })
    await user.click(toggle())
    const rings = lastOverlay().rings
    await typeBoth('abc', '1')
    await user.click(apply())
    expect(toggle()).toHaveAttribute('aria-pressed', 'true')
    expect(lastOverlay().rings).toEqual(rings)
    expect(lastScene()).toMatchObject({ thresholdX: 2, thresholdY: 3 })
  })

  it('clears the message once a valid pair is applied', async () => {
    await loaded()
    const user = await typeBoth('abc', '1')
    await user.click(apply())
    await user.clear(doseField())
    await user.type(doseField(), '50')
    await user.click(apply())
    expect(doseField()).not.toHaveAttribute('aria-invalid')
    expect(lastScene().thresholdX).toBe(Math.log10(50))
  })

  it('shows a click on the plot in the fields', async () => {
    const { overlay } = await loaded()
    await userEvent.click(toggle())
    const px = T.toPixel(Math.log10(250), 1.4)
    fireEvent.click(overlay, { clientX: px.px, clientY: px.py })
    expect(Number((doseField() as HTMLInputElement).value)).toBeCloseTo(250, 0)
  })

  it('leaves a hover on a drug alone: it does not depend on the thresholds', async () => {
    const { overlay } = await loaded()
    const p = T.toPixel(Math.log10(500), 4)
    move(overlay, p.px, p.py)
    const user = await typeBoth('250', '1.4')
    await user.click(apply())
    expect(screen.getByRole('tooltip')).toHaveTextContent(
      'drug1(DD=500 mg, logP=4)',
    )
  })
})
