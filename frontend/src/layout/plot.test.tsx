import { fireEvent, render, screen } from '@testing-library/react'
import { createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { PlotCanvases, PlotTooltip, ToggleButton } from './plot'
import { placeTooltip } from './placement'

describe('ToggleButton', () => {
  it('is a solid button, pressed, when on', () => {
    render(
      <ToggleButton pressed onClick={() => undefined}>
        On
      </ToggleButton>,
    )
    const b = screen.getByRole('button', { name: 'On' })
    expect(b).toHaveAttribute('aria-pressed', 'true')
    expect(b).toHaveClass('usa-button')
    expect(b).not.toHaveClass('usa-button--outline')
    expect(b).toHaveAttribute('type', 'button')
  })

  it('is an outline button, not pressed, when off', () => {
    render(
      <ToggleButton pressed={false} onClick={() => undefined}>
        Off
      </ToggleButton>,
    )
    const b = screen.getByRole('button', { name: 'Off' })
    expect(b).toHaveAttribute('aria-pressed', 'false')
    expect(b).toHaveClass('usa-button', 'usa-button--outline')
  })

  it('calls onClick once per activation', () => {
    const onClick = vi.fn()
    render(
      <ToggleButton pressed={false} onClick={onClick}>
        x
      </ToggleButton>,
    )
    fireEvent.click(screen.getByRole('button'))
    expect(onClick).toHaveBeenCalledTimes(1)
  })
})

describe('PlotCanvases', () => {
  function setup() {
    const seen: EventTarget[] = []
    const record = (e: { currentTarget: EventTarget }) => {
      seen.push(e.currentTarget)
    }
    const handlers = {
      onMouseMove: vi.fn(record),
      onMouseLeave: vi.fn(record),
      onClick: vi.fn(record),
    }
    const refs = {
      containerRef: createRef<HTMLDivElement>(),
      baseRef: createRef<HTMLCanvasElement>(),
      overlayRef: createRef<HTMLCanvasElement>(),
    }
    const utils = render(
      <PlotCanvases {...refs} width={400} height={250} dpr={2} {...handlers}>
        <span>child</span>
      </PlotCanvases>,
    )
    const [base, overlay] = Array.from(
      utils.container.querySelectorAll('canvas'),
    )
    return { base, overlay, refs, handlers, seen, ...utils }
  }

  it('sizes the backing store by the pixel ratio and the CSS box by the width and height', () => {
    const { base, overlay } = setup()
    for (const c of [base, overlay]) {
      expect(c.width).toBe(800)
      expect(c.height).toBe(500)
      expect(c.style.width).toBe('400px')
      expect(c.style.height).toBe('250px')
      expect(c).toHaveAttribute('aria-hidden', 'true')
    }
  })

  it('hands the page its elements and keeps the overlay on top', () => {
    const { base, overlay, refs } = setup()
    expect(refs.baseRef.current).toBe(base)
    expect(refs.overlayRef.current).toBe(overlay)
    expect(refs.containerRef.current).toContainElement(base)
    expect(overlay).toHaveClass('position-absolute')
    expect(base).not.toHaveClass('position-absolute')
  })

  it('puts the mouse handlers on the overlay only', () => {
    const { base, overlay, handlers, seen } = setup()
    for (const c of [base, overlay]) {
      fireEvent.mouseMove(c)
      fireEvent.mouseLeave(c)
      fireEvent.click(c)
    }
    // base events do not reach the overlay's handlers, and vice versa
    expect(handlers.onMouseMove).toHaveBeenCalledTimes(1)
    expect(handlers.onMouseLeave).toHaveBeenCalledTimes(1)
    expect(handlers.onClick).toHaveBeenCalledTimes(1)
    expect(seen).toEqual([overlay, overlay, overlay])
  })

  it('does not rewrite the canvas style or re-attach refs on a pointer-driven rerender', () => {
    const ref = vi.fn()
    const props = {
      containerRef: createRef<HTMLDivElement>(),
      overlayRef: createRef<HTMLCanvasElement>(),
      width: 400,
      height: 250,
      dpr: 1,
      onMouseMove: () => undefined,
      onMouseLeave: () => undefined,
    }
    const { rerender } = render(<PlotCanvases {...props} baseRef={ref} />)
    rerender(<PlotCanvases {...props} baseRef={ref} />)
    rerender(<PlotCanvases {...props} baseRef={ref} />)
    expect(ref).toHaveBeenCalledTimes(1)
  })

  it('renders children over the plot', () => {
    setup()
    expect(screen.getByText('child')).toBeInTheDocument()
  })
})

describe('placeTooltip (RO-43)', () => {
  const size = { width: 100, height: 20 }
  const bounds = { width: 400, height: 250 }

  it('sits to the right of the point, centred on it vertically', () => {
    expect(placeTooltip({ px: 100, py: 100 }, size, bounds)).toEqual({
      left: 110,
      top: 90,
    })
  })

  it('flips to the left when the right side would overflow', () => {
    expect(placeTooltip({ px: 380, py: 100 }, size, bounds)).toEqual({
      left: 270,
      top: 90,
    })
  })

  it('shifts down and in from the top and left edges', () => {
    expect(placeTooltip({ px: 0, py: 0 }, size, bounds)).toEqual({
      left: 10,
      top: 0,
    })
  })

  it('shifts up from the bottom edge', () => {
    expect(placeTooltip({ px: 100, py: 250 }, size, bounds).top).toBe(230)
  })

  it('never leaves the plot, even when the tooltip is wider than the room on both sides', () => {
    const wide = { width: 350, height: 20 }
    const { left } = placeTooltip({ px: 200, py: 100 }, wide, bounds)
    expect(left).toBeGreaterThanOrEqual(0)
    expect(left + wide.width).toBeLessThanOrEqual(bounds.width)
  })
})

describe('PlotTooltip', () => {
  it('is a tooltip with the text, placed by its measured size, and never takes the pointer', () => {
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
      configurable: true,
      get: () => 100,
    })
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      get: () => 20,
    })
    try {
      render(
        <PlotTooltip
          anchor={{ px: 380, py: 100 }}
          boundsWidth={400}
          boundsHeight={250}
        >
          mitotane(DD=10000 mg, logP=5.745)
        </PlotTooltip>,
      )
      const t = screen.getByRole('tooltip')
      expect(t).toHaveTextContent('mitotane(DD=10000 mg, logP=5.745)')
      expect(t.style.left).toBe('270px')
      expect(t.style.top).toBe('90px')
      expect(t.style.pointerEvents).toBe('none')
    } finally {
      Reflect.deleteProperty(HTMLElement.prototype, 'offsetWidth')
      Reflect.deleteProperty(HTMLElement.prototype, 'offsetHeight')
    }
  })
})
