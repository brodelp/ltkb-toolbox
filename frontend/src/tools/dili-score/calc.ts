/**
 * DILI Score calculation (DS-01 to DS-04, DS-16).
 *
 * Pure functions, no React. The score stays at full floating-point precision
 * and is rounded only by `formatResult`. Bad input raises a `RangeError`
 * rather than returning a silent default (design D2).
 */

export type RiskTier = 'low' | 'moderate' | 'high'

/**
 * Maps reactive metabolite formation to `1` or `0` (DS-02).
 *
 * Accepts `'Yes'`/`'No'`, `true`/`false` and `1`/`0`. Any other value,
 * including `'yes'`, `'Maybe'`, `'1'`, `2`, `null` and `undefined`, raises a
 * `RangeError`.
 */
export function rmfValue(rmf: unknown): 0 | 1 {
  if (rmf === 'Yes' || rmf === true || rmf === 1) return 1
  if (rmf === 'No' || rmf === false || rmf === 0) return 0
  throw new RangeError(
    'Reactive metabolite formation must be Yes/No, true/false or 1/0',
  )
}

/**
 * The raw score, unrounded (DS-01).
 *
 * `score = 0.608 * ln(dailyDose) + 0.227 * logP + 2.833 * rmf`
 *
 * Raises a `RangeError` for a daily dose that is not a finite number or is not
 * greater than 0, for a logP that is not a finite number, and for an
 * unsupported reactive metabolite value (DS-16).
 */
export function calculateScore(
  dailyDose: number,
  logP: number,
  rmf: unknown,
): number {
  if (typeof dailyDose !== 'number' || !Number.isFinite(dailyDose)) {
    throw new RangeError('Daily dose must be a finite number')
  }
  if (dailyDose <= 0) {
    throw new RangeError('Daily dose must be greater than 0')
  }
  if (typeof logP !== 'number' || !Number.isFinite(logP)) {
    throw new RangeError('logP must be a finite number')
  }
  const rmfTerm = rmfValue(rmf)
  return 0.608 * Math.log(dailyDose) + 0.227 * logP + 2.833 * rmfTerm
}

/**
 * The risk tier of a raw, unrounded score (DS-04): below 3 is `low`, 3 to 6
 * inclusive is `moderate`, above 6 is `high`. Raises a `RangeError` for a
 * score that is not a finite number.
 */
export function riskTier(score: number): RiskTier {
  if (typeof score !== 'number' || !Number.isFinite(score)) {
    throw new RangeError('Score must be a finite number')
  }
  if (score < 3) return 'low'
  if (score <= 6) return 'moderate'
  return 'high'
}

/**
 * The displayed result (DS-03): the raw score to 2 decimal places, then the
 * risk label. The tier comes from the raw score, not the rounded one. A
 * negative score keeps its minus sign, but `-0.00` is shown as `0.00`.
 */
export function formatResult(score: number): string {
  const tier = riskTier(score)
  const rounded = score.toFixed(2)
  const shown = rounded === '-0.00' ? '0.00' : rounded
  return `${shown} (${tier} risk)`
}
