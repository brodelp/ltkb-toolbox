// The RO2 renderer: owns the two canvas contexts and decides which layer
// repaints. Pure TypeScript, no React; the page only feeds it state (RO-10).
//
// Layers (design D2): the base holds grid, thresholds, axes, points, region
// and legend; the overlay holds the crosshair and the highlight rings. Only
// `setScene` and `resize` can dirty the base. `setOverlay` (every pointer move)
// dirties the overlay alone. Dirty layers are painted together in one
// animation frame, so any number of calls within a frame cost one repaint.
import {
  MARGIN,
  createTransform,
  drawBase,
  drawOverlay,
  type BaseScene,
  type Ctx2D,
  type OverlayScene,
  type PlotSize,
  type Transform,
} from './plot'

export interface RendererOptions {
  base: Ctx2D
  overlay: Ctx2D
  /** Defaults to window.requestAnimationFrame; tests pass a controllable one. */
  requestFrame?: (cb: () => void) => number
  cancelFrame?: (id: number) => void
}

export interface Renderer {
  /** Set the container size and device pixel ratio. A no-op when unchanged.
   * The page must also assign each canvas's `width` and `height` from
   * `getTransform()` (pixelWidth, pixelHeight) and its CSS size from the
   * container: the renderer holds contexts only, not canvases. */
  resize(size: PlotSize): void
  /** Set what the base draws. A no-op when every field is unchanged (same
   * thresholds, same `points` and `userDrugs` array references), so a page
   * that re-renders on a pointer move does not repaint the base. */
  setScene(scene: BaseScene): void
  /** Set the crosshair and rings. The call a pointer move makes. */
  setOverlay(scene: OverlayScene): void
  /** The current transform, for hit-testing and pixel/data conversion; null
   * while the container is too small to hold a grid. */
  getTransform(): Transform | null
  /** Cancel any scheduled frame; later calls schedule nothing. */
  destroy(): void
}

/** The container must be strictly larger than the margins, or the grid has no
 * area and `toData` returns NaN or Infinity. */
const MIN_WIDTH = MARGIN.left + MARGIN.right
const MIN_HEIGHT = MARGIN.top + MARGIN.bottom

function usable({ width, height }: PlotSize): boolean {
  return (
    Number.isFinite(width) &&
    Number.isFinite(height) &&
    width > MIN_WIDTH &&
    height > MIN_HEIGHT
  )
}

export function createRenderer(options: RendererOptions): Renderer {
  const { base, overlay } = options
  const requestFrame =
    options.requestFrame ?? ((cb) => window.requestAnimationFrame(cb))
  const cancelFrame =
    options.cancelFrame ?? ((id) => window.cancelAnimationFrame(id))

  let size: PlotSize | null = null
  let transform: Transform | null = null
  let scene: BaseScene | null = null
  let overlayScene: OverlayScene = { crosshair: null, rings: [] }
  let baseDirty = false
  let overlayDirty = false
  let frame: number | null = null
  let destroyed = false

  const schedule = () => {
    if (destroyed || frame !== null) return
    frame = requestFrame(flush)
  }

  /** Clear a whole canvas at the dpr transform, then draw in CSS pixels. */
  const prepare = (ctx: Ctx2D, s: PlotSize) => {
    ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0)
    ctx.clearRect(0, 0, s.width, s.height)
  }

  function flush() {
    frame = null
    if (!size) return
    if (baseDirty) {
      baseDirty = false
      prepare(base, size)
      if (transform && scene) drawBase(base, transform, scene)
    }
    if (overlayDirty) {
      overlayDirty = false
      prepare(overlay, size)
      if (transform) drawOverlay(overlay, transform, overlayScene)
    }
  }

  return {
    resize(next) {
      if (
        size &&
        size.width === next.width &&
        size.height === next.height &&
        size.dpr === next.dpr
      ) {
        return
      }
      size = next
      transform = usable(next) ? createTransform(next) : null
      baseDirty = overlayDirty = true
      schedule()
    },
    setScene(next) {
      if (
        scene &&
        scene.thresholdX === next.thresholdX &&
        scene.thresholdY === next.thresholdY &&
        scene.points === next.points &&
        scene.userDrugs === next.userDrugs
      ) {
        return
      }
      scene = next
      baseDirty = true
      schedule()
    },
    setOverlay(next) {
      overlayScene = next
      overlayDirty = true
      schedule()
    },
    getTransform: () => transform,
    destroy() {
      destroyed = true
      if (frame !== null) cancelFrame(frame)
      frame = null
    },
  }
}
