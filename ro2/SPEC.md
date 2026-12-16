# Rule-of-Two (RO2): functional specification

Tool: Rule-of-Two (RO2) · Route: /ro2 · Updated: 2026-12-16 · Status: Draft

This spec follows the [LTKB Toolbox specification standard](../docs/spec-standard.md). Page frame, navigation, appearance, accessibility, browser support and deployment come from the toolbox and are not repeated here.

## 1. Overview

RO2 is a client-side, read-only scientific visualisation for the Liver Toxicity Knowledge Base (LTKB). It plots about 500 marketed drugs on a scatter plot:

- **X:** daily dose in mg, on a logarithmic scale.
- **Y:** lipophilicity (calculated logP), on a linear scale from −10 to +10.

Each drug is marked by its vDILI class: **Most-DILI-Concern** or **No-DILI-Concern**.

The "Rule-of-Two" says that drugs with **daily dose ≥ 100 mg AND logP ≥ 3** have a significantly higher risk of drug-induced liver injury (DILI). The plot therefore shows a movable pair of threshold lines, defaulting to dose = 100 mg and logP = 3. It marks the upper-right region, where both rules are triggered.

Users can also plot their own hypothetical drug (dose, logP, optional name). The marker shows whether it falls in the marked region.

**Users:** researchers and reviewers exploring how dose and lipophilicity relate to DILI concern.

**Standalone:** the tool works without any other toolbox tool and shares no data or state with them.

**In scope:** the plot, thresholds, hover details, links to drug detail pages, user-defined drugs, reset and references.

**Out of scope for this version:**

- Per-drug reactive-metabolite data
- Legend toggling, and point selection beyond the persistent highlights in section 4.3
- Saving state, or keeping state in the URL
- Building the drug detail page. It is supplied separately (section 4.4)
- Sharing data or state with other toolbox tools

## 2. Data and terms

### 2.1 Terms

| Term | Meaning |
| --- | --- |
| Rule-of-Two | Daily dose ≥ 100 mg and logP ≥ 3 together indicate higher DILI risk |
| Threshold | The dose and logP values that divide the plot into regions. Defaults: dose 100 mg (plotted x = 2) and logP 3 |
| High-risk region | The region where dose ≥ threshold dose and logP ≥ threshold logP |
| Plotted x | log10 of the daily dose |
| User drug | A hypothetical drug the user adds to the plot |

### 2.2 Dataset

One JSON document with a top-level `Drugs` array, supplied as a static read-only file (`data.json`). Each record has these fields:

| Field | Type | Meaning | Used for |
| --- | --- | --- | --- |
| `LTKBID` | integer | Unique drug id | Detail-page link |
| `Name` | string | Lower-case drug name, unique | Tooltip |
| `DOSE` | number | Maximum recommended daily dose in mg (> 0 when present) | X coordinate |
| `ALOGP` | number | Calculated logP (may be negative) | Y coordinate |
| `vDILI` | string | `"vMost-DILI-Concern"` or `"vNo-DILI-Concern"` | Class |

Other fields may be present, such as a zero-padded display id and a reactive-metabolite flag. They are not used.

The reference dataset has 504 records: 192 Most-DILI and 312 No-DILI.

Example record: `{ "LTKBID":1564, "Name":"mitotane", "DOSE":10000, "ALOGP":5.745, "vDILI":"vNo-DILI-Concern" }`

### 2.3 Missing values

- **RO-01 Must:** the number **−99999** in `DOSE` or `ALOGP` means "not available". Such a drug is kept in its class but is never drawn or hit-tested. The sentinel is treated explicitly as missing, rather than relying on side effects of the log transform.

In the reference dataset, 170 of 504 records have a missing dose. A further record (`ferumoxsil`) has a missing logP. A few valid records have logP outside ±10 and are never visible: sucralfate, colistimethate, secretin and phytonadione.

### 2.4 Loading

- **RO-02 Must:** the dataset is fetched once when the tool opens.
- **RO-03 Must:** if loading fails, a visible error message replaces the plot data. Without data, the plot shows only the threshold lines and the crosshair stays unlocked.

### 2.5 Classification and coordinates

For each record, in file order:

- **RO-04 Must:** match `vDILI` case-insensitively by substring. A value containing `MOST-DILI` goes to the Most-DILI class. A value containing `NO-DILI` goes to the No-DILI class. Anything else, including null, is ignored.
- **RO-05 Must:** plotted **x = log10(DOSE)** and **y = ALOGP**. Keep the raw dose and logP for tooltip text.
- **RO-06 Must:** each class keeps its drug fields (id, name, raw values, plotted coordinates) aligned by index. Hit-testing resolves the right drug even when earlier points are not drawable.
- **RO-07 Must:** a point is drawable only if both coordinates are finite and inside the fixed axis ranges (section 3.1). Points outside the range are skipped, not clamped to the edge.

### 2.6 Reference statistics

Visible points means valid dose, valid logP, and logP within [−10, 10]. Dose range is never a constraint.

| | Most-DILI | No-DILI | Total |
| --- | --- | --- | --- |
| Visible points | 166 | 163 | **329** |
| Upper-right (dose ≥ 100 & logP ≥ 3) | 71 | 9 | 80 |
| Upper-left (dose < 100 & logP ≥ 3) | 15 | 47 | 62 |
| Lower-right (dose ≥ 100 & logP < 3) | 64 | 55 | 119 |
| Lower-left | 16 | 52 | 68 |

Several drugs have dose exactly 100, and they count as "≥ 100". No drug has logP exactly 3. The tool does not need to display these counts.

- **RO-08 May:** show "329 of 504 plotted" near the plot, because a third of the dataset is missing a dose.

## 3. Plot

Any rendering technology is acceptable.

- **RO-09 Must:** the plot layers its elements so that, from bottom to top, the order is: grid, threshold lines, Most-DILI points, No-DILI points, user drugs, high-risk region marking, crosshair and highlight rings. The marking of the high-risk region lies over the points without hiding them.
- **RO-10 Must:** the crosshair and highlight rings update smoothly as the pointer moves, without redrawing the whole plot.

### 3.1 Axes

- **RO-11 Must:** both ranges are fixed and not auto-scaled.
- **RO-12 Must:** the X axis shows log10(dose) on a plain linear axis from **−3 to 5.8**. It is not a true logarithmic axis. Its title is `daily dose (mg)`.
- **RO-13 Must:** the X axis has one tick per integer from −3 to 5, labelled with the dose it stands for:

  | tick | −3 | −2 | −1 | 0 | 1 | 2 | 3 | 4 | 5 |
  | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
  | label | `0.001` | `0.01` | `0.1` | `1.0` | `10.0` | `100.0` | `1000.0` | `10000.0` | blank |

- **RO-14 Must:** the Y axis shows logP from **−10 to 10**, with ticks every 2 (−10, −8, …, 0, …, 10) shown as plain integers. Its title is `lipophilicity (measured by logP)`, placed alongside the axis and reading bottom to top.
- **RO-15 Must:** a grid sits beneath the data, aligned to the ticks.

### 3.2 Threshold lines

- **RO-16 Must:** two dashed lines show the thresholds. They are not interactive and not in the legend.
- **RO-17 Must:** the vertical line runs from (thresholdX, −10) to (thresholdX, 10). The horizontal line runs from (−3, thresholdY) to (5.8, thresholdY).
- **RO-18 Must:** the default position is X = 2 (dose 100 mg) and Y = 3. The lines move whenever the threshold changes (section 4.1).

### 3.3 Point classes

| Class | Legend text | Marker | Distinguished by |
| --- | --- | --- | --- |
| Most-DILI | ᵛMost-DILI Concern (superscript "v") | Small circle | Red hue |
| No-DILI | ᵛNo-DILI Concern | Small circle | Green hue |
| User drug | none | Diamond, larger than the circles | Blue hue, or magenta when in the high-risk region (section 5) |

- **RO-19 Must:** points have no connecting lines.
- **RO-20 Must:** the classes are told apart by more than colour alone. The legend, the tooltip and, for user drugs, the tooltip text together make each point's class and region clear without relying on hue.
- **RO-21 Should:** each point marker is slightly lifted from the plot so overlapping points remain distinguishable.

### 3.4 Legend

- **RO-22 Must:** a legend sits inside the plot, in a single column, with entries from top to bottom: Most-DILI, No-DILI. Each entry has a swatch matching its class, then the label.
- **RO-23 Must:** the legend is not interactive and does not hide the data it overlaps.

### 3.5 High-risk region marking

- **RO-24 Must:** a translucent marking covers the rectangle from the vertical threshold line to the right edge of the grid, and from the top edge of the grid down to the horizontal threshold line.
- **RO-25 Must:** the marking is repainted whenever the threshold changes or a user drug is added.
- **RO-26 Must:** thresholds are clamped to the grid when drawing, so the marked rectangle is never distorted.

### 3.6 Crosshair

- **RO-27 Must:** the crosshair is a vertical and a horizontal line, each spanning the full grid, visibly distinct from the dashed threshold lines.
- **RO-28 Must:** when locked, it sits at the threshold position, over the dashed lines, and ignores pointer movement.
- **RO-29 Must:** when unlocked, it follows the pointer, clamped to the grid, and disappears when the pointer leaves the plot.

## 4. Interactions

### 4.1 Threshold and crosshair state

State: `thresholdX` (log10 dose, default 2), `thresholdY` (logP, default 3) and `locked` (boolean).

| State | What shows | Entered by |
| --- | --- | --- |
| **LOCKED** | Crosshair fixed at the threshold. Dashed lines and region marking at the threshold. The unlock control shows its locked state. | Initial data load. A plot click while UNLOCKED. |
| **UNLOCKED** | Crosshair follows the pointer. Dashed lines and region marking stay at the last threshold. The unlock control shows its unlocked state. | Using the unlock control while LOCKED. |

- **RO-30 Must:** a single unlock control, with an accessible name such as "Move thresholds", switches from LOCKED to UNLOCKED. Its two states are visibly and programmatically distinct. Using it while UNLOCKED does nothing.
- **RO-31 Must:** on load, the plot first shows only the two threshold lines at the defaults. When data arrives, the points are added, the region is marked, and the crosshair locks at (2, 3).
- **RO-32 Must:** clicking the plot grid while UNLOCKED sets thresholdX and thresholdY to the clicked axis coordinates, which are continuous and not snapped. It then locks the crosshair there, restores the control's locked state, moves the dashed lines and repaints the region. This click never opens a drug page.
- **RO-33 Must:** clicks outside the grid (margins, axis labels) are ignored.
- **RO-34 Must:** clicking the plot while LOCKED, with a data point within the pick distance, opens that drug's page (section 4.4). Otherwise nothing happens. The threshold never changes on a locked click.
- **RO-35 Must:** moving the thresholds never opens a drug page, and clicking a point never moves the thresholds.
- **RO-36 Should:** the threshold can also be set by typing dose and logP values, as a keyboard alternative to clicking the plot.

### 4.2 Hover

Pointer movement over the plot is always active.

- **RO-37 Must:** find the nearest drawable point within the **pick distance**, measured in screen pixels. The pick distance is a small fixed tolerance, default 10 px. Search all point classes, including user drugs. Threshold lines are never hit.
- **RO-38 Must:** on a tie, user points beat No-DILI, and No-DILI beats Most-DILI.
- **RO-39 Must:** if a point is found, show a **highlight ring** (section 4.3) and a **tooltip**.
- **RO-40 Must:** if none is found, or the pointer leaves the plot, hide the tooltip immediately and clear any hover-only ring.

**Tooltip**

- **RO-41 Must:** the text is `<name>(DD=<dose> mg, logP=<logp>)`, with no space between the name and the parenthesis. Example: `mitotane(DD=10000 mg, logP=5.745)`.
- **RO-42 Must:** `<dose>` and `<logp>` are the original values, not log-transformed. Print them as plain numbers with no trailing zeros and no rounding (`12.5`, `0.001`, `-8.67`). For user drugs, use the values as typed.
- **RO-43 Must:** the tooltip is anchored beside the data point, not the pointer, and stays within the plot.
- **RO-44 Should:** the same tooltip text is available when a point is focused by keyboard.

### 4.3 Highlight ring

- **RO-45 Must:** the ring is an outline, not a fill. It is centred on the point, has the same shape as the marker (a diamond for user drugs), is clearly larger than the marker, and is a translucent version of the class hue.
- **RO-46 Must:** a hover ring disappears when the pointer leaves the point.
- **RO-47 Must:** clicking any point, in either lock state, makes its ring **permanent**. Permanent rings accumulate until RESET.

### 4.4 Drug detail page

- **RO-48 Must:** clicking a Most-DILI or No-DILI point while LOCKED opens `{detailUrl}?id={LTKBID}` in a **new tab**, but only when LTKBID > 0. The new tab does not give the target page access to the opener.
- **RO-49 Must:** `detailUrl` is configurable. The default is `index_drug.html`. The detail page is supplied separately and is not part of this spec.
- **RO-50 Must:** clicking a user drug opens nothing.

## 5. User-defined drug

The inputs are Daily Dose (mg), logP and Name, with the actions **GO** and **RESET**.

- **RO-51 Must:** both actions are labelled exactly `GO` and `RESET`. The three inputs are initially empty.
- **RO-52 Must:** validation: dose must be a number > 0, and logP must be a number. Otherwise show a short inline message near the inputs and add nothing. Whitespace around values may be trimmed.
- **RO-53 Must:** the point is x = log10(dose), y = logP. The typed strings are kept for the tooltip.
- **RO-54 Must:** if the name is empty, use `NewDrug`.
- **RO-55 Must:** the drug is marked as **in the high-risk region** if x ≥ thresholdX **and** y ≥ thresholdY (both inclusive, against the *current* thresholds). Otherwise it is marked as **outside**. The two marks are visibly distinct (magenta and blue in the shared design) and are told apart by more than hue alone.
- **RO-56 Must:** the mark is fixed at creation and is not recomputed if thresholds move later.
- **RO-57 Must:** a user drug is a diamond with no legend entry and no drug-page link.
- **RO-58 Must:** each GO adds another diamond. Earlier ones remain. Later ones are drawn on top.
- **RO-59 Must:** after adding, redraw the plot and repaint the region marking. The inputs are not cleared. The lock state is unchanged.
- **RO-60 Should:** a valid number outside the axis range (dose outside 10^−3 … 10^5.8 mg, or logP outside −10 … 10) is accepted but not drawn, because points are never clamped. A subtle note such as "outside plotted range" tells the user.
- **RO-61 Must:** RESET clears the three inputs, removes all user drugs, clears all permanent highlight rings, and returns the thresholds to (2, 3) in the LOCKED state. It redraws the plot and the region marking. Reloading the tool is an acceptable implementation.

## 6. Static content

- **RO-62 Must:** the tool's display name is `Rule-of-Two (RO2)`.
- **RO-63 Must:** in order, the tool shows the inputs and actions, the unlock control, the plot, the logP help text and the references.
- **RO-64 Must:** the logP help text reads:

  > **LogP calculation:** STEP 1: Convert chemical structure into SMILES code (SMILES translator)
  > STEP 2: Calculate logP using the converted SMILES code (logP calculation)

  "SMILES translator" links to `http://pubchem.ncbi.nlm.nih.gov/edit2/index.html`. "logP calculation" links to `http://www.vcclab.org/web/alogps/`. Both open in a new tab.

- **RO-65 Must:** the references block is headed "Reference:" and lists three items. Each ends with a link labelled **Abstract** that opens in a new tab.

  1. Chen, M., Borlak, J. and Tong, W. High lipophilicity and high daily dose of oral medications are associated with significant risk for drug-induced liver injury. Hepatology, 2013 58(1):388-396. → `http://www.ncbi.nlm.nih.gov/pubmed/?term=23258593`
  2. Kaplowitz, N., Avoiding idiosyncratic DILI: Two is better than one. Hepatology, 2013. 58(1): 15-17. → `http://www.ncbi.nlm.nih.gov/pubmed/23390057`
  3. Mishra, P., Chen, M., Direct-Acting Antivirals for Chronic Hepatitis C: Can Drug Properties Signal Potential for Liver Injury? Gastroenterology, 2017, 152(6), 1270-1274. → `https://www.ncbi.nlm.nih.gov/pubmed/28327365`

## 7. Errors and user feedback

| Situation | What the user sees |
| --- | --- |
| Dataset fails to load | A visible error message in place of the data. Threshold lines still show. |
| GO with a non-numeric dose or logP, or dose ≤ 0 | A short inline message. Nothing is added. |
| GO with a valid value outside the plotted range | The drug is accepted but not drawn, with an "outside plotted range" note. |
| Click on the plot margins or axis labels | Nothing. |
| Click on empty plot space while LOCKED | Nothing. |

## 8. Non-functional requirements

- **RO-66 Must:** the tool has no backend, persistence, authentication, URL state or analytics. The only runtime data is the one static JSON dataset.
- **RO-67 Must:** the plot handles about 330 points plus a handful of user drugs without perceptible lag.
- **RO-68 Must:** the plot is drawn at the size the shared design gives it, and redraws correctly if that size changes.

## 9. Acceptance criteria

1. The tool's name is `Rule-of-Two (RO2)`. The inputs, unlock control, plot, logP help text and references appear in that order with the texts above.
2. On load with the reference dataset, 329 points are visible (166 Most-DILI, 163 No-DILI). Dashed lines sit at dose = 100 and logP = 3, with the crosshair over them. The upper-right region is marked. The legend shows the two entries.
3. X tick labels read `0.001, 0.01, 0.1, 1.0, 10.0, 100.0, 1000.0, 10000.0`, then a blank label at the last tick. Y ticks run from −10 to 10 in steps of 2. Both axis titles are as specified, and the Y title reads bottom to top.
4. Hovering within the pick distance of a point shows the tooltip `name(DD=… mg, logP=…)` with raw values, and a translucent ring.
5. While LOCKED, clicking a point opens `{detailUrl}?id=<LTKBID>` in a new tab. Clicking empty space does nothing and does not move the thresholds.
6. Using the unlock control makes the crosshair follow the pointer and shows the unlocked state. Clicking the plot moves the thresholds there, so the dashed lines, region marking and crosshair all move. It then locks again, restores the locked state, and opens no page.
7. Entering `500` and `4.5` with name `X` and pressing GO adds a diamond marked as in the high-risk region, with tooltip `X(DD=500 mg, logP=4.5)`. Entering `10` and `1` adds a diamond marked as outside. An empty name gives `NewDrug`.
8. Entering dose `0.0001` or logP `50` draws nothing, with at most an out-of-range note. Non-numeric input is rejected with a message. Pressing GO twice leaves both diamonds.
9. RESET empties the inputs, removes user drugs and permanent rings, and restores the default locked thresholds.
10. Counting points by the default thresholds reproduces the section 2.6 quadrant counts, with dose = 100 counting as "≥ 100".
11. Tooltip numbers have no trailing zeros (`-8.67`, not `-8.670`).
12. If the data fails to load, a visible error message appears.

## 10. Open questions and future additions

### Open questions

- How does the plot meet Section 508 / WCAG 2.1 AA, given that points are only reachable by pointer? RO-36 and RO-44 give a keyboard route to thresholds and tooltips. A table of the plotted drugs is a possible non-visual alternative. Needs a decision.
- Which page serves as the drug detail page in the unified toolbox? It could be a LTKB detail page outside the toolbox, or a future toolbox tool.

### Future additions

None of these have been requested.

- Per-drug reactive-metabolite data on the plot.
- Counts of drugs per region, shown for the current thresholds.
