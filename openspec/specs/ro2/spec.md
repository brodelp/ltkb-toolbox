# ro2 Specification

## Purpose

The Rule-of-Two (RO2) tool lets researchers and reviewers explore how a drug's daily dose and lipophilicity relate to its drug-induced liver injury concern, by plotting about 500 LTKB drugs against movable Rule-of-Two thresholds and letting a user place a hypothetical drug among them.

The source spec's drug detail links are not part of this tool. Requirements RO-48 (open the detail page in a new tab when a locked point is clicked), RO-49 (a configurable detail-page address) and RO-50 (a user drug opens nothing) are withdrawn, because the toolbox has no drug detail page. Clicking a point keeps its highlight ring and opens nothing. The IDs are retired and not reused.

RO-20 and RO-41 conflict on the tooltip, and RO-41 governs. RO-20 asks the tooltip to state the class in text; RO-41 fixes the tooltip's exact format, `<name>(DD=<dose> mg, logP=<logp>)`, which has no class in it, and RO-42 forbids reformatting it. The exact format wins, so the tooltip does not name the class. RO-20's tooltip clause is met instead by the marker shapes, which tell the classes apart without colour, and by the table's own Class column, which names each drug's class in words in every row; its legend and table clauses stand as written. RO-20's text is kept as it was.

## Requirements

### Requirement: RO-01 (Must) Missing values
The tool SHALL treat the number −99999 in a drug's dose or logP as "not available". Such a drug SHALL be counted in its class but SHALL NOT be drawn or hit-tested. The tool SHALL test for the sentinel explicitly rather than relying on the result of the log transform.

#### Scenario: Drug with no dose
- **WHEN** the dataset holds a drug whose dose is −99999 and whose logP is 2.5
- **THEN** the drug is not drawn, is never returned by hit-testing, and still counts in its class

#### Scenario: Drug with no logP
- **WHEN** the dataset holds the drug "ferumoxsil" with a valid dose and a logP of −99999
- **THEN** the drug is not drawn and is never returned by hit-testing

### Requirement: RO-02 (Must) Load the dataset once
The tool SHALL fetch its dataset once when the tool opens.

#### Scenario: Opening the tool
- **WHEN** a user opens `/ro2`
- **THEN** the dataset is requested once, and no further request is made while the user stays on the page

### Requirement: RO-03 (Must) Dataset fails to load
The tool SHALL show a visible error message in place of the data when the dataset cannot be loaded. The plot SHALL still show its threshold lines, and the crosshair SHALL stay unlocked.

#### Scenario: Request for the dataset fails
- **WHEN** the dataset request fails
- **THEN** the page shows a message saying the data could not be loaded, the plot shows the two threshold lines at dose 100 mg and logP 3 with no points, and the crosshair follows the pointer

### Requirement: RO-04 (Must) Classify by DILI concern
The tool SHALL assign each drug to a class by matching its DILI concern value case-insensitively on a substring: a value containing "MOST-DILI" goes to the Most-DILI class, and one containing "NO-DILI" goes to the No-DILI class. Any other value, including a missing one, SHALL be ignored.

#### Scenario: Recognised values
- **WHEN** a drug's value is `vMost-DILI-Concern` and another's is `vNo-DILI-Concern`
- **THEN** the first is in the Most-DILI class and the second is in the No-DILI class

#### Scenario: Unrecognised value
- **WHEN** a drug's DILI concern value is `Ambiguous-DILI-Concern` or is missing
- **THEN** the drug is in neither class and is not drawn

### Requirement: RO-05 (Must) Plotted coordinates
The tool SHALL plot a drug at x = log10(dose) and y = logP, and SHALL keep the drug's original dose and logP for display.

#### Scenario: Coordinates of a known drug
- **WHEN** the drug "mitotane" has a dose of 10000 mg and a logP of 5.745
- **THEN** it is plotted at x = 4 and y = 5.745, and its displayed values stay 10000 and 5.745

### Requirement: RO-06 (Must) Drug identity survives filtering
The tool SHALL keep each drug's fields together with its plotted coordinates, so that hit-testing resolves the correct drug even when drugs earlier in the dataset are not drawable.

#### Scenario: Point after a skipped drug
- **WHEN** a drug with no dose appears in the dataset immediately before "mitotane", and the user hovers over mitotane's point
- **THEN** the tooltip names mitotane, not the skipped drug

### Requirement: RO-07 (Must) Only in-range points are drawn
The tool SHALL draw a point only when both of its coordinates are finite and inside the fixed axis ranges. A point outside a range SHALL be skipped, never moved to the edge of the range.

#### Scenario: logP beyond the axis
- **WHEN** the dataset holds a drug whose logP is outside −10 to 10, such as "sucralfate"
- **THEN** no point is drawn for it and none appears at the top or bottom edge of the plot

### Requirement: RO-08 (Must) Account for the drugs that are not plotted
The tool SHALL state how many of the dataset's drugs are plotted, out of how many in all, and why the rest are not, so that neither the plot nor the table is silently partial. A third of the reference dataset has no dose.

#### Scenario: Reference dataset is loaded
- **WHEN** the reference dataset of 504 drugs is loaded, of which 329 are plotted
- **THEN** the page states that 329 of 504 drugs are plotted, and that the rest are missing a dose or a logP, or have a logP outside the plotted range

### Requirement: RO-09 (Must) Layer order
The tool SHALL layer the plot so that, from bottom to top, the order is: grid, threshold lines, Most-DILI points, No-DILI points, user drugs, high-risk region marking, crosshair and highlight rings. The region marking SHALL NOT hide the points beneath it.

#### Scenario: Points under the marked region
- **WHEN** a drug sits inside the high-risk region
- **THEN** its point stays visible through the region marking

### Requirement: RO-10 (Must) Pointer feedback stays responsive
The tool SHALL update the crosshair and the highlight rings as the pointer moves without redrawing the whole plot.

#### Scenario: Pointer moves across the plot
- **WHEN** the pointer moves across a plot of 329 points
- **THEN** the crosshair and any highlight ring follow it without perceptible lag

### Requirement: RO-11 (Must) Fixed axis ranges
The tool SHALL use fixed ranges for both axes and SHALL NOT scale them to the data.

#### Scenario: Dataset is replaced by one with a narrower spread
- **WHEN** the dataset holds only drugs with a dose between 10 mg and 20 mg
- **THEN** both axes keep their full ranges

### Requirement: RO-12 (Must) X axis
The tool SHALL show log10 of the daily dose on the X axis as a plain linear axis from −3 to 5.8, not as a logarithmic axis, titled `daily dose (mg)`.

#### Scenario: X axis extent
- **WHEN** the plot is shown
- **THEN** its X axis runs from −3 to 5.8 and is titled `daily dose (mg)`

### Requirement: RO-13 (Must) X axis ticks
The tool SHALL place one X tick at each integer from −3 to 5, labelled with the dose it stands for: `0.001`, `0.01`, `0.1`, `1.0`, `10.0`, `100.0`, `1000.0`, `10000.0`, and a blank label at 5.

#### Scenario: Tick labels
- **WHEN** the plot is shown
- **THEN** the X tick labels read `0.001, 0.01, 0.1, 1.0, 10.0, 100.0, 1000.0, 10000.0` and the last tick has no label

### Requirement: RO-14 (Must) Y axis
The tool SHALL show logP on the Y axis from −10 to 10, with a tick every 2 labelled as a plain integer, titled `lipophilicity (measured by logP)` alongside the axis and reading bottom to top.

#### Scenario: Y axis ticks and title
- **WHEN** the plot is shown
- **THEN** its Y ticks read −10, −8, −6, −4, −2, 0, 2, 4, 6, 8, 10 and its title is `lipophilicity (measured by logP)`

### Requirement: RO-15 (Must) Grid
The tool SHALL draw a grid beneath the data, aligned to the axis ticks.

#### Scenario: Grid alignment
- **WHEN** the plot is shown
- **THEN** a grid line meets each labelled tick on both axes, and the data is drawn over the grid

### Requirement: RO-16 (Must) Threshold lines
The tool SHALL show the two thresholds as dashed lines that are not interactive and do not appear in the legend.

#### Scenario: Pointer over a threshold line
- **WHEN** the pointer rests on a dashed threshold line away from any point
- **THEN** no tooltip or highlight appears and the legend lists only the two drug classes

### Requirement: RO-17 (Must) Threshold line extent
The tool SHALL draw the vertical threshold line across the full height of the plot at the threshold dose, and the horizontal one across the full width at the threshold logP.

#### Scenario: Lines span the plot
- **WHEN** the thresholds are at dose 100 mg and logP 3
- **THEN** the vertical line runs from logP −10 to 10 and the horizontal line runs from x −3 to 5.8

### Requirement: RO-18 (Must) Default thresholds
The tool SHALL start with the thresholds at dose 100 mg (x = 2) and logP 3, and SHALL move the lines whenever the thresholds change.

#### Scenario: Thresholds on first load
- **WHEN** the tool is opened
- **THEN** the dashed lines sit at dose 100 mg and logP 3

### Requirement: RO-19 (Must) No connecting lines
The tool SHALL draw drugs as separate points with no lines between them.

#### Scenario: Plot is shown
- **WHEN** the dataset is plotted
- **THEN** no line joins one drug to another

### Requirement: RO-20 (Must) Classes are distinguishable without colour
The tool SHALL make each point's class, and for a user drug its region, clear without relying on colour. The legend, the tooltip and the table of plotted drugs SHALL each state the class in text.

#### Scenario: Colour is not perceived
- **WHEN** a user who cannot distinguish the class colours inspects a point
- **THEN** its tooltip and its row in the table name its class in words

### Requirement: RO-21 (Should) Overlapping points stay distinguishable
The tool SHALL render each point so that overlapping points can still be told apart.

#### Scenario: Two points nearly coincide
- **WHEN** two drugs have almost the same dose and logP
- **THEN** both points can be seen, rather than appearing as one

### Requirement: RO-22 (Must) Legend
The tool SHALL show a legend inside the plot as a single column listing Most-DILI Concern and then No-DILI Concern, each with a marker matching its class.

#### Scenario: Legend contents
- **WHEN** the plot is shown
- **THEN** the legend lists the Most-DILI entry above the No-DILI entry, each with its class marker

### Requirement: RO-23 (Must) Legend is inert
The tool SHALL make the legend non-interactive, and SHALL NOT let it hide the data it overlaps.

#### Scenario: Clicking the legend
- **WHEN** a user clicks a legend entry
- **THEN** nothing is hidden or shown, the thresholds do not move, and points beneath the legend stay visible

### Requirement: RO-24 (Must) High-risk region marking
The tool SHALL mark the region of the plot where the dose is at or above the threshold dose and the logP is at or above the threshold logP, as a translucent area reaching from the vertical threshold line to the right edge of the grid and from the horizontal threshold line to the top edge.

#### Scenario: Default region
- **WHEN** the thresholds are at dose 100 mg and logP 3
- **THEN** the marked area covers the upper-right part of the grid from those lines to its right and top edges

### Requirement: RO-25 (Must) Region marking is kept current
The tool SHALL repaint the region marking whenever the thresholds change or a user drug is added.

#### Scenario: Thresholds move
- **WHEN** a user moves the thresholds to dose 1000 mg and logP 1
- **THEN** the marked area is redrawn from the new lines to the right and top edges of the grid

### Requirement: RO-26 (Must) Region marking stays within the grid
The tool SHALL clamp the thresholds to the grid when drawing, so that the marked area is never drawn outside it.

#### Scenario: Threshold beyond the grid
- **WHEN** the thresholds are set to values beyond the axis ranges
- **THEN** the marked area still ends at the edges of the grid and keeps its rectangular shape

### Requirement: RO-27 (Must) Crosshair
The tool SHALL show a crosshair of one vertical and one horizontal line, each spanning the full grid, visibly distinct from the dashed threshold lines.

#### Scenario: Crosshair is distinguishable
- **WHEN** the crosshair sits over the threshold lines
- **THEN** the two can still be told apart

### Requirement: RO-28 (Must) Locked crosshair
The tool SHALL hold the crosshair at the threshold position while it is locked, drawn over the dashed lines, ignoring pointer movement.

#### Scenario: Pointer moves while locked
- **WHEN** the crosshair is locked at dose 100 mg and logP 3 and the pointer moves across the plot
- **THEN** the crosshair stays at those thresholds

### Requirement: RO-29 (Must) Unlocked crosshair
The tool SHALL make the crosshair follow the pointer while it is unlocked, clamped to the grid, and SHALL hide it when the pointer leaves the plot.

#### Scenario: Pointer moves while unlocked
- **WHEN** the crosshair is unlocked and the pointer moves to dose 500 mg, logP 1
- **THEN** the crosshair follows to that position, and it disappears when the pointer leaves the plot

### Requirement: RO-30 (Must) Unlock control
The tool SHALL provide one control, with an accessible name such as "Move thresholds", that unlocks the crosshair. Its locked and unlocked states SHALL be both visible and available to assistive technology. Using it while already unlocked SHALL do nothing.

#### Scenario: Unlocking
- **WHEN** a user activates the control while the crosshair is locked
- **THEN** the crosshair follows the pointer and the control reports its unlocked state

#### Scenario: Using the control while unlocked
- **WHEN** a user activates the control while the crosshair is already unlocked
- **THEN** nothing changes

### Requirement: RO-31 (Must) Startup sequence
The tool SHALL first show only the two threshold lines at their defaults, and SHALL add the points, mark the region and lock the crosshair at dose 100 mg and logP 3 once the data arrives.

#### Scenario: Data arrives
- **WHEN** the tool opens and the dataset then loads
- **THEN** the plot first shows only the threshold lines, and afterwards shows the points, the marked region and the crosshair locked at the defaults

### Requirement: RO-32 (Must) Click sets the thresholds while unlocked
The tool SHALL set both thresholds to the clicked position when a user clicks inside the grid while the crosshair is unlocked, without snapping to ticks. It SHALL then lock the crosshair there, restore the control's locked state, move the dashed lines and repaint the region.

#### Scenario: Clicking the grid while unlocked
- **WHEN** the crosshair is unlocked and a user clicks a point of the grid that stands for dose 250 mg and logP 1.4
- **THEN** the thresholds become dose 250 mg and logP 1.4, the lines and marked region move there, and the crosshair locks at that position with the control showing its locked state

### Requirement: RO-33 (Must) Clicks outside the grid are ignored
The tool SHALL ignore clicks outside the grid, such as on the margins or the axis labels.

#### Scenario: Clicking an axis label
- **WHEN** the crosshair is unlocked and a user clicks an axis label
- **THEN** the thresholds do not change and the crosshair stays unlocked

### Requirement: RO-34 (Must) Clicking while locked never moves the thresholds
The tool SHALL leave the thresholds unchanged when a user clicks the plot while the crosshair is locked, whether or not a point is within the pick distance.

#### Scenario: Clicking a point while locked
- **WHEN** the crosshair is locked and a user clicks a drug's point
- **THEN** the thresholds stay where they are and the crosshair stays locked

#### Scenario: Clicking empty space while locked
- **WHEN** the crosshair is locked and a user clicks a part of the grid with no point within the pick distance
- **THEN** nothing happens

### Requirement: RO-35 (Must) Moving thresholds and selecting a point are separate
The tool SHALL NOT change the thresholds as a result of clicking a point.

#### Scenario: Clicking a point
- **WHEN** a user clicks a drug's point in either lock state
- **THEN** the thresholds do not move

### Requirement: RO-36 (Should) Thresholds can be typed
The tool SHALL let a user set the thresholds by typing a dose and a logP, as a keyboard alternative to clicking the plot. Values that are not numbers, or a dose that is not above zero, SHALL be rejected with a message, leaving the thresholds as they are.

#### Scenario: Typing thresholds
- **WHEN** a user types a threshold dose of 250 mg and a threshold logP of 1.4 and applies them
- **THEN** the thresholds, dashed lines and marked region move there and the crosshair locks at that position

#### Scenario: Typing an invalid threshold
- **WHEN** a user types a threshold dose of `abc`
- **THEN** a message says the dose must be a number above zero, the typed text stays, and the thresholds do not move

### Requirement: RO-37 (Must) Nearest point within the pick distance
The tool SHALL find the nearest drawable point within a small fixed pick distance, measured in screen pixels and defaulting to 10, searching all classes including user drugs. Threshold lines SHALL never be found.

#### Scenario: Pointer near a point
- **WHEN** the pointer is 5 px from a drug's point
- **THEN** that drug is found

#### Scenario: Pointer far from every point
- **WHEN** the nearest point is 30 px away
- **THEN** no drug is found

### Requirement: RO-38 (Must) Tie-breaking between classes
The tool SHALL prefer a user drug over a No-DILI drug, and a No-DILI drug over a Most-DILI drug, when two points are equally near.

#### Scenario: A user drug coincides with a dataset drug
- **WHEN** a user drug and a Most-DILI drug sit at the same position and the pointer rests on them
- **THEN** the user drug is found

### Requirement: RO-39 (Must) Hover feedback
The tool SHALL show a highlight ring and a tooltip for the drug found under the pointer.

#### Scenario: Hovering a drug
- **WHEN** the pointer comes within the pick distance of "mitotane"
- **THEN** a highlight ring appears on its point and its tooltip is shown

### Requirement: RO-40 (Must) Hover feedback is withdrawn
The tool SHALL hide the tooltip at once and clear any hover-only ring when no drug is found or the pointer leaves the plot.

#### Scenario: Pointer leaves a point
- **WHEN** the pointer moves away from a drug it was hovering
- **THEN** the tooltip disappears and the ring is removed, unless the ring was made permanent

### Requirement: RO-41 (Must) Tooltip text
The tool SHALL write a tooltip as `<name>(DD=<dose> mg, logP=<logp>)`, with no space between the name and the opening parenthesis.

#### Scenario: Tooltip for a known drug
- **WHEN** the pointer hovers "mitotane", whose dose is 10000 mg and whose logP is 5.745
- **THEN** the tooltip reads `mitotane(DD=10000 mg, logP=5.745)`

### Requirement: RO-42 (Must) Tooltip values are the originals
The tool SHALL show the drug's original dose and logP in the tooltip, not the log-transformed values, as plain numbers with no rounding and no trailing zeros. For a user drug it SHALL use the values as typed.

#### Scenario: Values are not reformatted
- **WHEN** drugs with a logP of −8.67 and a dose of 0.001 are hovered
- **THEN** the tooltips read `-8.67` and `0.001`, not `-8.670` or `1e-3`

### Requirement: RO-43 (Must) Tooltip placement
The tool SHALL anchor the tooltip beside its data point rather than the pointer, and SHALL keep it inside the plot.

#### Scenario: Point near the edge
- **WHEN** a drug near the right edge of the plot is hovered
- **THEN** its tooltip stays within the plot and sits beside the point

### Requirement: RO-44 (Should) Tooltip text by keyboard
The tool SHALL make the same tooltip text available when a drug is reached by keyboard.

#### Scenario: Drug reached by keyboard
- **WHEN** a user moves focus to "mitotane" by keyboard
- **THEN** the text `mitotane(DD=10000 mg, logP=5.745)` is available to them

### Requirement: RO-45 (Must) Highlight ring
The tool SHALL draw a highlight ring as an outline centred on the point, larger than the point and matching its class, and SHALL NOT fill it.

#### Scenario: Ring on a hovered point
- **WHEN** a drug is hovered
- **THEN** an outline larger than its point is drawn around it, and the point stays visible inside

### Requirement: RO-46 (Must) Hover ring is temporary
The tool SHALL remove a ring that came from hovering when the pointer leaves that point.

#### Scenario: Pointer leaves
- **WHEN** the pointer moves off a hovered drug that was never clicked
- **THEN** its ring is removed

### Requirement: RO-47 (Must) Clicking a point keeps its ring
The tool SHALL make a point's ring permanent when a user clicks it, in either lock state. Permanent rings SHALL accumulate until RESET.

#### Scenario: Clicking two points
- **WHEN** a user clicks two drugs' points and then moves the pointer away
- **THEN** both rings remain

### Requirement: RO-51 (Must) User drug form
The tool SHALL provide inputs for Daily Dose (mg), logP and Name, with actions labelled exactly `GO` and `RESET`. The three inputs SHALL start empty.

#### Scenario: Form on first load
- **WHEN** the tool is opened
- **THEN** the three inputs are empty and the two actions are labelled `GO` and `RESET`

### Requirement: RO-52 (Must) User drug validation
The tool SHALL require the dose to be a number above zero and the logP to be a number. Otherwise it SHALL show a short message near the inputs and add nothing. Surrounding whitespace MAY be trimmed.

#### Scenario: Dose is not a number
- **WHEN** a user enters a dose of `abc` and a logP of 2 and presses GO
- **THEN** a message appears near the inputs, nothing is added to the plot, and the typed values stay

#### Scenario: Dose is zero
- **WHEN** a user enters a dose of `0` and a logP of 2 and presses GO
- **THEN** a message appears and nothing is added

### Requirement: RO-53 (Must) User drug coordinates
The tool SHALL place a user drug at x = log10(dose) and y = logP, and SHALL keep the typed values for its tooltip.

#### Scenario: Adding a user drug
- **WHEN** a user enters a dose of 500 mg and a logP of 4.5 and presses GO
- **THEN** the drug is placed at x = log10(500) and y = 4.5, and its tooltip shows 500 and 4.5

### Requirement: RO-54 (Must) Default user drug name
The tool SHALL name a user drug `NewDrug` when the name is left empty.

#### Scenario: No name given
- **WHEN** a user enters a dose of 500 mg and a logP of 4.5, leaves the name empty and presses GO
- **THEN** the drug's tooltip reads `NewDrug(DD=500 mg, logP=4.5)`

### Requirement: RO-55 (Must) User drug region
The tool SHALL mark a user drug as in the high-risk region when its x is at or above the threshold x and its y is at or above the threshold y, both inclusive, against the thresholds in force when it is added, and SHALL mark it as outside otherwise. The two marks SHALL be distinguishable without relying on colour.

#### Scenario: Inside the region
- **WHEN** the thresholds are at dose 100 mg and logP 3 and a user adds a drug with a dose of 500 mg and a logP of 4.5
- **THEN** the drug is marked as in the high-risk region, and its row in the table says so

#### Scenario: Outside the region
- **WHEN** the thresholds are at dose 100 mg and logP 3 and a user adds a drug with a dose of 10 mg and a logP of 1
- **THEN** the drug is marked as outside the high-risk region

#### Scenario: On the threshold
- **WHEN** the thresholds are at dose 100 mg and logP 3 and a user adds a drug with a dose of exactly 100 mg and a logP of exactly 3
- **THEN** the drug is marked as in the high-risk region

### Requirement: RO-56 (Must) User drug region is fixed at creation
The tool SHALL NOT recompute a user drug's region mark when the thresholds move afterwards.

#### Scenario: Thresholds move after a drug is added
- **WHEN** a user adds a drug marked as in the high-risk region and then moves the thresholds so that it would now fall outside
- **THEN** the drug keeps its original mark

### Requirement: RO-57 (Must) User drugs are not dataset drugs
The tool SHALL draw a user drug with a marker distinct from the two dataset classes, SHALL NOT give it a legend entry, and SHALL NOT make it a link.

#### Scenario: A user drug is added
- **WHEN** a user adds a drug
- **THEN** its marker differs from the dataset classes, the legend still lists only those two classes, and clicking the drug opens nothing

### Requirement: RO-58 (Must) User drugs accumulate
The tool SHALL add a further drug on each GO, keeping the earlier ones and drawing the later ones on top.

#### Scenario: Two drugs added
- **WHEN** a user presses GO twice with different values
- **THEN** both drugs are on the plot

### Requirement: RO-59 (Must) State after adding a user drug
The tool SHALL redraw the plot and repaint the region marking after adding a user drug, SHALL NOT clear the inputs, and SHALL leave the lock state unchanged.

#### Scenario: After GO
- **WHEN** a user presses GO while the crosshair is locked
- **THEN** the drug appears, the typed values stay in the inputs, and the crosshair is still locked

### Requirement: RO-60 (Should) User drug outside the plotted range
The tool SHALL accept a valid dose and logP that fall outside the axis ranges without drawing the drug, and SHALL tell the user it is outside the plotted range.

#### Scenario: Dose below the range
- **WHEN** a user enters a dose of 0.0001 mg and a logP of 2 and presses GO
- **THEN** no point is drawn, a note says the drug is outside the plotted range, and the drug is listed as not plotted

#### Scenario: logP above the range
- **WHEN** a user enters a dose of 500 mg and a logP of 50 and presses GO
- **THEN** no point is drawn and a note says the drug is outside the plotted range

### Requirement: RO-61 (Must) RESET
The tool SHALL, on RESET, clear the three inputs, remove every user drug, clear every permanent highlight ring, return the thresholds to dose 100 mg and logP 3 in the locked state, and redraw the plot and the region marking.

#### Scenario: Resetting after changes
- **WHEN** a user has added two drugs, made a ring permanent and moved the thresholds, and then presses RESET
- **THEN** the inputs are empty, the user drugs and rings are gone, and the thresholds are back at dose 100 mg and logP 3 with the crosshair locked

### Requirement: RO-62 (Must) Display name
The tool SHALL be named `Rule-of-Two (RO2)`.

#### Scenario: Name in the toolbox
- **WHEN** a user looks at the tool list and the tool's page
- **THEN** both name it `Rule-of-Two (RO2)`

### Requirement: RO-63 (Must) Order of the page
The tool SHALL present, in order: the inputs and actions, the unlock control, the plot, the table of plotted drugs, the logP help text and the references.

#### Scenario: Reading the page in order
- **WHEN** a user reads the page from top to bottom, by sight or by screen reader
- **THEN** the parts appear in that order

### Requirement: RO-64 (Must) logP help text
The tool SHALL show help text explaining that a logP is obtained by converting a structure to SMILES and then calculating logP from it, linking "SMILES translator" to the PubChem structure editor and "logP calculation" to the ALOGPS calculator, both opening in a new tab.

#### Scenario: Following the help links
- **WHEN** a user activates either link
- **THEN** it opens the external page in a new tab without giving that page access to the toolbox page

### Requirement: RO-65 (Must) References
The tool SHALL show a reference block headed "Reference:" listing the three cited papers, each ending with a link labelled `Abstract` that opens its PubMed record in a new tab.

#### Scenario: Reference block
- **WHEN** a user reads the reference block
- **THEN** it lists three references, each with an `Abstract` link that opens in a new tab

### Requirement: RO-66 (Must) No state beyond the page
The tool SHALL keep no persistent state: no accounts, no stored user data, no state in the page address and no analytics. Its only runtime data SHALL be the one dataset, served by the application itself.

#### Scenario: Reloading the page
- **WHEN** a user adds drugs and moves the thresholds, then reloads the page
- **THEN** the tool returns to its default state and the page address is unchanged

#### Scenario: No third-party traffic
- **WHEN** the tool is opened with network recording on
- **THEN** every request goes to the application's own origin

### Requirement: RO-67 (Must) Plot performance
The tool SHALL draw and update a plot of about 330 dataset points plus a handful of user drugs without perceptible lag.

#### Scenario: Full dataset plotted
- **WHEN** the reference dataset is plotted and the user hovers, clicks and moves the thresholds
- **THEN** each action takes visible effect without a perceptible delay

### Requirement: RO-68 (Must) Plot size follows the page
The tool SHALL draw the plot at the size the shared design gives it and SHALL redraw it correctly when that size changes.

#### Scenario: Window is resized
- **WHEN** the browser window is resized
- **THEN** the plot is redrawn at the new size with its points, lines, region marking and legend in the right places

### Requirement: RO-69 (Must) Table of plotted drugs
The tool SHALL provide a table of the drugs on the plot as the non-visual alternative to it. Each row SHALL give the drug's name, dose, logP, class, and whether it is in the high-risk region. The table SHALL be reachable and readable by keyboard and screen reader.

#### Scenario: Reading the plot as a table
- **WHEN** a user who cannot see the plot reads the table with the reference dataset loaded
- **THEN** it lists 329 rows, each naming a drug with its dose, logP, class and region

#### Scenario: A drug in the high-risk region
- **WHEN** the thresholds are at dose 100 mg and logP 3 and the user reads the row for a drug with a dose of 500 mg and a logP of 4.5
- **THEN** the row says the drug is in the high-risk region

### Requirement: RO-70 (Must) Table follows the plot
The tool SHALL keep the table in step with the plot. Moving the thresholds SHALL update each row's region, adding a user drug SHALL add its row, and RESET SHALL return the table to its initial contents.

#### Scenario: Thresholds move
- **WHEN** a user moves the thresholds to dose 1000 mg and logP 1
- **THEN** each row's region is recalculated against the new thresholds, except that a user drug keeps the mark it was given when it was added

#### Scenario: A user drug is added
- **WHEN** a user adds a drug named `X`
- **THEN** a row for `X` appears in the table, marked as a user drug

### Requirement: RO-71 (Must) Table offers the same actions
The tool SHALL let a user act on a drug from its table row as they could from its point, making that drug's highlight ring permanent, so that no action needs a pointer on the plot.

#### Scenario: Highlighting from the table
- **WHEN** a user selects the row for "mitotane" by keyboard
- **THEN** mitotane's point gains a permanent highlight ring, as if its point had been clicked

### Requirement: RO-72 (Must) Failures leave the user's work in place
The tool SHALL keep the user's typed values, user drugs and permanent rings when an action fails, and SHALL say what went wrong beside the control that caused it.

#### Scenario: Invalid input after valid work
- **WHEN** a user has added a valid drug and then presses GO with a logP of `abc`
- **THEN** a message appears beside the inputs, the earlier drug and its ring stay on the plot, and the typed values stay in the inputs
