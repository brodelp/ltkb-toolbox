import {
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type MouseEvent,
} from 'react'
import {
  Form,
  NumericField,
  Page,
  PlotCanvases,
  PlotTooltip,
  SubmitButton,
  ToggleButton,
} from '../../layout/components'
import { clickActions, userDrugIndexes } from './click'
import { buildRo2Data, fetchRo2Drugs, type Ro2Data } from './data'
import { hoverAt, type Hover } from './hover'
import type { CrosshairPosition, PlotSize, Ring, Transform } from './plot'
import { createRenderer, type Renderer } from './renderer'
import { initialState, reducer } from './reducer'

/** The plot's height as a share of its width. */
const ASPECT = 0.625
const NO_POINTS: Ro2Data['plotted'] = []

/** Where the crosshair is drawn, derived and never stored (RO-28, RO-29):
 * locked, it sits at the thresholds, once data has arrived (RO-31); unlocked,
 * at the last pointer position clamped to the grid, or nowhere once the
 * pointer has left. */
function crosshairAt(
  t: Transform,
  loaded: boolean,
  locked: boolean,
  thresholdX: number,
  thresholdY: number,
  pointer: CrosshairPosition | null,
): CrosshairPosition | null {
  if (locked) return loaded ? t.toPixel(thresholdX, thresholdY) : null
  if (!pointer) return null
  const { left, right, top, bottom } = t.grid
  return {
    px: Math.min(Math.max(pointer.px, left), right),
    py: Math.min(Math.max(pointer.py, top), bottom),
  }
}

/**
 * Rule-of-Two (RO2): the plot, its lock states and (in later tasks) the rest.
 * All state is in this component; nothing is stored, sent or put in the
 * address (RO-66). The renderer is not React: it is held in a ref and driven
 * from effects.
 */
export default function Ro2Page() {
  const [state, dispatch] = useReducer(reducer, initialState)
  const [data, setData] = useState<Ro2Data | null>(null)
  const [size, setSize] = useState<PlotSize | null>(null)
  const [pointer, setPointer] = useState<CrosshairPosition | null>(null)
  // The drug under the pointer, if any: transient view state, not the model.
  const [hover, setHover] = useState<Hover | null>(null)

  const containerRef = useRef<HTMLDivElement>(null)
  const baseRef = useRef<HTMLCanvasElement>(null)
  const overlayRef = useRef<HTMLCanvasElement>(null)
  const rendererRef = useRef<Renderer | null>(null)

  // The dataset, once, on mount. A failed request is task 5.8's concern; until
  // then the page keeps showing its loading state.
  useEffect(() => {
    let cancelled = false
    fetchRo2Drugs().then(
      (drugs) => {
        if (!cancelled) setData(buildRo2Data(drugs))
      },
      () => undefined,
    )
    return () => {
      cancelled = true
    }
  }, [])

  // The container's width and the device pixel ratio.
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const measure = () => {
      const width = el.clientWidth
      setSize({
        width,
        height: Math.round(width * ASPECT),
        dpr: window.devicePixelRatio || 1,
      })
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // The renderer: created once the canvases exist, destroyed on unmount.
  useEffect(() => {
    const base = baseRef.current?.getContext('2d')
    const overlay = overlayRef.current?.getContext('2d')
    if (!base || !overlay) return
    const renderer = createRenderer({ base, overlay })
    rendererRef.current = renderer
    return () => {
      renderer.destroy()
      rendererRef.current = null
    }
  }, [])

  // Stable references: the renderer compares these by identity, so a new array
  // on every render would repaint the base on every pointer move (RO-10).
  const points = useMemo(() => data?.plotted ?? NO_POINTS, [data])
  const userDrugs = useMemo(
    () => state.userDrugs.filter((d) => d.plotted),
    [state.userDrugs],
  )

  // The permanent rings, as the overlay draws them: a dataset ring by id, a
  // user ring by its place in the state (RO-47).
  const rings = useMemo<Ring[]>(
    () =>
      state.permanentRings.flatMap((ref): Ring[] => {
        if (ref.kind === 'user') {
          const d = state.userDrugs[ref.index]
          return d ? [{ x: d.x, y: d.y, kind: 'user' }] : []
        }
        const p = data?.plotted.find((q) => q.id === ref.id)
        return p ? [{ x: p.x, y: p.y, kind: p.cls }] : []
      }),
    [state.permanentRings, state.userDrugs, data],
  )

  const { thresholdX, thresholdY, locked } = state
  const loaded = data !== null

  // The base layer: thresholds, points and user drugs. Pointer moves never
  // change these inputs, so they never repaint it.
  useEffect(() => {
    const renderer = rendererRef.current
    if (!renderer || !size) return
    renderer.resize(size)
    renderer.setScene({ thresholdX, thresholdY, points, userDrugs })
  }, [size, thresholdX, thresholdY, points, userDrugs])

  // The overlay layer: the crosshair, derived from the lock state.
  useEffect(() => {
    const renderer = rendererRef.current
    const t = renderer?.getTransform()
    if (!renderer || !size) return
    renderer.setOverlay({
      crosshair: t
        ? crosshairAt(t, loaded, locked, thresholdX, thresholdY, pointer)
        : null,
      // The hover ring is added to the permanent ones, never in place of them.
      rings: hover ? [...rings, hover.ring] : rings,
    })
  }, [size, loaded, locked, thresholdX, thresholdY, pointer, rings, hover])

  function onMouseMove(event: MouseEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    const px = event.clientX - rect.left
    const py = event.clientY - rect.top
    // Hover works in both lock states, and a miss withdraws it (RO-40).
    const t = rendererRef.current?.getTransform()
    setHover(
      t
        ? hoverAt(
            t,
            { points, userDrugs },
            state.userDrugs,
            userDrugIndexes(state.userDrugs),
            px,
            py,
          )
        : null,
    )
    if (locked) return // the crosshair ignores the pointer while locked (RO-28)
    setPointer({ px, py })
  }

  function onMouseLeave() {
    setPointer(null)
    setHover(null) // RO-40, RO-46
  }

  // One click, one resolution (see click.ts): the same transform the renderer
  // draws with turns the pointer into data space and tests the grid.
  function onClick(event: MouseEvent<HTMLCanvasElement>) {
    const t = rendererRef.current?.getTransform()
    if (!t) return
    const rect = event.currentTarget.getBoundingClientRect()
    const actions = clickActions(
      t,
      { points, userDrugs },
      userDrugIndexes(state.userDrugs),
      event.clientX - rect.left,
      event.clientY - rect.top,
    )
    for (const action of actions) dispatch(action)
  }

  return (
    <Page title="Rule-of-Two (RO2)">
      <ToggleButton
        pressed={!locked}
        onClick={() => dispatch({ type: 'unlock' })}
      >
        {locked ? 'Move thresholds (locked)' : 'Move thresholds (unlocked)'}
      </ToggleButton>
      {!loaded && <p role="status">Loading the drug data</p>}
      <PlotCanvases
        containerRef={containerRef}
        baseRef={baseRef}
        overlayRef={overlayRef}
        width={size?.width ?? 0}
        height={size?.height ?? 0}
        dpr={size?.dpr ?? 1}
        onMouseMove={onMouseMove}
        onMouseLeave={onMouseLeave}
        onClick={onClick}
      >
        {hover && size && (
          <PlotTooltip
            anchor={hover.anchor}
            boundsWidth={size.width}
            boundsHeight={size.height}
          >
            {hover.text}
          </PlotTooltip>
        )}
      </PlotCanvases>
      {/* The keyboard route to the thresholds (RO-36). The reducer parses and
          validates; a rejection leaves everything but the message alone. */}
      <Form
        aria-label="Thresholds"
        onSubmit={() =>
          dispatch({
            type: 'typeThresholds',
            dose: state.inputs.thresholdDose,
            logP: state.inputs.thresholdLogP,
          })
        }
      >
        <NumericField
          id="ro2-threshold-dose"
          label="Threshold daily dose (mg)"
          value={state.inputs.thresholdDose}
          onChange={(value) =>
            dispatch({ type: 'input', field: 'thresholdDose', value })
          }
          status={state.messages.thresholdDose ? 'invalid' : 'valid'}
          message={state.messages.thresholdDose ?? 'In mg, above zero.'}
        />
        <NumericField
          id="ro2-threshold-logp"
          label="Threshold logP"
          value={state.inputs.thresholdLogP}
          onChange={(value) =>
            dispatch({ type: 'input', field: 'thresholdLogP', value })
          }
          status={state.messages.thresholdLogP ? 'invalid' : 'valid'}
          message={state.messages.thresholdLogP ?? 'Any number.'}
        />
        <SubmitButton disabled={false}>Set thresholds</SubmitButton>
      </Form>
    </Page>
  )
}
