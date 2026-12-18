import { useState } from 'react'
import {
  ExternalLink,
  Form,
  Page,
  Section,
  SelectField,
  SubmitButton,
  TextField,
} from '../../layout/components'
import type { FieldStatus } from '../../layout/components'
import { calculateScore, formatResult } from './calc'
import { parseDailyDose, parseLogP } from './parse'
import type { ParsedField } from './parse'

const PUBMED = 'https://www.ncbi.nlm.nih.gov/pubmed/27302180'
const PENDING = 'Waiting for input'
const RMF_OPTIONS = [
  { value: 'Yes', label: 'Yes' },
  { value: 'No', label: 'No' },
] as const

/** The text a field shows for its state (DS-07). */
function fieldMessage(field: ParsedField): {
  status: FieldStatus
  message: string
} {
  if (field.status === 'empty') return { status: 'empty', message: 'Required' }
  if (field.status === 'valid') return { status: 'valid', message: 'Valid' }
  return { status: 'invalid', message: field.reason }
}

/**
 * DILI Score calculator (DS-01 to DS-22). Everything lives in this
 * component's state: nothing is stored, sent or put in the address (DS-18).
 */
export default function DiliScorePage() {
  const [doseText, setDoseText] = useState('')
  const [logPText, setLogPText] = useState('')
  const [rmf, setRmf] = useState('')
  const [result, setResult] = useState<string | null>(null)

  const dose = parseDailyDose(doseText)
  const logP = parseLogP(logPText)
  const valid = dose.status === 'valid' && logP.status === 'valid' && rmf !== ''

  // Any edit clears a shown result (DS-12).
  function edit(set: (value: string) => void) {
    return (value: string) => {
      set(value)
      setResult(null)
    }
  }

  function submit() {
    if (dose.status !== 'valid' || logP.status !== 'valid' || rmf === '') {
      return
    }
    try {
      setResult(formatResult(calculateScore(dose.value, logP.value, rmf)))
    } catch {
      // Only reachable through a bug, since the form validates first (D2).
      setResult(null)
    }
  }

  return (
    <Page title="DILI Score">
      <Form onSubmit={submit} aria-label="DILI Score calculator">
        <TextField
          id="dili-dose"
          label="Daily Dose (mg/day)"
          inputMode="decimal"
          value={doseText}
          onChange={edit(setDoseText)}
          {...fieldMessage(dose)}
        />
        <TextField
          id="dili-logp"
          label="Lipophilicity (i.e. logP)"
          inputMode="decimal"
          value={logPText}
          onChange={edit(setLogPText)}
          {...fieldMessage(logP)}
        />
        <SelectField
          id="dili-rmf"
          label="Reactive Metabolite Formation"
          placeholder="Select an option"
          options={RMF_OPTIONS}
          value={rmf}
          onChange={edit(setRmf)}
          {...(rmf === ''
            ? { status: 'empty' as const, message: 'Required' }
            : { status: 'valid' as const, message: 'Valid' })}
        />
        <SubmitButton disabled={!valid}>Submit</SubmitButton>
      </Form>

      <p role="status">DILIscore: {result ?? PENDING}</p>

      <Section title="Formula and legend">
        <p>
          <strong>DILIscore</strong> = 0.608 * log<sub>e</sub>(daily dose/mg) +
          0.227 * logP + 2.833 * (RM formation = 1 if Yes or 0 if No)
        </p>
        <p>
          <strong>DILIscore</strong>: &gt; 6, high risk; 3-6, moderate risk;
          &lt; 3, low risk
        </p>
        <p>
          The risk tier is decided on the score before it is rounded to 2
          decimal places.
        </p>
      </Section>

      <Section title="References">
        <p>
          Chen, M., Borlak, J. and Tong, W.{' '}
          <ExternalLink href={PUBMED}>
            A Model to predict severity of drug-induced liver injury in humans.
          </ExternalLink>{' '}
          Hepatology, 2016, 64(3): 931-940.
        </p>
      </Section>
    </Page>
  )
}
