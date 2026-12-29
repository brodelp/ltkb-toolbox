import type { Page } from '@playwright/test'

// The RO2 plot's geometry, in one place for every e2e spec that points at the
// canvas. These mirror frontend/src/tools/ro2/plot.ts (MARGIN) and data.ts
// (X_RANGE, Y_RANGE); the e2e image holds only e2e/, so they cannot be
// imported. If the plot's margins or axis ranges change, change them here and
// nowhere else: every hover, click and pixel assertion reads them from this file.

export const MARGIN = { left: 56, right: 16, top: 16, bottom: 48 }
export const X_MIN = -3
export const X_MAX = 5.8
export const Y_MIN = -10
export const Y_MAX = 10

export interface Geometry {
  width: number
  height: number
  at(logDose: number, logp: number): { px: number; py: number }
  fromPixel(px: number, py: number): { x: number; y: number }
  grid: { left: number; right: number; top: number; bottom: number }
}

/** The plot's geometry in CSS pixels, from the overlay canvas's current size. */
export async function geometry(page: Page): Promise<Geometry> {
  const box = await page.locator('canvas').nth(1).boundingBox()
  if (!box) throw new Error('the plot has no box')
  const { width, height } = box
  const grid = {
    left: MARGIN.left,
    right: width - MARGIN.right,
    top: MARGIN.top,
    bottom: height - MARGIN.bottom,
  }
  const gw = grid.right - grid.left
  const gh = grid.bottom - grid.top
  return {
    width,
    height,
    grid,
    at: (x, y) => ({
      px: grid.left + ((x - X_MIN) / (X_MAX - X_MIN)) * gw,
      py: grid.top + ((Y_MAX - y) / (Y_MAX - Y_MIN)) * gh,
    }),
    fromPixel: (px, py) => ({
      x: X_MIN + ((px - grid.left) / gw) * (X_MAX - X_MIN),
      y: Y_MAX - ((py - grid.top) / gh) * (Y_MAX - Y_MIN),
    }),
  }
}

/** A pixel position as Playwright's `position` option. */
export const pos = (p: { px: number; py: number }) => ({ x: p.px, y: p.py })

/** The geometry once the plot's box has stopped changing: read twice, two animation
 * frames apart, until both reads agree. This waits only for the box to settle; it
 * does not wait for the canvas to be redrawn at that size, so callers that need
 * the drawing poll for it (as expectDrawnAt does). A read straight after a layout
 * change can still be the old size. */
export async function settledGeometry(page: Page): Promise<Geometry> {
  let last = await geometry(page)
  for (let i = 0; i < 20; i++) {
    await page.evaluate(
      () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
    )
    const now = await geometry(page)
    if (now.width === last.width && now.height === last.height) return now
    last = now
  }
  throw new Error('the plot kept resizing')
}

/** The plot's height as a share of its width (Page.tsx ASPECT). */
export const ASPECT = 0.625

/** fillText calls in one full base draw (plot.ts): 8 labelled X ticks and the
 * blank one, 11 Y ticks, 2 axis titles, 2 legend entries. */
export const X_TICK_LABELS = 8 + 1
export const Y_TICK_LABELS = 11
export const AXIS_TITLES = 2
export const LEGEND_LABELS = 2
export const TEXT_CALLS_PER_DRAW = X_TICK_LABELS + Y_TICK_LABELS + AXIS_TITLES + LEGEND_LABELS

/** Boxes to probe for the legend's two markers, inside the grid's top-left corner
 * (plot.ts LEGEND_INSET 12, LEGEND_ROW 22, marker radius 5): a box round each marker's centre. */
export const LEGEND_MARKER_BOX = { offset: 8, size: 8 }
export const LEGEND_MOST_PROBE_TOP = 8
export const LEGEND_NO_PROBE_TOP = 30
