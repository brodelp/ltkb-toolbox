// The RO2 plot: coordinate transform and the narrow drawing interface.
// Pure TypeScript, no React. Everything is drawn through `Ctx2D`, never a
// CanvasRenderingContext2D directly (jsdom has no 2D context; design D2).
import { X_RANGE, Y_RANGE, type PlottedDrug, type Ro2Class } from './data'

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
  closePath(): void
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
export function thresholdPixels(
  t: Transform,
  thresholdX: number,
  thresholdY: number,
) {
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

export type MarkerShape = 'circle' | 'square' | 'diamond'

/** Class is told by shape as well as colour (RO-20): Most-DILI is a circle,
 * No-DILI a square. A user drug is a diamond, distinct from both (RO-57). */
export const CLASS_SHAPE: Record<Ro2Class, MarkerShape> = {
  most: 'circle',
  no: 'square',
}
const USER_SHAPE: MarkerShape = 'diamond'
const CLASS_COLOR: Record<Ro2Class, string> = {
  most: '#b2222a',
  no: '#0b5cad',
}
const USER_COLOR = '#f2b01e'
/** A contrasting outline round every marker, so two nearly coincident points
 * show as two (RO-21). */
const MARKER_OUTLINE = '#ffffff'
const MARKER_OUTLINE_WIDTH = 1.5
const MARKER_RADIUS = 5

/** The legend entries, top to bottom (RO-22). Single source of truth: the
 * canvas and the page's text description both read this. */
export const LEGEND_ENTRIES: readonly { cls: Ro2Class; label: string }[] = [
  { cls: 'most', label: 'Most-DILI Concern' },
  { cls: 'no', label: 'No-DILI Concern' },
]
const LEGEND_FONT = '13px sans-serif'
const LEGEND_INSET = 12
const LEGEND_ROW = 22
const LEGEND_TEXT_GAP = 14

/** A drug the user added: plotted-space position only; task 5.6 may add more. */
export interface UserDrugMarker {
  x: number
  y: number
}

/** Extra radius of a highlight ring beyond its marker, in CSS pixels. */
const RING_GROW = 4
const RING_LINE_WIDTH = 2.5

/** The path of one marker shape, `grow` pixels larger all round. The ring and
 * the marker share it, so a ring is always the same shape as its point. */
function markerPath(
  ctx: Ctx2D,
  shape: MarkerShape,
  cx: number,
  cy: number,
  grow: number,
): void {
  const r = MARKER_RADIUS + grow
  ctx.beginPath()
  if (shape === 'circle') {
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
  } else if (shape === 'square') {
    ctx.rect(cx - r, cy - r, 2 * r, 2 * r)
  } else {
    ctx.moveTo(cx, cy - r - 1)
    ctx.lineTo(cx + r + 1, cy)
    ctx.lineTo(cx, cy + r + 1)
    ctx.lineTo(cx - r - 1, cy)
    ctx.closePath()
  }
}

/** One filled marker with its outline, bracketed so its styles never leak. */
function drawMarker(
  ctx: Ctx2D,
  shape: MarkerShape,
  cx: number,
  cy: number,
  color: string,
): void {
  ctx.save()
  markerPath(ctx, shape, cx, cy, 0)
  ctx.fillStyle = color
  ctx.fill()
  ctx.strokeStyle = MARKER_OUTLINE
  ctx.lineWidth = MARKER_OUTLINE_WIDTH
  ctx.stroke()
  ctx.restore()
}

/** One class's points, as separate markers: no line is ever drawn between
 * drugs (RO-19). Layer: Most-DILI first, then No-DILI (RO-09). */
export function drawClassPoints(
  ctx: Ctx2D,
  t: Transform,
  points: readonly PlottedDrug[],
  cls: Ro2Class,
): void {
  ctx.save()
  for (const p of points) {
    if (p.cls !== cls) continue
    const { px, py } = t.toPixel(p.x, p.y)
    drawMarker(ctx, CLASS_SHAPE[cls], px, py, CLASS_COLOR[cls])
  }
  ctx.restore()
}

/** The user's drugs, above both dataset classes. Not in the legend (RO-57). */
export function drawUserDrugs(
  ctx: Ctx2D,
  t: Transform,
  userDrugs: readonly UserDrugMarker[],
): void {
  ctx.save()
  for (const d of userDrugs) {
    const { px, py } = t.toPixel(d.x, d.y)
    drawMarker(ctx, USER_SHAPE, px, py, USER_COLOR)
  }
  ctx.restore()
}

/** The legend: one column inside the grid's top-left corner, Most-DILI above
 * No-DILI, each with its class marker (RO-22). Drawn with no background so it
 * hides nothing, and inert: no handler, no hit target (RO-23). */
export function drawLegend(ctx: Ctx2D, t: Transform): void {
  const { left, top } = t.grid
  ctx.save()
  ctx.font = LEGEND_FONT
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  LEGEND_ENTRIES.forEach(({ cls, label }, i) => {
    const cy = top + LEGEND_INSET + i * LEGEND_ROW
    const cx = left + LEGEND_INSET
    drawMarker(ctx, CLASS_SHAPE[cls], cx, cy, CLASS_COLOR[cls])
    ctx.fillStyle = TEXT_COLOR
    ctx.fillText(label, cx + MARKER_RADIUS + LEGEND_TEXT_GAP, cy)
  })
  ctx.restore()
}

export interface BaseScene {
  /** Thresholds in plotted space (x = log10 dose, logP). */
  thresholdX: number
  thresholdY: number
  /** The plotted dataset drugs, any order; drawn grouped by class. */
  points: readonly PlottedDrug[]
  userDrugs: readonly UserDrugMarker[]
}

/** The base canvas, bottom to top, in RO-09's order: grid, threshold lines,
 * (axes), Most-DILI points, No-DILI points, user drugs, high-risk region, then
 * the legend (last: frame, not data, and the translucent region must not tint
 * it). The crosshair and highlight rings belong to the overlay canvas, above
 * all of this, and are never drawn here. The caller clears the canvas and sets
 * the dpr transform first; this function does neither. */
export function drawBase(ctx: Ctx2D, t: Transform, scene: BaseScene): void {
  const { thresholdX, thresholdY, points, userDrugs } = scene
  drawGrid(ctx, t)
  drawThresholdLines(ctx, t, thresholdX, thresholdY)
  drawAxes(ctx, t)
  drawClassPoints(ctx, t, points, 'most')
  drawClassPoints(ctx, t, points, 'no')
  drawUserDrugs(ctx, t, userDrugs)
  drawRegion(ctx, t, thresholdX, thresholdY)
  drawLegend(ctx, t)
}

/** How near the pointer must be to a point to pick it, in screen (CSS)
 * pixels. Pixels, not data units: a data unit is a different length on each
 * axis (RO-37). */
export const PICK_DISTANCE = 10

/** What a pick found. A user drug carries its index in `scene.userDrugs`
 * (it has no identity of its own yet); a dataset drug is the drug itself. */
export type HitResult =
  | { kind: 'user'; index: number; drug: UserDrugMarker }
  | { kind: 'dataset'; drug: PlottedDrug }

/** Tie-break order when two points are equally near (RO-38): lower wins. */
const TIE_RANK = { user: 0, no: 1, most: 2 } as const

/** The drug under the pointer: the nearest drawable point within
 * PICK_DISTANCE, over every class and the user's drugs (RO-37); null when
 * there is none. Pure geometry: draws nothing and registers no handler.
 * Threshold lines and the legend are not in the scene's point lists, so they
 * can never be found. Distances are compared squared; the scan is linear on
 * purpose (about 330 points, design D4). */
export function findDrugAt(
  t: Transform,
  scene: Pick<BaseScene, 'points' | 'userDrugs'>,
  px: number,
  py: number,
): HitResult | null {
  const limit = PICK_DISTANCE * PICK_DISTANCE
  let best: HitResult | null = null
  let bestDist = Infinity
  let bestRank = Infinity

  // Every candidate goes through here, so a point that is not drawn (not
  // finite, or outside the axis ranges: off the grid) can never win.
  const consider = (
    x: number,
    y: number,
    rank: number,
    result: () => HitResult,
  ): void => {
    const p = t.toPixel(x, y)
    if (!Number.isFinite(p.px) || !Number.isFinite(p.py)) return
    if (!t.inGrid(p.px, p.py)) return
    const d = (p.px - px) ** 2 + (p.py - py) ** 2
    if (d > limit) return
    if (d < bestDist || (d === bestDist && rank < bestRank)) {
      best = result()
      bestDist = d
      bestRank = rank
    }
  }

  scene.userDrugs.forEach((drug, index) =>
    consider(drug.x, drug.y, TIE_RANK.user, () => ({
      kind: 'user',
      index,
      drug,
    })),
  )
  for (const drug of scene.points) {
    consider(drug.x, drug.y, TIE_RANK[drug.cls], () => ({
      kind: 'dataset',
      drug,
    }))
  }
  return best
}

/** Where the crosshair is, in CSS pixels; null hides it (RO-29). */
export interface CrosshairPosition {
  px: number
  py: number
}

/** A highlight ring: the point's plotted-space position and what it is. */
export interface Ring {
  x: number
  y: number
  kind: Ro2Class | 'user'
}

export interface OverlayScene {
  crosshair: CrosshairPosition | null
  rings: readonly Ring[]
}

/** Solid, so it differs from the dashed threshold lines by pattern as well as
 * by colour and weight (RO-27). */
const CROSSHAIR_COLOR = '#005ea2'
const CROSSHAIR_LINE_WIDTH = 2

/** The crosshair: one vertical and one horizontal line, each across the full
 * grid, solid and thicker than the dashed threshold lines (RO-27). Drawn on
 * the overlay, so it always lies above the base's threshold lines. */
export function drawCrosshair(
  ctx: Ctx2D,
  t: Transform,
  at: CrosshairPosition,
): void {
  const { left, right, top, bottom } = t.grid
  ctx.save()
  ctx.strokeStyle = CROSSHAIR_COLOR
  ctx.lineWidth = CROSSHAIR_LINE_WIDTH
  ctx.setLineDash([])
  ctx.beginPath()
  ctx.moveTo(at.px, top)
  ctx.lineTo(at.px, bottom)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(left, at.py)
  ctx.lineTo(right, at.py)
  ctx.stroke()
  ctx.restore()
}

/** A highlight ring: an outline, never a fill, centred on the point, the same
 * shape as its marker, larger than it, in the marker's class colour (RO-45).
 * The point stays visible inside. */
export function drawRing(ctx: Ctx2D, t: Transform, ring: Ring): void {
  const { px, py } = t.toPixel(ring.x, ring.y)
  const shape = ring.kind === 'user' ? USER_SHAPE : CLASS_SHAPE[ring.kind]
  const color = ring.kind === 'user' ? USER_COLOR : CLASS_COLOR[ring.kind]
  ctx.save()
  markerPath(ctx, shape, px, py, RING_GROW)
  ctx.strokeStyle = color
  ctx.lineWidth = RING_LINE_WIDTH
  ctx.stroke()
  ctx.restore()
}

/** The overlay canvas: rings, then the crosshair above them. The caller clears
 * the canvas and sets the dpr transform first. Never draws base content. */
export function drawOverlay(
  ctx: Ctx2D,
  t: Transform,
  scene: OverlayScene,
): void {
  for (const ring of scene.rings) drawRing(ctx, t, ring)
  if (scene.crosshair) drawCrosshair(ctx, t, scene.crosshair)
}
