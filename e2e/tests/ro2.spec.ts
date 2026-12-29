import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  ASPECT,
  LEGEND_MARKER_BOX,
  LEGEND_MOST_PROBE_TOP,
  LEGEND_NO_PROBE_TOP,
  MARGIN,
  TEXT_CALLS_PER_DRAW,
  geometry,
  pos,
  settledGeometry,
  type Geometry,
} from './ro2-plot'
// RO2 acceptance criteria (openspec/specs/ro2/spec.md),
// RO2 acceptance criteria (ro2/SPEC.md section 9 and the add-ro2 delta spec),
// run in a real browser against the built app and the fixture dataset
// e2e/data/ro2.json: 12 drugs, 9 plotted (5 Most-DILI, 4 No-DILI), 3 excluded.
//
// The plot is a canvas, so what it draws is not in the DOM. Three legitimate
// routes are used, and each assertion says which:
//   - the DOM the page carries: tooltip, table, status text, aria-pressed;
//   - the canvas's own pixels, read back with getImageData (a line, a ring, a
//     marker, a tint is there or it is not);
//   - the text the page sends to the real canvas, recorded by wrapping
//     fillText before the page loads (tick labels and axis titles are text, and
//     pixels cannot be read as text).
// Acceptance criteria 5 (a click opens a detail page) did not survive this
// change: the detail links were withdrawn, and a test below asserts that a
// click opens nothing.

type RGB = [number, number, number]

// The colours the page draws with (frontend/src/tools/ro2/plot.ts).
const THRESHOLD: RGB = [27, 27, 27]
const CROSSHAIR: RGB = [0, 94, 162]
const MOST: RGB = [178, 34, 42]
const NO: RGB = [11, 92, 173]
const USER: RGB = [242, 176, 30]

const MSG_DATA_FAILED =
  'The drug data could not be loaded. The plot shows the threshold lines only; reload the page to try again.'
const MSG_DOSE_INVALID = 'Daily dose must be a number above zero.'
const MSG_LOGP_INVALID = 'logP must be a number.'
const MSG_OUT_OF_RANGE = 'This drug is outside the plotted range, so it is not drawn.'

const base = (page: Page) => page.locator('canvas').nth(0)
const overlay = (page: Page) => page.locator('canvas').nth(1)
const toggle = (page: Page) => page.getByRole('button', { name: /^Move thresholds/ })
const dataStatus = (page: Page) => page.getByRole('status', { name: 'Data status' })
const name = (page: Page) => page.getByLabel('Name', { exact: true })
const dose = (page: Page) => page.getByLabel('Daily dose (mg)', { exact: true })
const logP = (page: Page) => page.getByLabel('logP', { exact: true })
const thresholdDose = (page: Page) => page.getByLabel('Threshold daily dose (mg)', { exact: true })
const thresholdLogP = (page: Page) => page.getByLabel('Threshold logP', { exact: true })
const go = (page: Page) => page.getByRole('button', { name: 'GO', exact: true })
const reset = (page: Page) => page.getByRole('button', { name: 'RESET', exact: true })
const tooltip = (page: Page) => page.getByRole('tooltip')
const cellsIn = (page: Page, text: string) => page.getByRole('cell', { name: text, exact: true })
const IN_REGION = 'In the high-risk region'

interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** How many CSS pixels (device pixels divided by dpr squared, so a result does not
 * depend on the screen) of one canvas (0 base, 1 overlay) inside `rect` (CSS pixels)
 * are within `tol` of `rgb` and at least `minAlpha` opaque. */
async function countColor(
  page: Page,
  layer: 0 | 1,
  rect: Rect,
  rgb: RGB,
  tol = 50,
  minAlpha = 128,
): Promise<number> {
  return page.evaluate(
    ({ layer, rect, rgb, tol, minAlpha }) => {
      const canvas = document.querySelectorAll('canvas')[layer]
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('no 2d context')
      const scale = canvas.width / canvas.getBoundingClientRect().width
      const x0 = Math.max(0, Math.round(rect.x * scale))
      const y0 = Math.max(0, Math.round(rect.y * scale))
      const x1 = Math.min(canvas.width, Math.round((rect.x + rect.w) * scale))
      const y1 = Math.min(canvas.height, Math.round((rect.y + rect.h) * scale))
      if (x1 <= x0 || y1 <= y0) return 0
      const { data } = ctx.getImageData(x0, y0, x1 - x0, y1 - y0)
      let n = 0
      for (let i = 0; i < data.length; i += 4) {
        if (
          data[i + 3] >= minAlpha &&
          Math.abs(data[i] - rgb[0]) <= tol &&
          Math.abs(data[i + 1] - rgb[1]) <= tol &&
          Math.abs(data[i + 2] - rgb[2]) <= tol
        ) {
          n++
        }
      }
      return n / (scale * scale)
    },
    { layer, rect, rgb, tol, minAlpha },
  )
}

/** One pixel's RGBA on a canvas, at a CSS position. */
async function pixelAt(page: Page, layer: 0 | 1, px: number, py: number) {
  return page.evaluate(
    ({ layer, px, py }) => {
      const canvas = document.querySelectorAll('canvas')[layer]
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('no 2d context')
      const scale = canvas.width / canvas.getBoundingClientRect().width
      return Array.from(ctx.getImageData(Math.round(px * scale), Math.round(py * scale), 1, 1).data)
    },
    { layer, px, py },
  )
}

// A dashed vertical or horizontal line of 6 on / 4 off over the grid leaves
// well over this many pixels in a 5-pixel-wide window.
const LINE_PRESENT = 100
// A line crossing the window at right angles leaves a few pixels; a line along it, hundreds.
const NO_LINE = 30

/** Dark (threshold-coloured) pixels along the column through `px`. The grid
 * lines are light grey and the axes a different colour, so only a threshold
 * line counts. */
async function thresholdColumn(page: Page, g: Geometry, px: number) {
  const { top, bottom } = g.grid
  return countColor(page, 0, { x: px - 2.5, y: top + 2, w: 5, h: bottom - top - 4 }, THRESHOLD)
}
/** Marker-coloured pixels in the grid below the legend (which is always drawn). */
async function markersBelowLegend(page: Page, g: Geometry, rgb: RGB) {
  const { left, right, top, bottom } = g.grid
  return countColor(
    page,
    0,
    { x: left, y: top + 60, w: right - left, h: bottom - top - 60 },
    rgb,
    50,
    200,
  )
}
/** Dark pixels along the row through `py`, right of the legend. */
async function thresholdRow(page: Page, g: Geometry, py: number) {
  const left = g.at(-1, 0).px
  return countColor(page, 0, { x: left, y: py - 2.5, w: g.grid.right - left - 2, h: 5 }, THRESHOLD)
}
/** Crosshair-coloured pixels on the overlay, on the column / row through a point. */
async function crosshairColumn(page: Page, g: Geometry, px: number) {
  const { top, bottom } = g.grid
  return countColor(page, 1, { x: px - 2.5, y: top + 2, w: 5, h: bottom - top - 4 }, CROSSHAIR, 30)
}
async function crosshairRow(page: Page, g: Geometry, py: number) {
  const { left, right } = g.grid
  return countColor(page, 1, { x: left + 2, y: py - 2.5, w: right - left - 4, h: 5 }, CROSSHAIR, 30)
}
/** Pixels of a ring's colour on the overlay, in a box round a point. A ring is
 * the marker grown by 4 and 2.5 thick: well inside this box. */
async function ringNear(page: Page, g: Geometry, x: number, y: number, rgb: RGB) {
  const { px, py } = g.at(x, y)
  return countColor(page, 1, { x: px - 14, y: py - 14, w: 28, h: 28 }, rgb, 30)
}

/** Move to a point in data space, scrolling it into view first. */
async function hoverData(page: Page, x: number, y: number) {
  const g = await geometry(page)
  await overlay(page).hover({ position: pos(g.at(x, y)) })
}
async function clickData(page: Page, x: number, y: number) {
  const g = await geometry(page)
  await overlay(page).click({ position: pos(g.at(x, y)) })
}

/** Every fillText the page sends to a canvas, with the transform in force. */
interface TextCall {
  text: string
  a: number
  b: number
}
const drawnText = (page: Page) =>
  page.evaluate(() => (window as unknown as { __texts: TextCall[] }).__texts)

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __texts: unknown[] }
    w.__texts = []
    const original = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (
      this: CanvasRenderingContext2D,
      text: string,
      x: number,
      y: number,
      maxWidth?: number,
    ) {
      const m = this.getTransform()
      w.__texts.push({ text, a: m.a, b: m.b })
      return maxWidth === undefined
        ? original.call(this, text, x, y)
        : original.call(this, text, x, y, maxWidth)
    }
  })
})

/** Open the tool with the fixture and wait until it has loaded and painted. */
async function openLoaded(page: Page) {
  await page.goto('/ro2')
  await expect(page.getByRole('heading', { name: 'Rule-of-Two (RO2)', level: 1 })).toBeVisible()
  await expect(page.getByText('9 rows', { exact: true })).toBeVisible()
  // Painted: the locked crosshair is on the overlay (the overlay draws after the base).
  const g = await geometry(page)
  await expect.poll(() => crosshairColumn(page, g, g.at(2, 0).px)).toBeGreaterThan(LINE_PRESENT)
  return g
}

test('AC1 the page: name, registration, and the parts in order', async ({ page }) => {
  await openLoaded(page)
  await expect(page).toHaveTitle(/Rule-of-Two \(RO2\)/)
  const nav = page.getByRole('navigation', { name: 'Tools' })
  await expect(nav.locator('[aria-current="page"]')).toHaveText('Rule-of-Two (RO2)')
  const footer = page.getByRole('contentinfo')
  await expect(footer).toContainText('LTKB (test fixture)')
  await expect(footer).toContainText('unknown')

  // Inputs, the unlock control, the plot, the logP help, the references: in that order.
  const tops: number[] = []
  for (const locator of [
    thresholdDose(page),
    name(page),
    go(page),
    toggle(page),
    overlay(page),
    page.getByText('LogP calculation:'),
    page.getByRole('heading', { name: 'Reference:' }),
  ]) {
    const box = await locator.boundingBox()
    expect(box).not.toBeNull()
    tops.push(box!.y + (await page.evaluate(() => window.scrollY)))
  }
  expect([...tops].sort((a, b) => a - b)).toEqual(tops)

  const refs = page.getByRole('link', { name: 'Abstract' })
  await expect(refs).toHaveCount(3)
})

test('AC2 the fixture loads: 9 drugs, 5 Most-DILI and 4 No-DILI, the excluded 3 absent', async ({
  page,
}) => {
  const g = await openLoaded(page)

  // The DOM: the table carries the plotted drugs, with the class in words.
  await expect(cellsIn(page, 'Most-DILI Concern')).toHaveCount(5)
  await expect(cellsIn(page, 'No-DILI Concern')).toHaveCount(4)
  for (const excluded of ['FxNoDose', 'FxNoLogP', 'FxBadLogP']) {
    await expect(page.getByRole('cell', { name: excluded, exact: true })).toHaveCount(0)
  }
  await expect(page.getByRole('cell', { name: 'FxBoundary', exact: true })).toHaveCount(1)

  // The canvas: a marker of the right colour is drawn at each plotted drug. The
  // twins overlap (the second hides the first's centre), so only the one on top is checked here.
  const plotted: [string, number, number, RGB][] = [
    ['FxHighHigh', 3, 5, MOST],
    ['FxHighLow', 3, 1, NO],
    ['FxLowHigh', 1, 5, MOST],
    ['FxLowLow', 1, 1, NO],
    ['FxBoundary', 2, 3, MOST],
    ['FxTwinB', Math.log10(510), 4.1, NO],
    ['FxMinDose', -3, 0, NO],
    ['FxMinLogP', Math.log10(20), -10, MOST],
  ]
  for (const [drug, x, y, color] of plotted) {
    const { px, py } = g.at(x, y)
    const n = await countColor(page, 0, { x: px - 2, y: py - 2, w: 4, h: 4 }, color, 50, 200)
    expect(n, `a marker for ${drug}`).toBeGreaterThan(4)
  }

  // (The control for the failure test: with data, markers are drawn below the legend.)
  expect(await markersBelowLegend(page, g, MOST)).toBeGreaterThan(50)
  expect(await markersBelowLegend(page, g, NO)).toBeGreaterThan(50)

  // Default thresholds: dashed lines at dose 100 and logP 3, the crosshair over them.
  expect(await thresholdColumn(page, g, g.at(2, 0).px)).toBeGreaterThan(LINE_PRESENT)
  expect(await thresholdRow(page, g, g.at(0, 3).py)).toBeGreaterThan(LINE_PRESENT)
  // ...and nowhere else: a column and a row away from them carry none.
  expect(await thresholdColumn(page, g, g.at(3.5, 0).px)).toBeLessThan(NO_LINE)
  expect(await thresholdRow(page, g, g.at(0, 6).py)).toBeLessThan(NO_LINE)
  expect(await crosshairColumn(page, g, g.at(2, 0).px)).toBeGreaterThan(LINE_PRESENT)
  expect(await crosshairRow(page, g, g.at(0, 3).py)).toBeGreaterThan(LINE_PRESENT)

  // The upper-right region is tinted (translucent red); the lower-left is not.
  const inside = await pixelAt(page, 0, ...(Object.values(g.at(4.5, 7)) as [number, number]))
  expect(inside[3]).toBeGreaterThan(20)
  expect(inside[3]).toBeLessThan(60)
  expect(inside[0]).toBeGreaterThan(150)
  const outside = await pixelAt(page, 0, ...(Object.values(g.at(0.5, -7)) as [number, number]))
  expect(outside[3]).toBe(0)

  // The legend: a Most-DILI marker above a No-DILI marker, in the grid's top-left corner.
  const { left, top } = g.grid
  expect(
    await countColor(
      page,
      0,
      {
        x: left + LEGEND_MARKER_BOX.offset,
        y: top + LEGEND_MOST_PROBE_TOP,
        w: LEGEND_MARKER_BOX.size,
        h: LEGEND_MARKER_BOX.size,
      },
      MOST,
      50,
      200,
    ),
  ).toBeGreaterThan(8)
  expect(
    await countColor(
      page,
      0,
      {
        x: left + LEGEND_MARKER_BOX.offset,
        y: top + LEGEND_NO_PROBE_TOP,
        w: LEGEND_MARKER_BOX.size,
        h: LEGEND_MARKER_BOX.size,
      },
      NO,
      50,
      200,
    ),
  ).toBeGreaterThan(8)

  // The locked state is in text and in aria-pressed.
  await expect(toggle(page)).toHaveText('Move thresholds (locked)')
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(dataStatus(page)).toHaveText('')
})

test('AC3 tick labels and axis titles, as the page sends them to the canvas', async ({ page }) => {
  await openLoaded(page)
  const calls = await drawnText(page)
  // One full base draw: from the first X tick label to the last legend label.
  const start = calls.map((c) => c.text).lastIndexOf('0.001')
  const draw = calls.slice(start)
  expect(draw.map((c) => c.text)).toEqual([
    '0.001',
    '0.01',
    '0.1',
    '1.0',
    '10.0',
    '100.0',
    '1000.0',
    '10000.0',
    '', // the last tick is blank
    ...['-10', '-8', '-6', '-4', '-2', '0', '2', '4', '6', '8', '10'],
    'daily dose (mg)',
    'lipophilicity (measured by logP)',
    'Most-DILI Concern',
    'No-DILI Concern',
  ])
  // Only the Y title is rotated, a quarter turn anticlockwise: it reads bottom to top.
  for (const c of draw) {
    if (c.text === 'lipophilicity (measured by logP)') {
      expect(Math.abs(c.a)).toBeLessThan(1e-6)
      expect(c.b).toBeLessThan(0)
    } else {
      expect(c.b).toBe(0)
      expect(c.a).toBeGreaterThan(0)
    }
  }
})

test('AC4 AC11 hovering a point shows its tooltip with raw values and a ring', async ({ page }) => {
  const g = await openLoaded(page)

  // Most-DILI: a red ring appears while the pointer is on it and goes with it.
  expect(await ringNear(page, g, 3, 5, MOST)).toBe(0)
  await hoverData(page, 3, 5)
  await expect(tooltip(page)).toHaveText('FxHighHigh(DD=1000 mg, logP=5)')
  await expect.poll(() => ringNear(page, g, 3, 5, MOST)).toBeGreaterThan(10)

  // No-DILI: a blue ring.
  await hoverData(page, 1, 1)
  await expect(tooltip(page)).toHaveText('FxLowLow(DD=10 mg, logP=1)')
  await expect.poll(() => ringNear(page, g, 1, 1, NO)).toBeGreaterThan(10)
  expect(await ringNear(page, g, 3, 5, MOST)).toBe(0)

  // Raw values, no rounding and no trailing zeros, at the axis bounds too.
  await hoverData(page, Math.log10(510), 4.1)
  await expect(tooltip(page)).toHaveText('FxTwinB(DD=510 mg, logP=4.1)')
  await hoverData(page, -3, 0)
  await expect(tooltip(page)).toHaveText('FxMinDose(DD=0.001 mg, logP=0)')
  await hoverData(page, Math.log10(20), -10)
  await expect(tooltip(page)).toHaveText('FxMinLogP(DD=20 mg, logP=-10)')
  await hoverData(page, 2, 3)
  await expect(tooltip(page)).toHaveText('FxBoundary(DD=100 mg, logP=3)')

  // Two nearly coincident points are told apart by the pointer.
  await hoverData(page, Math.log10(500), 4)
  await expect(tooltip(page)).toHaveText('FxTwinA(DD=500 mg, logP=4)')

  // Empty space: no tooltip, no ring. Leaving the plot withdraws them too.
  await hoverData(page, 0.5, -7)
  await expect(tooltip(page)).toHaveCount(0)
  await hoverData(page, 3, 5)
  await expect(tooltip(page)).toHaveCount(1)
  await page.mouse.move(0, 0)
  await expect(tooltip(page)).toHaveCount(0)
  await expect.poll(() => ringNear(page, g, 3, 5, MOST)).toBe(0)
})

test('AC6 unlock, the crosshair follows, a click moves the thresholds and locks again', async ({
  page,
}) => {
  const g = await openLoaded(page)
  const popups: string[] = []
  page.on('popup', (p) => popups.push(p.url()))
  await expect(cellsIn(page, IN_REGION)).toHaveCount(4)

  // Locked: the pointer does not move the crosshair; a click on empty space does nothing.
  const far = g.at(4.2, -6)
  await overlay(page).hover({ position: pos(far) })
  // Two animation frames: the renderer draws on the next one, so by now it has drawn or never will.
  await page.evaluate(
    () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
  )
  expect(await crosshairColumn(page, g, far.px)).toBeLessThan(NO_LINE)
  await overlay(page).click({ position: pos(far) })
  await expect(thresholdDose(page)).toHaveValue('100')
  await expect(thresholdLogP(page)).toHaveValue('3')
  await expect(cellsIn(page, IN_REGION)).toHaveCount(4)
  await expect(toggle(page)).toHaveText('Move thresholds (locked)')

  // Unlock: the state is in text and aria-pressed, and the crosshair follows the pointer.
  await toggle(page).click()
  await expect(toggle(page)).toHaveText('Move thresholds (unlocked)')
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true')
  await overlay(page).hover({ position: pos(far) })
  await expect.poll(() => crosshairColumn(page, g, far.px)).toBeGreaterThan(LINE_PRESENT)
  expect(await crosshairRow(page, g, far.py)).toBeGreaterThan(LINE_PRESENT)
  expect(await crosshairColumn(page, g, g.at(2, 0).px)).toBeLessThan(NO_LINE)
  // The thresholds have not moved yet.
  expect(await thresholdColumn(page, g, g.at(2, 0).px)).toBeGreaterThan(LINE_PRESENT)

  // A click on empty space moves the thresholds there and locks again.
  const target = g.at(4, 7)
  await overlay(page).click({ position: pos(target) })
  await expect(toggle(page)).toHaveText('Move thresholds (locked)')
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false')
  const want = g.fromPixel(target.px, target.py)
  const movedDose = Number(await thresholdDose(page).inputValue())
  const movedLogP = Number(await thresholdLogP(page).inputValue())
  expect(Math.log10(movedDose)).toBeCloseTo(want.x, 1)
  expect(movedLogP).toBeCloseTo(want.y, 1)
  // The region membership in the table follows (4 drugs were in; none are now).
  await expect(cellsIn(page, IN_REGION)).toHaveCount(0)
  // The dashed lines moved: present at the new place, gone from the old.
  await expect.poll(() => thresholdColumn(page, g, target.px)).toBeGreaterThan(LINE_PRESENT)
  expect(await thresholdRow(page, g, target.py)).toBeGreaterThan(LINE_PRESENT)
  expect(await thresholdColumn(page, g, g.at(2, 0).px)).toBeLessThan(NO_LINE)
  expect(await thresholdRow(page, g, g.at(0, 3).py)).toBeLessThan(NO_LINE)
  // The region tint moved with them: tinted just inside the new corner, clear of it at the old one.
  expect(
    (await pixelAt(page, 0, ...(Object.values(g.at(4.5, 8.5)) as [number, number])))[3],
  ).toBeGreaterThan(20)
  expect((await pixelAt(page, 0, ...(Object.values(g.at(3.5, 5.5)) as [number, number])))[3]).toBe(
    0,
  )
  // The crosshair is at the new thresholds again, and a click opened no page.
  await expect.poll(() => crosshairColumn(page, g, target.px)).toBeGreaterThan(LINE_PRESENT)
  expect(popups).toEqual([])
})

test('AC5 (withdrawn) clicking a point rings it, keeps the lock, and opens no page', async ({
  page,
}) => {
  const g = await openLoaded(page)
  const popups: string[] = []
  page.on('popup', (p) => popups.push(p.url()))
  await clickData(page, 3, 5)
  await page.mouse.move(0, 0) // the hover ring goes; a permanent one stays
  await expect(tooltip(page)).toHaveCount(0)
  await expect.poll(() => ringNear(page, g, 3, 5, MOST)).toBeGreaterThan(10)
  await expect(toggle(page)).toHaveText('Move thresholds (locked)')
  await expect(thresholdDose(page)).toHaveValue('100')
  expect(popups).toEqual([])
})

/** The user colour in a thin strip `dy` above `at`: 2 px wide, 0.5 px tall. */
const userStripAbove = (page: Page, at: { px: number; py: number }, dy: number) =>
  countColor(page, 0, { x: at.px - 1, y: at.py - dy - 0.25, w: 2, h: 0.5 }, USER, 100, 128)

/** The user colour fills the marker's centre. This says a user marker is there, not
 * what shape it is: see the diamond test for that. */
async function expectUserMarker(page: Page, at: { px: number; py: number }) {
  expect(
    await countColor(page, 0, { x: at.px - 2, y: at.py - 2, w: 4, h: 4 }, USER, 50, 200),
    'a user marker at the centre',
  ).toBeGreaterThan(4)
}

test('AC7 GO adds a user marker inside and outside the region; an empty name gives NewDrug', async ({
  page,
}) => {
  const g = await openLoaded(page)

  await name(page).fill('X')
  await dose(page).fill('500')
  await logP(page).fill('4.5')
  await go(page).click()
  const first = page.getByRole('row').nth(1) // user drugs are listed first
  await expect(page.getByText('10 rows', { exact: true })).toBeVisible()
  await expect(first).toContainText('X')
  await expect(first).toContainText('User drug')
  await expect(first).toContainText(IN_REGION)
  await hoverData(page, Math.log10(500), 4.5)
  await expect(tooltip(page)).toHaveText('X(DD=500 mg, logP=4.5)')
  const a = g.at(Math.log10(500), 4.5)
  await expectUserMarker(page, a)

  // Outside the region, with the name left empty.
  await name(page).fill('')
  await dose(page).fill('10')
  await logP(page).fill('1')
  await go(page).click()
  await expect(page.getByText('11 rows', { exact: true })).toBeVisible()
  const second = page.getByRole('row').nth(2) // after the first user drug
  await expect(second).toContainText('NewDrug')
  await expect(second).toContainText('Outside the high-risk region')
  // The drug already there on the plot at (10, 1) is FxLowLow; the user drug (a diamond) wins the pick.
  await hoverData(page, 1, 1)
  await expect(tooltip(page)).toHaveText('NewDrug(DD=10 mg, logP=1)')

  // GO again: both diamonds stay, and a third is added.
  await go(page).click()
  await expect(page.getByText('12 rows', { exact: true })).toBeVisible()
  await expectUserMarker(page, a)
})

test('AC8 an out-of-range drug is not drawn; non-numeric input is rejected with a message', async ({
  page,
}) => {
  const g = await openLoaded(page)

  // Dose below the range: kept in the table, noted, nothing drawn, no action for it.
  await dose(page).fill('0.0001')
  await logP(page).fill('3')
  await go(page).click()
  await expect(page.getByText(MSG_OUT_OF_RANGE)).toBeVisible()
  await expect(page.getByText('10 rows', { exact: true })).toBeVisible()
  const row = page.getByRole('row').nth(1)
  await expect(row).toContainText('not plotted')
  await expect(row.getByRole('button')).toHaveCount(0)
  expect(await countColor(page, 0, { x: 0, y: 0, w: g.width, h: g.height }, USER, 50, 200)).toBe(0)

  // logP above the range, likewise.
  await dose(page).fill('100')
  await logP(page).fill('50')
  await go(page).click()
  await expect(page.getByText('11 rows', { exact: true })).toBeVisible()
  expect(await countColor(page, 0, { x: 0, y: 0, w: g.width, h: g.height }, USER, 50, 200)).toBe(0)

  // Non-numeric input: a message beside the field, and nothing is added.
  await dose(page).fill('abc')
  await logP(page).fill('3')
  await go(page).click()
  await expect(page.getByText(MSG_DOSE_INVALID)).toBeVisible()
  await expect(page.getByText('11 rows', { exact: true })).toBeVisible()
  await expect(dose(page)).toHaveValue('abc')

  await dose(page).fill('100')
  await logP(page).fill('xyz')
  await go(page).click()
  await expect(page.getByText(MSG_LOGP_INVALID)).toBeVisible()
  await expect(page.getByText(MSG_DOSE_INVALID)).toHaveCount(0)
  await expect(page.getByText('11 rows', { exact: true })).toBeVisible()
})

test('AC9 RESET empties the inputs, the user drugs and the rings, and restores the thresholds', async ({
  page,
}) => {
  const g = await openLoaded(page)
  await name(page).fill('X')
  await dose(page).fill('500')
  await logP(page).fill('4.5')
  await go(page).click()
  await expect(page.getByText('10 rows', { exact: true })).toBeVisible()
  await clickData(page, 3, 5) // a permanent ring
  await toggle(page).click()
  await clickData(page, 4, 7) // moved thresholds
  await dose(page).fill('abc')
  await go(page).click()
  await expect(page.getByText(MSG_DOSE_INVALID)).toBeVisible()
  await page.mouse.move(0, 0)
  await expect.poll(() => ringNear(page, g, 3, 5, MOST)).toBeGreaterThan(10)

  await reset(page).click()
  await expect(page.getByText('9 rows', { exact: true })).toBeVisible()
  for (const field of [name(page), dose(page), logP(page)]) await expect(field).toHaveValue('')
  await expect(page.getByText(MSG_DOSE_INVALID)).toHaveCount(0)
  await expect(thresholdDose(page)).toHaveValue('100')
  await expect(thresholdLogP(page)).toHaveValue('3')
  await expect(toggle(page)).toHaveText('Move thresholds (locked)')
  await expect(cellsIn(page, IN_REGION)).toHaveCount(4)
  await expect.poll(() => ringNear(page, g, 3, 5, MOST)).toBe(0)
  await expect.poll(() => thresholdColumn(page, g, g.at(2, 0).px)).toBeGreaterThan(LINE_PRESENT)
  expect(await thresholdColumn(page, g, g.at(4, 0).px)).toBeLessThan(NO_LINE)
  expect(await crosshairColumn(page, g, g.at(2, 0).px)).toBeGreaterThan(LINE_PRESENT)
})

test('the thresholds can be typed, and an invalid one is rejected with a message', async ({
  page,
}) => {
  const g = await openLoaded(page)
  await thresholdDose(page).fill('10000')
  await thresholdLogP(page).fill('4.5')
  await page.getByRole('button', { name: 'Set thresholds' }).click()
  await expect(cellsIn(page, IN_REGION)).toHaveCount(0)
  await expect.poll(() => thresholdColumn(page, g, g.at(4, 0).px)).toBeGreaterThan(LINE_PRESENT)
  await thresholdDose(page).fill('0')
  await page.getByRole('button', { name: 'Set thresholds' }).click()
  await expect(page.getByText('Threshold dose must be a number above zero.')).toBeVisible()
  await expect(cellsIn(page, IN_REGION)).toHaveCount(0)
})

// --- RO-03: the dataset request fails while the dataset file is present ---------------
// A missing file is the shell's TB-17 path, which never renders this page; the request
// is made to fail instead, so the tool's own page runs without data.

for (const [how, fail] of [
  ['the connection is refused', (page: Page) => page.route('**/api/ro2/drugs', (r) => r.abort())],
  [
    'the server answers 500',
    (page: Page) =>
      page.route('**/api/ro2/drugs', (r) =>
        r.fulfill({ status: 500, contentType: 'application/json', body: '{}' }),
      ),
  ],
] as const) {
  test(`RO-03 AC12 when ${how}: a visible message, the threshold lines, an unlocked crosshair`, async ({
    page,
  }) => {
    const requested: string[] = []
    page.on('request', (r) => r.url().endsWith('/api/ro2/drugs') && requested.push(r.url()))
    await fail(page)
    await page.goto('/ro2')
    await expect(page.getByRole('heading', { name: 'Rule-of-Two (RO2)', level: 1 })).toBeVisible()

    // The visible message, in the live region, and no data.
    await expect(dataStatus(page)).toHaveText(MSG_DATA_FAILED)
    await expect(page.getByText('0 rows', { exact: true })).toBeVisible()
    // RO-08: no statement about how many drugs are plotted, not even "0 of 0".
    await expect(page.getByText(/drugs? (is|are) plotted/)).toHaveCount(0)
    expect(requested.length).toBeGreaterThan(0) // the page did ask, and the request failed
    // The page is the tool's own (not the shell's data-failure page): its controls are there.
    await expect(go(page)).toBeVisible()

    // The crosshair is unlocked: text and aria-pressed.
    await expect(toggle(page)).toHaveText('Move thresholds (unlocked)')
    await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true')

    // The threshold lines are drawn, at dose 100 and logP 3, with no points.
    const g = await geometry(page)
    await expect.poll(() => thresholdColumn(page, g, g.at(2, 0).px)).toBeGreaterThan(LINE_PRESENT)
    expect(await thresholdRow(page, g, g.at(0, 3).py)).toBeGreaterThan(LINE_PRESENT)
    for (const color of [MOST, NO]) {
      expect(await markersBelowLegend(page, g, color)).toBe(0)
    }

    // No crosshair until the pointer is on the plot (nothing to lock onto), then it follows.
    expect(await crosshairColumn(page, g, g.at(2, 0).px)).toBeLessThan(NO_LINE)
    const here = g.at(4.2, -6)
    await overlay(page).hover({ position: pos(here) })
    await expect.poll(() => crosshairColumn(page, g, here.px)).toBeGreaterThan(LINE_PRESENT)
    expect(await crosshairRow(page, g, here.py)).toBeGreaterThan(LINE_PRESENT)
    const there = g.at(0.5, 7)
    await overlay(page).hover({ position: pos(there) })
    await expect.poll(() => crosshairColumn(page, g, there.px)).toBeGreaterThan(LINE_PRESENT)
    expect(await crosshairColumn(page, g, here.px)).toBeLessThan(NO_LINE)

    // The thresholds can still be moved, and the page stays unlocked.
    await overlay(page).click({ position: pos(there) })
    await expect(thresholdDose(page)).not.toHaveValue('100')
    await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(() => thresholdColumn(page, g, there.px)).toBeGreaterThan(LINE_PRESENT)
    expect(await thresholdColumn(page, g, g.at(2, 0).px)).toBeLessThan(NO_LINE)
  })
}

// RO-08: the page says how many drugs are plotted, out of how many, and why the rest are not.
// The fixture has 12 drugs: 9 plotted, one with no dose, one with no logP, one with a logP of 12.
test('RO-08 the page states 9 of 12 drugs are plotted, and why the other 3 are not', async ({
  page,
}) => {
  await openLoaded(page)
  await expect(
    page.getByText(
      '9 of 12 drugs are plotted. Of the rest, 1 has no daily dose, 1 has no logP, and 1 has a logP outside the plotted range.',
      { exact: true },
    ),
  ).toBeVisible()
})

// --- Browser-only checks carried from earlier reviews --------------------------------

test('the two canvases are stacked exactly, one on top of the other', async ({ page }) => {
  await openLoaded(page)
  await overlay(page).scrollIntoViewIfNeeded() // elementFromPoint needs the point in view
  const [b, o] = [await base(page).boundingBox(), await overlay(page).boundingBox()]
  expect(b).not.toBeNull()
  expect(o).not.toBeNull()
  expect(o!.x).toBeCloseTo(b!.x, 1)
  expect(o!.y).toBeCloseTo(b!.y, 1)
  expect(o!.width).toBeCloseTo(b!.width, 1)
  expect(o!.height).toBeCloseTo(b!.height, 1)
  // The container is exactly one canvas tall: nothing stacked below it, no line-height gap.
  const container = await base(page).locator('..').boundingBox()
  expect(container!.height).toBeCloseTo(b!.height, 1)
  const style = (l: Locator) =>
    l.evaluate((el) => {
      const s = getComputedStyle(el)
      return {
        position: s.position,
        display: s.display,
        top: s.top,
        left: s.left,
      }
    })
  expect(await style(base(page).locator('..'))).toMatchObject({
    position: 'relative',
  })
  expect(await style(base(page))).toMatchObject({ display: 'block' })
  expect(await style(overlay(page))).toMatchObject({
    position: 'absolute',
    display: 'block',
    top: '0px',
    left: '0px',
  })
  // The overlay is the one on top: it is what a pointer reaches.
  const topmost = await page.evaluate(
    ([x, y]) => {
      const el = document.elementFromPoint(x, y)
      return el
        ? Array.from(document.querySelectorAll('canvas')).indexOf(el as HTMLCanvasElement)
        : -1
    },
    [b!.x + b!.width / 2, b!.y + b!.height / 2] as const,
  )
  expect(topmost).toBe(1)
  // Same size, and the page makes them as wide as the container.
  expect(b!.width).toBeGreaterThan(300)
})

test('the tooltip is styled, and stays inside the plot at every edge', async ({ page }) => {
  await openLoaded(page)
  await hoverData(page, 3, 5)
  const tip = tooltip(page)
  await expect(tip).toBeVisible()
  const look = await tip.evaluate((el) => {
    const s = getComputedStyle(el)
    return {
      position: s.position,
      background: s.backgroundColor,
      color: s.color,
      fontSize: parseFloat(s.fontSize),
      bodyFontSize: parseFloat(getComputedStyle(document.body).fontSize),
      padding: parseFloat(s.paddingTop),
      radius: parseFloat(s.borderTopLeftRadius),
      whiteSpace: s.whiteSpace,
      pointerEvents: s.pointerEvents,
    }
  })
  expect(look.position).toBe('absolute')
  expect(look.background).toBe('rgb(27, 27, 27)') // bg-base-darkest
  expect(look.color).toBe('rgb(255, 255, 255)') // text-white
  expect(look.fontSize).toBeGreaterThan(0)
  expect(look.fontSize).toBeLessThan(look.bodyFontSize) // font-sans-2xs
  expect(look.padding).toBeGreaterThan(0) // padding-05
  expect(look.radius).toBeGreaterThan(0) // radius-md
  expect(look.whiteSpace).toBe('nowrap') // text-no-wrap
  expect(look.pointerEvents).toBe('none')

  // Containment: left edge (dose 0.001), bottom edge (logP -10), and the top-right
  // corner, with a user drug made for it.
  await dose(page).fill('500000')
  await logP(page).fill('9.9')
  await go(page).click()
  const spots: [string, number, number][] = [
    ['FxMinDose', -3, 0],
    ['FxMinLogP', Math.log10(20), -10],
    ['NewDrug', Math.log10(500000), 9.9],
  ]
  for (const [drug, x, y] of spots) {
    await hoverData(page, x, y)
    await expect(tip).toContainText(drug)
    const box = (await tip.boundingBox())!
    const c = (await overlay(page).boundingBox())!
    expect(box.x, `${drug} left`).toBeGreaterThanOrEqual(c.x - 1)
    expect(box.y, `${drug} top`).toBeGreaterThanOrEqual(c.y - 1)
    expect(box.x + box.width, `${drug} right`).toBeLessThanOrEqual(c.x + c.width + 1)
    expect(box.y + box.height, `${drug} bottom`).toBeLessThanOrEqual(c.y + c.height + 1)
  }
})

test('a table row action is named Highlight plus the drug, with the space, and rings it', async ({
  page,
}) => {
  const g = await openLoaded(page)
  const row = page.getByRole('row').filter({ hasText: 'FxTwinA' })
  // The browser's own accessibility tree, not the markup.
  const tree = await row.ariaSnapshot()
  expect(tree).toContain('button "Highlight FxTwinA"')
  expect(tree).not.toContain('HighlightFxTwinA')
  await expect(page.getByRole('button', { name: 'Highlight FxTwinA', exact: true })).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'HighlightFxTwinA' })).toHaveCount(0)

  // The action rings the point without a pointer, and the ring stays.
  expect(await ringNear(page, g, Math.log10(500), 4, MOST)).toBe(0)
  await page.getByRole('button', { name: 'Highlight FxTwinA', exact: true }).click()
  await expect.poll(() => ringNear(page, g, Math.log10(500), 4, MOST)).toBeGreaterThan(10)
})

// --- RO-68: the plot follows the page's size (task 7.4) ------------------------------
// Resize, a narrow window, and enlarged text. Screenshots go to the test's output
// folder (ci-results/ after ci/e2e.sh) for a human to look at; the assertions below
// are the part that can fail.

/** Everything the base and overlay should show at the current size, checked against
 * the geometry the page computes from the canvas's own box. */
async function expectDrawnAt(page: Page, g: Geometry) {
  // Dashed threshold lines at dose 100 and logP 3 (the fixture's defaults) and nowhere else.
  await expect.poll(() => thresholdColumn(page, g, g.at(2, 0).px)).toBeGreaterThan(LINE_PRESENT / 2)
  expect(await thresholdRow(page, g, g.at(0, 3).py)).toBeGreaterThan(LINE_PRESENT / 2)
  expect(await thresholdColumn(page, g, g.at(3.5, 0).px)).toBeLessThan(NO_LINE)
  expect(await thresholdRow(page, g, g.at(0, 6).py)).toBeLessThan(NO_LINE)
  // Locked: the crosshair sits on the thresholds.
  expect(await crosshairColumn(page, g, g.at(2, 0).px)).toBeGreaterThan(LINE_PRESENT / 2)
  // Markers where the data says, one of each class.
  const markers: [string, number, number, RGB][] = [
    ['FxHighHigh', 3, 5, MOST],
    ['FxHighLow', 3, 1, NO],
    ['FxLowHigh', 1, 5, MOST],
    ['FxLowLow', 1, 1, NO],
  ]
  for (const [drug, x, y, color] of markers) {
    const { px, py } = g.at(x, y)
    expect(
      await countColor(page, 0, { x: px - 2, y: py - 2, w: 4, h: 4 }, color, 50, 200),
      `a marker for ${drug} at ${g.width}px`,
    ).toBeGreaterThan(4)
  }
  // The region tint: upper right tinted, lower left clear.
  const inside = await pixelAt(page, 0, ...(Object.values(g.at(4.5, 7)) as [number, number]))
  expect(inside[3]).toBeGreaterThan(20)
  expect(inside[3]).toBeLessThan(60)
  const outside = await pixelAt(page, 0, ...(Object.values(g.at(0.5, -7)) as [number, number]))
  expect(outside[3]).toBe(0)
  // The legend, in the grid's top-left corner.
  const { left, top } = g.grid
  expect(
    await countColor(
      page,
      0,
      {
        x: left + LEGEND_MARKER_BOX.offset,
        y: top + LEGEND_MOST_PROBE_TOP,
        w: LEGEND_MARKER_BOX.size,
        h: LEGEND_MARKER_BOX.size,
      },
      MOST,
      50,
      200,
    ),
  ).toBeGreaterThan(8)
  expect(
    await countColor(
      page,
      0,
      {
        x: left + LEGEND_MARKER_BOX.offset,
        y: top + LEGEND_NO_PROBE_TOP,
        w: LEGEND_MARKER_BOX.size,
        h: LEGEND_MARKER_BOX.size,
      },
      NO,
      50,
      200,
    ),
  ).toBeGreaterThan(8)
}

/** The backing store of both canvases is the CSS size times the pixel ratio, and the two
 * canvases are the same size. */
async function expectBackingStore(page: Page) {
  const s = await page.evaluate(() =>
    Array.from(document.querySelectorAll('canvas')).map((c) => ({
      w: c.width,
      h: c.height,
      cssW: c.getBoundingClientRect().width,
      cssH: c.getBoundingClientRect().height,
      dpr: window.devicePixelRatio,
    })),
  )
  expect(s).toHaveLength(2)
  for (const c of s) {
    expect(c.w).toBe(Math.round(c.cssW * c.dpr))
    expect(c.h).toBe(Math.round(c.cssH * c.dpr))
  }
  expect(s[0]).toEqual(s[1])
}

/** Whole-canvas colour counts, to compare a resized plot with one loaded fresh at that size. */
async function fingerprint(page: Page) {
  const g = await geometry(page)
  const all = { x: 0, y: 0, w: g.width, h: g.height }
  return {
    width: g.width,
    height: g.height,
    most: await countColor(page, 0, all, MOST, 50, 200),
    no: await countColor(page, 0, all, NO, 50, 200),
    user: await countColor(page, 0, all, USER, 50, 200),
    threshold: await countColor(page, 0, all, THRESHOLD),
    crosshair: await countColor(page, 1, all, CROSSHAIR, 30),
  }
}

/** What makes the page scroll sideways, or sticks out past the window's right edge. The
 * table (six columns) is wider than a 320 px window, so it scrolls inside its own box
 * (WCAG 1.4.10); the page must not. What lies inside that box is left out, being clipped
 * by it. Empty means the page fits. */
const pokingOut = (page: Page) =>
  page.evaluate(() => {
    const vw = document.documentElement.clientWidth
    const out = Array.from(document.body.querySelectorAll('*'))
      .filter(
        (e) =>
          e.getBoundingClientRect().right > vw + 1 &&
          !e.closest('.usa-table-container--scrollable'),
      )
      .map((e) => `${e.tagName} ${Math.round(e.getBoundingClientRect().right)}`)
    const sw = document.documentElement.scrollWidth
    if (sw > vw) out.push(`page scrollWidth ${sw} > ${vw}`)
    return out
  })

/** Save a screenshot where ci/e2e.sh copies it, and attach it to the report. */
async function shoot(page: Page, testInfo: import('@playwright/test').TestInfo, file: string) {
  const path = testInfo.outputPath(file)
  await page.screenshot({ path, fullPage: true })
  await testInfo.attach(file, { path, contentType: 'image/png' })
}

test('RO-68 resizing the window redraws the plot at the new size, with nothing left from the old', async ({
  page,
  browser,
}, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  const wide = await openLoaded(page)
  await expectBackingStore(page)
  await expectDrawnAt(page, wide)
  await shoot(page, testInfo, 'resize-1-1280.png')

  // Shrink: the plot follows the container, and is redrawn for it.
  await page.setViewportSize({ width: 700, height: 900 })
  await expect.poll(async () => (await geometry(page)).width).toBeLessThan(wide.width - 200)
  const narrow = await geometry(page)
  expect(Math.abs(narrow.height - narrow.width * ASPECT)).toBeLessThanOrEqual(1)
  await expectBackingStore(page)
  await expectDrawnAt(page, narrow)
  // Nothing left where the wide plot had its lines: the old threshold column is clear.
  const oldCol = wide.at(2, 0).px
  expect(Math.abs(oldCol - narrow.at(2, 0).px)).toBeGreaterThan(50)
  expect(await thresholdColumn(page, narrow, oldCol)).toBeLessThan(NO_LINE)
  await shoot(page, testInfo, 'resize-2-700.png')

  // The same size reached by resizing is the same drawing as a fresh load at that size.
  const fresh = await browser.newPage({ viewport: { width: 700, height: 900 } })
  await fresh.goto('/ro2')
  await expect(fresh.getByText('9 rows', { exact: true })).toBeVisible()
  const freshGeo = await geometry(fresh)
  await expect
    .poll(() => crosshairColumn(fresh, freshGeo, freshGeo.at(2, 0).px))
    .toBeGreaterThan(LINE_PRESENT / 2)
  const want = await fingerprint(fresh)
  await fresh.close()
  await expect.poll(() => fingerprint(page)).toEqual(want)

  // Tick labels and titles are all sent again at the new size, once, in full.
  const texts = (await drawnText(page)).map((c) => c.text)
  const last = texts.slice(texts.lastIndexOf('0.001'))
  expect(last).toHaveLength(TEXT_CALLS_PER_DRAW)
  expect(last.slice(-4, -2)).toEqual(['daily dose (mg)', 'lipophilicity (measured by logP)'])

  // Grow again: back to the first drawing.
  await page.setViewportSize({ width: 1280, height: 900 })
  await expect.poll(async () => (await geometry(page)).width).toBeCloseTo(wide.width, 0)
  await expectBackingStore(page)
  await expectDrawnAt(page, await geometry(page))
  expect(await thresholdColumn(page, wide, narrow.at(2, 0).px)).toBeLessThan(NO_LINE)

  // Hover still lands on the right point after all that resizing.
  await hoverData(page, 3, 5)
  await expect(tooltip(page)).toHaveText('FxHighHigh(DD=1000 mg, logP=5)')
})

test('RO-68 a 320 px window: the plot fits, is drawn, and can be used', async ({
  page,
}, testInfo) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.setViewportSize({ width: 320, height: 800 })
  const g = await openLoaded(page)
  expect(g.width).toBeGreaterThan(MARGIN.left + MARGIN.right) // the small-container guard is not engaged
  expect(g.width).toBeLessThanOrEqual(320)
  expect(await pokingOut(page)).toEqual([])

  // The table is scrollable, not clipped: the box has more to show than fits, it scrolls
  // (overflow auto or scroll), and setting scrollLeft moves it, so every column is reachable.
  const box = page.locator('.usa-table-container--scrollable')
  const scroll = await box.evaluate((e) => {
    const r = e.getBoundingClientRect()
    const overflowX = getComputedStyle(e).overflowX
    e.scrollLeft = 40
    return { overflowX, right: r.right, clientWidth: e.clientWidth, scrollWidth: e.scrollWidth, scrollLeft: e.scrollLeft }
  })
  expect(['auto', 'scroll']).toContain(scroll.overflowX)
  expect(scroll.right).toBeLessThanOrEqual(320 + 1)
  expect(scroll.scrollWidth).toBeGreaterThan(scroll.clientWidth)
  expect(scroll.scrollLeft).toBeGreaterThan(0)
  await expectBackingStore(page)
  await expectDrawnAt(page, g)
  await shoot(page, testInfo, 'narrow-320.png')

  // The controls are reachable and the plot answers a pointer.
  await expect(go(page)).toBeVisible()
  await hoverData(page, 3, 5)
  await expect(tooltip(page)).toHaveText('FxHighHigh(DD=1000 mg, logP=5)')
  const tip = (await tooltip(page).boundingBox())!
  const c = (await overlay(page).boundingBox())!
  expect(tip.x).toBeGreaterThanOrEqual(c.x - 1)
  expect(tip.x + tip.width).toBeLessThanOrEqual(c.x + c.width + 1)
  await page.mouse.move(0, 0)
  await page.getByRole('button', { name: 'Highlight FxLowHigh', exact: true }).click()
  await expect.poll(() => ringNear(page, g, 1, 5, MOST)).toBeGreaterThan(10)
  expect(errors).toEqual([])
})

test('RO-68 a container smaller than the margins draws nothing, throws nothing, and recovers', async ({
  page,
}, testInfo) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const wide = await openLoaded(page)
  await page.setViewportSize({ width: 100, height: 800 })
  await expect
    .poll(async () => (await geometry(page)).width)
    .toBeLessThanOrEqual(MARGIN.left + MARGIN.right)
  const tiny = await geometry(page)
  // The guard: both canvases are completely clear.
  const blank = await page.evaluate(() =>
    Array.from(document.querySelectorAll('canvas')).map((c) => {
      const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height)
      return data.some((v) => v !== 0)
    }),
  )
  expect(blank).toEqual([false, false])
  // The rest of the page is still there.
  await expect(page.getByRole('heading', { name: 'Rule-of-Two (RO2)', level: 1 })).toBeVisible()
  await expect(go(page)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Highlight FxLowHigh', exact: true })).toBeVisible()
  await overlay(page).hover({
    position: { x: tiny.width / 2, y: tiny.height / 2 },
  })
  await overlay(page).click({
    position: { x: tiny.width / 2, y: tiny.height / 2 },
  })
  await shoot(page, testInfo, 'guard-100.png')
  // Wide again: drawn in full.
  await page.setViewportSize({ width: 1280, height: 720 })
  await expect.poll(async () => (await geometry(page)).width).toBeCloseTo(wide.width, 0)
  await expectDrawnAt(page, await geometry(page))
  expect(errors).toEqual([])
})

// 200% text. Playwright cannot drive the browser's own text-size setting, so this
// sets the root font size to 32px, which is what that setting does to a page whose
// type is sized in rem (the check below proves the page's type did double). It is
// not true browser text zoom.
async function textAtTwice(page: Page) {
  const before = await page.evaluate(() => parseFloat(getComputedStyle(document.body).fontSize))
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '32px'
  })
  const after = await page.evaluate(() => parseFloat(getComputedStyle(document.body).fontSize))
  expect(after).toBeCloseTo(before * 2, 0)
  return after
}

/** No two visible controls overlap, and no text box is clipped by its own overflow. */
async function expectNoOverlapOrClipping(page: Page) {
  const problems = await page.evaluate(() => {
    const out: string[] = []
    const sel = 'input, button, a, label, th, td, h1, h2, p'
    const els = Array.from(document.querySelectorAll<HTMLElement>(sel)).filter((e) => {
      const r = e.getBoundingClientRect()
      return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'
    })
    for (const e of els) {
      if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible') {
        out.push(`clipped: ${e.tagName} ${(e.textContent ?? '').slice(0, 30)}`)
      }
    }
    const controls = els.filter((e) => e.matches('input, button'))
    for (let i = 0; i < controls.length; i++) {
      for (let j = i + 1; j < controls.length; j++) {
        const a = controls[i].getBoundingClientRect()
        const b = controls[j].getBoundingClientRect()
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left)
        const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
        if (w > 1 && h > 1) {
          out.push(
            `overlap: ${controls[i].outerHTML.slice(0, 50)} / ${controls[j].outerHTML.slice(0, 50)}`,
          )
        }
      }
    }
    return out
  })
  expect(problems).toEqual([])
}

for (const width of [1280, 320]) {
  test(`RO-68 at 200% text (32px root font size, not browser zoom) in a ${width} px window: the layout holds and the plot and table work`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 })
    await openLoaded(page)
    await textAtTwice(page)
    // The plot is redrawn for whatever the container became.
    await expect.poll(async () => (await geometry(page)).width).toBeLessThanOrEqual(width)
    const g = await settledGeometry(page)
    expect(g.width).toBeGreaterThan(MARGIN.left + MARGIN.right)
    await expectBackingStore(page)
    await expectDrawnAt(page, g)
    expect(await pokingOut(page)).toEqual([])
    await expectNoOverlapOrClipping(page)
    await shoot(page, testInfo, `text200-${width}.png`)

    // The controls and the table still do their jobs.
    await name(page).fill('X')
    await dose(page).fill('500')
    await logP(page).fill('4.5')
    await go(page).click()
    await expect(page.getByText('10 rows', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Highlight FxLowHigh', exact: true }).click()
    await expect.poll(() => ringNear(page, g, 1, 5, MOST)).toBeGreaterThan(10)
    await hoverData(page, 3, 5)
    await expect(tooltip(page)).toHaveText('FxHighHigh(DD=1000 mg, logP=5)')
  })
}

// A user drug is a diamond (RO-57), told from the circle and square by shape. The
// margins are under half a pixel, so this draws at four device pixels per CSS pixel.
// From plot.ts markerPath: radius 5, diamond vertices at 6, a 1.5 px outline centred
// on the edge. Straight up from the centre the diamond is yellow out to about
// 4.94 px; a circle is yellow only to 4.25 px, then in its white outline to 5.75 px.
// So 4.6 px up is yellow for a diamond and white for a circle. (The diagonals cannot
// tell them apart: neither is yellow at 3.2 px along them.)
test.describe('the user marker is a diamond', () => {
  test.use({ deviceScaleFactor: 4 })
  test('yellow reaches 4.6 px straight up from the centre', async ({ page }) => {
    await openLoaded(page)
    await dose(page).fill('500')
    await logP(page).fill('4.5')
    await go(page).click()
    await expect(page.getByText('10 rows', { exact: true })).toBeVisible()
    const g = await geometry(page)
    const at = g.at(Math.log10(500), 4.5)
    await expect.poll(() => userStripAbove(page, at, 0)).toBeGreaterThan(0) // drawn
    expect(await userStripAbove(page, at, 3.5), 'inside both shapes').toBeGreaterThan(0)
    expect(
      await userStripAbove(page, at, 4.6),
      'a diamond reaches here, a circle does not',
    ).toBeGreaterThan(0)
    expect(await userStripAbove(page, at, 5.6), 'beyond both').toBe(0)
  })
})
