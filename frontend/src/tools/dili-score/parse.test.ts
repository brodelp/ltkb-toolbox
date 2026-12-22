import { describe, expect, it } from 'vitest'
import { DOSE_REASON, NUMBER_REASON, parseDailyDose, parseLogP } from './parse'

const notNumbers = [
  'abc',
  '0x10',
  '1,5',
  '1e400',
  'Infinity',
  '-Infinity',
  'NaN',
  '--1',
  '1.2.3',
  '1e',
  'e5',
  '+',
  '.',
  '5 mg',
  '1 2',
]

describe('parseLogP', () => {
  it.each(['', '   ', '\t\n'])('treats %p as empty', (text) => {
    expect(parseLogP(text)).toEqual({ status: 'empty' })
  })

  it.each([
    ['0', 0],
    ['-2.5', -2.5],
    ['.5', 0.5],
    [' 3 ', 3],
    ['1e3', 1000],
    ['+2', 2],
    ['2.', 2],
    ['-0', -0],
    ['1E-2', 0.01],
  ] as const)('parses %p as %p', (text, value) => {
    expect(parseLogP(text)).toEqual({ status: 'valid', value })
  })

  it.each(notNumbers)('rejects %p', (text) => {
    expect(parseLogP(text)).toEqual({
      status: 'invalid',
      reason: NUMBER_REASON,
    })
  })
})

describe('parseDailyDose', () => {
  it.each(['', '   '])('treats %p as empty', (text) => {
    expect(parseDailyDose(text)).toEqual({ status: 'empty' })
  })

  it.each([
    ['100', 100],
    ['2.5', 2.5],
    [' 1 ', 1],
    ['.5', 0.5],
    ['1e-3', 0.001],
  ] as const)('parses %p as %p', (text, value) => {
    expect(parseDailyDose(text)).toEqual({ status: 'valid', value })
  })

  it.each(notNumbers)('rejects %p as not a number', (text) => {
    expect(parseDailyDose(text)).toEqual({
      status: 'invalid',
      reason: NUMBER_REASON,
    })
  })

  it.each(['0', '0.0', '0.00', '-0', '-5', '-0.1', '0e10'])(
    'rejects %p as not greater than zero',
    (text) => {
      expect(parseDailyDose(text)).toEqual({
        status: 'invalid',
        reason: DOSE_REASON,
      })
    },
  )
})

describe('reasons', () => {
  it('exports the wording the page shows', () => {
    expect(NUMBER_REASON).toBe('Enter a number, for example 100 or 2.5')
    expect(DOSE_REASON).toBe('Enter a number greater than 0')
  })
})
