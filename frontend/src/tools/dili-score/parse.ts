/**
 * Field parsing for the DILI Score form (DS-09, DS-10, DS-16, design D3).
 *
 * Each numeric field is a text input, so the page sees the raw text and can
 * tell "empty" from "invalid". The parse is strict: plain decimal or exponent
 * notation only, then a finite check.
 */

export type ParsedField =
  | { status: 'empty' }
  | { status: 'valid'; value: number }
  | { status: 'invalid'; reason: string }

/** Reason shown when the text is not a plain, finite decimal number. */
export const NUMBER_REASON = 'Enter a number, for example 100 or 2.5'

/** Reason shown when a daily dose parses but is not greater than 0 (DS-09). */
export const DOSE_REASON = 'Enter a number greater than 0'

/**
 * Plain decimal or exponent notation only. This rejects `0x10`, `1,5`,
 * `Infinity`, `NaN` and `--1`, all of which `Number` would otherwise accept or
 * turn into a non-finite value.
 */
const DECIMAL = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/

function parseNumber(text: string): ParsedField {
  const trimmed = text.trim()
  if (trimmed === '') return { status: 'empty' }
  if (!DECIMAL.test(trimmed))
    return { status: 'invalid', reason: NUMBER_REASON }
  const value = Number(trimmed)
  // `1e400` matches the pattern but overflows to Infinity (DS-16).
  if (!Number.isFinite(value))
    return { status: 'invalid', reason: NUMBER_REASON }
  return { status: 'valid', value }
}

/** Parses the logP field. `0` is valid (DS-10). */
export function parseLogP(text: string): ParsedField {
  return parseNumber(text)
}

/**
 * Parses the daily dose field. Validity is decided on the parsed number, so
 * `0`, `0.0`, `0.00`, `-0` and `-5` are all invalid (DS-09).
 */
export function parseDailyDose(text: string): ParsedField {
  const parsed = parseNumber(text)
  if (parsed.status === 'valid' && !(parsed.value > 0)) {
    return { status: 'invalid', reason: DOSE_REASON }
  }
  return parsed
}
