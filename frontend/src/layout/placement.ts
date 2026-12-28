/** Gap between the data point and the tooltip's edge, in CSS pixels. */
const TOOLTIP_GAP = 10

/**
 * Where a tooltip of `size` goes for a data point at `anchor`, inside a plot of
 * `bounds` (RO-43). It sits to the right of the point, flips to the left when
 * the right side would overflow, is centred on the point vertically, and is
 * then shifted so no edge leaves the plot (all CSS pixels, top-left corner).
 */
export function placeTooltip(
  anchor: { px: number; py: number },
  size: { width: number; height: number },
  bounds: { width: number; height: number },
): { left: number; top: number } {
  let left = anchor.px + TOOLTIP_GAP
  if (left + size.width > bounds.width) {
    left = anchor.px - TOOLTIP_GAP - size.width
  }
  const top = anchor.py - size.height / 2
  const clamp = (v: number, room: number) => Math.max(0, Math.min(v, room))
  return {
    left: clamp(left, bounds.width - size.width),
    top: clamp(top, bounds.height - size.height),
  }
}
