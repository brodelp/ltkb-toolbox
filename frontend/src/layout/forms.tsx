import type { ComponentProps, FormEvent, ReactNode } from 'react'

/**
 * The state of a form field. Every field always shows its state as text;
 * only `invalid` is shown as an error.
 */
export type FieldStatus = 'empty' | 'valid' | 'invalid'

/** Classes and attributes for a field in the given state. */
function fieldState(id: string, status: FieldStatus, required: boolean) {
  const invalid = status === 'invalid'
  return {
    groupClass: invalid
      ? 'usa-form-group usa-form-group--error'
      : 'usa-form-group',
    messageClass: invalid ? 'usa-error-message' : 'usa-hint',
    control: {
      id,
      'aria-describedby': `${id}-status`,
      'aria-invalid': invalid ? true : undefined,
      'aria-required': required ? true : undefined,
    },
  }
}

/** The field's state as text, read as the control's description. */
function StatusMessage({
  id,
  className,
  message,
}: {
  id: string
  className: string
  message: string
}) {
  return (
    <span id={`${id}-status`} className={className}>
      {message}
    </span>
  )
}

/** A labelled text entry. Numbers are entered as text, never type="number". */
export function TextField({
  id,
  label,
  value,
  onChange,
  inputMode = 'text',
  required = false,
  status,
  message,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  inputMode?: 'decimal' | 'text'
  /** Marks the field as required for assistive technology. */
  required?: boolean
  status: FieldStatus
  message: string
}) {
  const state = fieldState(id, status, required)
  return (
    <div className={state.groupClass}>
      <label className="usa-label" htmlFor={id}>
        {label}
      </label>
      <StatusMessage id={id} className={state.messageClass} message={message} />
      <input
        {...state.control}
        className={
          status === 'invalid' ? 'usa-input usa-input--error' : 'usa-input'
        }
        type="text"
        inputMode={inputMode}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  )
}

/**
 * A labelled numeric entry with its own inline message. It is a TextField
 * fixed to the decimal keypad, so a tool cannot forget `inputMode`; the value
 * is still text, never type="number".
 */
export function NumericField(
  props: Omit<ComponentProps<typeof TextField>, 'inputMode'>,
) {
  return <TextField {...props} inputMode="decimal" />
}

/** A labelled single choice. An empty value shows the placeholder prompt. */
export function SelectField({
  id,
  label,
  value,
  onChange,
  placeholder,
  options,
  required = false,
  status,
  message,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  placeholder: string
  options: readonly { value: string; label: string }[]
  /** Marks the field as required for assistive technology. */
  required?: boolean
  status: FieldStatus
  message: string
}) {
  const state = fieldState(id, status, required)
  return (
    <div className={state.groupClass}>
      <label className="usa-label" htmlFor={id}>
        {label}
      </label>
      <StatusMessage id={id} className={state.messageClass} message={message} />
      <select
        {...state.control}
        className={
          status === 'invalid' ? 'usa-select usa-input--error' : 'usa-select'
        }
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="" disabled>
          {placeholder}
        </option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  )
}

/** The button that submits a form. */
export function SubmitButton({
  disabled,
  children,
}: {
  disabled: boolean
  children: ReactNode
}) {
  return (
    <button type="submit" className="usa-button" disabled={disabled}>
      {children}
    </button>
  )
}

/** A secondary action in a form that does not submit it, such as RESET. */
export function ActionButton({
  onClick,
  children,
}: {
  onClick?: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      className="usa-button usa-button--outline"
      onClick={onClick}
    >
      {children}
    </button>
  )
}

/** A form that is handled in the page; submitting never reloads the page. */
export function Form({
  onSubmit,
  children,
  'aria-labelledby': labelledBy,
  'aria-label': label,
}: {
  onSubmit: () => void
  children: ReactNode
  'aria-labelledby'?: string
  'aria-label'?: string
}) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSubmit()
  }
  return (
    <form
      className="usa-form"
      noValidate
      onSubmit={handleSubmit}
      aria-labelledby={labelledBy}
      aria-label={label}
    >
      {children}
    </form>
  )
}

/** A link to another site, opened in a new tab and announced as such. */
export function ExternalLink({
  href,
  children,
}: {
  href: string
  children: ReactNode
}) {
  return (
    <a
      className="usa-link"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
    >
      {children}
      <span className="usa-sr-only"> (opens in a new tab)</span>
    </a>
  )
}
