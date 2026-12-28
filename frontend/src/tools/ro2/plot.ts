// The RO2 plot: coordinate transform and the narrow drawing interface.
// Pure TypeScript, no React. Everything is drawn through `Ctx2D`, never a
// CanvasRenderingContext2D directly (jsdom has no 2D context; design D2).
import { X_RANGE, Y_RANGE } from './data'

/** The smallest slice of the canvas 2D API the plot draws with. A real
 * CanvasRenderingContext2D satisfies it as is; tests pass `context-stub.ts`.
 * Add a member only when a drawing task needs it. */
export interface Ctx2D {
  strokeStyle: string | CanvasGradient | CanvasPattern
  fillStyle: string | CanvasGradient | CanvasPattern
  lineWidth: number
  font: string
  textAlign: CanvasTextAlign
  textBaseline: CanvasTextBaseline
  globalAlpha: number
  setLineDash(segments: number[]): void
  setTransform(
    a: number,
    b: number,
    c: number,
    d: number,
    e: number,
    f: number,
  ): void
  clearRect(x: number, y: number, w: number, h: number): void
  fillRect(x: number, y: number, w: number, h: number): void
  beginPath(): void
  moveTo(x: number, y: number): void
  lineTo(x: number, y: number): void
  arc(x: number, y: number, r: number, start: number, end: number): void
  rect(x: number, y: number, w: number, h: number): void
  stroke(): void
  fill(): void
  fillText(text: string, x: number, y: number): void
  save(): void
  restore(): void
  translate(x: number, y: number): void
  rotate(angle: number): void
}

/** Room around the grid, in CSS pixels, for tick labels and axis titles. */
export const MARGIN = { left: 56, right: 16, top: 16, bottom: 48 } as const

export interface PlotSize {
  /** Container width in CSS pixels. */
  width: number
  /** Container height in CSS pixels. */
  height: number
  /** Device pixel ratio (window.devicePixelRatio). */
  dpr: number
}

export interface GridBounds {
  left: number
  right: number
  top: number
  bottom: number
}

/** All pixel values are CSS pixels, origin top-left of the canvas. A canvas
 * is drawn at `dpr` by `setTransform(dpr, 0, 0, dpr, 0, 0)`, so callers draw
 * in CSS pixels and never multiply by dpr themselves. */
export interface Transform {
  width: number
  height: number
  dpr: number
  /** Backing-store size to assign to canvas.width / canvas.height. */
  pixelWidth: number
  pixelHeight: number
  /** The plotting area inside the margins; data space maps onto this. */
  grid: GridBounds
  /** x = log10(dose), y = logP  ->  CSS pixels. y grows upward in data. */
  toPixel(x: number, y: number): { px: number; py: number }
  /** CSS pixels -> x, y. Not clamped: may lie outside the ranges. */
  toData(px: number, py: number): { x: number; y: number }
  /** True when the pixel lies on or inside the grid (bounds inclusive). */
  inGrid(px: number, py: number): boolean
}

export function createTransform({ width, height, dpr }: PlotSize): Transform {
  const grid: GridBounds = {
    left: MARGIN.left,
    right: width - MARGIN.right,
    top: MARGIN.top,
    bottom: height - MARGIN.bottom,
  }
  const [x0, x1] = X_RANGE
  const [y0, y1] = Y_RANGE
  const gw = grid.right - grid.left
  const gh = grid.bottom - grid.top
  return {
    width,
    height,
    dpr,
    pixelWidth: Math.round(width * dpr),
    pixelHeight: Math.round(height * dpr),
    grid,
    toPixel: (x, y) => ({
      px: grid.left + ((x - x0) / (x1 - x0)) * gw,
      py: grid.top + ((y1 - y) / (y1 - y0)) * gh,
    }),
    toData: (px, py) => ({
      x: x0 + ((px - grid.left) / gw) * (x1 - x0),
      y: y1 - ((py - grid.top) / gh) * (y1 - y0),
    }),
    inGrid: (px, py) =>
      px >= grid.left &&
      px <= grid.right &&
      py >= grid.top &&
      py <= grid.bottom,
  }
}

/** X axis ticks: one per integer from -3 to 5, labelled with the dose it
 * stands for (RO-13). The label at 5 is blank on purpose; the axis itself
 * runs on to 5.8 with no tick there. Single source of truth: the canvas and
 * the page's text description both read this. */
export const X_TICKS: readonly { x: number; label: string }[] = [
  { x: -3, label: '0.001' },
  { x: -2, label: '0.01' },
  { x: -1, label: '0.1' },
  { x: 0, label: '1.0' },
  { x: 1, label: '10.0' },
  { x: 2, label: '100.0' },
  { x: 3, label: '1000.0' },
  { x: 4, label: '10000.0' },
  { x: 5, label: '' },
]

/** Y axis ticks: every 2 across Y_RANGE, labelled as plain integers (RO-14). */
export const Y_TICKS: readonly { y: number; label: string }[] = Array.from(
  { length: (Y_RANGE[1] - Y_RANGE[0]) / 2 + 1 },
  (_, i) => {
    const y = Y_RANGE[0] + 2 * i
    return { y, label: String(y) }
  },
)

export const X_AXIS_TITLE = 'daily dose (mg)'
export const Y_AXIS_TITLE = 'lipophilicity (measured by logP)'

export const GRID_COLOR = '#d9d9d9'
export const AXIS_COLOR = '#565c65'
const TEXT_COLOR = '#1b1b1b'
const TICK_FONT = '12px sans-serif'
const TITLE_FONT = '14px sans-serif'
/** Gap between the grid edge and the tick labels. */
const LABEL_GAP = 8
/** Distance of the X title's centre below the grid. */
const X_TITLE_OFFSET = 34
/** Distance of the Y title's centre left of the grid; clear of the labels. */
const Y_TITLE_OFFSET = 44

/** The grid: a line through every tick, both axes. Drawn first, so it lies
 * beneath everything else (RO-09, RO-15). Leaves the canvas clearing and the
 * dpr transform to the caller. */
export function drawGrid(ctx: Ctx2D, t: Transform): void {
  const { left, right, top, bottom } = t.grid
  ctx.strokeStyle = GRID_COLOR
  ctx.lineWidth = 1
  for (const { x } of X_TICKS) {
    const { px } = t.toPixel(x, 0)
    ctx.beginPath()
    ctx.moveTo(px, top)
    ctx.lineTo(px, bottom)
    ctx.stroke()
  }
  for (const { y } of Y_TICKS) {
    const { py } = t.toPixel(0, y)
    ctx.beginPath()
    ctx.moveTo(left, py)
    ctx.lineTo(right, py)
    ctx.stroke()
  }
}

/** The axis lines, tick labels and the two axis titles. Wrapped in save/restore
 * so the styles it sets do not leak into later layers. */
export function drawAxes(ctx: Ctx2D, t: Transform): void {
  const { left, right, top, bottom } = t.grid
  ctx.save()
  ctx.strokeStyle = AXIS_COLOR
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(left, top)
  ctx.lineTo(left, bottom)
  ctx.lineTo(right, bottom)
  ctx.stroke()

  ctx.fillStyle = TEXT_COLOR
  ctx.font = TICK_FONT
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  for (const { x, label } of X_TICKS) {
    ctx.fillText(label, t.toPixel(x, 0).px, bottom + LABEL_GAP)
  }
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  for (const { y, label } of Y_TICKS) {
    ctx.fillText(label, left - LABEL_GAP, t.toPixel(0, y).py)
  }

  ctx.font = TITLE_FONT
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(X_AXIS_TITLE, (left + right) / 2, bottom + X_TITLE_OFFSET)
  // Rotated a quarter turn anticlockwise so it reads bottom to top.
  ctx.save()
  ctx.translate(left - Y_TITLE_OFFSET, (top + bottom) / 2)
  ctx.rotate(-Math.PI / 2)
  ctx.fillText(Y_AXIS_TITLE, 0, 0)
  ctx.restore()
  ctx.restore()
}

const THRESHOLD_COLOR = '#1b1b1b'
const THRESHOLD_DASH = [6, 4]
const THRESHOLD_LINE_WIDTH = 1.5
/** Translucent so the points beneath the region stay visible (RO-09). */
const REGION_FILL = 'rgba(178, 34, 34, 0.12)'

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(Math.max(v, lo), hi)

/** The threshold position in pixels, clamped to the grid for drawing only;
 * the stored thresholds are never altered (RO-26). */
function thresholdPixels(t: Transform, thresholdX: number, thresholdY: number) {
  const { px, py } = t.toPixel(
    clamp(thresholdX, X_RANGE[0], X_RANGE[1]),
    clamp(thresholdY, Y_RANGE[0], Y_RANGE[1]),
  )
  return { px, py }
}

/** The two dashed threshold lines, across the full grid (RO-16, RO-17). Not
 * interactive and not in the legend: nothing here registers a handler or
 * records a hit target. Layer: immediately above the grid (RO-09). */
export function drawThresholdLines(
  ctx: Ctx2D,
  t: Transform,
  thresholdX: number,
  thresholdY: number,
): void {
  const { left, right, top, bottom } = t.grid
  const { px, py } = thresholdPixels(t, thresholdX, thresholdY)
  ctx.save()
  ctx.strokeStyle = THRESHOLD_COLOR
  ctx.lineWidth = THRESHOLD_LINE_WIDTH
  ctx.setLineDash(THRESHOLD_DASH)
  ctx.beginPath()
  ctx.moveTo(px, top)
  ctx.lineTo(px, bottom)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(left, py)
  ctx.lineTo(right, py)
  ctx.stroke()
  ctx.restore()
}

/** The translucent high-risk region: from the vertical threshold line to the
 * right edge and from the horizontal one to the top edge (RO-24). Clamped to
 * the grid, so it is always a rectangle inside it (RO-26). Layer: above the
 * points, which is why drawBase calls it last (RO-09). */
export function drawRegion(
  ctx: Ctx2D,
  t: Transform,
  thresholdX: number,
  thresholdY: number,
): void {
  const { right, top } = t.grid
  const { px, py } = thresholdPixels(t, thresholdX, thresholdY)
  ctx.save()
  ctx.fillStyle = REGION_FILL
  ctx.fillRect(px, top, right - px, py - top)
  ctx.restore()
}

/** The base canvas in RO-09's order, bottom to top: grid, threshold lines,
 * (axes), [Most-DILI points, No-DILI points, user drugs: task 4.5 slots in
 * here], high-risk region, then the legend (last, so the region never tints it).
 * The region goes above the points, not beside the
 * threshold lines. Thresholds are in plotted space (x = log10 dose, logP).
 * The caller clears the canvas and sets the dpr transform first; this function
 * does neither. */
export function drawBase(
  ctx: Ctx2D,
  t: Transform,
  thresholdX: number,
  thresholdY: number,
): void {
  drawGrid(ctx, t)
  drawThresholdLines(ctx, t, thresholdX, thresholdY)
  drawAxes(ctx, t)
  // Seam: the points and user drugs (task 4.5) are drawn here, under the region.
  drawRegion(ctx, t, thresholdX, thresholdY)
  // The legend goes after the region, last on this canvas (RO-23): it must not
  // be tinted by the translucent region.
}
