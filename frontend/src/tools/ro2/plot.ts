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
