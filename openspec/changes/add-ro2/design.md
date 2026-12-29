# Design

## Context

See proposal.md for motivation. The shell supplies the frame, navigation, version display, shared components and accessibility baseline, and already replaces a tool's page with a plain-words message when a dataset the tool declares failed to load at startup (TB-17, `RootLayout.tsx`). DILI Score is the only tool so far: it has no dataset, no server router and no canvas, so RO2 is the first to exercise the dataset path and the first with a drawing surface.

Three constraints shape the approach. The content policy is same-origin only, with no inline scripts or styles, so anything the plot needs must be bundled. A tool may not import USWDS directly, so any control or table the page needs must exist as a shared layout component. And a dataset must be replaceable by swapping files and restarting (TB-14), which rules out building it into the frontend bundle.

The reference dataset was checked against `ro2/SPEC.md` while writing this change: 504 drugs, 329 plotted (166 Most-DILI and 163 No-DILI), and the section 2.6 quadrant counts all reproduce exactly. The spec's stated statistics are correct and can be used as test fixtures.

## Goals / Non-Goals

**Goals:**

- A pure module that turns the dataset into classes and plotted coordinates, testable with no rendering.
- A plot that redraws pointer feedback without repainting the data (RO-10), at ~330 points, with no charting dependency.
- A table that is a real alternative to the canvas, not a footnote: same drugs, same facts, same actions (RO-69 to RO-71).
- Reusable table and numeric-field components in the shell, so Chem Search's results table does not start from nothing.

**Non-Goals:**

- A general charting abstraction. The axes are fixed and this is the only plot in the toolbox.
- Virtualising the table. 329 rows render fine; Chem Search's ~2,100 rows will need it, and that decision belongs to its change.
- Any shell behaviour change. RO2 fits the shell as it stands.

## Decisions

### D1. Tool layout and standalone check

`frontend/src/tools/ro2/` holds `data.ts` (fetch, validate, classify, coordinates, with no React), `plot.ts` (drawing and hit-testing against a canvas context, no React), `Page.tsx` (state, the form, the table and the canvas wiring) and their tests. The registry entry is `{ id: 'ro2', name: 'Rule-of-Two (RO2)', route: '/ro2', page: () => import('../tools/ro2/Page'), dataset: { id: 'ro2' }, hasApi: true }`.

The tool stays standalone: its own route, its own dataset declaration, its own router prefix, no import from another tool, and all state in the page's own component state. Nothing is written to the URL or to browser storage (RO-66).

### D2. Two stacked canvases, no charting library

The plot is two `<canvas>` elements in one container: a **base** canvas holding the grid, threshold lines, points, legend and region marking, and an **overlay** canvas holding the crosshair and the highlight rings. Pointer movement clears and repaints only the overlay, which satisfies RO-10 directly. The base is repainted only when the data, the thresholds, the user drugs or the size change.

*Alternatives:* SVG with one React element per point would make points focusable and tooltips native, but it puts ~330 nodes plus a crosshair through React on every pointer move, which is the opposite of RO-10, and the accessibility benefit is already met by the table (D5). A charting library (D3, visx, Recharts) brings a dependency, bundle weight and a CSP review for a plot whose axes are fixed and whose interactions are all custom; none of its scales or axes would survive contact with RO-12's "linear axis labelled as if logarithmic". Layering is handled here by two canvases rather than one, because RO-09's layer order and RO-10's cheap overlay are otherwise in tension.

Canvas is drawn at device pixel ratio and reset on resize via `ResizeObserver` (RO-68). The spec standard exempts the canvas itself from WCAG but not the tool, which D5 answers.

`plot.ts` draws through a narrow context interface rather than calling a `CanvasRenderingContext2D` directly, because jsdom implements no 2D context and the project has no `canvas` dependency: `getContext('2d')` returns null under Vitest. A test passes a stub that records each call, which makes RO-09's layer order and RO-13's tick labels literal assertions on the call log, and lets RO-10 be tested by asserting that a pointer move produces calls on the overlay and none on the base. The alternative, adding the `canvas` package, pulls a native build into the toolchain to assert things the call log already shows.

### D3. The dataset is served by a tool router from the read-only data directory

`ro2/data.json` moves to `data/ro2.json` and is declared in `data/manifest.json` as `{"id": "ro2", "source": "LTKB", "date": "<dataset date>", "files": ["ro2.json"]}`. A new `backend/app/tool_ro2.py` registers a router in `TOOL_ROUTERS` that serves the drugs at `GET /api/ro2/drugs`, reading the file from `settings.data_dir`. Its id goes in `api_tools.json`, which the existing consistency test checks against the registry.

The router is a flat module beside `tools.py`, not `app/tools/ro2.py`: `app/tools.py` is a module today, so a `tools/` package cannot sit beside it, and converting it would touch `main.py` and `test_tools.py` for no behavioural gain. Convert it to a package when a second tool needs a router, not now.

This keeps TB-14: the data is replaced by swapping the file and restarting. It restates RO-66's "no backend", as the proposal records: the tool has no persistence, accounts, URL state or analytics, and the one dataset is served by the application itself.

The router reads and parses the file once at startup, not per request, so a malformed file is caught early and a request is a cheap response from memory. Startup validation failure is reported the same way a missing file is, through the existing data state, so `/api/health` answers 503 and names the dataset.

*Alternatives:* importing the JSON into the frontend bundle (fails TB-14, and adds ~80 KB to the bundle for a tool most visitors will not open); serving the file through the static mount (the static handler only serves files inside the frontend build directory, and widening it would expose the whole data directory); SQLite as Chem Search will use (D4 of the shell design reserves that for a tool that needs querying, and 504 records need none).

*Dataset date:* the export date is not recorded anywhere. `ro2/data.json` carries no internal date, and it entered git on 2026-12-11 as planning context, which dates the commit and not the export. The manifest therefore declares the date as `unknown`, following the shell's own precedent of clearly marked placeholders for branding it has not been given (`site.ts`). TB-08 prints this as provenance to every visitor, and in a liver-toxicity tool a plausible wrong date would read as authoritative and go uncorrected, where `unknown` prompts the question. No code changes for it: the frame renders the date as plain text in a `<dd>`, not a `<time>` element, and the backend validates it only as a string. The e2e fixture manifest keeps a real date, so tests that assert a formatted date still do.

*Alternative:* an environment variable for the date, with a default. Rejected: `data/manifest.json` is already the configuration for this, it is replaced along with the data it describes, and a second source would let the date drift from the file it documents — the drift the shell's design rejected when it chose a manifest over values hard-coded in the frontend.

### D4. One pure module for the data, exact comparisons at the boundary

`data.ts` exposes a function that takes the parsed dataset and returns, per class, the drugs with their raw values and plotted coordinates aligned by index (RO-06), plus the counts RO-08 needs. It tests the −99999 sentinel explicitly before any arithmetic (RO-01), matches the DILI concern value case-insensitively by substring (RO-04), and marks a drug drawable only when both coordinates are finite and **within the axis ranges inclusive** (RO-07).

The bounds are inclusive deliberately: one drug sits at a dose of exactly 0.001 mg, which is exactly x = −3, the left edge. Excluding the bounds would drop it and give 328 plotted points instead of the spec's 329.

Region membership is compared in plotted space, against the thresholds as stored (`thresholdX`, `thresholdY`). This was checked against raw-value comparison across the whole dataset and gives identical results, including for the 21 drugs whose dose is exactly 100 mg, because `log10(100)` is exactly 2 in IEEE double arithmetic. Keeping one comparison space avoids a drug falling on one side of the line in the plot and the other side in the table.

Hit-testing is a linear scan over the drawable points in the tie-break order user drug, No-DILI, Most-DILI (RO-38), comparing squared screen distances against the pick distance (RO-37). At ~330 points this is far below a frame budget, so no spatial index is built.

### D5. The table is the accessible alternative, and the shell keeps its own failure path

The table (RO-69 to RO-71) lists every plotted drug with name, dose, logP, class and region, and includes user drugs. Its region column is recalculated when the thresholds move, except for user drugs, which keep the mark they were given (RO-56, RO-70). Each row carries a control that makes that drug's highlight ring permanent, so the one action a pointer can perform on the plot is also available from the keyboard (RO-71). Row count and threshold changes are announced through the shell's live-region component, as DILI Score's result area does.

Two failure paths must not be confused. A dataset file that is missing or malformed **at startup** is the shell's case: `/api/health` answers 503 and `RootLayout` replaces the page with the TB-17 message, so RO-03 never runs. RO-03 covers the runtime case, where the file loaded but the browser's request for it fails: the page itself then shows the error, keeps the threshold lines and leaves the crosshair unlocked. The task list tests both.

*Alternative considered and rejected:* making the ~330 canvas points individually focusable instead of building the table. It gives a user several hundred tab stops with no overview, no sorting and no way to compare, and it still leaves the plot's shape unavailable. The user chose the table when this change was proposed.

### D6. Shared components the shell is missing

The page needs, from `frontend/src/layout/`: a **data table** (caption, column headers, a per-row action, and an announced row count) and a **numeric field** with an inline message, for the threshold inputs (RO-36) and the user drug form (RO-51, RO-52). `forms.tsx` already has `TextField`, `SelectField`, `SubmitButton` and `ExternalLink`; the numeric field extends that set rather than replacing it. These go in the shell because a tool may not import USWDS directly, and because Chem Search needs both.

The unlock control (RO-30) is a toggle button whose state is carried by `aria-pressed` and by its text, not by appearance alone.

### D7. Fixture dataset for the browser tests

`e2e/data/` gets a small `ro2.json` of a dozen drugs chosen to cover the cases the browser tests assert: one in each quadrant, one with a missing dose, one with a missing logP, one with a logP outside the range, one at exactly dose 100 and logP 3, and two nearly coincident. The 504-record file is not copied into the e2e image. Unit tests cover the reference dataset's counts instead, reading the real file.

The e2e manifest declares both `ltkb` (the existing fixture) and `ro2`. `/ro2` is added to the accessibility pages in each state a user can reach: fresh, with a user drug added, with an invalid input message showing, and with the dataset failing.

### D8. Page state

One reducer in `Page.tsx` over `{ thresholdX, thresholdY, locked, userDrugs[], permanentRings[], inputs, messages }`. The reducer is pure and unit-tested without rendering: RESET (RO-61), GO (RO-52 to RO-60), threshold set by click or by typing (RO-32, RO-36), and lock changes (RO-30) are each a case. The canvas is a side effect of the resulting state, so the plot cannot disagree with the table.

## Risks / Trade-offs

- **Canvas hides the data from assistive technology** → the table is a first-class part of the page, in the reading order before the help text (RO-63), not an afterthought behind a disclosure. The accessibility checklist is worked through with a screen reader before the change is archived.
- **Two canvases can drift out of alignment** → both are sized from one container measurement and share one coordinate transform exported from `plot.ts`, which is unit-tested on its own.
- **Pointer feedback on every mouse move can still be costly** → the overlay repaint is scheduled with `requestAnimationFrame` and coalesced, so several moves in one frame cost one repaint.
- **The dataset date is unknown, and the tool displays that** → declared `unknown` rather than guessed (D3), and recorded in the README so it is supplied when the source export's owner is known. The visible gap is the mitigation: a wrong date under TB-08 would not be noticed.
- **Moving `ro2/data.json` breaks the tool folder's self-containment** → `ro2/SPEC.md` stays where it is, and the archive step tells the user that `openspec/specs/ro2/` supersedes it, as it did for DILI Score.
- **`RO-66` now admits a server** → stated plainly in the spec and the proposal, so a later reader does not take the original "no backend" wording as still true.
- **Third-party calls:** none. The logP help text links to the PubChem structure editor and the ALOGPS calculator, and each reference links to PubMed; all three are links a user follows, which TB-13 allows, and none is fetched by the page. No new third-party call is introduced, so no approval is needed.

## Open Questions

- The 2013, 2013 and 2017 references are cited with PubMed links over plain `http` in the source spec. They are rewritten as `https` here, which needs no decision unless a link turns out not to resolve.
- The RO2 dataset's export date, and who maintains the source export. Deferrable: it is one field in `data/manifest.json` and changes no requirement, approach or task. `chem-search/SPEC.md` asks the same question about its own export, so one answer may settle both.
- Whether the table should also be sortable. It is not required by any requirement in this change, and Chem Search will need sorting anyway (CS-37), so the component may gain it there and RO2 inherit it.
