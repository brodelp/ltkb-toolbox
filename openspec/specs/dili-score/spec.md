# dili-score Specification

## Purpose

DILI Score is a standalone calculator at `/dili-score`. It estimates the severity of drug-induced liver injury for one drug from its daily dose, lipophilicity (logP) and reactive metabolite formation, using the 2016 Chen, Borlak and Tong model. It classifies the result as low, moderate or high risk.

## Requirements

### Requirement: DS-01 (Must) Full-precision calculation
The tool SHALL compute `score = 0.608 * ln(dailyDose) + 0.227 * logP + 2.833 * rmf` at full floating-point precision, with `ln` the natural logarithm. It SHALL round only when the score is displayed.

#### Scenario: Score kept unrounded until display
- **WHEN** the score is calculated for daily dose `100`, logP `3` and reactive metabolite formation `Yes`
- **THEN** the raw score is `0.608 * ln(100) + 0.227 * 3 + 2.833`, about `6.3109`, and it is rounded only for display, as `6.31`

### Requirement: DS-02 (Must) Reactive metabolite values
The calculation SHALL accept `Yes`/`No`, `true`/`false` and `1`/`0` for reactive metabolite formation, mapping `Yes`, `true` and `1` to `1` and `No`, `false` and `0` to `0`. Any other value SHALL raise an error and produce no score.

#### Scenario: Equivalent values give the same score
- **WHEN** the score is calculated for daily dose `100` and logP `3`, once each with reactive metabolite formation `Yes`, `true` and `1`
- **THEN** all three calculations give the same raw score

#### Scenario: Unsupported value is an error
- **WHEN** the score is calculated with reactive metabolite formation `Maybe`
- **THEN** an error is raised, no score is returned, and no score is shown

### Requirement: DS-03 (Must) Result format
The tool SHALL display the result as the raw score rounded to 2 decimal places, followed by the risk label in brackets. A negative score SHALL display with its minus sign, and a score that rounds to zero SHALL display as `0.00`, never `-0.00`.

#### Scenario: Formatted result
- **WHEN** the raw score is `4.5213`
- **THEN** the result reads `4.52 (moderate risk)`

#### Scenario: Negative score
- **WHEN** a user enters daily dose `0.5`, logP `0` and selects `No`
- **THEN** the raw score is about `-0.4214` and the result reads `-0.42 (low risk)`

#### Scenario: Negative score that rounds to zero
- **WHEN** the raw score is `-0.001`
- **THEN** the result reads `0.00 (low risk)`

### Requirement: DS-04 (Must) Risk tier from the unrounded score
The tool SHALL assign the risk tier from the raw, unrounded score: `low risk` below 3, `moderate risk` from 3 to 6 inclusive, and `high risk` above 6.

#### Scenario: Boundary values are moderate
- **WHEN** the raw score is exactly `3.0`, and then exactly `6.0`
- **THEN** both are labelled `moderate risk`

#### Scenario: Just above the upper boundary
- **WHEN** the raw score is `6.001`
- **THEN** it is labelled `high risk`

#### Scenario: Just below the lower boundary
- **WHEN** the raw score is `2.996`
- **THEN** it is labelled `low risk` and displayed as `3.00 (low risk)`

### Requirement: DS-05 (Should) Note on rounding and tiers
The page SHALL state that the risk tier is decided on the score before it is rounded for display.

#### Scenario: Note present
- **WHEN** a user opens `/dili-score`
- **THEN** the page contains text saying that the risk tier is decided before the score is rounded

### Requirement: DS-06 (Must) Initial state
On load, the tool SHALL show the daily dose and logP inputs empty, reactive metabolite formation unselected, Submit disabled, and the pending indicator in the result.

#### Scenario: Fresh load
- **WHEN** a user opens `/dili-score`
- **THEN** both numeric inputs are empty, the choice shows "Select an option", Submit is disabled, and the result shows the pending indicator

### Requirement: DS-07 (Must) Input validity shown in text
Each of the three inputs SHALL show at all times, in text tied to the input, whether its current value is valid, empty or invalid. An invalid value SHALL have a short reason. Only an invalid value SHALL be presented as an error. The state SHALL NOT be conveyed by colour alone.

#### Scenario: Empty state on load
- **WHEN** a user opens `/dili-score`
- **THEN** each of the three inputs shows text saying it is required, and none is presented as an error

#### Scenario: Valid state shown
- **WHEN** a user types `100` into Daily Dose
- **THEN** that input shows text saying its value is valid

#### Scenario: Choice made
- **WHEN** a user selects `Yes` for Reactive Metabolite Formation
- **THEN** that input shows text saying its value is valid

#### Scenario: Cleared input returns to empty
- **WHEN** a user types `3` into logP and then deletes it
- **THEN** that input again shows text saying it is required

#### Scenario: Invalid daily dose explained
- **WHEN** a user types `-5` into Daily Dose
- **THEN** the input is marked invalid, a text reason saying the dose must be greater than 0 is shown and announced with that input, and the typed value stays in place

#### Scenario: Non-numeric logP explained
- **WHEN** a user types `abc` into logP, or the browser reports that the value is not a number
- **THEN** the input is marked invalid with a text reason saying a number is required, and the typed value stays in place

### Requirement: DS-08 (Must) Submit enabled only for valid input
Submit SHALL stay disabled while daily dose is empty, not a finite number or â‰¤ 0, while logP is empty or not a finite number, or while reactive metabolite formation is not selected.

#### Scenario: Missing choice keeps Submit disabled
- **WHEN** a user enters daily dose `100` and logP `3` and selects nothing for reactive metabolite formation
- **THEN** Submit stays disabled

#### Scenario: All valid enables Submit
- **WHEN** a user enters daily dose `100`, logP `3` and selects `Yes`
- **THEN** Submit is enabled

### Requirement: DS-23 (Must) What blocks Submit is announced
While Submit is disabled, the page SHALL show next to Submit one summary naming each field that is not valid, with its status text. Changes to the summary SHALL be announced to assistive technology without moving focus. When every field is valid, the summary SHALL be empty.

#### Scenario: Summary on load
- **WHEN** a user opens `/dili-score`
- **THEN** the summary reads "Not ready to calculate. Daily Dose (mg/day): Required. Lipophilicity (i.e. logP): Required. Reactive Metabolite Formation: Required."

#### Scenario: Invalid value announced
- **WHEN** a screen reader user types `-5` into Daily Dose, with the other fields empty
- **THEN** the summary changes to "Not ready to calculate. Daily Dose (mg/day): Enter a number greater than 0. Lipophilicity (i.e. logP): Required. Reactive Metabolite Formation: Required." and the change is announced while focus stays in Daily Dose

#### Scenario: Summary empties when the form is ready
- **WHEN** a user enters daily dose `100`, logP `3` and selects `Yes`
- **THEN** the summary is empty and Submit is enabled

### Requirement: DS-09 (Must) Daily dose judged on the parsed number
The tool SHALL decide daily dose validity on the parsed number, not on the text.

#### Scenario: Zero and negative doses rejected
- **WHEN** a user enters daily dose `0`, `0.0`, `0.00` or `-5`, with logP `3` and `Yes` selected
- **THEN** in each case the dose is marked invalid and Submit stays disabled

### Requirement: DS-10 (Must) logP of zero is valid
The tool SHALL treat a logP of `0` as valid.

#### Scenario: Zero logP enables Submit
- **WHEN** a user enters daily dose `1`, logP `0` and selects `No`
- **THEN** Submit is enabled, and submitting shows `0.00 (low risk)`

### Requirement: DS-11 (Must) Calculate without reloading
Activating Submit, or pressing Enter in a valid form, SHALL calculate the score and show the formatted result without reloading the page.

#### Scenario: Submit shows the result
- **WHEN** a user enters daily dose `100`, logP `3`, selects `No` and activates Submit
- **THEN** the result shows `3.48 (moderate risk)`, the inputs keep their values, and the page does not reload

#### Scenario: Enter shows the result
- **WHEN** a user enters daily dose `100`, logP `3`, selects `Yes` and presses Enter in the logP input
- **THEN** the result shows `6.31 (high risk)` and the page does not reload

#### Scenario: Enter in an invalid form does nothing
- **WHEN** a user enters daily dose `0`, logP `3`, selects `Yes` and presses Enter
- **THEN** no score is shown, the pending indicator stays, and the inputs keep their values

### Requirement: DS-12 (Must) Editing clears a shown result
Changing any input after a result is shown SHALL remove the result and show the pending indicator until Submit is used again.

#### Scenario: Edit after a result
- **WHEN** the result shows `6.31 (high risk)` and the user changes logP from `3` to `4`
- **THEN** the result returns to the pending indicator and the new logP value stays in place

### Requirement: DS-13 (Must) Pending indicator
The tool SHALL show the pending indicator whenever no valid result is displayed. The indicator SHALL convey "waiting for input" in text that assistive technology announces, not only visually.

#### Scenario: Indicator announced
- **WHEN** a screen reader user reaches the result on a fresh page
- **THEN** it reads `DILIscore:` followed by text meaning waiting for input

#### Scenario: Result announced when it appears
- **WHEN** a user submits a valid form
- **THEN** the new result is announced to assistive technology without moving focus away from the form

### Requirement: DS-14 (Should) Mouse wheel does not change numbers
Scrolling the mouse wheel over a focused numeric input SHALL NOT change its value.

#### Scenario: Wheel over focused dose
- **WHEN** Daily Dose holds `100`, has focus, and the user scrolls the wheel over it
- **THEN** the value stays `100`

### Requirement: DS-15 (Must) Citation link opens safely
The citation link SHALL open `https://www.ncbi.nlm.nih.gov/pubmed/27302180` in a new tab without giving the target page access to the opener.

#### Scenario: Follow the citation
- **WHEN** a user activates the citation link
- **THEN** the PubMed page opens in a new tab, the link tells the user it opens in a new tab, and the new page cannot reach the toolbox page through its opener

### Requirement: DS-16 (Must) No non-finite results
The result SHALL never show `NaN`, `Infinity` or `-Infinity`. A value that would produce one SHALL be rejected before calculation.

#### Scenario: Overflowing input rejected
- **WHEN** a user enters daily dose `1e400` or logP `1e400`
- **THEN** that input is marked invalid as not a finite number, Submit stays disabled, and no result is shown

#### Scenario: Calculation guards its inputs
- **WHEN** the calculation is called directly with daily dose `0`, `-1` or a non-finite number, or logP that is not finite
- **THEN** it raises an error and returns no score

### Requirement: DS-17 (Must) Instant and offline calculation
A calculation SHALL complete with no perceptible delay and SHALL make no network request.

#### Scenario: No request on submit
- **WHEN** network recording is on and a user submits a valid form
- **THEN** no network request is made, and the result appears at once

### Requirement: DS-18 (Must) Nothing stored or transmitted
The tool SHALL NOT store or transmit any input or result. Reloading the page SHALL clear all inputs and the result.

#### Scenario: Reload clears everything
- **WHEN** a user has entered values, submitted, and then reloads the page
- **THEN** all inputs are empty, the choice is unselected and the pending indicator shows

#### Scenario: Nothing persisted
- **WHEN** a user submits a valid form
- **THEN** nothing about the inputs or result is written to cookies, browser storage or the address

### Requirement: DS-19 (May) Diagnostic log
The tool MAY log input changes and the unrounded score for diagnostics. Any such log SHALL be off in production builds.

#### Scenario: Silent in production
- **WHEN** a user submits a valid form in a production build
- **THEN** nothing about the inputs or score is written to the browser console

### Requirement: DS-20 (Must) Page content and order
The page SHALL present, in this order: the calculator form, the result, the formula and legend, and the references. The form SHALL hold, in order, the controls labelled "Daily Dose (mg/day)", "Lipophilicity (i.e. logP)" and "Reactive Metabolite Formation", then "Submit".

#### Scenario: Content present in order
- **WHEN** a user opens `/dili-score`
- **THEN** the page shows, in order, the form, the result starting `DILIscore:`, the formula and legend, and the references

#### Scenario: Form controls
- **WHEN** a user opens `/dili-score`
- **THEN** the form holds, in order, numeric inputs labelled "Daily Dose (mg/day)" and "Lipophilicity (i.e. logP)", a single choice labelled "Reactive Metabolite Formation" offering an unselectable "Select an option" then "Yes" and "No", and a "Submit" button

### Requirement: DS-21 (Must) Formula and legend
The page SHALL show the formula and the risk legend as two lines, with the natural logarithm written as log with a subscript e.

#### Scenario: Formula and legend text
- **WHEN** a user opens `/dili-score`
- **THEN** the first line reads "DILIscore = 0.608 * loge(daily dose/mg) + 0.227 * logP + 2.833 * (RM formation = 1 if Yes or 0 if No)", with the "e" of "loge" presented as a subscript, and the second line reads "DILIscore: > 6, high risk; 3-6, moderate risk; < 3, low risk"

### Requirement: DS-22 (Must) Model citation
The page SHALL show the model citation under References, with a link to its PubMed record.

#### Scenario: Citation text
- **WHEN** a user opens `/dili-score`
- **THEN** the References read "Chen, M., Borlak, J. and Tong, W. A Model to predict severity of drug-induced liver injury in humans. Hepatology, 2016, 64(3): 931-940." and link to `https://www.ncbi.nlm.nih.gov/pubmed/27302180`
