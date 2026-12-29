import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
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
  /** How many times the table component has rendered. */
  tableRenders: 0,
  /** When set, what the fake renderer reports as its transform. */
  rendererTransform: null as ReturnType<typeof createTransform> | null,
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
        getTransform: () => fake.rendererTransform ?? transform,
        destroy: () => void (fake.destroyed += 1),
      }
    },
  }
})

// Counts renders of the table, so a test can see a pointer move leave it alone.
vi.mock('../../layout/components', async (importActual) => {
  const actual = await importActual<typeof import('../../layout/components')>()
  return {
    ...actual,
    DataTable: (props: Parameters<typeof actual.DataTable>[0]) => {
      fake.tableRenders += 1
      return actual.DataTable(props)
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
  fake.rendererTransform = null
  fake.tableRenders = 0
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
/** The live region for the data's loading and failure; the table's row count
 * and the add-a-drug note are other status regions. */
const dataStatus = () => screen.getByRole('status', { name: 'Data status' })
const plotTable = () => screen.getByRole('table', { name: 'Plotted drugs' })
/** Each body row's cells by column, in order. */
const tableRows = () =>
  within(plotTable())
    .getAllByRole('row')
    .slice(1)
    .map((row) => {
      const [name, dose, logP, cls, region] = within(row)
        .getAllByRole('cell')
        .map((c) => c.textContent ?? '')
      return { row, name, dose, logP, cls, region }
    })
const userRows = () => tableRows().filter((r) => r.cls === 'User drug')

/** A row as one sentence: the tooltip's text, then the region in words. */
const describeRow = (r: {
  name: string
  dose: string
  logP: string
  region: string
}) =>
  `${r.name}(DD=${r.dose} mg, logP=${r.logP}): ` +
  `${r.region.charAt(0).toLowerCase()}${r.region.slice(1)}`
const drugRows = () => userRows().map(describeRow)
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
    expect(dataStatus()).toHaveTextContent(/loading/i)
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
    // The live region stays and is emptied: one inserted already holding text
    // is not reliably announced.
    expect(dataStatus()).toBeEmptyDOMElement()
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
  const TOP = named(13, 'topdrug', 0.001, 9.9) // the top-left corner
  const HOVER_DRUGS = [...DRUGS, MITOTANE, LOW, EDGE, TOP]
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
      SIZE.h = 20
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

    it('is pushed down from the top edge when centring it would leave the plot', async () => {
      SIZE.h = 120 // tall enough that centring beside a point near the top overflows
      const { overlay } = await loaded(HOVER_DRUGS)
      const p = at(TOP)
      expect(p.py - SIZE.h / 2).toBeLessThan(0) // unclamped it would start above the plot
      move(overlay, p.px, p.py)
      const { left, top } = box()
      expect(top).toBeGreaterThanOrEqual(0)
      expect(left).toBeGreaterThanOrEqual(0)
    })

    it('is lifted from the bottom edge when centring it would leave the plot', async () => {
      SIZE.h = 200
      const { overlay } = await loaded(HOVER_DRUGS)
      const p = at(LOW)
      expect(p.py + SIZE.h / 2).toBeGreaterThan(500) // unclamped it would end below the plot
      move(overlay, p.px, p.py)
      const { top } = box()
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

  it('keeps the locked crosshair on the grid edge, with the lines, for thresholds beyond the axes (RO-26, RO-28)', async () => {
    await loaded()
    const user = await typeBoth('1e9', '50')
    await user.click(apply())
    expect(toggle()).toHaveAttribute('aria-pressed', 'false') // still locked
    const edge = T.toPixel(5.8, 10)
    expect(lastOverlay().crosshair).toEqual({ px: edge.px, py: edge.py })
    const low = await typeBoth('1e-9', '-50')
    await low.click(apply())
    const corner = T.toPixel(-3, -10)
    expect(lastOverlay().crosshair).toEqual({ px: corner.px, py: corner.py })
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
    expect(doseField()).toHaveAccessibleDescription('In mg, above zero.')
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

describe('the user drug form (RO-51 to RO-60)', () => {
  const nameField = () => screen.getByRole('textbox', { name: 'Name' })
  const doseField = () =>
    screen.getByRole('textbox', { name: 'Daily dose (mg)' })
  const logPField = () => screen.getByRole('textbox', { name: 'logP' })
  const go = () => screen.getByRole('button', { name: 'GO' })
  /** Type into the form without pressing GO. */
  async function fill(dose: string, logP: string, name = '') {
    const user = userEvent.setup()
    for (const [field, value] of [
      [nameField(), name],
      [doseField(), dose],
      [logPField(), logP],
    ] as const) {
      await user.clear(field)
      if (value) await user.type(field, value)
    }
    return user
  }
  /** Type and press GO. */
  async function add(dose: string, logP: string, name = '') {
    const user = await fill(dose, logP, name)
    await user.click(go())
    return user
  }
  const pixel = (dose: number, logP: number) =>
    T.toPixel(Math.log10(dose), logP)

  it('starts with three empty inputs and the actions GO and RESET (RO-51)', async () => {
    await loaded()
    for (const f of [nameField(), doseField(), logPField()])
      expect(f).toHaveValue('')
    expect(screen.getByRole('button', { name: 'GO' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'RESET' })).toBeInTheDocument()
    expect(drugRows()).toEqual([])
  })

  it('puts every field in its own labelled control, each with its hint as description', async () => {
    await loaded()
    expect(doseField()).toHaveAccessibleDescription('In mg, above zero.')
    expect(logPField()).toHaveAccessibleDescription('Any number.')
    expect(nameField()).toHaveAccessibleDescription(
      'Optional. Left empty, the drug is called NewDrug.',
    )
  })

  describe('validation (RO-52, RO-72)', () => {
    it.each([
      ['abc', '2', 'a non-number'],
      ['0', '2', 'zero'],
      ['-5', '2', 'a negative number'],
      ['', '2', 'nothing'],
    ])(
      'rejects a dose of %s (%s): message beside the dose, nothing added, text kept',
      async (dose, logP) => {
        await loaded()
        const scene = lastScene()
        await add(dose, logP, 'Mine')
        expect(doseField()).toHaveAccessibleDescription(
          'Daily dose must be a number above zero.',
        )
        expect(doseField()).toHaveAttribute('aria-invalid', 'true')
        expect(logPField()).not.toHaveAttribute('aria-invalid')
        expect(lastScene()).toBe(scene)
        expect(lastScene().userDrugs).toHaveLength(0)
        expect(drugRows()).toEqual([])
        expect(doseField()).toHaveValue(dose)
        expect(logPField()).toHaveValue(logP)
        expect(nameField()).toHaveValue('Mine')
      },
    )

    it('rejects a logP that is not a number, with the message beside the logP only', async () => {
      await loaded()
      await add('50', 'abc')
      expect(logPField()).toHaveAccessibleDescription('logP must be a number.')
      expect(logPField()).toHaveAttribute('aria-invalid', 'true')
      expect(doseField()).not.toHaveAttribute('aria-invalid')
      expect(lastScene().userDrugs).toHaveLength(0)
      expect(doseField()).toHaveValue('50')
      expect(logPField()).toHaveValue('abc')
    })

    it('trims surrounding whitespace', async () => {
      await loaded()
      await add(' 50 ', ' 2 ')
      expect(lastScene().userDrugs).toHaveLength(1)
    })

    it('keeps the earlier drug, its ring and the typed values when a later GO fails (RO-72)', async () => {
      const { overlay } = await loaded()
      await add('30', '-2', 'First')
      const p = pixel(30, -2)
      fireEvent.click(overlay, { clientX: p.px, clientY: p.py })
      const rings = lastOverlay().rings
      expect(rings).toHaveLength(1)
      const scene = lastScene()
      await add('40', 'abc', 'Second')
      expect(lastScene()).toBe(scene)
      expect(lastScene().userDrugs).toHaveLength(1)
      expect(lastOverlay().rings).toEqual(rings)
      expect(drugRows()).toHaveLength(1)
      expect(nameField()).toHaveValue('Second')
      expect(doseField()).toHaveValue('40')
      expect(logPField()).toHaveValue('abc')
    })

    it('clears the messages once a valid drug is added', async () => {
      await loaded()
      const user = await add('abc', 'xyz')
      await user.clear(doseField())
      await user.type(doseField(), '50')
      await user.clear(logPField())
      await user.type(logPField(), '2')
      await user.click(go())
      expect(doseField()).not.toHaveAttribute('aria-invalid')
      expect(logPField()).not.toHaveAttribute('aria-invalid')
    })
  })

  describe('where a drug is drawn and what it says (RO-53, RO-54)', () => {
    it('places it at log10(dose) and logP and shows the typed values in its tooltip', async () => {
      const { overlay } = await loaded()
      await add('500', '4.5', 'Mine')
      expect(lastScene().userDrugs).toHaveLength(1)
      expect(lastScene().userDrugs[0]).toMatchObject({
        x: Math.log10(500),
        y: 4.5,
      })
      const p = pixel(500, 4.5)
      move(overlay, p.px, p.py)
      expect(screen.getByRole('tooltip').textContent).toBe(
        'Mine(DD=500 mg, logP=4.5)',
      )
    })

    it('names an unnamed drug NewDrug', async () => {
      const { overlay } = await loaded()
      await add('500', '4.5')
      const p = pixel(500, 4.5)
      move(overlay, p.px, p.py)
      expect(screen.getByRole('tooltip').textContent).toBe(
        'NewDrug(DD=500 mg, logP=4.5)',
      )
      expect(drugRows()).toEqual([
        'NewDrug(DD=500 mg, logP=4.5): in the high-risk region',
      ])
    })

    it('treats a name of spaces as empty', async () => {
      await loaded()
      await add('500', '4.5', '   ')
      expect(drugRows()[0]).toMatch(/^NewDrug\(/)
    })

    it('shows the values as typed, in plain decimals, even for a tiny dose (RO-42)', async () => {
      await loaded()
      await add('0.0000001', '-0.0000001', 'Tiny')
      expect(drugRows()).toEqual([
        'Tiny(DD=0.0000001 mg, logP=-0.0000001): outside the high-risk region; not plotted, outside the plotted range',
      ])
    })

    it('hovers a user drug with its own text and ring, over a dataset drug beneath it', async () => {
      const { overlay } = await loaded()
      await add('500', '4', 'Mine') // exactly on dataset drug1
      const p = pixel(500, 4)
      move(overlay, p.px, p.py)
      expect(screen.getByRole('tooltip').textContent).toBe(
        'Mine(DD=500 mg, logP=4)',
      )
      expect(lastOverlay().rings).toEqual([
        { x: Math.log10(500), y: 4, kind: 'user' },
      ])
    })

    it('opens a permanent ring on a clicked user drug, and not the undrawn drug before it', async () => {
      const { overlay } = await loaded()
      await add('0.0001', '2', 'Hidden') // accepted, not drawn: state index 0
      await add('30', '-2', 'Shown') // drawn: state index 1
      const p = pixel(30, -2)
      fireEvent.click(overlay, { clientX: p.px, clientY: p.py })
      expect(lastOverlay().rings).toEqual([
        { x: Math.log10(30), y: -2, kind: 'user' },
      ])
      move(overlay, 700, 450)
      fireEvent.mouseLeave(overlay)
      expect(lastOverlay().rings).toEqual([
        { x: Math.log10(30), y: -2, kind: 'user' },
      ])
    })

    it('updates a tooltip already showing when GO adds a drug under the pointer (stale hover)', async () => {
      const { overlay } = await loaded()
      const p = pixel(500, 4)
      move(overlay, p.px, p.py) // dataset drug1 under the pointer
      expect(screen.getByRole('tooltip').textContent).toBe(
        'drug1(DD=500 mg, logP=4)',
      )
      await add('500', '4', 'Mine') // the pointer has not moved
      expect(screen.getByRole('tooltip').textContent).toBe(
        'Mine(DD=500 mg, logP=4)',
      )
      expect(lastOverlay().rings).toEqual([
        { x: Math.log10(500), y: 4, kind: 'user' },
      ])
    })
  })

  describe('the region mark (RO-55, RO-56)', () => {
    it('says in words whether a drug is in the high-risk region, with no colour needed', async () => {
      await loaded()
      await add('500', '4.5', 'In')
      await add('10', '1', 'Out')
      expect(drugRows()).toEqual([
        'In(DD=500 mg, logP=4.5): in the high-risk region',
        'Out(DD=10 mg, logP=1): outside the high-risk region',
      ])
    })

    it('counts a dose of exactly 100 with a logP of exactly 3 as inside, against the defaults', async () => {
      await loaded()
      await add('100', '3', 'Edge')
      expect(drugRows()).toEqual([
        'Edge(DD=100 mg, logP=3): in the high-risk region',
      ])
    })

    it.each([
      ['99.99', '3'],
      ['100', '2.99'],
    ])('counts %s mg / logP %s as outside', async (dose, logP) => {
      await loaded()
      await add(dose, logP)
      expect(drugRows()[0]).toMatch(/: outside the high-risk region$/)
    })

    it('keeps the mark it had when the thresholds are moved afterwards', async () => {
      await loaded()
      const user = userEvent.setup()
      await add('500', '4.5', 'In') // inside at the defaults
      await add('10', '1', 'Out') // outside at the defaults
      const set = async (dose: string, logP: string) => {
        const d = screen.getByRole('textbox', {
          name: 'Threshold daily dose (mg)',
        })
        const l = screen.getByRole('textbox', { name: 'Threshold logP' })
        await user.clear(d)
        await user.type(d, dose)
        await user.clear(l)
        await user.type(l, logP)
        await user.click(screen.getByRole('button', { name: 'Set thresholds' }))
      }
      await set('5000', '9') // 'In' would now be outside, 'Out' still outside
      expect(lastScene().thresholdX).toBe(Math.log10(5000))
      await set('1', '-5') // 'Out' would now be inside
      expect(lastScene().thresholdY).toBe(-5)
      expect(drugRows()).toEqual([
        'In(DD=500 mg, logP=4.5): in the high-risk region',
        'Out(DD=10 mg, logP=1): outside the high-risk region',
      ])
      // and a drug added now is judged against the thresholds now in force
      await add('10', '1', 'Later')
      expect(drugRows()[2]).toMatch(/: in the high-risk region$/)
    })
  })

  describe('not a dataset drug (RO-57)', () => {
    it('adds no link and no legend entry, and a click on it opens nothing', async () => {
      const { overlay } = await loaded()
      // the static help and reference links, and nothing a drug could add
      const links = screen.getAllByRole('link').length
      await add('30', '-2', 'Mine')
      const p = pixel(30, -2)
      fireEvent.click(overlay, { clientX: p.px, clientY: p.py })
      expect(screen.getAllByRole('link')).toHaveLength(links)
      expect(links).toBe(5)
      expect(screen.queryByText(/legend/i)).not.toBeInTheDocument()
      // the drug is a plot marker only: a click yields a ring and no navigation
      expect(lastOverlay().rings).toEqual([
        { x: Math.log10(30), y: -2, kind: 'user' },
      ])
    })
  })

  it('accumulates drugs, in the order added (RO-58)', async () => {
    await loaded()
    await add('30', '-2', 'First')
    await add('40', '1', 'Second')
    expect(lastScene().userDrugs).toHaveLength(2)
    expect(lastScene().userDrugs[0]).toMatchObject({ y: -2 })
    expect(lastScene().userDrugs[1]).toMatchObject({ y: 1 })
    expect(drugRows()).toHaveLength(2)
  })

  describe('after GO (RO-59)', () => {
    it('leaves the typed values and the locked crosshair as they were', async () => {
      await loaded()
      const crosshair = lastOverlay().crosshair
      await add('500', '4.5', 'Mine')
      expect(nameField()).toHaveValue('Mine')
      expect(doseField()).toHaveValue('500')
      expect(logPField()).toHaveValue('4.5')
      expect(toggle()).toHaveAttribute('aria-pressed', 'false')
      expect(lastOverlay().crosshair).toEqual(crosshair)
    })

    it('leaves an unlocked crosshair unlocked', async () => {
      await loaded()
      await userEvent.click(toggle())
      await add('500', '4.5')
      expect(toggle()).toHaveAttribute('aria-pressed', 'true')
      expect(lastScene()).toMatchObject({ thresholdX: 2, thresholdY: 3 })
    })

    it('adds a second drug with the same typed values on another GO', async () => {
      await loaded()
      const user = await add('500', '4.5')
      await user.click(go())
      expect(lastScene().userDrugs).toHaveLength(2)
    })
  })

  describe('outside the plotted range (RO-60)', () => {
    it.each([
      ['0.0001', '2', 'dose below the range'],
      ['500', '50', 'logP above the range'],
      ['500', '-50', 'logP below the range'],
      ['1000000', '2', 'dose above the range'],
    ])(
      'accepts %s mg / logP %s (%s): not drawn, with a note and a listing',
      async (dose, logP) => {
        await loaded()
        await add(dose, logP, 'Far')
        expect(lastScene().userDrugs).toHaveLength(0)
        expect(
          screen.getByText(
            'This drug is outside the plotted range, so it is not drawn.',
          ),
        ).toBeInTheDocument()
        expect(drugRows()).toHaveLength(1)
        expect(drugRows()[0]).toContain('not plotted')
        expect(doseField()).toHaveValue(dose) // inputs stay, as for any GO
      },
    )

    it('draws a drug exactly on the range limits', async () => {
      await loaded()
      await add('0.001', '-10') // the bottom-left corner, both bounds inclusive
      expect(lastScene().userDrugs).toHaveLength(1)
      expect(drugRows()[0]).not.toContain('not plotted')
    })

    it('withdraws the note when the next drug is inside the range', async () => {
      await loaded()
      await add('0.0001', '2')
      await add('500', '4.5')
      expect(
        screen.queryByText(/outside the plotted range, so it is not drawn/),
      ).not.toBeInTheDocument()
      expect(lastScene().userDrugs).toHaveLength(1)
    })
  })
})

describe('RESET (RO-61)', () => {
  const nameField = () => screen.getByRole('textbox', { name: 'Name' })
  const doseField = () =>
    screen.getByRole('textbox', { name: 'Daily dose (mg)' })
  const logPField = () => screen.getByRole('textbox', { name: 'logP' })
  const reset = () => screen.getByRole('button', { name: 'RESET' })
  const click = (el: Element, px: number, py: number) =>
    fireEvent.click(el, { clientX: px, clientY: py })
  const pixel = (dose: number, logP: number) =>
    T.toPixel(Math.log10(dose), logP)

  /** The user's work, all of it: two drugs, two permanent rings, thresholds
   * moved, the crosshair unlocked again and fresh text typed in the form. */
  async function workedPage() {
    const utils = await loaded()
    const user = userEvent.setup()
    for (const [name, dose, logP] of [
      ['First', '30', '-2'],
      ['Second', '40', '1'],
    ]) {
      await user.clear(nameField())
      await user.type(nameField(), name)
      await user.clear(doseField())
      await user.type(doseField(), dose)
      await user.clear(logPField())
      await user.type(logPField(), logP)
      await user.click(screen.getByRole('button', { name: 'GO' }))
    }
    await user.click(toggle())
    const user1 = pixel(30, -2)
    click(utils.overlay, user1.px, user1.py)
    const data1 = pixel(500, 4)
    click(utils.overlay, data1.px, data1.py)
    click(utils.overlay, 313.3, 271.7) // empty grid: moves and locks
    await user.click(toggle()) // unlocked again
    await user.clear(doseField())
    await user.type(doseField(), '77')
    return { ...utils, user }
  }

  it('starts from a genuinely changed state', async () => {
    await workedPage()
    expect(lastScene().userDrugs).toHaveLength(2)
    expect(lastOverlay().rings).toHaveLength(2)
    expect(lastScene().thresholdX).not.toBe(2)
    expect(toggle()).toHaveAttribute('aria-pressed', 'true')
    expect(nameField()).toHaveValue('Second')
    expect(doseField()).toHaveValue('77')
    expect(drugRows()).toHaveLength(2)
  })

  it('clears the three inputs', async () => {
    const { user } = await workedPage()
    await user.click(reset())
    expect(nameField()).toHaveValue('')
    expect(doseField()).toHaveValue('')
    expect(logPField()).toHaveValue('')
  })

  it('removes every user drug from the plot and from the table', async () => {
    const { user } = await workedPage()
    await user.click(reset())
    expect(lastScene().userDrugs).toHaveLength(0)
    expect(drugRows()).toEqual([])
  })

  it('clears every permanent ring, dataset and user', async () => {
    const { user } = await workedPage()
    await user.click(reset())
    expect(lastOverlay().rings).toEqual([])
  })

  it('returns the thresholds to dose 100 mg and logP 3, drawn and typed', async () => {
    const { user } = await workedPage()
    await user.click(reset())
    expect(lastScene()).toMatchObject({ thresholdX: 2, thresholdY: 3 })
    expect(
      screen.getByRole('textbox', { name: 'Threshold daily dose (mg)' }),
    ).toHaveValue('100')
    expect(screen.getByRole('textbox', { name: 'Threshold logP' })).toHaveValue(
      '3',
    )
  })

  it('locks the crosshair at the defaults, from an unlocked page', async () => {
    const { overlay, user } = await workedPage()
    move(overlay, 300, 200)
    expect(lastOverlay().crosshair).toEqual({ px: 300, py: 200 })
    await user.click(reset())
    expect(toggle()).toHaveAttribute('aria-pressed', 'false')
    const at = T.toPixel(2, 3)
    expect(lastOverlay().crosshair).toEqual({ px: at.px, py: at.py })
    move(overlay, 600, 100)
    expect(lastOverlay().crosshair).toEqual({ px: at.px, py: at.py })
  })

  it('keeps the dataset on the plot', async () => {
    const { user } = await workedPage()
    await user.click(reset())
    expect(lastScene().points.map((p) => p.name)).toEqual(['drug1', 'drug2'])
  })

  it('clears a rejection message and its aria-invalid', async () => {
    const { user } = await workedPage()
    await user.clear(logPField())
    await user.type(logPField(), 'abc')
    await user.click(screen.getByRole('button', { name: 'GO' }))
    expect(logPField()).toHaveAttribute('aria-invalid', 'true')
    await user.click(reset())
    expect(logPField()).not.toHaveAttribute('aria-invalid')
    expect(logPField()).toHaveAccessibleDescription('Any number.')
  })

  it('does not bring back the old crosshair position when unlocked later', async () => {
    const { overlay, user } = await workedPage()
    move(overlay, 300, 200)
    await user.click(reset())
    await user.click(toggle())
    expect(lastOverlay().crosshair).toBeNull() // no pointer yet, not (300, 200)
    move(overlay, 450, 120)
    expect(lastOverlay().crosshair).toEqual({ px: 450, py: 120 })
  })

  it('withdraws the tooltip of a user drug that no longer exists', async () => {
    const { overlay, user } = await workedPage()
    const p = pixel(40, 1)
    move(overlay, p.px, p.py)
    expect(screen.getByRole('tooltip')).toHaveTextContent('Second(DD=40')
    await user.click(reset())
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })
})

describe('the statement of what is plotted (RO-08)', () => {
  it('states 329 of 504 and the three reasons for the reference dataset', async () => {
    const file = resolve(process.cwd(), '../data/ro2.json')
    const reference = (
      JSON.parse(readFileSync(file, 'utf8')) as { Drugs: RawDrug[] }
    ).Drugs
    await loaded(reference)
    expect(
      screen.getByText(
        '329 of 504 drugs are plotted. Of the rest, 170 have no daily dose, 1 has no logP, and 4 have a logP outside the plotted range.',
      ),
    ).toBeVisible()
  })

  it('derives its figures from the dataset it was given', async () => {
    await loaded([
      raw(1, 500, 4),
      raw(2, 10, 1),
      raw(3, -99999, 2),
      raw(4, 50, 15),
    ])
    expect(
      screen.getByText(
        '2 of 4 drugs are plotted. Of the rest, 1 has no daily dose and 1 has a logP outside the plotted range.',
      ),
    ).toBeVisible()
  })

  it('states nothing while the data is loading', () => {
    render(<Ro2Page />)
    expect(
      screen.queryByText(/plotted|no drugs|0 of 0/),
    ).not.toBeInTheDocument()
  })

  it('states nothing after the data failed, rather than a fact about 0 of 0', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new Error('down'))),
    )
    render(<Ro2Page />)
    await act(async () => undefined)
    expect(
      screen.queryByText(/plotted|no drugs|0 of 0/),
    ).not.toBeInTheDocument()
  })
})

describe('a dataset that cannot be loaded (RO-03)', () => {
  const ERROR = /could not be loaded/i
  const click = (el: Element, px: number, py: number) =>
    fireEvent.click(el, { clientX: px, clientY: py })

  /** Render with the request failing, and let the failure arrive. */
  async function failed(
    fetchImpl: () => Promise<unknown> = () =>
      Promise.reject(new Error('network down')),
  ) {
    vi.stubGlobal('fetch', vi.fn(fetchImpl))
    const utils = render(<Ro2Page />)
    await act(async () => undefined)
    const canvases = utils.container.querySelectorAll('canvas')
    return { ...utils, base: canvases[0], overlay: canvases[1] }
  }

  it('says in visible text that the data could not be loaded, and stops saying it is loading', async () => {
    await failed()
    expect(dataStatus()).toHaveTextContent(ERROR)
    expect(dataStatus()).not.toHaveTextContent(/^loading/i)
    expect(dataStatus()).toBeVisible()
  })

  it.each([
    ['an HTTP error status', () => Promise.resolve({ ok: false, status: 500 })],
    [
      'a body that is not the dataset',
      () => Promise.resolve({ ok: true, json: async () => ({ nothing: 1 }) }),
    ],
  ])('says the same for %s', async (_name, impl) => {
    await failed(impl)
    expect(dataStatus()).toHaveTextContent(ERROR)
  })

  it('changes the text of one live region rather than inserting a new one', async () => {
    let rejectFetch: (e: Error) => void = () => undefined
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise((_, reject) => {
            rejectFetch = reject
          }),
      ),
    )
    render(<Ro2Page />)
    const region = dataStatus()
    expect(region).toHaveTextContent(/loading/i)
    await act(async () => rejectFetch(new Error('down')))
    expect(dataStatus()).toBe(region)
    expect(region).toHaveTextContent(ERROR)
  })

  it('keeps the two threshold lines at dose 100 mg and logP 3, with no points', async () => {
    await failed()
    expect(lastScene()).toMatchObject({ thresholdX: 2, thresholdY: 3 })
    expect(lastScene().points).toHaveLength(0)
    expect(lastScene().userDrugs).toHaveLength(0)
  })

  it('leaves the crosshair unlocked, following the pointer (the opposite of a normal load)', async () => {
    const { overlay } = await failed()
    expect(toggle()).toHaveAttribute('aria-pressed', 'true')
    expect(toggle()).toHaveTextContent('Move thresholds (unlocked)')
    expect(lastOverlay().crosshair).toBeNull() // no pointer yet
    move(overlay, 300, 200)
    expect(lastOverlay().crosshair).toEqual({ px: 300, py: 200 })
    move(overlay, 450, 120)
    expect(lastOverlay().crosshair).toEqual({ px: 450, py: 120 })
    fireEvent.mouseLeave(overlay)
    expect(lastOverlay().crosshair).toBeNull()
  })

  it('a normal load, by contrast, locks the crosshair and ignores the pointer', async () => {
    const { overlay } = await loaded()
    expect(toggle()).toHaveAttribute('aria-pressed', 'false')
    move(overlay, 300, 200)
    const at = T.toPixel(2, 3)
    expect(lastOverlay().crosshair).toEqual({ px: at.px, py: at.py })
    expect(dataStatus()).toBeEmptyDOMElement()
  })

  it('RESET after a failed load returns the thresholds to the defaults and leaves the crosshair unlocked', async () => {
    const { overlay } = await failed()
    click(overlay, 313.3, 271.7)
    expect(lastScene().thresholdX).not.toBe(2)
    await userEvent.click(screen.getByRole('button', { name: 'RESET' }))
    expect(lastScene()).toMatchObject({ thresholdX: 2, thresholdY: 3 })
    expect(
      screen.getByRole('textbox', { name: 'Threshold daily dose (mg)' }),
    ).toHaveValue('100')
    expect(toggle()).toHaveAttribute('aria-pressed', 'true')
    move(overlay, 300, 200)
    expect(lastOverlay().crosshair).toEqual({ px: 300, py: 200 })
  })

  it('typed thresholds after a failed load apply and leave the crosshair unlocked', async () => {
    const { overlay } = await failed()
    const user = userEvent.setup()
    const dose = screen.getByRole('textbox', {
      name: 'Threshold daily dose (mg)',
    })
    await user.clear(dose)
    await user.type(dose, '250')
    await user.click(screen.getByRole('button', { name: 'Set thresholds' }))
    expect(lastScene().thresholdX).toBe(Math.log10(250))
    expect(toggle()).toHaveAttribute('aria-pressed', 'true')
    move(overlay, 300, 200)
    expect(lastOverlay().crosshair).toEqual({ px: 300, py: 200 })
  })

  it('a lock made before the request rejects does not survive the failure', async () => {
    let rejectFetch: (e: Error) => void = () => undefined
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise((_, reject) => {
            rejectFetch = reject
          }),
      ),
    )
    const { container } = render(<Ro2Page />)
    const overlay = container.querySelectorAll('canvas')[1]
    const user = userEvent.setup()
    await user.click(toggle())
    click(overlay, 313.3, 271.7) // moves and locks, while still loading
    expect(toggle()).toHaveAttribute('aria-pressed', 'false')
    await act(async () => rejectFetch(new Error('down')))
    expect(toggle()).toHaveAttribute('aria-pressed', 'true')
    move(overlay, 300, 200)
    expect(lastOverlay().crosshair).toEqual({ px: 300, py: 200 })
  })

  it('leaves no empty paragraph behind once the data has loaded', async () => {
    const { container } = await loaded()
    expect(dataStatus()).toBeEmptyDOMElement()
    expect(container.querySelectorAll('p:empty')).toHaveLength(0)
  })

  it('still lets the user set thresholds with a click and add a drug', async () => {
    const { overlay } = await failed()
    click(overlay, 313.3, 271.7)
    expect(lastScene().thresholdX).not.toBe(2)
    // No data, so no lock: the click moved the thresholds, nothing re-locked.
    expect(toggle()).toHaveAttribute('aria-pressed', 'true')
    move(overlay, 420, 180)
    expect(lastOverlay().crosshair).toEqual({ px: 420, py: 180 })
    const user = userEvent.setup()
    await user.type(
      screen.getByRole('textbox', { name: 'Daily dose (mg)' }),
      '30',
    )
    await user.type(screen.getByRole('textbox', { name: 'logP' }), '-2')
    await user.click(screen.getByRole('button', { name: 'GO' }))
    expect(lastScene().userDrugs).toHaveLength(1)
    move(overlay, 400, 300) // hover and clicks on an empty dataset do not throw
    click(overlay, 400, 300)
    expect(dataStatus()).toHaveTextContent(ERROR)
  })
})

describe("a failed action leaves the user's work in place (RO-72)", () => {
  const nameField = () => screen.getByRole('textbox', { name: 'Name' })
  const doseField = () =>
    screen.getByRole('textbox', { name: 'Daily dose (mg)' })
  const logPField = () => screen.getByRole('textbox', { name: 'logP' })
  const tDose = () =>
    screen.getByRole('textbox', { name: 'Threshold daily dose (mg)' })
  const tLogP = () => screen.getByRole('textbox', { name: 'Threshold logP' })
  const go = () => screen.getByRole('button', { name: 'GO' })
  const setT = () => screen.getByRole('button', { name: 'Set thresholds' })
  const retype = async (
    user: ReturnType<typeof userEvent.setup>,
    field: HTMLElement,
    value: string,
  ) => {
    await user.clear(field)
    if (value) await user.type(field, value)
  }

  /** A valid drug, a ring on it, and moved thresholds: the work to protect. */
  async function validWork() {
    const utils = await loaded()
    const user = userEvent.setup()
    await retype(user, nameField(), 'Mine')
    await retype(user, doseField(), '30')
    await retype(user, logPField(), '-2')
    await user.click(go())
    const p = T.toPixel(Math.log10(30), -2)
    fireEvent.click(utils.overlay, { clientX: p.px, clientY: p.py })
    await retype(user, tDose(), '250')
    await retype(user, tLogP(), '1.4')
    await user.click(setT())
    return { ...utils, user }
  }

  it('GO with a bad dose and a bad logP together: both messages, nothing moves', async () => {
    const { user } = await validWork()
    const scene = lastScene()
    const rings = lastOverlay().rings
    expect(rings).toHaveLength(1)
    await retype(user, nameField(), 'Second')
    await retype(user, doseField(), 'abc')
    await retype(user, logPField(), 'xyz')
    await user.click(go())
    expect(doseField()).toHaveAccessibleDescription(
      'Daily dose must be a number above zero.',
    )
    expect(logPField()).toHaveAccessibleDescription('logP must be a number.')
    expect(doseField()).toHaveAttribute('aria-invalid', 'true')
    expect(logPField()).toHaveAttribute('aria-invalid', 'true')
    expect(lastScene()).toBe(scene)
    expect(lastScene().userDrugs).toHaveLength(1)
    expect(lastOverlay().rings).toEqual(rings)
    expect(drugRows()).toHaveLength(1)
    expect(nameField()).toHaveValue('Second')
    expect(doseField()).toHaveValue('abc')
    expect(logPField()).toHaveValue('xyz')
    expect(lastScene().thresholdX).toBe(Math.log10(250))
    expect(toggle()).toHaveAttribute('aria-pressed', 'false')
  })

  it('setting thresholds with a bad dose and a bad logP together: both messages, nothing moves', async () => {
    const { user } = await validWork()
    const scene = lastScene()
    const rings = lastOverlay().rings
    await retype(user, tDose(), 'abc')
    await retype(user, tLogP(), 'xyz')
    await user.click(setT())
    expect(tDose()).toHaveAccessibleDescription(
      'Threshold dose must be a number above zero.',
    )
    expect(tLogP()).toHaveAccessibleDescription(
      'Threshold logP must be a number.',
    )
    expect(tDose()).toHaveAttribute('aria-invalid', 'true')
    expect(tLogP()).toHaveAttribute('aria-invalid', 'true')
    expect(lastScene()).toBe(scene)
    expect(lastScene().userDrugs).toHaveLength(1)
    expect(lastOverlay().rings).toEqual(rings)
    expect(tDose()).toHaveValue('abc')
    expect(tLogP()).toHaveValue('xyz')
    expect(doseField()).toHaveValue('30') // the drug form is untouched
  })

  it('keeps everything, with the message beside the logP, for GO with a logP of abc', async () => {
    const { user } = await validWork()
    await retype(user, logPField(), 'abc')
    await user.click(go())
    expect(logPField()).toHaveAccessibleDescription('logP must be a number.')
    expect(doseField()).not.toHaveAttribute('aria-invalid')
    expect(lastScene().userDrugs).toHaveLength(1)
    expect(lastOverlay().rings).toHaveLength(1)
    expect(doseField()).toHaveValue('30')
    expect(nameField()).toHaveValue('Mine')
  })

  it('also holds on a page whose data failed to load', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new Error('down'))),
    )
    render(<Ro2Page />)
    await act(async () => undefined)
    const user = userEvent.setup()
    await retype(user, doseField(), '30')
    await retype(user, logPField(), '-2')
    await user.click(go())
    await retype(user, logPField(), 'abc')
    await user.click(go())
    expect(lastScene().userDrugs).toHaveLength(1)
    expect(doseField()).toHaveValue('30')
    expect(logPField()).toHaveValue('abc')
    expect(logPField()).toHaveAccessibleDescription('logP must be a number.')
    expect(dataStatus()).toHaveTextContent(/could not be loaded/i)
  })

  describe('a corrected field stops being reported as invalid (ruling R22)', () => {
    it('drops the message and aria-invalid of the field being edited, and only that one', async () => {
      await loaded()
      const user = userEvent.setup()
      await retype(user, doseField(), 'abc')
      await retype(user, logPField(), 'xyz')
      await user.click(go())
      await user.type(doseField(), '5')
      expect(doseField()).not.toHaveAttribute('aria-invalid')
      expect(doseField()).toHaveAccessibleDescription('In mg, above zero.')
      expect(logPField()).toHaveAttribute('aria-invalid', 'true')
      expect(logPField()).toHaveAccessibleDescription('logP must be a number.')
    })

    it('does the same for the threshold fields', async () => {
      await loaded()
      const user = userEvent.setup()
      await retype(user, tDose(), 'abc')
      await retype(user, tLogP(), 'xyz')
      await user.click(setT())
      await user.type(tLogP(), '1')
      expect(tLogP()).not.toHaveAttribute('aria-invalid')
      expect(tLogP()).toHaveAccessibleDescription('Any number.')
      expect(tDose()).toHaveAttribute('aria-invalid', 'true')
    })

    it('clears a threshold message when a click on the plot sets the thresholds, though no field was edited', async () => {
      const { overlay } = await loaded()
      const user = userEvent.setup()
      await retype(user, tDose(), 'abc')
      await user.click(setT())
      expect(tDose()).toHaveAttribute('aria-invalid', 'true')
      await user.click(toggle())
      fireEvent.click(overlay, { clientX: 313.3, clientY: 271.7 })
      expect(tDose()).not.toHaveAttribute('aria-invalid')
      expect(tDose()).toHaveAccessibleDescription('In mg, above zero.')
    })
  })
})

describe('the table of plotted drugs (RO-69)', () => {
  const REGION_IN = 'In the high-risk region'
  const REGION_OUT = 'Outside the high-risk region'

  it('lists the 329 plotted drugs of the reference dataset, one row each, with the five columns', async () => {
    // The test runs from frontend/ (here and in the Docker check stage), and
    // the dataset sits beside it: the real file, never a fixture.
    const file = resolve(process.cwd(), '../data/ro2.json')
    const reference = (
      JSON.parse(readFileSync(file, 'utf8')) as {
        Drugs: RawDrug[]
      }
    ).Drugs
    await loaded(reference)
    const table = plotTable()
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((h) => h.textContent),
    ).toEqual(['Name', 'Dose (mg)', 'logP', 'Class', 'Region', 'Action'])
    const rows = tableRows()
    expect(rows).toHaveLength(329)
    expect(screen.getByText('329 rows')).toBeInTheDocument()
    for (const r of rows) {
      expect(r.name).not.toBe('')
      expect(r.dose).not.toBe('')
      expect(r.logP).not.toBe('')
      expect(['Most-DILI Concern', 'No-DILI Concern']).toContain(r.cls)
      expect([REGION_IN, REGION_OUT]).toContain(r.region)
    }
  })

  it('gives each row its name, dose, logP, class and region, as the plot has them', async () => {
    await loaded()
    expect(tableRows().map(({ row: _row, ...cells }) => cells)).toEqual([
      {
        name: 'drug1',
        dose: '500',
        logP: '4',
        cls: 'Most-DILI Concern',
        region: REGION_IN,
      },
      {
        name: 'drug2',
        dose: '10',
        logP: '1',
        cls: 'Most-DILI Concern',
        region: REGION_OUT,
      },
    ])
  })

  it('says in words that a drug of 500 mg and logP 4.5 is in the region at the defaults', async () => {
    await loaded([raw(7, 500, 4.5)])
    expect(tableRows()[0].region).toBe(REGION_IN)
  })

  it('shows a No-DILI drug as such', async () => {
    await loaded([{ ...raw(3, 50, 2), vDILI: 'vNo-DILI-Concern' }])
    expect(tableRows()[0].cls).toBe('No-DILI Concern')
  })

  it('has a caption and column headers, in the accessibility tree, after the plot', async () => {
    const { base } = await loaded()
    const table = plotTable()
    expect(table.querySelector('caption')).toHaveTextContent('Plotted drugs')
    for (const h of within(table).getAllByRole('columnheader'))
      expect(h).toHaveAttribute('scope', 'col')
    expect(table).toBeVisible()
    expect(
      base.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it('lists a user drug, marked as one, in plain decimals', async () => {
    await loaded()
    const user = userEvent.setup()
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Mine')
    await user.type(
      screen.getByRole('textbox', { name: 'Daily dose (mg)' }),
      '0.0000001',
    )
    await user.type(screen.getByRole('textbox', { name: 'logP' }), '2.5')
    await user.click(screen.getByRole('button', { name: 'GO' }))
    const last = tableRows()[0]
    expect(last).toMatchObject({
      name: 'Mine',
      dose: '0.0000001',
      logP: '2.5',
      cls: 'User drug',
    })
  })

  it('removes the old "Your drugs" list: the table carries those rows', async () => {
    await loaded()
    expect(
      screen.queryByRole('list', { name: 'Your drugs' }),
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Your drugs' })).toBeNull()
  })
})

describe('the table follows the plot (RO-70)', () => {
  const REGION_IN = 'In the high-risk region'
  const REGION_OUT = 'Outside the high-risk region'
  const regions = () => tableRows().map((r) => r.region)
  const datasetRegions = () =>
    tableRows()
      .filter((r) => r.cls !== 'User drug')
      .map((r) => r.region)

  async function setThresholds(
    user: ReturnType<typeof userEvent.setup>,
    dose: string,
    logP: string,
  ) {
    const d = screen.getByRole('textbox', { name: 'Threshold daily dose (mg)' })
    const l = screen.getByRole('textbox', { name: 'Threshold logP' })
    await user.clear(d)
    await user.type(d, dose)
    await user.clear(l)
    await user.type(l, logP)
    await user.click(screen.getByRole('button', { name: 'Set thresholds' }))
  }
  async function addDrug(
    user: ReturnType<typeof userEvent.setup>,
    name: string,
    dose: string,
    logP: string,
  ) {
    await user.type(screen.getByRole('textbox', { name: 'Name' }), name)
    await user.type(
      screen.getByRole('textbox', { name: 'Daily dose (mg)' }),
      dose,
    )
    await user.type(screen.getByRole('textbox', { name: 'logP' }), logP)
    await user.click(screen.getByRole('button', { name: 'GO' }))
    for (const label of ['Name', 'Daily dose (mg)', 'logP'])
      await user.clear(screen.getByRole('textbox', { name: label }))
  }

  it('recalculates every dataset row when typed thresholds move', async () => {
    await loaded() // drug1 500 mg / 4, drug2 10 mg / 1
    const user = userEvent.setup()
    expect(regions()).toEqual([REGION_IN, REGION_OUT])
    await setThresholds(user, '5', '0') // both now right of and above it
    expect(regions()).toEqual([REGION_IN, REGION_IN])
    await setThresholds(user, '1000', '1') // both left of the dose threshold
    expect(regions()).toEqual([REGION_OUT, REGION_OUT])
    await setThresholds(user, '100', '5') // drug1 is now below the logP threshold
    expect(regions()).toEqual([REGION_OUT, REGION_OUT])
    await setThresholds(user, '100', '3.5') // and back above
    expect(regions()).toEqual([REGION_IN, REGION_OUT])
  })

  it('recalculates every dataset row when a click on the plot moves the thresholds', async () => {
    const { overlay } = await loaded()
    await userEvent.click(toggle())
    const at = T.toPixel(4, -5) // empty grid, well away from both drugs
    fireEvent.click(overlay, { clientX: at.px, clientY: at.py })
    expect(lastScene().thresholdX).toBeCloseTo(4)
    expect(regions()).toEqual([REGION_OUT, REGION_OUT])
  })

  it('leaves a user drug with the mark it was given, whatever the thresholds do', async () => {
    await loaded()
    const user = userEvent.setup()
    await addDrug(user, 'In', '500', '4.5') // in at the defaults
    await addDrug(user, 'Out', '10', '1') // out at the defaults
    const userMarks = () => userRows().map((r) => [r.name, r.region])
    const kept = [
      ['In', REGION_IN],
      ['Out', REGION_OUT],
    ]
    expect(datasetRegions()).toEqual([REGION_IN, REGION_OUT])
    // After each move on its own: a recomputed 'In' would flip here, and a
    // recomputed 'Out' only after the second move.
    await setThresholds(user, '5000', '9')
    expect(datasetRegions()).toEqual([REGION_OUT, REGION_OUT])
    expect(userMarks()).toEqual(kept)
    await setThresholds(user, '1', '-5')
    expect(datasetRegions()).toEqual([REGION_IN, REGION_IN])
    expect(userMarks()).toEqual(kept)
  })

  it('puts user drugs first, newest last among them, above the two dataset rows', async () => {
    await loaded()
    const user = userEvent.setup()
    await addDrug(user, 'A', '500', '4.5')
    await addDrug(user, 'B', '10', '1')
    expect(tableRows().map((r) => r.name)).toEqual(['A', 'B', 'drug1', 'drug2'])
  })

  it('adds a row marked as a user drug on GO, and keeps it after a failed GO', async () => {
    await loaded()
    const user = userEvent.setup()
    expect(tableRows()).toHaveLength(2)
    await addDrug(user, 'X', '500', '4.5')
    expect(tableRows()).toHaveLength(3)
    expect(screen.getByText('3 rows')).toBeInTheDocument()
    expect(tableRows()[0]).toMatchObject({
      name: 'X',
      dose: '500',
      logP: '4.5',
      cls: 'User drug',
      region: REGION_IN,
    })
    await user.click(screen.getByRole('button', { name: 'GO' })) // empty: rejected
    expect(tableRows()).toHaveLength(3)
  })

  it('restores the initial contents on RESET: thresholds, drugs and every region', async () => {
    await loaded()
    const user = userEvent.setup()
    const initial = tableRows().map(({ row: _row, ...cells }) => cells)
    await addDrug(user, 'X', '500', '4.5')
    await setThresholds(user, '5', '0')
    expect(regions()).toEqual([REGION_IN, REGION_IN, REGION_IN])
    await user.click(screen.getByRole('button', { name: 'RESET' }))
    expect(tableRows().map(({ row: _row, ...cells }) => cells)).toEqual(initial)
    expect(screen.getByText('2 rows')).toBeInTheDocument()
  })
})

describe('the table row action (RO-71)', () => {
  const rowButton = (name: string) =>
    screen.getByRole('button', { name: new RegExp(`^Highlight ${name}$`) })
  /** Reach a control the way a keyboard user does: by tabbing to it. */
  async function tabTo(user: ReturnType<typeof userEvent.setup>, el: Element) {
    for (let i = 0; i < 400 && document.activeElement !== el; i++)
      await user.tab()
    expect(el).toHaveFocus()
  }

  it('has one action per row, named for its drug, under its own column header', async () => {
    await loaded()
    expect(
      within(plotTable())
        .getAllByRole('columnheader')
        .map((h) => h.textContent),
    ).toEqual(['Name', 'Dose (mg)', 'logP', 'Class', 'Region', 'Action'])
    expect(
      screen
        .getAllByRole('button', { name: /^Highlight/ })
        .map((b) => b.textContent),
    ).toEqual(['Highlight drug1', 'Highlight drug2'])
  })

  it('makes a dataset drug ring permanent when its row is activated by keyboard, Enter or Space', async () => {
    await loaded()
    const user = userEvent.setup()
    expect(lastOverlay().rings).toEqual([])
    await tabTo(user, rowButton('drug1'))
    await user.keyboard('{Enter}')
    expect(lastOverlay().rings).toEqual([
      { x: Math.log10(500), y: 4, kind: 'most' },
    ])
    await tabTo(user, rowButton('drug2'))
    await user.keyboard(' ')
    expect(lastOverlay().rings).toEqual([
      { x: Math.log10(500), y: 4, kind: 'most' },
      { x: 1, y: 1, kind: 'most' },
    ])
  })

  it('does as a click on the point does: same ring, no threshold moved, even unlocked', async () => {
    const { overlay } = await loaded()
    const user = userEvent.setup()
    const p = T.toPixel(Math.log10(500), 4)
    await user.click(toggle()) // unlock, so a click that missed would move them
    fireEvent.click(overlay, { clientX: p.px, clientY: p.py })
    const byClick = lastOverlay().rings
    await user.click(screen.getByRole('button', { name: 'RESET' }))
    await user.click(toggle())
    const before = lastScene()
    await user.click(rowButton('drug1'))
    expect(lastOverlay().rings).toEqual(byClick)
    expect(lastScene().thresholdX).toBe(before.thresholdX)
    expect(lastScene().thresholdY).toBe(before.thresholdY)
    expect(toggle()).toHaveAttribute('aria-pressed', 'true') // still unlocked
  })

  it('rings the same drug once however often its row is activated', async () => {
    await loaded()
    const user = userEvent.setup()
    await user.click(rowButton('drug1'))
    await user.click(rowButton('drug1'))
    expect(lastOverlay().rings).toHaveLength(1)
  })

  it('rings the right user drug, by its place among all user drugs, not among the drawn ones', async () => {
    await loaded()
    const user = userEvent.setup()
    const add = async (name: string, dose: string, logP: string) => {
      await user.type(screen.getByRole('textbox', { name: 'Name' }), name)
      await user.type(
        screen.getByRole('textbox', { name: 'Daily dose (mg)' }),
        dose,
      )
      await user.type(screen.getByRole('textbox', { name: 'logP' }), logP)
      await user.click(screen.getByRole('button', { name: 'GO' }))
      for (const label of ['Name', 'Daily dose (mg)', 'logP'])
        await user.clear(screen.getByRole('textbox', { name: label }))
    }
    await add('Far', '0.0001', '2') // outside the range: listed, not drawn
    await add('Near', '300', '2.5') // drawn, and second in the state
    await add('Next', '30', '-2') // drawn, and third
    await user.click(rowButton('Near'))
    expect(lastOverlay().rings).toEqual([
      { x: Math.log10(300), y: 2.5, kind: 'user' },
    ])
    await user.click(rowButton('Next'))
    expect(lastOverlay().rings).toEqual([
      { x: Math.log10(300), y: 2.5, kind: 'user' },
      { x: Math.log10(30), y: -2, kind: 'user' },
    ])
    // a drug that is not drawn has no ring to make permanent, so no action
    expect(screen.queryByRole('button', { name: /^Highlight Far$/ })).toBeNull()
    expect(lastOverlay().rings).toHaveLength(2)
  })

  it('offers no action on a row that cannot be highlighted, and says why in the row (R26, RO-60)', async () => {
    await loaded()
    const user = userEvent.setup()
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Far')
    await user.type(
      screen.getByRole('textbox', { name: 'Daily dose (mg)' }),
      '0.0001',
    )
    await user.type(screen.getByRole('textbox', { name: 'logP' }), '2')
    await user.click(screen.getByRole('button', { name: 'GO' }))
    const far = userRows().find((r) => r.name === 'Far')!
    // still listed, with its note (RO-60) ...
    expect(far.region).toContain('not plotted, outside the plotted range')
    // ... but with no control that would do nothing
    expect(within(far.row).queryByRole('button')).toBeNull()
    expect(
      within(far.row).getByRole('cell', { name: /cannot be highlighted/i }),
    ).toBeInTheDocument()
    // the dataset drugs keep theirs
    expect(screen.getAllByRole('button', { name: /^Highlight/ })).toHaveLength(
      2,
    )
  })

  it('clears a row ring on RESET, with the table', async () => {
    await loaded()
    const user = userEvent.setup()
    await user.click(rowButton('drug1'))
    await user.click(screen.getByRole('button', { name: 'RESET' }))
    expect(lastOverlay().rings).toEqual([])
  })
})

describe('one transform for hover, click and the crosshair', () => {
  it('derives it in the page, whatever the renderer reports', async () => {
    const { overlay } = await loaded()
    // A renderer whose transform has drifted from the page's size: nothing the
    // page does with the pointer may consult it.
    fake.rendererTransform = createTransform({
      width: 400,
      height: 250,
      dpr: 1,
    })
    const p = T.toPixel(Math.log10(500), 4)
    move(overlay, p.px, p.py)
    expect(screen.getByRole('tooltip')).toHaveTextContent('drug1(DD=500')
    fireEvent.click(overlay, { clientX: p.px, clientY: p.py })
    fireEvent.mouseLeave(overlay) // the hover ring is not the permanent one
    expect(lastOverlay().rings).toContainEqual({
      x: Math.log10(500),
      y: 4,
      kind: 'most',
    })
    const at = T.toPixel(2, 3)
    expect(lastOverlay().crosshair).toEqual({ px: at.px, py: at.py })
  })
})

describe('the page in order (RO-63)', () => {
  /** The real sections of the page, found by what they are. */
  const sections = (container: HTMLElement) => ({
    'the inputs and actions': screen.getByRole('form', { name: 'Add a drug' }),
    'the threshold inputs': screen.getByRole('form', { name: 'Thresholds' }),
    'the unlock control': toggle(),
    'the plot': container.querySelector('canvas') as HTMLElement,
    'the table': plotTable(),
    'the logP help': screen.getByRole('region', { name: 'logP help' }),
    'the references': screen.getByRole('heading', { name: 'Reference:' }),
  })

  /** The sections as they stand in the document, first to last. */
  const inDocumentOrder = (container: HTMLElement) =>
    Object.entries(sections(container))
      .sort(([, a], [, b]) =>
        a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING
          ? -1
          : 1,
      )
      .map(([name]) => name)

  it('reads inputs and actions, unlock control, plot, table, logP help, references', async () => {
    const { container } = await loaded()
    const order = inDocumentOrder(container)
    // The two forms are the page's inputs and actions: both come first.
    expect(order.slice(0, 2).sort()).toEqual([
      'the inputs and actions',
      'the threshold inputs',
    ])
    expect(order.slice(2)).toEqual([
      'the unlock control',
      'the plot',
      'the table',
      'the logP help',
      'the references',
    ])
  })

  it('keeps the order once the data has failed to load', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new Error('down'))),
    )
    const { container } = render(<Ro2Page />)
    await act(async () => undefined)
    expect(dataStatus()).toHaveTextContent(/could not be loaded/)
    expect(inDocumentOrder(container).slice(2)).toEqual([
      'the unlock control',
      'the plot',
      'the table',
      'the logP help',
      'the references',
    ])
  })
})

describe('the logP help text (RO-64)', () => {
  const help = () => screen.getByRole('region', { name: 'logP help' })

  it('says how a logP is obtained, in the source wording', async () => {
    await loaded()
    expect(help()).toHaveTextContent(
      /^LogP calculation: STEP 1: Convert chemical structure into SMILES code \(SMILES translator[^)]*\)\)\s*STEP 2: Calculate logP using the converted SMILES code \(logP calculation[^)]*\)\)$/,
    )
  })

  it('links "SMILES translator" and "logP calculation" to the two calculators, each in a new tab without opener access', async () => {
    await loaded()
    const links = within(help()).getAllByRole('link')
    expect(links.map((a) => a.textContent)).toEqual([
      'SMILES translator (opens in a new tab)',
      'logP calculation (opens in a new tab)',
    ])
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      'https://pubchem.ncbi.nlm.nih.gov/edit2/index.html',
      'https://vcclab.org/web/alogps/',
    ])
    for (const a of links) {
      expect(a).toHaveAttribute('target', '_blank')
      expect(a.getAttribute('rel')?.split(/\s+/)).toContain('noopener')
    }
  })
})

describe('the references (RO-65)', () => {
  const block = () =>
    screen.getByRole('heading', { name: 'Reference:' }).closest('section')!

  it('is headed "Reference:" and lists three references', async () => {
    await loaded()
    expect(within(block()).getAllByRole('listitem')).toHaveLength(3)
  })

  it('ends each item with an Abstract link to its PubMed record, in a new tab without opener access', async () => {
    await loaded()
    const items = within(block()).getAllByRole('listitem')
    const links = items.map((li) => within(li).getByRole('link'))
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      'https://www.ncbi.nlm.nih.gov/pubmed/?term=23258593',
      'https://www.ncbi.nlm.nih.gov/pubmed/23390057',
      'https://www.ncbi.nlm.nih.gov/pubmed/28327365',
    ])
    links.forEach((a, i) => {
      expect(a).toHaveTextContent(/^Abstract/)
      expect(a).toHaveAttribute('target', '_blank')
      expect(a.getAttribute('rel')?.split(/\s+/)).toContain('noopener')
      // the link is the item's last element: the item ends with it
      expect(items[i].lastElementChild).toBe(a)
    })
  })

  it('cites the three papers', async () => {
    await loaded()
    const items = within(block()).getAllByRole('listitem')
    expect(items[0]).toHaveTextContent(
      'Chen, M., Borlak, J. and Tong, W. High lipophilicity and high daily dose of oral medications are associated with significant risk for drug-induced liver injury. Hepatology, 2013 58(1):388-396.',
    )
    expect(items[1]).toHaveTextContent(
      'Kaplowitz, N., Avoiding idiosyncratic DILI: Two is better than one. Hepatology, 2013. 58(1): 15-17.',
    )
    expect(items[2]).toHaveTextContent(
      'Mishra, P., Chen, M., Direct-Acting Antivirals for Chronic Hepatitis C: Can Drug Properties Signal Potential for Liver Injury? Gastroenterology, 2017, 152(6), 1270-1274.',
    )
  })
})

describe('no state beyond the page (RO-66)', () => {
  async function useThePage(user: ReturnType<typeof userEvent.setup>) {
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Mine')
    await user.type(
      screen.getByRole('textbox', { name: 'Daily dose (mg)' }),
      '30',
    )
    await user.type(screen.getByRole('textbox', { name: 'logP' }), '-2')
    await user.click(screen.getByRole('button', { name: 'GO' }))
    const doseBox = screen.getByRole('textbox', {
      name: 'Threshold daily dose (mg)',
    })
    await user.clear(doseBox)
    await user.type(doseBox, '50')
    const logPBox = screen.getByRole('textbox', { name: 'Threshold logP' })
    await user.clear(logPBox)
    await user.type(logPBox, '1')
    await user.click(screen.getByRole('button', { name: 'Set thresholds' }))
    await user.click(screen.getByRole('button', { name: /^Highlight drug1$/ }))
    await user.click(toggle())
  }

  it('returns to the default state on a reload, after drugs and thresholds were added and moved', async () => {
    const first = await loaded()
    const user = userEvent.setup()
    const defaults = {
      scene: { x: lastScene().thresholdX, y: lastScene().thresholdY },
      rows: tableRows().map((r) => r.region),
    }
    await useThePage(user)
    expect(lastScene().thresholdX).toBeCloseTo(Math.log10(50))
    expect(userRows()).toHaveLength(1)
    expect(lastOverlay().rings.length).toBeGreaterThan(0)

    // A reload is a new page: the old one is gone and a new one is made.
    first.unmount()
    await loaded()

    expect(lastScene().thresholdX).toBe(defaults.scene.x)
    expect(lastScene().thresholdY).toBe(defaults.scene.y)
    expect(lastScene().userDrugs).toEqual([])
    expect(lastOverlay().rings).toEqual([])
    expect(tableRows().map((r) => r.region)).toEqual(defaults.rows)
    expect(userRows()).toEqual([])
    expect(toggle()).toHaveTextContent('Move thresholds (locked)')
    for (const label of [
      'Name',
      'Daily dose (mg)',
      'logP',
      'Threshold daily dose (mg)',
      'Threshold logP',
    ])
      expect(screen.getByRole('textbox', { name: label })).toHaveValue(
        label.startsWith('Threshold')
          ? label.endsWith('(mg)')
            ? '100'
            : '3'
          : '',
      )
  })

  it('writes nothing to localStorage or sessionStorage, or to the address, however it is used', async () => {
    localStorage.clear()
    sessionStorage.clear()
    const writes = vi.spyOn(Storage.prototype, 'setItem')
    const before = window.location.href
    await loaded()
    await useThePage(userEvent.setup())
    await userEvent.setup().click(screen.getByRole('button', { name: 'RESET' }))

    expect(writes).not.toHaveBeenCalled()
    expect(localStorage).toHaveLength(0)
    expect(sessionStorage).toHaveLength(0)
    expect(document.cookie).toBe('')
    expect(window.location.href).toBe(before)
    expect(window.history.length).toBe(1)
  })
})

describe('the table does not cost the plot (RO-10), at the reference size', () => {
  async function loadedReference() {
    const file = resolve(process.cwd(), '../data/ro2.json')
    const reference = (
      JSON.parse(readFileSync(file, 'utf8')) as { Drugs: RawDrug[] }
    ).Drugs
    return loaded(reference)
  }

  it('leaves the scene and the table alone for a hover, with 329 rows', async () => {
    const { overlay } = await loadedReference()
    expect(tableRows()).toHaveLength(329)
    const scene = lastScene()
    const scenes = fake.scenes.length
    const renders = fake.tableRenders
    const p = T.toPixel(2, 3)
    move(overlay, p.px, p.py)
    move(overlay, p.px + 5, p.py + 5)
    fireEvent.mouseLeave(overlay)
    expect(lastScene()).toBe(scene)
    expect(fake.scenes).toHaveLength(scenes)
    expect(fake.tableRenders).toBe(renders)
  })

  it('leaves the scene alone for a row action, and does not render the table again', async () => {
    await loadedReference()
    const scene = lastScene()
    const scenes = fake.scenes.length
    const renders = fake.tableRenders
    await userEvent.click(
      screen.getAllByRole('button', { name: /^Highlight / })[0],
    )
    expect(lastOverlay().rings).toHaveLength(1)
    expect(lastScene()).toBe(scene)
    expect(fake.scenes).toHaveLength(scenes)
    // the ring changes no row, so the table is not rebuilt
    expect(fake.tableRenders).toBe(renders)
  })
})
