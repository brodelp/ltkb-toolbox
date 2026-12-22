import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import DiliScorePage from './Page'
import { DOSE_REASON, NUMBER_REASON } from './parse'

const DOSE = 'Daily Dose (mg/day)'
const LOGP = 'Lipophilicity (i.e. logP)'
const RMF = 'Reactive Metabolite Formation'
const PENDING = 'DILIscore: Waiting for input'

function setup() {
  const user = userEvent.setup()
  render(<DiliScorePage />)
  const form = screen.getByRole('form', { name: 'DILI Score calculator' })
  const dose = screen.getByRole('textbox', { name: DOSE })
  const logP = screen.getByRole('textbox', { name: LOGP })
  const rmf = screen.getByRole('combobox', { name: RMF })
  const submit = screen.getByRole('button', { name: 'Submit' })
  const result = screen.getByText(/^DILIscore:/, { selector: 'p' })
  /** Fills the form; an empty string leaves that field untouched. */
  async function fill(doseText: string, logPText: string, rmfValue: string) {
    if (doseText) await user.type(dose, doseText)
    if (logPText) await user.type(logP, logPText)
    if (rmfValue) await user.selectOptions(rmf, rmfValue)
  }
  return { user, form, dose, logP, rmf, submit, result, fill }
}

describe('initial state (DS-06, DS-07)', () => {
  it('opens empty, with Submit disabled and the result pending', () => {
    const { dose, logP, rmf, submit, result } = setup()
    expect(dose).toHaveValue('')
    expect(logP).toHaveValue('')
    expect(rmf).toHaveValue('')
    expect(
      (
        screen.getByRole('option', {
          name: 'Select an option',
        }) as HTMLOptionElement
      ).selected,
    ).toBe(true)
    expect(submit).toBeDisabled()
    expect(result).toHaveTextContent(PENDING)
  })

  it('shows "Required" on all three fields and no errors', () => {
    const { dose, logP, rmf } = setup()
    for (const field of [dose, logP, rmf]) {
      expect(field).toHaveAccessibleDescription('Required')
      expect(field).not.toHaveAttribute('aria-invalid')
      expect(field).toBeRequired()
    }
  })

  it('uses text inputs, so the mouse wheel cannot change them (DS-14)', () => {
    const { dose, logP } = setup()
    expect(dose).toHaveAttribute('type', 'text')
    expect(logP).toHaveAttribute('type', 'text')
  })
})

describe('field status (DS-07)', () => {
  it('shows "Valid" after a valid dose', async () => {
    const { dose, fill } = setup()
    await fill('100', '', '')
    expect(dose).toHaveAccessibleDescription('Valid')
    expect(dose).not.toHaveAttribute('aria-invalid')
  })

  it('shows "Valid" once a choice is made', async () => {
    const { rmf, fill } = setup()
    await fill('', '', 'Yes')
    expect(rmf).toHaveAccessibleDescription('Valid')
  })

  it('returns a cleared field to "Required"', async () => {
    const { user, logP } = setup()
    await user.type(logP, '3')
    expect(logP).toHaveAccessibleDescription('Valid')
    await user.clear(logP)
    expect(logP).toHaveAccessibleDescription('Required')
    expect(logP).not.toHaveAttribute('aria-invalid')
  })

  it('explains an invalid dose and keeps the typed value', async () => {
    const { dose, fill } = setup()
    await fill('-5', '', '')
    expect(dose).toHaveAttribute('aria-invalid', 'true')
    expect(dose).toHaveAccessibleDescription(DOSE_REASON)
    expect(dose).toHaveValue('-5')
  })

  it('explains a non-numeric logP and keeps the typed value', async () => {
    const { logP, fill } = setup()
    await fill('', 'abc', '')
    expect(logP).toHaveAttribute('aria-invalid', 'true')
    expect(logP).toHaveAccessibleDescription(NUMBER_REASON)
    expect(logP).toHaveValue('abc')
  })
})

describe('Submit (DS-08, DS-09, DS-10, DS-16)', () => {
  it('stays disabled without a choice', async () => {
    const { submit, fill } = setup()
    await fill('100', '3', '')
    expect(submit).toBeDisabled()
  })

  it('is enabled when all three fields are valid', async () => {
    const { submit, fill } = setup()
    await fill('100', '3', 'Yes')
    expect(submit).toBeEnabled()
  })

  it('becomes disabled again when a field turns invalid', async () => {
    const { user, dose, submit, fill } = setup()
    await fill('100', '3', 'Yes')
    await user.clear(dose)
    await user.type(dose, '0')
    expect(submit).toBeDisabled()
  })

  it.each(['0', '0.0', '0.00', '-5'])(
    'rejects a dose of %s',
    async (doseText) => {
      const { dose, submit, fill } = setup()
      await fill(doseText, '3', 'Yes')
      expect(dose).toHaveAttribute('aria-invalid', 'true')
      expect(dose).toHaveAccessibleDescription(DOSE_REASON)
      expect(submit).toBeDisabled()
    },
  )

  it.each([
    ['1e400', '3'],
    ['100', '1e400'],
  ])('rejects dose %s with logP %s as not finite', async (d, l) => {
    const { dose, logP, submit, result, fill } = setup()
    await fill(d, l, 'Yes')
    const bad = d === '1e400' ? dose : logP
    expect(bad).toHaveAttribute('aria-invalid', 'true')
    expect(bad).toHaveAccessibleDescription(NUMBER_REASON)
    expect(submit).toBeDisabled()
    expect(result).toHaveTextContent(PENDING)
  })

  it('accepts a logP of 0', async () => {
    const { user, logP, submit, result, fill } = setup()
    await fill('1', '0', 'No')
    expect(logP).toHaveAccessibleDescription('Valid')
    expect(submit).toBeEnabled()
    await user.click(submit)
    expect(result).toHaveTextContent('DILIscore: 0.00 (low risk)')
  })
})

describe('calculating (DS-11, DS-13)', () => {
  it('shows the result on Submit and keeps the inputs', async () => {
    const { user, dose, logP, rmf, submit, result, fill } = setup()
    const before = window.location.href
    await fill('100', '3', 'No')
    await user.click(submit)
    expect(result).toHaveTextContent('DILIscore: 3.48 (moderate risk)')
    expect(dose).toHaveValue('100')
    expect(logP).toHaveValue('3')
    expect(rmf).toHaveValue('No')
    expect(window.location.href).toBe(before)
  })

  it('shows the result when Enter is pressed in logP', async () => {
    const { user, dose, logP, rmf, result } = setup()
    const before = window.location.href
    await user.type(dose, '100')
    await user.selectOptions(rmf, 'Yes')
    await user.type(logP, '3{Enter}')
    expect(result).toHaveTextContent('DILIscore: 6.31 (high risk)')
    expect(window.location.href).toBe(before)
  })

  it('does nothing on Enter in an invalid form', async () => {
    const { user, dose, logP, rmf, result } = setup()
    await user.type(dose, '0')
    await user.selectOptions(rmf, 'Yes')
    await user.type(logP, '3{Enter}')
    expect(result).toHaveTextContent(PENDING)
    expect(dose).toHaveValue('0')
    expect(logP).toHaveValue('3')
    expect(rmf).toHaveValue('Yes')
  })

  it('announces the result in a status region without moving focus', async () => {
    const { user, logP, result, fill } = setup()
    await fill('100', '3', 'Yes')
    expect(result).toHaveAttribute('role', 'status')
    expect(screen.getAllByRole('status')).toContain(result)
    await user.type(logP, '{Enter}')
    expect(result).toHaveTextContent('DILIscore: 6.31 (high risk)')
    expect(logP).toHaveFocus()
  })
})

describe('editing after a result (DS-12)', () => {
  it.each([
    ['logP', 'logP'],
    ['dose', 'dose'],
    ['choice', 'rmf'],
  ] as const)('returns to pending when the %s changes', async (_, which) => {
    const ctx = setup()
    const { user, submit, result, fill } = ctx
    await fill('100', '3', 'Yes')
    await user.click(submit)
    expect(result).toHaveTextContent('DILIscore: 6.31 (high risk)')
    if (which === 'rmf') {
      await user.selectOptions(ctx.rmf, 'No')
      expect(ctx.rmf).toHaveValue('No')
    } else {
      const field = ctx[which]
      await user.clear(field)
      await user.type(field, '4')
      expect(field).toHaveValue('4')
    }
    expect(result).toHaveTextContent(PENDING)
  })
})

describe('what blocks Submit (DS-23)', () => {
  it('lists every field on load and empties when the form is ready', async () => {
    const { fill } = setup()
    const summary = document.getElementById('dili-blockers')
    expect(summary).toHaveAttribute('role', 'status')
    expect(summary).toHaveTextContent(
      `Not ready to calculate. ${DOSE}: Required. ${LOGP}: Required. ${RMF}: Required.`,
    )
    await fill('-5', '', '')
    expect(summary).toHaveTextContent(
      `Not ready to calculate. ${DOSE}: ${DOSE_REASON}. ${LOGP}: Required. ${RMF}: Required.`,
    )
    await fill('', '3', 'Yes')
    expect(summary).toHaveTextContent(
      `Not ready to calculate. ${DOSE}: ${DOSE_REASON}.`,
    )
  })

  it('is empty when every field is valid', async () => {
    const { fill } = setup()
    await fill('100', '3', 'Yes')
    expect(document.getElementById('dili-blockers')).toBeEmptyDOMElement()
  })
})

describe('content (DS-05, DS-20, DS-21, DS-22)', () => {
  function follows(a: Element, b: Element) {
    return Boolean(
      a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING,
    )
  }

  it('shows the form, result, formula and legend, then references, in order', () => {
    const { form, result } = setup()
    const formula = screen.getByRole('heading', { name: 'Formula and legend' })
    const refs = screen.getByRole('heading', { name: 'References' })
    expect(follows(form, result)).toBe(true)
    expect(follows(result, formula)).toBe(true)
    expect(follows(formula, refs)).toBe(true)
  })

  it('holds the three controls then Submit, in order', () => {
    const { form, dose, logP, rmf, submit } = setup()
    const controls = [...form.querySelectorAll('input, select, button')]
    expect(controls).toEqual([dose, logP, rmf, submit])
    const options = within(rmf).getAllByRole('option')
    expect(options.map((o) => o.textContent)).toEqual([
      'Select an option',
      'Yes',
      'No',
    ])
    expect(options[0]).toBeDisabled()
  })

  it('shows the formula with a subscript e, and the legend', () => {
    setup()
    const section = screen.getByRole('heading', { name: 'Formula and legend' })
      .parentElement as HTMLElement
    const [formula, legend] = section.querySelectorAll('p')
    expect(formula.textContent?.replace(/\s+/g, ' ')).toBe(
      'DILIscore = 0.608 * loge(daily dose/mg) + 0.227 * logP + 2.833 * (RM formation = 1 if Yes or 0 if No)',
    )
    expect(formula.querySelector('sub')).toHaveTextContent(/^e$/)
    expect(legend.textContent?.replace(/\s+/g, ' ')).toBe(
      'DILIscore: > 6, high risk; 3-6, moderate risk; < 3, low risk',
    )
  })

  it('notes that the tier is decided before rounding', () => {
    setup()
    expect(
      screen.getByText(
        /risk tier is decided on the score before it is rounded/,
      ),
    ).toBeInTheDocument()
  })

  it('cites the model and links to its PubMed record', () => {
    setup()
    const refs = screen.getByRole('heading', { name: 'References' })
      .parentElement as HTMLElement
    const citation = refs.querySelector('p')
    expect(
      citation?.textContent
        ?.replace(' (opens in a new tab)', '')
        .replace(/\s+/g, ' ')
        .trim(),
    ).toBe(
      'Chen, M., Borlak, J. and Tong, W. A Model to predict severity of drug-induced liver injury in humans. Hepatology, 2016, 64(3): 931-940.',
    )
    const link = within(refs).getByRole('link')
    expect(link).toHaveAttribute(
      'href',
      'https://www.ncbi.nlm.nih.gov/pubmed/27302180',
    )
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  })
})

describe('nothing stored, sent or logged (DS-18, DS-19)', () => {
  const methods = ['log', 'info', 'warn', 'error', 'debug'] as const
  let spies: ReturnType<typeof vi.spyOn>[]

  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    spies = methods.map((m) =>
      vi.spyOn(console, m).mockImplementation(() => {}),
    )
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('writes nothing to the console, browser storage, cookies or the address', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    const before = window.location.href
    const cookies = document.cookie
    const { user, submit, result, fill } = setup()
    await fill('100', '3', 'Yes')
    await user.click(submit)
    expect(result).toHaveTextContent('DILIscore: 6.31 (high risk)')
    for (const spy of spies) expect(spy).not.toHaveBeenCalled()
    expect(setItem).not.toHaveBeenCalled()
    expect(localStorage).toHaveLength(0)
    expect(sessionStorage).toHaveLength(0)
    expect(document.cookie).toBe(cookies)
    expect(window.location.href).toBe(before)
  })
})
