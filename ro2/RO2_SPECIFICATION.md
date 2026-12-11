# Rule-of-Two (RO2) — Feature Specification

This document describes the features, behaviour and visual style of the RO2 application. It is meant to be built
feature by feature, in any technology stack. It does not depend on any existing code or assets. The one exception is the
drug dataset, which must be supplied separately (§2).

Pixel values give the intended look. They are targets, not requirements to match exactly.

---

## 1. Product overview

RO2 is a single-page, client-side, read-only scientific visualisation built for the Liver Toxicity Knowledge Base (LTKB).
It plots about 500 marketed drugs on a scatter plot:

- **X:** daily dose in mg, on a logarithmic scale.
- **Y:** lipophilicity (calculated logP), on a linear scale from −10 to +10.

Each drug is coloured by its vDILI class: **Most-DILI-Concern** (red) or **No-DILI-Concern** (green).

The "Rule-of-Two" says that drugs with **daily dose ≥ 100 mg AND logP ≥ 3** have a significantly higher risk of
drug-induced liver injury (DILI). The chart therefore shows a movable pair of threshold lines, defaulting to dose = 100 mg
and logP = 3. It shades the upper-right quadrant, where both rules are triggered.

Users can also plot their own hypothetical drug (dose, logP, optional name) as a diamond marker. The marker's colour shows
whether it falls in the shaded quadrant.

There is no backend, persistence, authentication, URL state or analytics. The only runtime data is one static JSON dataset
loaded at page start. The page is a fixed-width desktop layout and is not responsive.

---

## 2. Data

### 2.1 Format
One JSON document with a top-level `Drugs` array. Each record has these fields:

| Field | Type | Meaning | Used for |
|---|---|---|---|
| `LTKBID` | integer | Unique drug id | Detail-page link |
| `Name` | string | Lower-case drug name, unique | Tooltip |
| `DOSE` | number | Maximum recommended daily dose in mg (> 0 when present) | X coordinate |
| `ALOGP` | number | Calculated logP (may be negative) | Y coordinate |
| `vDILI` | string | `"vMost-DILI-Concern"` or `"vNo-DILI-Concern"` | Series / colour |

Other fields may be present, such as a zero-padded display id and a reactive-metabolite flag. They are not used.

The reference dataset has 504 records: 192 Most-DILI and 312 No-DILI.

Example record:
`{ "LTKBID":1564, "Name":"mitotane", "DOSE":10000, "ALOGP":5.745, "vDILI":"vNo-DILI-Concern" }`

### 2.2 Missing values
The number **−99999** in `DOSE` or `ALOGP` means "not available". Such a drug is kept in its series but is never drawn or
hit-tested. Treat the sentinel explicitly as missing, rather than relying on side effects of the log transform.

In the reference dataset, 170 of 504 records have a missing dose. A further record (`ferumoxsil`) has a missing logP. A
few valid records have logP outside ±10 and are never visible: sucralfate, colistimethate, secretin and phytonadione.

### 2.3 Loading
Fetch the dataset once at page start, with no loading indicator needed. If loading fails, show a visible error message in
the plot area. Without data, the chart shows only the threshold lines and the crosshair stays unlocked.

### 2.4 Classification and coordinates
For each record, in file order:
- Match `vDILI` case-insensitively by substring. A value containing `MOST-DILI` goes to the Most-DILI group. A value containing
  `NO-DILI` goes to the No-DILI group. Anything else, including null, is ignored.
- Plotted **x = log10(DOSE)** and **y = ALOGP**. Keep the raw dose and logP for tooltip text.
- Each group keeps its drug fields (id, name, raw values, plotted coordinates) aligned by index. Hit-testing must resolve
  the right drug even when earlier points are not drawable.
- A point is drawable only if both coordinates are finite and inside the fixed axis ranges (§4). Points outside the range are
  skipped, not clamped to the edge.

### 2.5 Acceptance statistics (reference dataset)
Visible points means valid dose, valid logP, and logP within [−10, 10]. Dose range is never a constraint.

| | Most-DILI | No-DILI | Total |
|---|---|---|---|
| Visible points | 166 | 163 | **329** |
| Upper-right (dose ≥ 100 & logP ≥ 3) | 71 | 9 | 80 |
| Upper-left (dose < 100 & logP ≥ 3) | 15 | 47 | 62 |
| Lower-right (dose ≥ 100 & logP < 3) | 64 | 55 | 119 |
| Lower-left | 16 | 52 | 68 |

Several drugs have dose exactly 100, and they count as "≥ 100". No drug has logP exactly 3. The app does not display these
counts. Optionally show "329 of 504 plotted" near the chart, because a third of the dataset is missing a dose.

---

## 3. Page layout and static content

Page title: **`Rule-of-Two (RO2)`**. The page background is plain white.

### 3.1 Global style
- Font stack: Helvetica, Arial, sans-serif, 18 px with line-height 1.5.
- Links are #069, and #28b on hover.
- Buttons use an 18 px font with 1 px 7 px padding. Inputs use an 18 px font.
- Paragraphs have a 10 px top margin.

### 3.2 Vertical structure (top to bottom)
1. **Header:** a centred block 900 px wide. The heading reads "Rule-of-Two (RO2)" in 42 px bold black, with a 10 px left margin
   and 15 px top margin.
2. **Content area:** 880 px wide with 10 px padding, centred. It holds the main card, then the references block.
3. **Footer:** centred, 12 px, colour #999. Text: `NCTR Bioinformatics Group – Copyright © 2010 - 2015`.

### 3.3 Main card
- Fixed size **1200 × 1000 px**, centred, with margin 15 px auto 30 px.
- Padding is 20 px top, 15 px right, 15 px bottom and 15 px left.
- 1 px solid #ddd border. The background is white, with a 50 px gradient from #f6f6f6 to #fff at the top.
- Drop shadow: `0 3px 10px rgba(0,0,0,0.15)`.

Children in order:

**a) Input row**, indented by about 6 spaces:
`Daily Dose(mg):` [text box, about 6 characters wide] `logP:` [text box, 6 chars] `Name:` [text box, 8 chars] **GO** **RESET**
- Plain text boxes, initially empty, with no placeholder.
- Button labels are exactly `GO` and `RESET`.

**b) Toolbar:** a block 80 % of the card width with right-aligned content. It holds one icon button, a crosshair/reticle
icon displayed at 18 × 18 px with drop shadow `0 2px 1px rgba(50,50,50,0.75)`. The icon needs two visual states, locked
and unlocked (§5.1).

**c) Plot area:** 90 % of the card's content width × 80 % of its content height (about 1051 × 770 px). Base font is
14 px with line-height 1.2. It hosts the chart (§4).

**d) LogP help paragraph:**
> **LogP calculation:** STEP 1: Convert chemical structure into SMILES code (SMILES translator)
> STEP 2: Calculate logP using the converted SMILES code (logP calculation)

STEP 2 sits on a second line, indented under STEP 1's text. "SMILES translator" links to
`http://pubchem.ncbi.nlm.nih.gov/edit2/index.html`. "logP calculation" links to `http://www.vcclab.org/web/alogps/`.
Both links open in a new tab.

### 3.4 References block
A paragraph with "**Reference:**" in bold, then three items. Each item ends with `&nbsp;` and a link labelled **Abstract**
that opens in a new tab.

1. Chen, M., Borlak, J. and Tong, W. High lipophilicity and high daily dose of oral medications are associated with significant risk for drug-induced liver injury. Hepatology, 2013 58(1):388-396. → `http://www.ncbi.nlm.nih.gov/pubmed/?term=23258593`
2. Kaplowitz, N., Avoiding idiosyncratic DILI: Two is better than one. Hepatology, 2013. 58(1): 15-17. → `http://www.ncbi.nlm.nih.gov/pubmed/23390057`
3. Mishra, P., Chen, M., Direct-Acting Antivirals for Chronic Hepatitis C: Can Drug Properties Signal Potential for Liver Injury? Gastroenterology, 2017, 152(6), 1270-1274. → `https://www.ncbi.nlm.nih.gov/pubmed/28327365`

---

## 4. Chart

Any rendering technology is fine (canvas, SVG, native). The required z-order, bottom to top, is: grid → threshold lines →
Most-DILI points → No-DILI points → user diamonds → grey quadrant shading → red crosshair and highlight rings. The overlay
elements (crosshair, rings) must update smoothly on mouse movement, ideally throttled to about 60 Hz, without redrawing the
whole chart.

### 4.1 Axes
Both ranges are fixed and not auto-scaled.

**X axis (bottom):** shows log10(dose) on a plain linear axis from **−3 to 5.8**. Do not use a true log axis.
- Title: `daily dose (mg)`, 12 px Verdana/Arial/Helvetica/Tahoma/sans-serif, black, 15 px below the tick labels.
- One tick per integer from −3 to 5. Labels:

| tick | label |
|---|---|
| −3 | `0.001`, shifted right with about 8 leading spaces so it clears the Y axis |
| −2 | `0.01` |
| −1 | `0.1` |
| 0 | `1.0` |
| 1 | `10.0` |
| 2 | `100.0` |
| 3 | `1000.0` |
| 4 | `10000.0` |
| 5 | blank (no visible label at the right-most tick) |

**Y axis (left):** logP from **−10 to 10**.
- Title: `lipophilicity (measured by logP)`, same font, size and colour as the X title. It is rotated 90° counter-clockwise
  (reads bottom to top), 5 px from the labels.
- Ticks every 2 (−10, −8, …, 0, …, 10), shown as plain integers.

### 4.2 Grid
- Grid lines sit beneath the data. Both axis borders are 2 px #545454.
- Tick labels are 14 px sans-serif in #545454. Tick lines are a light, translucent version of the same colour.
- The plot background is transparent. Labels sit 5 px from the axis, and the margin around the axes is 8 px.

### 4.3 Threshold lines
Two dashed lines are drawn as plain lines with no markers. They are not interactive and not in the legend.
- Colour #000000, 1 px wide, dash pattern 5 px on / 5 px off.
- Vertical line: from (thresholdX, −10) to (thresholdX, 10). Horizontal line: from (−3, thresholdY) to (5.8, thresholdY).
- Default position is X = 2 (dose 100 mg) and Y = 3. They move whenever the threshold changes (§5.1).

### 4.4 Point series

| Series | Legend text | Colour | Marker | Radius | Outline | Fill |
|---|---|---|---|---|---|---|
| Most-DILI | `ᵛMost-DILI Concern` (superscript "v") | `#cc0000` | circle | 2 px | 1 px | same as colour |
| No-DILI | `ᵛNo-DILI Concern` | `#007700` | circle | 2 px | 1 px | same as colour |
| User drug | none | `#0000cc` or `#ff00ff` (§6) | diamond, with the same area as a circle of radius 6 | 6 px | 2 px | same as colour |

- Points have no connecting lines.
- Each point marker has a faint drop shadow (about 3 px, 10 % black).

### 4.5 Legend
- Placed top-right inside the grid with a 5 px margin, in a single column.
- It has a semi-transparent (about 85 %) white-ish background.
- Each entry is a small colour swatch with a #ccc border, followed by the label.
- Entries from top to bottom: Most-DILI (red), No-DILI (green). It is not interactive.

### 4.6 Quadrant shading
- Fill `rgba(204,204,204,0.4)`, with no outline.
- Covers the rectangle from the vertical threshold line to the right edge of the grid, and from the top edge of the grid
  down to the horizontal threshold line. Points inside appear slightly greyed because the shading is painted over them.
- Redrawn whenever the threshold changes or a user drug is added.
- Thresholds are always clamped to the grid for drawing, so the rectangle is never distorted.

### 4.7 Red crosshair (overlay)
- A vertical and a horizontal line, each spanning the full grid. Colour `rgba(170,0,0,0.80)`, 1 px wide, drawn on half-pixel
  offsets so they stay crisp.
- Locked: fixed at the threshold position, drawn over the dashed black lines. It is unaffected by mouse movement.
- Unlocked: follows the mouse, clamped to the grid, and disappears when the mouse leaves the plot.

---

## 5. Interactions

### 5.1 Threshold / crosshair state machine
State: `thresholdX` (log10 dose, default 2), `thresholdY` (logP, default 3) and `locked` (boolean).

| State | Visual | Entered by |
|---|---|---|
| **LOCKED** | Red crosshair fixed at the threshold. Dashed lines and shading at the threshold. Icon in locked state. | Initial data load. A plot click while UNLOCKED. |
| **UNLOCKED** | Red crosshair follows the mouse. Dashed lines and shading stay at the last threshold. Icon in unlocked state. | Clicking the toolbar icon while LOCKED. |

- **Initial load:** the chart first shows only the two threshold lines at the defaults. When data arrives, the two point
  series are added, the shading is painted, and the crosshair locks at (2, 3).
- **Clicking the icon while LOCKED:** switches to UNLOCKED. The icon must change to a visibly distinct unlocked state, for example
  a different icon or a highlighted/pressed style. Clicking it while UNLOCKED does nothing.
- **Clicking the plot grid while UNLOCKED:** sets thresholdX and thresholdY to the clicked axis coordinates, which are
  continuous and not snapped. It then locks the crosshair there, restores the icon, moves the dashed lines, and repaints the
  shading. This click never opens a drug page.
  Clicks outside the grid (margins, axis labels) are ignored.
- **Clicking the plot while LOCKED:** if a data point is within 10 px, open the drug page (§5.4). Otherwise do nothing.
  The threshold never changes on a locked click.

Moving the thresholds never opens a drug page, and clicking a point never moves the thresholds.

### 5.2 Hover
Pointer movement over the plot, always active:
- Find the nearest drawable point within a **10 px** Euclidean radius, measured in screen pixels. Search all point series,
  including user diamonds. Threshold lines are never hit.
- On a tie, user points beat No-DILI, and No-DILI beats Most-DILI.
- If a point is found, draw a **highlight ring** (§5.3) and show a **tooltip**.
- If none is found, or the mouse leaves the plot, hide the tooltip immediately, with no fade-out, and clear any hover-only ring.

**Tooltip**
- Text is `<name>(DD=<dose> mg, logP=<logp>)`, with no space between the name and the parenthesis. Example:
  `mitotane(DD=10000 mg, logP=5.745)`.
- `<dose>` and `<logp>` are the original values, not log-transformed. Print them as plain numbers with no trailing zeros
  and no rounding (`12.5`, `0.001`, `-8.67`). For user drugs, use the values as typed.
- The box's top-left corner is at (point's pixel x + 5, point's pixel y + 5). It is anchored to the data point, not the mouse.
- Style: absolutely positioned, 1 px solid #fdd border, 2 px padding, background #fee, 80 % opacity. It fades in over 200 ms.

### 5.3 Highlight ring
- The ring is stroked, not filled. It is centred on the point and has the same shape as the marker (a diamond for user points).
- Outer radius is 1.5 × (marker radius + outline/2). Stroke width is (marker radius + outline/2).
- Colour is the series colour at 50 % alpha.
- A hover ring disappears when the pointer leaves the point.
- **Clicking** any point, in either lock state, makes its ring **permanent**. Permanent rings accumulate until RESET.

### 5.4 Opening the drug detail page
Clicking a Most-DILI or No-DILI point while LOCKED opens `{detailUrl}?id={LTKBID}` in a **new tab**, but only when LTKBID > 0.
`detailUrl` is configurable, with default `index_drug.html`, so the detail page needs to be provided separately. Clicking
user-drawn diamonds does nothing.

---

## 6. User-defined drug (GO)

The three inputs are Daily Dose (mg), logP and Name.

1. **Validation:** the dose must be a number > 0, and logP must be a number. Otherwise show a short inline message near the input
   row and add nothing. Whitespace around values may be trimmed.
2. **Point:** x = log10(dose), y = logP. Keep the typed strings for the tooltip.
3. **Name:** if the name is empty, use `NewDrug`.
4. **Colour**, fixed at creation:
   - **Magenta `#ff00ff`** if x ≥ thresholdX **and** y ≥ thresholdY (both inclusive, against the *current* thresholds).
   - Otherwise **blue `#0000cc`**.
   - The colour is not recomputed if thresholds move later.
5. **Marker:** a diamond, per §4.4, with no legend entry and no drug-page link.
6. **Accumulation:** each GO press adds another diamond. Earlier ones remain. Later ones are drawn on top.
7. **After adding:** redraw the chart and repaint the shading. The input boxes are not cleared. The lock state is unchanged.
8. **Out-of-range values:** a valid number outside the axis range (dose outside 10^−3 … 10^5.8 mg, or logP outside −10 … 10)
   is accepted but not drawn, because points are never clamped. A subtle note such as "outside plotted range" is
   recommended.

## 7. RESET

Clear the three input boxes, remove all user diamonds, clear all permanent highlight rings, and return the thresholds to
(2, 3) in the LOCKED state. Redraw the chart and the shading. Reloading the page is an acceptable implementation.

---

## 8. Acceptance checklist

1. The page title is `Rule-of-Two (RO2)`. Header, input row, toolbar icon, chart, logP-help paragraph, references block and
   footer appear in that order with the texts above.
2. On load with the reference dataset: 329 points are visible (166 red, 163 green). Dashed black lines sit at dose = 100 and
   logP = 3, with red crosshair lines drawn over them. The upper-right region is shaded light grey. The legend shows the two
   entries top-right.
3. X ticks read `0.001, 0.01, 0.1, 1.0, 10.0, 100.0, 1000.0, 10000.0`, then a blank label at the last tick. Y ticks run from −10
   to 10 in steps of 2. Both axis titles are as specified, and the Y title is rotated.
4. Hovering within 10 px of a point shows the tooltip `name(DD=… mg, logP=…)` with raw values, and a translucent ring.
5. While LOCKED, clicking a point opens `{detailUrl}?id=<LTKBID>` in a new tab. Clicking empty space does nothing and does not
   move the thresholds.
6. Clicking the toolbar icon makes the red lines follow the mouse and shows the unlocked icon. Clicking the plot moves the
   thresholds there, so the dashed lines, shading and red lines all move. It then locks again, restores the icon, and opens no page.
7. Entering `500` and `4.5` with name `X` and pressing GO draws a **magenta** diamond with tooltip `X(DD=500 mg, logP=4.5)`.
   Entering `10` and `1` draws a **blue** diamond. An empty name gives `NewDrug`.
8. Entering dose `0.0001` or logP `50` draws nothing visible, with at most an out-of-range note. Non-numeric input is rejected
   with a message. Pressing GO twice leaves both diamonds.
9. RESET empties the inputs, removes user diamonds and permanent rings, and restores the default locked thresholds.
10. Counting points by the default thresholds reproduces the §2.5 quadrant counts, with dose = 100 counting as "≥ 100".
11. Tooltip numbers have no trailing zeros (`-8.67`, not `-8.670`).
12. If the data fails to load, a visible error message appears.

---

## 9. Implementation notes

- **Capabilities needed:** 2-D drawing, a text layer for tick labels with a rotated axis title, per-pixel hit-testing with a
  10 px radius, one HTTP GET of a JSON file, opening a URL in a new tab, and native text inputs and buttons.
- **Scale:** at most about 330 points plus a handful of user diamonds, so performance is not a concern.
- **Fixed layout:** the 1200 × 1000 px card is not responsive, and the plot is drawn once at its load-time size.
- **Out of scope:** per-drug reactive-metabolite data, browser-specific warnings, and any legend toggling or point
  selection beyond the persistent rings in §5.3.
