import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import {
  ActionButton,
  ExternalLink,
  type FieldStatus,
  Form,
  NumericField,
  SelectField,
  SubmitButton,
  TextField,
} from './components'

const statuses: [FieldStatus, string][] = [
  ['empty', 'Required'],
  ['valid', 'Valid'],
  ['invalid', 'Enter a number'],
]

const options = [
  { value: 'a', label: 'Option A' },
  { value: 'b', label: 'Option B' },
] as const

function renderText(status: FieldStatus, message: string) {
  render(
    <TextField
      id="dose"
      label="Daily dose (mg)"
      value=""
      onChange={() => {}}
      inputMode="decimal"
      status={status}
      message={message}
    />,
  )
  return screen.getByRole('textbox', { name: 'Daily dose (mg)' })
}

function renderSelect(status: FieldStatus, message: string, value = '') {
  render(
    <SelectField
      id="kind"
      label="Kind"
      value={value}
      onChange={() => {}}
      placeholder="Select an option"
      options={options}
      status={status}
      message={message}
    />,
  )
  return screen.getByRole('combobox', { name: 'Kind' })
}

describe('TextField', () => {
  it('is a labelled text input, never a number input', () => {
    const input = renderText('empty', 'Required')
    expect(screen.getByLabelText('Daily dose (mg)')).toBe(input)
    expect(input).toHaveAttribute('type', 'text')
    expect(input).toHaveAttribute('inputmode', 'decimal')
  })

  it.each(statuses)('describes the %s state in text', (status, message) => {
    const input = renderText(status, message)
    expect(input).toHaveAccessibleDescription(message)
    const text = document.getElementById('dose-status')
    expect(text).toHaveTextContent(message)
    expect(text).not.toHaveAttribute('aria-live')
    expect(text).not.toHaveAttribute('role')
  })

  it.each(statuses)(
    'marks only invalid as an error (%s)',
    (status, message) => {
      const input = renderText(status, message)
      const invalid = status === 'invalid'
      const group = input.closest('.usa-form-group')
      const text = document.getElementById('dose-status')
      if (invalid) {
        expect(input).toHaveAttribute('aria-invalid', 'true')
        expect(input).toHaveClass('usa-input--error')
        expect(group).toHaveClass('usa-form-group--error')
        expect(text).toHaveClass('usa-error-message')
      } else {
        expect(input).not.toHaveAttribute('aria-invalid')
        expect(input).not.toHaveClass('usa-input--error')
        expect(group).not.toHaveClass('usa-form-group--error')
        expect(text).toHaveClass('usa-hint')
        expect(text).not.toHaveClass('usa-error-message')
      }
    },
  )

  it('reports what is typed', async () => {
    const onChange = vi.fn()
    render(
      <TextField
        id="dose"
        label="Dose"
        value=""
        onChange={onChange}
        status="empty"
        message="Required"
      />,
    )
    const input = screen.getByRole('textbox', { name: 'Dose' })
    expect(input).toHaveAttribute('inputmode', 'text')
    await userEvent.setup().type(input, '5')
    expect(onChange).toHaveBeenCalledWith('5')
  })
})

describe('NumericField', () => {
  function renderNumeric(status: FieldStatus, message: string) {
    render(
      <NumericField
        id="threshold"
        label="Dose threshold (mg)"
        value=""
        onChange={() => {}}
        status={status}
        message={message}
      />,
    )
    return screen.getByRole('textbox', { name: 'Dose threshold (mg)' })
  }

  it('is a decimal text entry, never type="number"', () => {
    const input = renderNumeric('empty', 'Required')
    expect(input).toHaveAttribute('type', 'text')
    expect(input).toHaveAttribute('inputmode', 'decimal')
  })

  it.each(statuses)('reports the %s state in text', (status, message) => {
    const input = renderNumeric(status, message)
    expect(input).toHaveAccessibleDescription(message)
    expect(document.getElementById('threshold-status')).toHaveTextContent(
      message,
    )
  })

  it.each(statuses)(
    'marks only invalid as an error (%s)',
    (status, message) => {
      const input = renderNumeric(status, message)
      const text = document.getElementById('threshold-status')
      if (status === 'invalid') {
        expect(input).toHaveAttribute('aria-invalid', 'true')
        expect(text).toHaveClass('usa-error-message')
      } else {
        expect(input).not.toHaveAttribute('aria-invalid')
        expect(text).toHaveClass('usa-hint')
      }
    },
  )

  it('reports what is typed', async () => {
    const onChange = vi.fn()
    render(
      <NumericField
        id="t"
        label="T"
        value=""
        onChange={onChange}
        status="empty"
        message="Required"
      />,
    )
    await userEvent
      .setup()
      .type(screen.getByRole('textbox', { name: 'T' }), '5')
    expect(onChange).toHaveBeenCalledWith('5')
  })
})

describe('SelectField', () => {
  it('is labelled and starts on a disabled prompt when nothing is selected', () => {
    const select = renderSelect('empty', 'Required')
    expect(screen.getByLabelText('Kind')).toBe(select)
    const prompt = screen.getByRole('option', { name: 'Select an option' })
    expect(prompt).toBeDisabled()
    expect(prompt).toHaveValue('')
    expect((prompt as HTMLOptionElement).selected).toBe(true)
    expect(select).toHaveValue('')
  })

  it('shows the chosen option', () => {
    const select = renderSelect('valid', 'Valid', 'b')
    expect(select).toHaveValue('b')
  })

  it.each(statuses)('describes the %s state in text', (status, message) => {
    const select = renderSelect(status, message)
    expect(select).toHaveAccessibleDescription(message)
    const text = document.getElementById('kind-status')
    expect(text).not.toHaveAttribute('aria-live')
    expect(text).not.toHaveAttribute('role')
  })

  it.each(statuses)(
    'marks only invalid as an error (%s)',
    (status, message) => {
      const select = renderSelect(status, message)
      const group = select.closest('.usa-form-group')
      const text = document.getElementById('kind-status')
      if (status === 'invalid') {
        expect(select).toHaveAttribute('aria-invalid', 'true')
        expect(select).toHaveClass('usa-input--error')
        expect(group).toHaveClass('usa-form-group--error')
        expect(text).toHaveClass('usa-error-message')
      } else {
        expect(select).not.toHaveAttribute('aria-invalid')
        expect(select).not.toHaveClass('usa-input--error')
        expect(group).not.toHaveClass('usa-form-group--error')
        expect(text).toHaveClass('usa-hint')
      }
    },
  )

  it('reports the chosen value', async () => {
    const onChange = vi.fn()
    render(
      <SelectField
        id="kind"
        label="Kind"
        value=""
        onChange={onChange}
        placeholder="Select an option"
        options={options}
        status="empty"
        message="Required"
      />,
    )
    await userEvent
      .setup()
      .selectOptions(screen.getByRole('combobox', { name: 'Kind' }), 'a')
    expect(onChange).toHaveBeenCalledWith('a')
  })
})

describe('SubmitButton', () => {
  it('is a submit button that can be disabled', () => {
    const { rerender } = render(
      <SubmitButton disabled={true}>Calculate</SubmitButton>,
    )
    const button = screen.getByRole('button', { name: 'Calculate' })
    expect(button).toHaveAttribute('type', 'submit')
    expect(button).toBeDisabled()
    rerender(<SubmitButton disabled={false}>Calculate</SubmitButton>)
    expect(button).toBeEnabled()
  })
})

describe('ActionButton', () => {
  it('is a plain button: it never submits the form it sits in', async () => {
    const onSubmit = vi.fn()
    const onClick = vi.fn()
    render(
      <Form onSubmit={onSubmit} aria-label="Example">
        <ActionButton onClick={onClick}>RESET</ActionButton>
      </Form>,
    )
    const button = screen.getByRole('button', { name: 'RESET' })
    expect(button).toHaveAttribute('type', 'button')
    await userEvent.click(button)
    expect(onClick).toHaveBeenCalledTimes(1)
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('can be used before it has behaviour', async () => {
    render(<ActionButton>RESET</ActionButton>)
    await userEvent.click(screen.getByRole('button', { name: 'RESET' }))
  })
})

describe('Form', () => {
  function Example({ onSubmit }: { onSubmit: () => void }) {
    const [value, setValue] = useState('')
    return (
      <Form onSubmit={onSubmit} aria-label="Calculator">
        <TextField
          id="dose"
          label="Dose"
          value={value}
          onChange={setValue}
          status="empty"
          message="Required"
        />
        <SubmitButton disabled={false}>Calculate</SubmitButton>
      </Form>
    )
  }

  it('is a named form that does not use browser validation', () => {
    render(<Example onSubmit={() => {}} />)
    const form = screen.getByRole('form', { name: 'Calculator' })
    expect(form).toHaveAttribute('novalidate')
  })

  it('can be named by a heading', () => {
    render(
      <>
        <h2 id="calc">Calculator</h2>
        <Form onSubmit={() => {}} aria-labelledby="calc">
          <SubmitButton disabled={false}>Go</SubmitButton>
        </Form>
      </>,
    )
    expect(screen.getByRole('form', { name: 'Calculator' })).toBeInTheDocument()
  })

  it('calls onSubmit and stops the page reloading when the button is pressed', async () => {
    const onSubmit = vi.fn()
    render(<Example onSubmit={onSubmit} />)
    let prevented: boolean | undefined
    // The document hears the event after React's handler at the root.
    const listen = (event: Event) => (prevented = event.defaultPrevented)
    document.addEventListener('submit', listen)
    const before = window.location.href
    try {
      await userEvent
        .setup()
        .click(screen.getByRole('button', { name: 'Calculate' }))
    } finally {
      document.removeEventListener('submit', listen)
    }
    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(prevented).toBe(true)
    expect(window.location.href).toBe(before)
  })

  it('submits when Enter is pressed in a text field', async () => {
    const onSubmit = vi.fn()
    render(<Example onSubmit={onSubmit} />)
    const before = window.location.href
    await userEvent
      .setup()
      .type(screen.getByRole('textbox', { name: 'Dose' }), '5{Enter}')
    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('textbox', { name: 'Dose' })).toHaveValue('5')
    expect(window.location.href).toBe(before)
  })
})

describe('required fields', () => {
  it('are not marked required unless asked', () => {
    expect(renderText('empty', 'Required')).not.toHaveAttribute('aria-required')
  })

  it('mark a text field and a select as required for assistive technology', () => {
    render(
      <>
        <TextField
          id="dose"
          label="Dose"
          value=""
          onChange={() => {}}
          required
          status="empty"
          message="Required"
        />
        <SelectField
          id="kind"
          label="Kind"
          value=""
          onChange={() => {}}
          placeholder="Select an option"
          options={options}
          required
          status="empty"
          message="Required"
        />
      </>,
    )
    expect(screen.getByRole('textbox', { name: 'Dose' })).toBeRequired()
    expect(screen.getByRole('combobox', { name: 'Kind' })).toBeRequired()
  })
})

describe('ExternalLink', () => {
  it('opens in a new tab and says so', () => {
    render(<ExternalLink href="https://example.org/">Source</ExternalLink>)
    // jsdom's name computation drops the space before the hidden text that
    // browsers keep, so the space is optional here; the text checks it.
    const link = screen.getByRole('link', {
      name: /^Source\s?\(opens in a new tab\)$/,
    })
    expect(link).toHaveAttribute('href', 'https://example.org/')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(link).toHaveTextContent('Source (opens in a new tab)', {
      normalizeWhitespace: false,
    })
    expect(screen.getByText('(opens in a new tab)')).toHaveClass('usa-sr-only')
  })
})
