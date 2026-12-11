# DILI Score — Functional & Domain Specification

## 1. Application Overview & Domain Definitions

**DILI Score** is a single-page, stateless web calculator based on the 2016 *Hepatology* predictive model by Chen, Borlak, and Tong. It accepts three drug-specific physicochemical and dosing inputs, computes a continuous severity score, and classifies the compound into one of three clinical risk tiers. No user data or calculation history is persisted across browser reloads or transmitted to a backend server.

| Domain Term | Symbol / Key | Definition | Unit / Data Type |
|---|---|---|---|
| **Drug-Induced Liver Injury** | DILI | Adverse hepatic reaction caused by exposure to a pharmaceutical compound or its metabolites. | Concept |
| **Daily Dose** | `dailyDose` | Total mass of the drug administered to a patient per day. Must be strictly positive for logarithmic calculation. | Milligrams per day (`mg/day`), Floating-point |
| **Lipophilicity** | `logP` | Octanol-water partition coefficient measuring how hydrophilic or lipophilic a chemical substance is. Can be negative, zero, or positive. | Dimensionless, Floating-point |
| **Reactive Metabolite Formation** | `rmf` | Indicator of whether the compound undergoes metabolic bioactivation to form chemically reactive metabolites. | Categorical (`Yes` / `No`), mapped to Binary (`1` / `0`) |
| **DILIscore** | `score` | Calculated continuous index predicting the severity and risk of human liver injury. | Dimensionless, Floating-point (displayed to 2 decimal places) |

---

## 2. Mathematical Model & Risk Classification

### Core Formula

The application computes the raw **DILIscore** using the natural logarithm ($\ln$ or $\log_e$) of the daily dose:

$$\text{DILIscore} = 0.608 \times \ln(\text{Daily Dose}) + 0.227 \times \text{logP} + 2.833 \times \text{RMF}$$

Plain-text equivalent:
`score = 0.608 * ln(dailyDose) + 0.227 * logP + 2.833 * rmf`

### Variable Mapping & Precision Rules

| Parameter | Input Domain | Formula Mapping | Output Precision Rule |
|---|---|---|---|
| **Daily Dose** | Real number > 0 | Parsed as floating-point; evaluated via natural logarithm `ln(dailyDose)` | Full floating-point precision used during calculation |
| **Lipophilicity (logP)** | Any real number | Parsed as floating-point; multiplied directly by `0.227` | Full floating-point precision used during calculation |
| **Reactive Metabolite Formation** | `Yes` / `No` (or boolean `true` / `false`, numeric `1` / `0`) | `Yes` or `true` -> `1`; `No` or `false` -> `0`; any other value raises an application error | Exact integer multiplier (`1` or `0`) |
| **Final Display Output** | Raw `DILIscore` | Rounded using standard fixed-point notation to **2 decimal places** | Formatted as `<score> (<risk label>)`, e.g., `4.52 (moderate risk)` |

### Risk Classification Thresholds

Risk evaluation uses **raw (unrounded)** floating-point score values prior to string formatting. Exact boundary values (`3.0` and `6.0`) fall into the **moderate risk** tier.

| Score Condition | Assigned Risk Label | Example Formatted Output |
|---|---|---|
| `score < 3` | `low risk` | `2.45 (low risk)` |
| `3 <= score <= 6` | `moderate risk` | `3.00 (moderate risk)` |
| `score > 6` | `high risk` | `6.81 (high risk)` |

---

## 3. User Interface & Layout Specifications

### Page Structure

The interface is organized top-to-bottom into six distinct visual regions within a full-height viewport container.

| Order | Section Name | Visual & Content Specification |
|---|---|---|
| **1** | **Header** | Top application banner displaying institutional or application branding. |
| **2** | **Calculator Form** | Centered card container (50% viewport width on desktop, solid black border, rounded corners, left-aligned labels) containing three stacked input controls and a submit button. |
| **3** | **Result Display** | Centered, prominent horizontal text row reading `DILIscore: ` followed immediately by either an animated placeholder (`...`) or the formatted score string. |
| **4** | **Formula & Legend Box** | Full-width section with top and bottom black borders and centered text displaying:<br>Line 1: **DILIscore** = 0.608 * log<sub>e</sub>(daily dose/mg) +0.227*logP+2.833*(RM formation = 1 if Yes or 0 if No)<br>Line 2: **DILIscore**: > 6, high risk; 3-6, moderate risk; < 3, low risk |
| **5** | **References Section** | Centered bold heading `References:` followed by a numbered list (`1.`) containing the citation link:<br>`Chen, M., Borlak, J. and Tong, W. A Model to predict severity of drug-induced liver injury in humans. Hepatology, 2016, 64(3): 931-940.`<br>Target URL: `https://www.ncbi.nlm.nih.gov/pubmed/27302180` |
| **6** | **Footer** | Bottom application banner. |

### Form Control Specifications

| Control Label | Control Type | Constraints & Attributes | Default / Initial State | Visual Background Rule |
|---|---|---|---|---|
| `Daily Dose (mg/day):` | Numeric Input | Minimum attribute `0`; arbitrary decimal step (`any`). Non-numeric entries render as empty. | Empty (`""`) | Light gray (`#e5e7eb`) initially, when empty/non-numeric, or when equal to `'0'`; `transparent` when valid. |
| `Lipophilicity (i.e. logP):` | Numeric Input | No minimum or maximum; arbitrary decimal step (`any`). Negative decimals allowed. | Empty (`""`) | Light gray (`#e5e7eb`) initially or when empty/non-numeric; `transparent` when a valid number is entered. |
| `Reactive Metabolite Formation:` | Dropdown Select | Disabled placeholder option `Select an option`, followed by options `Yes` and `No`. | `Select an option` (unselected) | Light gray (`#e5e7eb`) initially; changes to `transparent` once `Yes` or `No` is selected. |
| `Submit` | Submit Button | Triggers score calculation without reloading the page. | Disabled | Disabled until all three inputs hold valid, non-empty values and Daily Dose is not `0`. |

---

## 4. Functional Requirements & Interaction Logic

| Req ID | Requirement Area | Detailed Behavioral Specification |
|---|---|---|
| **FR-01** | **Stateless Initialization** | On page load, initialize all three parameter values as empty/unselected, set calculation readiness to `false`, disable the `Submit` button, and render the pending indicator. |
| **FR-02** | **Scroll-Wheel Input Protection** | If a user scrolls the mouse wheel while a numeric input (`Daily Dose` or `logP`) has focus, immediately remove focus (blur) from that input so scrolling the page never accidentally increments or decrements drug values. |
| **FR-03** | **Real-Time Validation Styling** | On every input event, validate the active field and dynamically toggle its background color between light gray (`#e5e7eb` for empty/invalid) and `transparent` (for valid). |
| **FR-04** | **Submit Button Gating** | Keep the `Submit` button disabled whenever **any** of the following is true: `Daily Dose` is empty, `Daily Dose` is zero, `logP` is empty, or `Reactive Metabolite Formation` has not been selected. Note that `logP = 0` **is valid** and must enable submission when other fields are valid. |
| **FR-05** | **Result Invalidation on Edit** | Whenever the user modifies **any** of the three inputs after a score has been displayed, immediately reset calculation readiness to `false` and replace the displayed score with the animated `...` placeholder until `Submit` is clicked again. |
| **FR-06** | **Client-Side Form Submission** | Clicking `Submit` (or pressing Enter when valid) must suppress standard HTTP form submission/page refresh, transition calculation readiness to `true`, compute the DILIscore, and render `<score> (<risk>)`. |
| **FR-07** | **Pending Indicator Animation** | Whenever calculation readiness is `false`, display `...` next to `DILIscore: ` with a continuous vertical bounce animation. |
| **FR-08** | **External Citation Link Behavior** | Clicking the PubMed reference link must open `https://www.ncbi.nlm.nih.gov/pubmed/27302180` in a **new browser tab** (with `noopener` and `noreferrer` security attributes recommended). |
| **FR-09** | **Diagnostic Console Logging** | Log input updates in the format `<fieldName>: <value>` upon change, and log `Calculated DILI Score = <unroundedScore>` upon calculation (optional in production, required if strict diagnostic parity is desired). |

---

## 5. Legacy Edge Cases & Recommended Improvements

| Legacy Issue | What Happens in Original Code | Recommended Decision Rule |
|---|---|---|
| **Zero-Equivalent Strings (`0.0`, `0.00`)** | Validation checks `value == '0'` as a string. Entering `0.0` enables `Submit`, causing `ln(0) = -Infinity` and displaying `-Infinity (low risk)`. | Validate `parseFloat(dailyDose) <= 0` rather than string equality `value == '0'`. |
| **Negative Daily Dose (`-5`)** | HTML `min=0` only blocks spinner arrows, not manual typing. Typing `-5` passes validation, causing `ln(-5) = NaN`, which fails both `< 3` and `> 6` checks and outputs `NaN (moderate risk)`. | Enforce `Number.isFinite(dose) && dose > 0` for both visual validation and `Submit` button gating. |
| **Rounding vs. Threshold Boundary (`2.996` or `6.004`)** | A raw score of `2.996` satisfies `< 3` (`low risk`) but formats via `.toFixed(2)` as `3.00`, displaying `3.00 (low risk)` despite the legend stating `3-6, moderate risk`. | Either document that unrounded values govern risk tiers, or evaluate thresholds against the 2-decimal rounded value (`Math.round(score * 100) / 100`). |
