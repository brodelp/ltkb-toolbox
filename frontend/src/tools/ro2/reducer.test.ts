import { describe, expect, it } from 'vitest'
import {
  DEFAULT_THRESHOLD_DOSE,
  DEFAULT_THRESHOLD_LOGP,
  inRegion,
} from './data'
import {
  DEFAULT_DRUG_NAME,
  MSG_DOSE_INVALID,
  MSG_LOGP_INVALID,
  MSG_OUT_OF_RANGE,
  MSG_THRESHOLD_DOSE_INVALID,
  MSG_THRESHOLD_LOGP_INVALID,
  initialState,
  reducer,
  type Action,
  type State,
} from './reducer'

const run = (s: State, ...actions: Action[]) => actions.reduce(reducer, s)
const typeIn = (s: State, dose: string, logP: string, name = ''): State =>
  run(
    s,
    { type: 'input', field: 'dose', value: dose },
    { type: 'input', field: 'logP', value: logP },
    { type: 'input', field: 'name', value: name },
  )
const add = (s: State, dose: string, logP: string, name = '') =>
  run(typeIn(s, dose, logP, name), { type: 'go' })

describe('initial state', () => {
  it('is locked at dose 100 mg / logP 3 with empty form and nothing added', () => {
    expect(initialState.thresholdX).toBe(Math.log10(DEFAULT_THRESHOLD_DOSE))
    expect(initialState.thresholdY).toBe(DEFAULT_THRESHOLD_LOGP)
    expect(initialState.locked).toBe(true)
    expect(initialState.userDrugs).toEqual([])
    expect(initialState.permanentRings).toEqual([])
    expect(initialState.inputs.dose).toBe('')
    expect(initialState.inputs.logP).toBe('')
    expect(initialState.inputs.name).toBe('')
    expect(initialState.messages).toEqual({})
  })
})

describe('GO', () => {
  it('places a drug at log10(dose), logP and keeps the typed values (RO-53)', () => {
    const s = add(initialState, '500', '4.5')
    expect(s.userDrugs).toHaveLength(1)
    const d = s.userDrugs[0]
    expect(d.x).toBeCloseTo(Math.log10(500), 12)
    expect(d.y).toBe(4.5)
    expect(d.dose).toBe(500)
    expect(d.logP).toBe(4.5)
    expect(d.plotted).toBe(true)
  })

  it('names an empty or blank name NewDrug and trims a given one (RO-54)', () => {
    expect(DEFAULT_DRUG_NAME).toBe('NewDrug')
    expect(add(initialState, '500', '4.5').userDrugs[0].name).toBe('NewDrug')
    expect(add(initialState, '500', '4.5', '   ').userDrugs[0].name).toBe(
      'NewDrug',
    )
    expect(add(initialState, '500', '4.5', ' X ').userDrugs[0].name).toBe('X')
  })

  it('trims whitespace around numbers (RO-52)', () => {
    const d = add(initialState, ' 500 ', ' 4.5 ').userDrugs[0]
    expect([d.dose, d.logP]).toEqual([500, 4.5])
  })

  it('marks the region inclusively, against the thresholds now (RO-55)', () => {
    expect(add(initialState, '500', '4.5').userDrugs[0].inRegion).toBe(true)
    expect(add(initialState, '10', '1').userDrugs[0].inRegion).toBe(false)
    expect(add(initialState, '100', '3').userDrugs[0].inRegion).toBe(true)
    expect(add(initialState, '500', '2.9').userDrugs[0].inRegion).toBe(false)
    expect(add(initialState, '99', '4').userDrugs[0].inRegion).toBe(false)
  })

  it('agrees with data.ts inRegion for the same point', () => {
    const d = add(initialState, '250', '1.4').userDrugs[0]
    expect(d.inRegion).toBe(
      inRegion(d, DEFAULT_THRESHOLD_DOSE, DEFAULT_THRESHOLD_LOGP),
    )
  })

  it('fixes the mark at creation: moving thresholds never changes it (RO-56)', () => {
    const inside = add(initialState, '500', '4.5')
    const moved = run(
      inside,
      { type: 'unlock' },
      { type: 'click', x: Math.log10(1000), y: 8 },
    )
    expect(moved.thresholdY).toBe(8)
    expect(moved.userDrugs[0].inRegion).toBe(true)
    const typed = run(moved, {
      type: 'typeThresholds',
      dose: '100000',
      logP: '9',
    })
    expect(typed.userDrugs[0].inRegion).toBe(true)
    const outside = add(initialState, '10', '1')
    const moved2 = run(outside, {
      type: 'typeThresholds',
      dose: '1',
      logP: '-5',
    })
    expect(moved2.userDrugs[0].inRegion).toBe(false)
  })

  it('accumulates drugs in order (RO-58)', () => {
    const s = add(add(initialState, '500', '4.5', 'A'), '10', '1', 'B')
    expect(s.userDrugs.map((d) => d.name)).toEqual(['A', 'B'])
  })

  it('does not clear the inputs or change the lock state (RO-59)', () => {
    const s = add(initialState, '500', '4.5', 'A')
    expect(s.inputs).toMatchObject({ dose: '500', logP: '4.5', name: 'A' })
    expect(s.locked).toBe(true)
    const unlocked = add(run(initialState, { type: 'unlock' }), '500', '4.5')
    expect(unlocked.locked).toBe(false)
    expect(unlocked.thresholdX).toBe(initialState.thresholdX)
  })

  it('accepts an out-of-range drug, unplotted, with a note (RO-60)', () => {
    const low = add(initialState, '0.0001', '2')
    expect(low.userDrugs).toHaveLength(1)
    expect(low.userDrugs[0].plotted).toBe(false)
    expect(low.messages.note).toBe(MSG_OUT_OF_RANGE)
    expect(low.messages.dose).toBeUndefined()
    const high = add(initialState, '500', '50')
    expect(high.userDrugs[0].plotted).toBe(false)
    expect(high.messages.note).toBe(MSG_OUT_OF_RANGE)
  })

  it('treats the axis bounds as in range (inclusive)', () => {
    expect(add(initialState, '0.001', '-10').userDrugs[0].plotted).toBe(true)
    expect(add(initialState, '630957.3444', '10').userDrugs[0].plotted).toBe(
      true,
    )
    expect(add(initialState, '1000000', '10').userDrugs[0].plotted).toBe(false)
  })

  it('clears an earlier note on the next successful add', () => {
    const s = add(add(initialState, '0.0001', '2'), '500', '4.5')
    expect(s.messages.note).toBeUndefined()
  })

  it.each([
    ['abc', '2', MSG_DOSE_INVALID, undefined],
    ['0', '2', MSG_DOSE_INVALID, undefined],
    ['-5', '2', MSG_DOSE_INVALID, undefined],
    ['', '2', MSG_DOSE_INVALID, undefined],
    ['0x10', '2', MSG_DOSE_INVALID, undefined],
    ['Infinity', '2', MSG_DOSE_INVALID, undefined],
    ['10', 'abc', undefined, MSG_LOGP_INVALID],
    ['10', '', undefined, MSG_LOGP_INVALID],
    ['10', 'NaN', undefined, MSG_LOGP_INVALID],
    ['abc', 'abc', MSG_DOSE_INVALID, MSG_LOGP_INVALID],
  ])(
    'rejects dose %j logP %j and keeps all earlier work (RO-52, RO-72)',
    (dose, logP, doseMsg, logPMsg) => {
      let before = add(initialState, '500', '4.5', 'first')
      before = run(before, { type: 'ring', ref: { kind: 'user', index: 0 } })
      const typed = typeIn(before, dose, logP, 'second')
      const after = run(typed, { type: 'go' })
      expect(after.userDrugs).toEqual(before.userDrugs)
      expect(after.permanentRings).toEqual(before.permanentRings)
      expect(after.inputs).toEqual(typed.inputs)
      expect(after.inputs).toMatchObject({ dose, logP, name: 'second' })
      expect(after.thresholdX).toBe(before.thresholdX)
      expect(after.thresholdY).toBe(before.thresholdY)
      expect(after.locked).toBe(before.locked)
      expect(after.messages.dose).toBe(doseMsg)
      expect(after.messages.logP).toBe(logPMsg)
    },
  )

  it('clears field messages once the values are valid', () => {
    const bad = run(typeIn(initialState, 'abc', '2'), { type: 'go' })
    expect(bad.messages.dose).toBe(MSG_DOSE_INVALID)
    const good = run(
      bad,
      { type: 'input', field: 'dose', value: '5' },
      {
        type: 'go',
      },
    )
    expect(good.messages.dose).toBeUndefined()
    expect(good.userDrugs).toHaveLength(1)
  })
})

describe('threshold set by click (RO-32, RO-34)', () => {
  it('while unlocked sets both thresholds exactly and re-locks, in one step', () => {
    const x = Math.log10(250) + 1e-7 // not on any tick
    const s = run(
      initialState,
      { type: 'unlock' },
      { type: 'click', x, y: 1.4 },
    )
    expect(s.thresholdX).toBe(x)
    expect(s.thresholdY).toBe(1.4)
    expect(s.locked).toBe(true)
  })

  it('while locked never moves the thresholds', () => {
    const s = run(initialState, { type: 'click', x: 4, y: -2 })
    expect(s).toBe(initialState)
  })

  it('does not touch user drugs, rings or the add-form inputs', () => {
    let s = add(initialState, '500', '4.5')
    s = run(
      s,
      { type: 'ring', ref: { kind: 'user', index: 0 } },
      { type: 'unlock' },
    )
    const after = run(s, { type: 'click', x: 1, y: 1 })
    expect(after.userDrugs).toBe(s.userDrugs)
    expect(after.permanentRings).toBe(s.permanentRings)
    expect(after.inputs.dose).toBe('500')
  })

  it('shows the new threshold values in the threshold inputs and clears their messages', () => {
    let s = run(initialState, {
      type: 'typeThresholds',
      dose: 'abc',
      logP: '1',
    })
    expect(s.messages.thresholdDose).toBe(MSG_THRESHOLD_DOSE_INVALID)
    s = run(
      s,
      { type: 'unlock' },
      { type: 'click', x: Math.log10(250), y: 1.4 },
    )
    expect(s.inputs.thresholdDose).toBe('250')
    expect(s.inputs.thresholdLogP).toBe('1.4')
    expect(s.messages.thresholdDose).toBeUndefined()
  })
})

describe('threshold set by typing (RO-36)', () => {
  it('sets both, in plotted space, and locks even from unlocked', () => {
    const s = run(run(initialState, { type: 'unlock' }), {
      type: 'typeThresholds',
      dose: ' 250 ',
      logP: '1.4',
    })
    expect(s.thresholdX).toBeCloseTo(Math.log10(250), 12)
    expect(s.thresholdY).toBe(1.4)
    expect(s.locked).toBe(true)
    expect(s.inputs.thresholdDose).toBe('250')
    expect(s.inputs.thresholdLogP).toBe('1.4')
  })

  it('works while locked too', () => {
    const s = run(initialState, {
      type: 'typeThresholds',
      dose: '10',
      logP: '0',
    })
    expect(s.thresholdX).toBe(1)
    expect(s.thresholdY).toBe(0)
    expect(s.locked).toBe(true)
  })

  // A regression guard, not a proof of RED: the drug and the threshold both
  // reach their x through the same Math.log10, so this cannot tell a correct
  // comparison from one that merely agrees with itself. The exact-boundary
  // cases are pinned in data.test.ts.
  it('counts a drug added at exactly a typed awkward dose as inside (R21)', () => {
    const typed = run(initialState, {
      type: 'typeThresholds',
      dose: '250',
      logP: '1.4',
    })
    expect(add(typed, '250', '1.4').userDrugs[0].inRegion).toBe(true)
    expect(add(typed, '249.99', '1.4').userDrugs[0].inRegion).toBe(false)
    expect(add(typed, '250', '1.39').userDrugs[0].inRegion).toBe(false)
  })

  it.each([
    ['abc', '1.4', MSG_THRESHOLD_DOSE_INVALID, undefined],
    ['0', '1.4', MSG_THRESHOLD_DOSE_INVALID, undefined],
    ['-1', '1.4', MSG_THRESHOLD_DOSE_INVALID, undefined],
    ['250', 'x', undefined, MSG_THRESHOLD_LOGP_INVALID],
    ['', '', MSG_THRESHOLD_DOSE_INVALID, MSG_THRESHOLD_LOGP_INVALID],
  ])(
    'rejects dose %j logP %j: thresholds, lock and typed text untouched',
    (dose, logP, doseMsg, logPMsg) => {
      const base = run(
        add(initialState, '500', '4.5', 'first'),
        { type: 'ring', ref: { kind: 'user', index: 0 } },
        { type: 'unlock' },
      )
      const s = run(base, { type: 'typeThresholds', dose, logP })
      expect(s.thresholdX).toBe(base.thresholdX)
      expect(s.thresholdY).toBe(base.thresholdY)
      expect(s.locked).toBe(false)
      expect(s.inputs.thresholdDose).toBe(dose)
      expect(s.inputs.thresholdLogP).toBe(logP)
      expect(s.messages.thresholdDose).toBe(doseMsg)
      expect(s.messages.thresholdLogP).toBe(logPMsg)
      expect(s.userDrugs).toBe(base.userDrugs)
      expect(s.thresholdY).toBe(base.thresholdY)
      expect(s.permanentRings).toBe(base.permanentRings)
      expect(s.inputs).toMatchObject({
        dose: base.inputs.dose,
        logP: base.inputs.logP,
        name: base.inputs.name,
      })
    },
  )

  it('lets a threshold input be edited without applying it', () => {
    const s = run(initialState, {
      type: 'input',
      field: 'thresholdDose',
      value: '25',
    })
    expect(s.inputs.thresholdDose).toBe('25')
    expect(s.thresholdX).toBe(initialState.thresholdX)
  })
})

describe('lock changes (RO-30)', () => {
  it('unlock unlocks and leaves the thresholds alone', () => {
    const s = run(initialState, { type: 'unlock' })
    expect(s.locked).toBe(false)
    expect(s.thresholdX).toBe(initialState.thresholdX)
    expect(s.thresholdY).toBe(initialState.thresholdY)
  })

  it('unlock while already unlocked changes nothing', () => {
    const u = run(initialState, { type: 'unlock' })
    expect(run(u, { type: 'unlock' })).toBe(u)
  })

  it('a click re-locks and unlock then works again', () => {
    const s = run(
      initialState,
      { type: 'unlock' },
      { type: 'click', x: 1, y: 1 },
    )
    expect(s.locked).toBe(true)
    expect(run(s, { type: 'unlock' }).locked).toBe(false)
  })
})

describe('permanent rings (RO-47, RO-71)', () => {
  it('accumulate, in either lock state, without duplicates', () => {
    const a = { kind: 'dataset', id: 7 } as const
    const b = { kind: 'user', index: 0 } as const
    let s = add(initialState, '500', '4.5')
    s = run(s, { type: 'ring', ref: a }, { type: 'ring', ref: a })
    s = run(s, { type: 'unlock' }, { type: 'ring', ref: b })
    expect(s.permanentRings).toEqual([a, b])
  })

  it('never moves thresholds or the lock', () => {
    const s = run(initialState, {
      type: 'ring',
      ref: { kind: 'dataset', id: 1 },
    })
    expect(s.thresholdX).toBe(initialState.thresholdX)
    expect(s.locked).toBe(true)
  })

  it('ignores a ring on a user drug that does not exist or is not plotted', () => {
    const none = run(initialState, {
      type: 'ring',
      ref: { kind: 'user', index: 3 },
    })
    expect(none).toBe(initialState)
    const off = add(initialState, '0.0001', '2')
    expect(
      run(off, { type: 'ring', ref: { kind: 'user', index: 0 } })
        .permanentRings,
    ).toEqual([])
  })
})

describe('RESET (RO-61)', () => {
  it('clears inputs, drugs, rings, messages; thresholds default and locked', () => {
    let s = add(initialState, '500', '4.5', 'A')
    s = add(s, '10', '1', 'B')
    s = run(
      s,
      { type: 'ring', ref: { kind: 'user', index: 1 } },
      { type: 'ring', ref: { kind: 'dataset', id: 5 } },
      { type: 'unlock' },
      { type: 'click', x: 3, y: 7 },
      { type: 'unlock' },
      { type: 'typeThresholds', dose: 'abc', logP: '1' },
    )
    s = typeIn(s, 'abc', '1', 'zzz')
    s = run(s, { type: 'go' }, { type: 'unlock' })
    expect(s.locked).toBe(false)
    const r = run(s, { type: 'reset' })
    expect(r.userDrugs).toEqual([])
    expect(r.permanentRings).toEqual([])
    expect(r.inputs.dose).toBe('')
    expect(r.inputs.logP).toBe('')
    expect(r.inputs.name).toBe('')
    expect(r.thresholdX).toBe(2)
    expect(r.thresholdY).toBe(3)
    expect(r.locked).toBe(true)
    expect(r.messages).toEqual({})
    expect(r).toEqual(initialState)
  })
})

describe('editing a field clears its own message (ruling R22)', () => {
  const rejected = run(
    initialState,
    { type: 'input', field: 'dose', value: 'abc' },
    { type: 'input', field: 'logP', value: 'xyz' },
    { type: 'go' },
    { type: 'typeThresholds', dose: 'abc', logP: 'xyz' },
  )

  it('starts with all four messages showing', () => {
    expect(rejected.messages).toMatchObject({
      dose: MSG_DOSE_INVALID,
      logP: MSG_LOGP_INVALID,
      thresholdDose: MSG_THRESHOLD_DOSE_INVALID,
      thresholdLogP: MSG_THRESHOLD_LOGP_INVALID,
    })
  })

  it.each([
    ['dose', 'dose'],
    ['logP', 'logP'],
    ['thresholdDose', 'thresholdDose'],
    ['thresholdLogP', 'thresholdLogP'],
  ] as const)('editing %s clears that message and no other', (field, key) => {
    const s = run(rejected, { type: 'input', field, value: '5' })
    expect(s.messages[key]).toBeUndefined()
    for (const other of [
      'dose',
      'logP',
      'thresholdDose',
      'thresholdLogP',
    ] as const) {
      if (other !== key)
        expect(s.messages[other]).toBe(rejected.messages[other])
    }
    expect(s.inputs[field]).toBe('5')
  })

  it('leaves the note about the last drug alone', () => {
    const s = run(add(initialState, '0.0001', '2'), {
      type: 'input',
      field: 'dose',
      value: '5',
    })
    expect(s.messages.note).toBe(MSG_OUT_OF_RANGE)
  })

  it('does not touch messages when the name is edited', () => {
    const s = run(rejected, { type: 'input', field: 'name', value: 'x' })
    expect(s.messages).toEqual(rejected.messages)
  })
})
