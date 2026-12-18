import { describe, expect, it } from 'vitest'
import { calculateScore, formatResult, riskTier, rmfValue } from './calc'

const raw = (dose: number, logP: number, rmf: 0 | 1) =>
  0.608 * Math.log(dose) + 0.227 * logP + 2.833 * rmf

describe('calculateScore', () => {
  it('keeps full precision for 100 / 3 / Yes and rounds only on display', () => {
    const score = calculateScore(100, 3, 'Yes')
    expect(score).toBeCloseTo(raw(100, 3, 1), 12)
    expect(score).not.toBe(6.31)
    expect(formatResult(score)).toBe('6.31 (high risk)')
  })

  it('scores 100 / 3 / No as moderate', () => {
    expect(formatResult(calculateScore(100, 3, 'No'))).toBe(
      '3.48 (moderate risk)',
    )
  })

  it('scores 1 / 0 / No as exactly zero', () => {
    const score = calculateScore(1, 0, 'No')
    expect(score).toBe(0)
    expect(formatResult(score)).toBe('0.00 (low risk)')
  })

  it('scores a sub-milligram dose negative', () => {
    const score = calculateScore(0.5, 0, 'No')
    expect(score).toBeCloseTo(-0.4214, 4)
    expect(formatResult(score)).toBe('-0.42 (low risk)')
  })

  it('treats Yes, true and 1 as the same input', () => {
    const scores = (['Yes', true, 1] as const).map((rmf) =>
      calculateScore(100, 3, rmf),
    )
    expect(scores[1]).toBe(scores[0])
    expect(scores[2]).toBe(scores[0])
  })

  it('treats No, false and 0 as the same input', () => {
    const scores = (['No', false, 0] as const).map((rmf) =>
      calculateScore(100, 3, rmf),
    )
    expect(scores[1]).toBe(scores[0])
    expect(scores[2]).toBe(scores[0])
  })

  it.each([0, -1, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, NaN])(
    'rejects daily dose %p',
    (dose) => {
      expect(() => calculateScore(dose, 3, 'Yes')).toThrow(RangeError)
    },
  )

  it.each([Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, NaN])(
    'rejects logP %p',
    (logP) => {
      expect(() => calculateScore(100, logP, 'Yes')).toThrow(RangeError)
    },
  )

  it('never returns a non-finite score across extreme inputs', () => {
    const doses = [1e-300, 1e-100, 1e-5, 0.5, 1, 2, 1e5, 1e100, 1e300]
    const logPs = [-1e300, -1e100, -1e5, -2.5, 0, 2.5, 1e5, 1e100, 1e300]
    const rmfs = ['Yes', 'No', true, false, 1, 0] as const
    let combinations = 0
    for (const dose of doses) {
      for (const logP of logPs) {
        for (const rmf of rmfs) {
          const score = calculateScore(dose, logP, rmf)
          expect(Number.isFinite(score)).toBe(true)
          expect(() => formatResult(score)).not.toThrow()
          combinations += 1
        }
      }
    }
    expect(combinations).toBeGreaterThan(400)
  })
})

describe('rmfValue', () => {
  it.each([
    ['Yes', 1],
    [true, 1],
    [1, 1],
    ['No', 0],
    [false, 0],
    [0, 0],
  ] as const)('maps %p to %p', (rmf, expected) => {
    expect(rmfValue(rmf)).toBe(expected)
  })

  it.each(['Maybe', 'yes', 'no', 'YES', '1', '0', '', 2, -1, null, undefined])(
    'rejects %p',
    (rmf) => {
      expect(() => rmfValue(rmf)).toThrow(RangeError)
      expect(() => calculateScore(100, 3, rmf)).toThrow(RangeError)
    },
  )
})

describe('riskTier', () => {
  it.each([
    [-10, 'low'],
    [0, 'low'],
    [2.999, 'low'],
    [3, 'moderate'],
    [4.5, 'moderate'],
    [6, 'moderate'],
    [6.001, 'high'],
    [1000, 'high'],
  ] as const)('labels %p as %s', (score, tier) => {
    expect(riskTier(score)).toBe(tier)
  })

  it.each([NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    'rejects %p',
    (score) => {
      expect(() => riskTier(score)).toThrow(RangeError)
    },
  )
})

describe('formatResult', () => {
  it.each([
    [4.5213, '4.52 (moderate risk)'],
    [2.996, '3.00 (low risk)'],
    [6.001, '6.00 (high risk)'],
    [-0.001, '0.00 (low risk)'],
    [-0.004, '0.00 (low risk)'],
    [-0.42143, '-0.42 (low risk)'],
    [0, '0.00 (low risk)'],
    [-0, '0.00 (low risk)'],
  ] as const)('formats %p as %s', (score, expected) => {
    expect(formatResult(score)).toBe(expected)
  })

  it('takes the tier from the raw score, not the rounded one', () => {
    expect(formatResult(2.996)).toBe('3.00 (low risk)')
    expect(formatResult(6.001)).toBe('6.00 (high risk)')
  })
})
