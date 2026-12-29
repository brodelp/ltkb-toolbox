import {
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type MouseEventHandler,
  type ReactNode,
  type Ref,
} from 'react'
import { placeTooltip } from './placement'

/**
 * A button that is on or off. The state is carried by `aria-pressed`; the
 * caller also puts it in the text, so it is never shown by styling alone.
 */
export function ToggleButton({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      // Set apart from the forms above it: a separate control, not one of
      // their buttons.
      className={
        pressed
          ? 'usa-button margin-top-4'
          : 'usa-button usa-button--outline margin-top-4'
      }
      aria-pressed={pressed}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

/**
 * Two canvases stacked exactly on top of each other: a base drawn rarely and
 * an overlay drawn on every pointer move. The page owns the sizes; this only
 * lays them out. Canvas drawing is invisible to assistive technology, so both
 * are hidden from it; the plot's information is given in text elsewhere.
 */
export function PlotCanvases({
  containerRef,
  baseRef,
  overlayRef,
  width,
  height,
  dpr,
  onMouseMove,
  onMouseLeave,
  onClick,
  children,
}: {
  containerRef: Ref<HTMLDivElement>
  baseRef: Ref<HTMLCanvasElement>
  overlayRef: Ref<HTMLCanvasElement>
  /** CSS size in pixels; the backing store is this times `dpr`. */
  width: number
  height: number
  dpr: number
  onMouseMove: MouseEventHandler<HTMLCanvasElement>
  onMouseLeave: MouseEventHandler<HTMLCanvasElement>
  /** A click on the plot; the overlay is the canvas on top, so it receives it. */
  onClick?: MouseEventHandler<HTMLCanvasElement>
  /** Laid over the plot, e.g. a `PlotTooltip`. */
  children?: ReactNode
}) {
  const pixelWidth = Math.round(width * dpr)
  const pixelHeight = Math.round(height * dpr)
  return (
    <div ref={containerRef} className="position-relative width-full">
      <CssSizedCanvas
        canvasRef={baseRef}
        width={width}
        height={height}
        pixelWidth={pixelWidth}
        pixelHeight={pixelHeight}
        className="display-block"
      />
      <CssSizedCanvas
        canvasRef={overlayRef}
        width={width}
        height={height}
        pixelWidth={pixelWidth}
        pixelHeight={pixelHeight}
        className="display-block position-absolute top-0 left-0"
        onMouseMove={onMouseMove}
        onMouseLeave={onMouseLeave}
        onClick={onClick}
      />
      {children}
    </div>
  )
}

/**
 * A tooltip over the plot. It is real text in the page, not canvas drawing, so
 * assistive technology can reach it; whoever shows it (today only the pointer:
 * nothing on the plot is focusable)
 * passes the text and the data point's pixel position. It never takes the
 * pointer, so it cannot end its own hover. It is measured after render and
 * placed before paint.
 */
export function PlotTooltip({
  anchor,
  boundsWidth,
  boundsHeight,
  children,
}: {
  anchor: { px: number; py: number }
  boundsWidth: number
  boundsHeight: number
  children: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const { left, top } = placeTooltip(
      anchor,
      { width: el.offsetWidth, height: el.offsetHeight },
      { width: boundsWidth, height: boundsHeight },
    )
    el.style.left = `${left}px`
    el.style.top = `${top}px`
    el.style.pointerEvents = 'none'
  }, [anchor, boundsWidth, boundsHeight, children])
  return (
    <div
      ref={ref}
      role="tooltip"
      className="position-absolute bg-base-darkest text-white font-sans-2xs padding-05 radius-md text-no-wrap"
    >
      {children}
    </div>
  )
}

/** A canvas whose CSS size is set through the DOM, not an inline style attribute. */
function CssSizedCanvas({
  canvasRef,
  width,
  height,
  pixelWidth,
  pixelHeight,
  className,
  onMouseMove,
  onMouseLeave,
  onClick,
}: {
  canvasRef: Ref<HTMLCanvasElement>
  width: number
  height: number
  pixelWidth: number
  pixelHeight: number
  className: string
  onMouseMove?: MouseEventHandler<HTMLCanvasElement>
  onMouseLeave?: MouseEventHandler<HTMLCanvasElement>
  onClick?: MouseEventHandler<HTMLCanvasElement>
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  // Forward the element to the page's ref once, instead of on every render.
  useImperativeHandle(canvasRef, () => ref.current as HTMLCanvasElement, [])
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.width = `${width}px`
    el.style.height = `${height}px`
  }, [width, height])
  return (
    <canvas
      ref={ref}
      className={className}
      width={pixelWidth}
      height={pixelHeight}
      aria-hidden="true"
      onMouseMove={onMouseMove}
      onMouseLeave={onMouseLeave}
      onClick={onClick}
    />
  )
}
