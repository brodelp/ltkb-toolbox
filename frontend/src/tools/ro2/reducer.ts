/**
 * The RO2 page's state reducer (design D8): one reducer over thresholds, lock
 * state, user drugs, permanent rings, form inputs and messages. It is pure and
 * renders nothing; the canvases and the table are side effects of the state,
 * so the plot cannot disagree with the table.
 *
 * Thresholds live in plotted space (`thresholdX = log10(dose)`,
 * `thresholdY = logP`), so one comparison, `inRegion` in `data.ts`, decides
 * region membership everywhere. Nothing here touches the URL or storage
 * (RO-66).
 */
import {
  DEFAULT_THRESHOLD_DOSE,
  DEFAULT_THRESHOLD_LOGP,
  inPlottedRange,
  inRegionPlotted,
} from './data'

/** The name given to a user drug when the name is left empty (RO-54). */
export const DEFAULT_DRUG_NAME = 'NewDrug'

/** User-facing messages; the page renders them beside the control that caused
 * them (RO-72). */
export const MSG_DOSE_INVALID = 'Daily dose must be a number above zero.'
export const MSG_LOGP_INVALID = 'logP must be a number.'
export const MSG_THRESHOLD_DOSE_INVALID =
  'Threshold dose must be a number above zero.'
export const MSG_THRESHOLD_LOGP_INVALID = 'Threshold logP must be a number.'
export const MSG_OUT_OF_RANGE =
  'This drug is outside the plotted range, so it is not drawn.'

/** A drug the user added. `x`/`y` are plotted-space coordinates, `dose`/`logP`
 * the typed values (for the tooltip, RO-53). `inRegion` is computed once, when
 * the drug is created, and never recomputed (RO-55, RO-56). `plotted` is false
 * when the values are valid but outside the axis ranges (RO-60). */
export interface UserDrug {
  name: string
  dose: number
  logP: number
  x: number
  y: number
  inRegion: boolean
  plotted: boolean
}

/** Which drug a permanent ring belongs to. A user drug is identified by its
 * index in `userDrugs` (it has no other identity). That is only safe while
 * nothing removes or reorders a single user drug: today the only list
 * mutations are an append (GO) and a full `reset`, which also clears the
 * rings. A single removal or reorder would need a stable id first. */
export type RingRef =
  { kind: 'dataset'; id: number } | { kind: 'user'; index: number }

export interface Inputs {
  dose: string
  logP: string
  name: string
  thresholdDose: string
  thresholdLogP: string
}

/** Each message sits beside the control that caused it. */
export interface Messages {
  dose?: string
  logP?: string
  /** Note about the last added drug (outside the plotted range). */
  note?: string
  thresholdDose?: string
  thresholdLogP?: string
}

export interface State {
  thresholdX: number
  thresholdY: number
  locked: boolean
  userDrugs: UserDrug[]
  permanentRings: RingRef[]
  inputs: Inputs
  messages: Messages
}

export type Action =
  /** The user typed in one of the five text inputs. Applies nothing. */
  | { type: 'input'; field: keyof Inputs; value: string }
  /** GO: validate the form and add a user drug (RO-52..RO-60). */
  | { type: 'go' }
  /** RESET (RO-61). */
  | { type: 'reset' }
  /** The "Move thresholds" control (RO-30). */
  | { type: 'unlock' }
  /** A click inside the grid, already in plotted space (RO-32, RO-34). */
  | { type: 'click'; x: number; y: number }
  /** Apply typed thresholds, the keyboard route (RO-36). */
  | { type: 'typeThresholds'; dose: string; logP: string }
  /** Make a drug's ring permanent, from the plot or the table (RO-47, RO-71). */
  | { type: 'ring'; ref: RingRef }

const NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i

/** A finite decimal number from text, or null. Surrounding whitespace is
 * trimmed; hex, `Infinity`, `NaN` and empty text are not numbers. */
function parseNumber(text: string): number | null {
  const t = text.trim()
  if (!NUMBER.test(t)) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

const parseDose = (text: string): number | null => {
  const n = parseNumber(text)
  return n !== null && n > 0 ? n : null
}

/** Compact text for a threshold shown in an input: no float noise. */
const show = (n: number): string => String(Number(n.toPrecision(6)))

function thresholdInputs(x: number, y: number) {
  return { thresholdDose: show(10 ** x), thresholdLogP: show(y) }
}

const DEFAULT_X = Math.log10(DEFAULT_THRESHOLD_DOSE)

export const initialState: State = {
  thresholdX: DEFAULT_X,
  thresholdY: DEFAULT_THRESHOLD_LOGP,
  locked: true,
  userDrugs: [],
  permanentRings: [],
  inputs: {
    dose: '',
    logP: '',
    name: '',
    thresholdDose: show(DEFAULT_THRESHOLD_DOSE),
    thresholdLogP: show(DEFAULT_THRESHOLD_LOGP),
  },
  messages: {},
}

/** Sets both thresholds and locks, as one state: never half-applied. */
function setAndLock(
  state: State,
  x: number,
  y: number,
  inputs: Partial<Inputs>,
) {
  return {
    ...state,
    thresholdX: x,
    thresholdY: y,
    locked: true,
    inputs: { ...state.inputs, ...inputs },
    messages: {
      ...state.messages,
      thresholdDose: undefined,
      thresholdLogP: undefined,
    },
  }
}

export function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'input':
      return {
        ...state,
        inputs: { ...state.inputs, [action.field]: action.value },
        // Editing a field withdraws that field's own rejection: once the user
        // is correcting it, it must not go on being announced as invalid.
        messages:
          action.field === 'name'
            ? state.messages
            : { ...state.messages, [action.field]: undefined },
      }

    case 'go': {
      const dose = parseDose(state.inputs.dose)
      const logP = parseNumber(state.inputs.logP)
      if (dose === null || logP === null) {
        // Add nothing; keep inputs, drugs, rings, thresholds and lock (RO-72).
        return {
          ...state,
          messages: {
            ...state.messages,
            dose: dose === null ? MSG_DOSE_INVALID : undefined,
            logP: logP === null ? MSG_LOGP_INVALID : undefined,
          },
        }
      }
      const x = Math.log10(dose)
      const plotted = inPlottedRange(x, logP)
      const drug: UserDrug = {
        name: state.inputs.name.trim() || DEFAULT_DRUG_NAME,
        dose,
        logP,
        x,
        y: logP,
        // Fixed here, against the thresholds in force now (RO-55, RO-56).
        inRegion: inRegionPlotted(
          { x, y: logP },
          state.thresholdX,
          state.thresholdY,
        ),
        plotted,
      }
      return {
        ...state,
        userDrugs: [...state.userDrugs, drug],
        messages: {
          ...state.messages,
          dose: undefined,
          logP: undefined,
          note: plotted ? undefined : MSG_OUT_OF_RANGE,
        },
      }
    }

    case 'reset':
      return initialState

    case 'unlock':
      return state.locked ? { ...state, locked: false } : state

    case 'click':
      if (state.locked) return state
      return setAndLock(
        state,
        action.x,
        action.y,
        thresholdInputs(action.x, action.y),
      )

    case 'typeThresholds': {
      const dose = parseDose(action.dose)
      const logP = parseNumber(action.logP)
      const inputs = {
        ...state.inputs,
        thresholdDose: action.dose,
        thresholdLogP: action.logP,
      }
      if (dose === null || logP === null) {
        return {
          ...state,
          inputs,
          messages: {
            ...state.messages,
            thresholdDose:
              dose === null ? MSG_THRESHOLD_DOSE_INVALID : undefined,
            thresholdLogP:
              logP === null ? MSG_THRESHOLD_LOGP_INVALID : undefined,
          },
        }
      }
      return setAndLock(state, Math.log10(dose), logP, {
        thresholdDose: show(dose),
        thresholdLogP: show(logP),
      })
    }

    case 'ring': {
      const { ref } = action
      if (ref.kind === 'user' && !state.userDrugs[ref.index]?.plotted) {
        return state // nothing is drawn to ring
      }
      const has = state.permanentRings.some((r) =>
        r.kind === 'user'
          ? ref.kind === 'user' && r.index === ref.index
          : ref.kind === 'dataset' && r.id === ref.id,
      )
      return has
        ? state
        : { ...state, permanentRings: [...state.permanentRings, ref] }
    }
  }
}
