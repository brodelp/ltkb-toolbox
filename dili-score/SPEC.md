# DILI Score: functional specification

Tool: DILI Score · Route: /dili-score · Updated: 2026-12-18 · Status: Draft

This spec follows the [LTKB Toolbox specification standard](../docs/spec-standard.md). Page frame, navigation, appearance, accessibility, browser support and deployment come from the toolbox and are not repeated here.

## 1. Overview

DILI Score is a stateless calculator based on the 2016 *Hepatology* predictive model by Chen, Borlak and Tong. The user enters three drug-specific values: daily dose, lipophilicity and reactive metabolite formation. The tool computes a continuous severity score and classifies the compound into one of three risk tiers.

**Users:** researchers and reviewers who want a quick DILI risk estimate for a single drug.

**Standalone:** the tool works without any other toolbox tool and shares no data or state with them.

**Stateless:** the tool stores nothing between visits and sends no user data to a server. Reloading the page clears all inputs and results.

**In scope:** the three-input calculation, validation, the formula and risk legend, and the model citation.

**Out of scope for this version:**

- Saving, comparing or exporting calculations
- Looking up a drug's values from the LTKB dataset
- Calculating logP or dose from a structure or name
- Linking to other toolbox tools

## 2. Data and terms

| Term | Key | Definition | Unit / type |
| --- | --- | --- | --- |
| Drug-induced liver injury | DILI | Adverse hepatic reaction caused by exposure to a pharmaceutical compound or its metabolites | Concept |
| Daily dose | `dailyDose` | Total mass of the drug administered to a patient per day. Must be strictly positive, because the model takes its logarithm | mg/day, floating-point |
| Lipophilicity | `logP` | Octanol-water partition coefficient. Can be negative, zero or positive | Dimensionless, floating-point |
| Reactive metabolite formation | `rmf` | Whether the compound is metabolised to chemically reactive metabolites | `Yes` / `No`, mapped to `1` / `0` |
| DILIscore | `score` | Calculated index predicting the severity and risk of human liver injury | Dimensionless, floating-point, displayed to 2 decimal places |

The tool needs no dataset.

## 3. Calculation

### 3.1 Formula

The raw DILIscore uses the natural logarithm of the daily dose:

$$\text{DILIscore} = 0.608 \times \ln(\text{Daily Dose}) + 0.227 \times \text{logP} + 2.833 \times \text{RMF}$$

Plain-text equivalent: `score = 0.608 * ln(dailyDose) + 0.227 * logP + 2.833 * rmf`

### 3.2 Inputs and precision

| Input | Accepted values | Mapping | Precision |
| --- | --- | --- | --- |
| Daily dose | Finite real number > 0 | Parsed as floating-point, used as `ln(dailyDose)` | Full precision in the calculation |
| Lipophilicity (logP) | Any finite real number, including negative and zero | Parsed as floating-point, multiplied by `0.227` | Full precision in the calculation |
| Reactive metabolite formation | `Yes` / `No` | `Yes` → `1`, `No` → `0` | Exact integer |

- **DS-01 Must:** the calculation uses full floating-point precision and rounds only for display.
- **DS-02 Must:** the calculation function accepts `true`/`false` and `1`/`0` as well as `Yes`/`No` for reactive metabolite formation. Any other value is an error, not a silent default.
- **DS-03 Must:** the displayed result is the raw score rounded to 2 decimal places, followed by the risk label in brackets, e.g. `4.52 (moderate risk)`. A negative score keeps its minus sign, e.g. `-0.42 (low risk)` for dose `0.5`, logP `0`, `No`. A score that rounds to zero displays as `0.00`, never `-0.00`.

### 3.3 Risk tiers

| Score | Risk label | Example output |
| --- | --- | --- |
| `score < 3` | low risk | `2.45 (low risk)` |
| `3 <= score <= 6` | moderate risk | `3.00 (moderate risk)` |
| `score > 6` | high risk | `6.81 (high risk)` |

- **DS-04 Must:** the risk tier is decided on the raw (unrounded) score, before rounding for display. The boundary values 3 and 6 belong to the moderate tier.
- **DS-05 Should:** because the tier uses the unrounded score, a raw score of `2.996` displays as `3.00 (low risk)`. The page notes that tiers are decided before rounding. See open questions.

## 4. Calculator

### 4.1 Content, in order

1. **Calculator form** with three labelled controls and a Submit action
2. **Result** showing `DILIscore:` followed by the pending indicator or the formatted result
3. **Formula and legend**, showing both lines below
4. **References**, showing the citation below

| Control | Type | Rules | Initial state |
| --- | --- | --- | --- |
| Daily Dose (mg/day) | Numeric input | Any decimal. Must be finite and > 0 to be valid | Empty |
| Lipophilicity (i.e. logP) | Numeric input | Any decimal, negative allowed. Must be finite to be valid. `0` is valid | Empty |
| Reactive Metabolite Formation | Single choice | An unselectable prompt "Select an option", then `Yes` and `No` | Nothing selected |
| Submit | Action | Calculates the score without reloading the page | Disabled |

**Formula and legend text:**

- Line 1: **DILIscore** = 0.608 * log<sub>e</sub>(daily dose/mg) + 0.227 * logP + 2.833 * (RM formation = 1 if Yes or 0 if No)
- Line 2: **DILIscore**: > 6, high risk; 3-6, moderate risk; < 3, low risk

**Reference:** Chen, M., Borlak, J. and Tong, W. A Model to predict severity of drug-induced liver injury in humans. Hepatology, 2016, 64(3): 931-940. Links to `https://www.ncbi.nlm.nih.gov/pubmed/27302180`.

- **DS-20 Must:** the page presents its content in the order above, and the form holds the controls in the order of the table, with those labels and options.
- **DS-21 Must:** the formula and legend read as the two lines above, with the natural logarithm written as log with a subscript e.
- **DS-22 Must:** the References show the citation above, linked to its PubMed record.

### 4.2 Behaviour

- **DS-06 Must:** on load, all three inputs are empty or unselected, Submit is disabled, and the result shows the pending indicator.
- **DS-07 Must:** each input always shows, in text tied to it, whether its current value is valid, empty or invalid, including on load. An invalid value has a short reason. Only an invalid value is presented as an error. The state is not shown by colour alone.
- **DS-08 Must:** Submit stays disabled while any of these is true: daily dose is empty, not a finite number, or ≤ 0; logP is empty or not a finite number; reactive metabolite formation is not selected.
- **DS-23 Must:** while Submit is disabled, one summary next to it names each field that is not valid with its status text, e.g. "Not ready to calculate. Daily Dose (mg/day): Enter a number greater than 0. Lipophilicity (i.e. logP): Required. Reactive Metabolite Formation: Required." Changes to the summary are announced to assistive technology without moving focus. When every field is valid, the summary is empty.
- **DS-09 Must:** daily dose validity is decided on the parsed number, not on the text. `0`, `0.0`, `0.00` and `-5` are all invalid.
- **DS-10 Must:** logP of `0` is valid and enables Submit when the other inputs are valid.
- **DS-11 Must:** activating Submit, or pressing Enter in a valid form, calculates the score and shows the formatted result. The page does not reload.
- **DS-12 Must:** changing any input after a score is shown removes the score and shows the pending indicator until Submit is used again.
- **DS-13 Must:** the pending indicator is shown whenever no valid result is displayed. It conveys "waiting for input" to assistive technology as well as visually.
- **DS-14 Should:** scrolling the mouse wheel over a focused numeric input does not change its value.
- **DS-15 Must:** the citation link opens in a new tab and does not give the target page access to the opener.

## 5. Errors and user feedback

| Situation | What the user sees |
| --- | --- |
| Daily dose or logP empty | The field says it is required, without being marked as an error. Submit is disabled. |
| Daily dose ≤ 0 or not a number | The field is marked invalid, with a short reason. The typed value stays. Submit is disabled. |
| logP not a number | The field is marked invalid, with a short reason. The typed value stays. Submit is disabled. |
| Reactive metabolite formation not selected | The field says it is required. Submit is disabled. |
| An input is edited after a result | The result returns to the pending indicator. |
| The calculation receives an unsupported reactive-metabolite value | An error is raised. No score is shown. |

- **DS-16 Must:** the result never shows `NaN`, `Infinity` or `-Infinity`. A value that would produce one is rejected before calculation.

## 6. Non-functional requirements

- **DS-17 Must:** a calculation completes with no perceptible delay and needs no network call.
- **DS-18 Must:** no input or result is stored or transmitted.
- **DS-19 May:** log input changes and the unrounded score for diagnostics. The log must stay off in production.

## 7. Acceptance criteria

1. On load, all inputs are empty, Submit is disabled and the pending indicator shows.
2. Dose `100`, logP `3`, reactive metabolite `Yes` gives `0.608 × ln(100) + 0.227 × 3 + 2.833 = 6.31` and shows `6.31 (high risk)`.
3. Dose `100`, logP `3`, reactive metabolite `No` shows `3.48 (moderate risk)`.
4. Dose `1`, logP `0`, reactive metabolite `No` gives raw score `0` and shows `0.00 (low risk)`. logP `0` is accepted.
5. Dose `0`, `0.0` or `-5` keeps Submit disabled.
6. Editing any input after a result returns the result to the pending indicator.
7. A raw score of exactly `3.0` or exactly `6.0` shows moderate risk. Raw score `6.001` shows high risk.
8. Pressing Enter in a valid form calculates, and the page does not reload.
9. Reloading the page clears all inputs.
10. The citation link opens the PubMed page in a new tab.

## 8. Open questions and future additions

### Open questions

- A raw score of `2.996` is low risk but displays as `3.00`. Should tiers be decided on the rounded value instead? The spec currently uses the unrounded value, which matches the original tool.

### Future additions

None of these have been requested.

- Fill the inputs from an LTKB drug record.
- Copy or export a result with its inputs.
