import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type MouseEvent,
} from 'react'
import {
  ActionButton,
  DataTable,
  ExternalLink,
  Form,
  NumericField,
  Page,
  PlotCanvases,
  PlotTooltip,
  Section,
  SubmitButton,
  TextField,
  ToggleButton,
  type TableRow,
} from '../../layout/components'
import { clickActions, drawnUserDrugs } from './click'
import {
  buildRo2Data,
  describeCounts,
  fetchRo2Drugs,
  inRegionPlotted,
  type Ro2Class,
  type Ro2Data,
} from './data'
import { hoverAt, plainNumber } from './hover'
import {
  createTransform,
  thresholdPixels,
  type CrosshairPosition,
  type PlotSize,
  type Ring,
  type Transform,
} from './plot'
import { createRenderer, type Renderer } from './renderer'
import {
  DEFAULT_DRUG_NAME,
  initialState,
  reducer,
  type RingRef,
} from './reducer'

/** The plot's height as a share of its width. */
const ASPECT = 0.625
const NO_POINTS: Ro2Data['plotted'] = []
const COLUMNS = [
  { key: 'name', label: 'Name' },
  { key: 'dose', label: 'Dose (mg)' },
  { key: 'logP', label: 'logP' },
  { key: 'cls', label: 'Class' },
  { key: 'region', label: 'Region' },
] as const
const CLASS_LABEL: Record<Ro2Class, string> = {
  most: 'Most-DILI Concern',
  no: 'No-DILI Concern',
}
/** The region in words, so it needs no colour to be read (RO-56). */
const regionText = (inRegion: boolean) =>
  inRegion ? 'In the high-risk region' : 'Outside the high-risk region'
/** A table row's id: the drug's ring reference, written out. A user drug is
 * numbered by its place among all user drugs, the way a ring refers to it,
 * never by its place among the drawn ones. */
const rowIdOf = (ref: RingRef) =>
  ref.kind === 'dataset' ? `dataset-${ref.id}` : `user-${ref.index}`
/** The logP help links and the three cited papers (RO-64, RO-65). The source
 * gave plain http; these are https. The ALOGPS calculator is on vcclab.org
 * itself: its certificate does not cover the www name. */
const SMILES_URL = 'https://pubchem.ncbi.nlm.nih.gov/edit2/index.html'
const LOGP_URL = 'https://vcclab.org/web/alogps/'
const REFERENCES = [
  {
    text: 'Chen, M., Borlak, J. and Tong, W. High lipophilicity and high daily dose of oral medications are associated with significant risk for drug-induced liver injury. Hepatology, 2013 58(1):388-396.',
    href: 'https://www.ncbi.nlm.nih.gov/pubmed/?term=23258593',
  },
  {
    text: 'Kaplowitz, N., Avoiding idiosyncratic DILI: Two is better than one. Hepatology, 2013. 58(1): 15-17.',
    href: 'https://www.ncbi.nlm.nih.gov/pubmed/23390057',
  },
  {
    text: 'Mishra, P., Chen, M., Direct-Acting Antivirals for Chronic Hepatitis C: Can Drug Properties Signal Potential for Liver Injury? Gastroenterology, 2017, 152(6), 1270-1274.',
    href: 'https://www.ncbi.nlm.nih.gov/pubmed/28327365',
  },
] as const
const MSG_DATA_FAILED =
  'The drug data could not be loaded. The plot shows the threshold lines only; reload the page to try again.'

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
  // Clamped as the dashed lines are, so a threshold typed beyond the axes
  // leaves the crosshair on the grid edge with the lines (RO-26, RO-28).
  if (locked) return loaded ? thresholdPixels(t, thresholdX, thresholdY) : null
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
  const [failed, setFailed] = useState(false)
  const [size, setSize] = useState<PlotSize | null>(null)
  const [pointer, setPointer] = useState<CrosshairPosition | null>(null)
  // Where the pointer last was on the plot, for hover. The hover itself is
  // derived from this and the current drugs, never stored: a stored hover goes
  // stale when the drugs change under a pointer at rest (GO adds a drug).
  const [hoverPoint, setHoverPoint] = useState<CrosshairPosition | null>(null)

  const containerRef = useRef<HTMLDivElement>(null)
  const baseRef = useRef<HTMLCanvasElement>(null)
  const overlayRef = useRef<HTMLCanvasElement>(null)
  const rendererRef = useRef<Renderer | null>(null)

  // The dataset, once, on mount. A failed request is shown, and the crosshair
  // is left unlocked (RO-03): with no data there is nothing to lock onto, so the
  // user can still move the thresholds. This is the opposite of a normal load,
  // which locks (RO-31).
  useEffect(() => {
    let cancelled = false
    fetchRo2Drugs().then(
      (drugs) => {
        if (!cancelled) setData(buildRo2Data(drugs))
      },
      () => {
        if (cancelled) return
        setFailed(true)
      },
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
  const { drawn: userDrugs, indexes: userIndexes } = useMemo(
    () => drawnUserDrugs(state.userDrugs),
    [state.userDrugs],
  )

  // The one transform the page reads the pointer with: hover, click and the
  // crosshair all use it, so they cannot drift apart. The renderer builds its
  // own from the same size to draw with; the page never asks it for one.
  const transform = useMemo(() => (size ? createTransform(size) : null), [size])

  // The hover for the pointer at rest, recomputed when anything it reads
  // changes: a GO under the pointer, new data or a resize.
  const hover = useMemo(() => {
    if (!hoverPoint || !transform) return null
    return hoverAt(
      transform,
      { points, userDrugs },
      state.userDrugs,
      userIndexes,
      hoverPoint.px,
      hoverPoint.py,
    )
  }, [hoverPoint, transform, points, userDrugs, state.userDrugs, userIndexes])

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

  // The table: every user drug first, so one just added sits under the form it
  // was typed into, then every dataset drug, as the plot has them.
  // A dataset drug's region is derived from the thresholds now in force, by the
  // same comparison the plot uses (RO-70). A user drug's is read from the drug:
  // it was fixed when the drug was added and is never recomputed (RO-55).
  const rows = useMemo<TableRow[]>(
    () => [
      ...state.userDrugs.map((d, i) => ({
        id: rowIdOf({ kind: 'user', index: i }),
        name: d.name,
        // A drug outside the range has nothing drawn to ring (the reducer
        // ignores it), so it gets no action rather than one that does nothing.
        ...(d.plotted
          ? {}
          : { actionUnavailable: 'Cannot be highlighted: not plotted' }),
        cells: {
          name: d.name,
          dose: plainNumber(d.dose),
          logP: plainNumber(d.logP),
          cls: 'User drug',
          region:
            regionText(d.inRegion) +
            (d.plotted ? '' : '; not plotted, outside the plotted range'),
        },
      })),
      ...points.map((p) => ({
        id: rowIdOf({ kind: 'dataset', id: p.id }),
        name: p.name,
        cells: {
          name: p.name,
          dose: plainNumber(p.dose),
          logP: plainNumber(p.logP),
          cls: CLASS_LABEL[p.cls],
          region: regionText(
            inRegionPlotted(p, state.thresholdX, state.thresholdY),
          ),
        },
      })),
    ],
    [points, state.userDrugs, state.thresholdX, state.thresholdY],
  )

  // Each row's ring reference, so a row's action goes through the same `ring`
  // action a click on its point does, and needs no pointer (RO-71).
  const rowRings = useMemo(() => {
    const refs: RingRef[] = [
      ...points.map((p): RingRef => ({ kind: 'dataset', id: p.id })),
      ...state.userDrugs.map((_, index): RingRef => ({ kind: 'user', index })),
    ]
    return new Map(refs.map((ref) => [rowIdOf(ref), ref]))
  }, [points, state.userDrugs])

  // The table element is built only when its rows change. A pointer move sets
  // hover state and re-renders the page, and without this React would
  // reconcile every row (329 and more) on each move (RO-10).
  const onRowAction = useCallback(
    (rowId: string) => {
      const ref = rowRings.get(rowId)
      if (ref) dispatch({ type: 'ring', ref })
    },
    [rowRings],
  )
  const table = useMemo(
    () => (
      <DataTable
        caption="Plotted drugs"
        columns={COLUMNS}
        rows={rows}
        action={{
          header: 'Action',
          label: 'Highlight',
          onAction: onRowAction,
        }}
      />
    ),
    [rows, onRowAction],
  )

  const { thresholdX, thresholdY } = state
  const loaded = data !== null
  // RO-03: while the dataset is unavailable the crosshair is unlocked, whatever
  // the reducer says, so a RESET or a click cannot lock it, and a lock made
  // before the failure arrived cannot outlive it. Page state, like hover.
  const locked = state.locked && !failed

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
    if (!renderer || !size) return
    renderer.setOverlay({
      crosshair: transform
        ? crosshairAt(
            transform,
            loaded,
            locked,
            thresholdX,
            thresholdY,
            pointer,
          )
        : null,
      // The hover ring is added to the permanent ones, never in place of them.
      rings: hover ? [...rings, hover.ring] : rings,
    })
  }, [
    size,
    transform,
    loaded,
    locked,
    thresholdX,
    thresholdY,
    pointer,
    rings,
    hover,
  ])

  function onMouseMove(event: MouseEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    const px = event.clientX - rect.left
    const py = event.clientY - rect.top
    // Hover works in both lock states, and a miss withdraws it (RO-40).
    setHoverPoint({ px, py })
    if (locked) return // the crosshair ignores the pointer while locked (RO-28)
    setPointer({ px, py })
  }

  function onMouseLeave() {
    setPointer(null)
    setHoverPoint(null) // RO-40, RO-46
  }

  // One click, one resolution (see click.ts): the page's one transform
  // turns the pointer into data space and tests the grid.
  function onClick(event: MouseEvent<HTMLCanvasElement>) {
    if (!transform) return
    const rect = event.currentTarget.getBoundingClientRect()
    const actions = clickActions(
      transform,
      { points, userDrugs },
      userIndexes,
      event.clientX - rect.left,
      event.clientY - rect.top,
    )
    // The reducer ignores a click while it is locked; with the data unavailable
    // the page is unlocked whatever the reducer holds, so tell it first.
    if (state.locked && !locked) dispatch({ type: 'unlock' })
    for (const action of actions) dispatch(action)
  }

  return (
    <Page title="Rule-of-Two (RO2)">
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
      <Form aria-label="Add a drug" onSubmit={() => dispatch({ type: 'go' })}>
        <TextField
          id="ro2-drug-name"
          label="Name"
          value={state.inputs.name}
          onChange={(value) =>
            dispatch({ type: 'input', field: 'name', value })
          }
          status="valid"
          message={`Optional. Left empty, the drug is called ${DEFAULT_DRUG_NAME}.`}
        />
        <NumericField
          id="ro2-drug-dose"
          label="Daily dose (mg)"
          value={state.inputs.dose}
          onChange={(value) =>
            dispatch({ type: 'input', field: 'dose', value })
          }
          status={state.messages.dose ? 'invalid' : 'valid'}
          message={state.messages.dose ?? 'In mg, above zero.'}
        />
        <NumericField
          id="ro2-drug-logp"
          label="logP"
          value={state.inputs.logP}
          onChange={(value) =>
            dispatch({ type: 'input', field: 'logP', value })
          }
          status={state.messages.logP ? 'invalid' : 'valid'}
          message={state.messages.logP ?? 'Any number.'}
        />
        <SubmitButton disabled={false}>GO</SubmitButton>
        <ActionButton onClick={() => dispatch({ type: 'reset' })}>
          RESET
        </ActionButton>
      </Form>
      {state.messages.note && <p role="status">{state.messages.note}</p>}
      <ToggleButton
        pressed={!locked}
        onClick={() => {
          // The pointer matters only while unlocked. Whatever relocked the
          // crosshair (a click, typed thresholds, RESET) left the old position
          // behind, so each unlock starts with no pointer, as the first did.
          if (locked) setPointer(null)
          dispatch({ type: 'unlock' })
        }}
      >
        {locked ? 'Move thresholds (locked)' : 'Move thresholds (unlocked)'}
      </ToggleButton>
      {/* Always rendered, its text changed: a live region inserted already
          holding text is not reliably announced. */}
      <div role="status" aria-label="Data status">
        {!loaded && <p>{failed ? MSG_DATA_FAILED : 'Loading the drug data'}</p>}
      </div>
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
      {/* RO-08: neither the plot nor the table is silently partial. Only once
          the data is here: before that there is no count to state, and after a
          failure a statement about 0 of 0 drugs would read as a fact. */}
      {data && <p>{describeCounts(data.counts)}</p>}
      {table}
      <section aria-label="logP help">
        <p>
          <strong>LogP calculation:</strong> STEP 1: Convert chemical structure
          into SMILES code (
          <ExternalLink href={SMILES_URL}>SMILES translator</ExternalLink>)
          <br />
          STEP 2: Calculate logP using the converted SMILES code (
          <ExternalLink href={LOGP_URL}>logP calculation</ExternalLink>)
        </p>
      </section>
      <Section title="Reference:">
        <ol>
          {REFERENCES.map((r) => (
            <li key={r.href}>
              {r.text} <ExternalLink href={r.href}>Abstract</ExternalLink>
            </li>
          ))}
        </ol>
      </Section>
    </Page>
  )
}
