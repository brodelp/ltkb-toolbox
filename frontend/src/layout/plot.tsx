import type { MouseEventHandler, ReactNode, Ref } from 'react'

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
      className={pressed ? 'usa-button' : 'usa-button usa-button--outline'}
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
  return (
    <canvas
      ref={(el) => {
        if (el) {
          el.style.width = `${width}px`
          el.style.height = `${height}px`
        }
        if (typeof canvasRef === 'function') return canvasRef(el)
        if (canvasRef) canvasRef.current = el
      }}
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
