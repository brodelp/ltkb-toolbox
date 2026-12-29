# Tasks

All tasks are for the RO2 tool. Run the frontend checks with
`docker compose -f compose.dev.yaml exec workspace sh -c "cd frontend && npm run lint && npm test"`
and the backend checks with
`docker compose -f compose.dev.yaml exec workspace sh -c "cd backend && uv run ruff check . && uv run ruff format --check . && uv run pytest"`.

## 1. Dataset and server side

- [x] 1.1 Move `ro2/data.json` to `data/ro2.json` and declare it in `data/manifest.json` with id `ro2`, source `LTKB` and date `unknown`. The export date is not recorded anywhere: the file carries no internal date and entered git only as planning context. Do not substitute a real-looking date — TB-08 prints it to every visitor as provenance, where a wrong date looks authoritative. `unknown` needs no code change, since the frame renders the date as plain text and the backend validates it only as a string. Verify `/api/health` answers 200, `/api/meta` lists the dataset as loaded, and `/ro2` reads "Dataset date: unknown".
- [x] 1.2 Note in `README.md`, under replacing the dataset, that the RO2 dataset date is `unknown` pending the real export date from whoever maintains the source export, and that it is supplied by editing `data/manifest.json` when the data is replaced. Verify the note names the file and the field.
- [x] 1.3 Add `backend/app/tool_ro2.py`: read and validate the dataset once at startup from `settings.data_dir`, register the router in `TOOL_ROUTERS`, and serve the drugs at `GET /api/ro2/drugs`. Add `ro2` to `backend/app/api_tools.json`. Keep it a flat module beside `tools.py`; do not create an `app/tools/` package while `app/tools.py` exists. Verify `backend/tests/test_tools.py` still passes, including the router/registry consistency test.
- [x] 1.4 Add backend tests: the endpoint returns every drug from a fixture file, a missing file makes `/api/health` answer 503 and name `ro2` while the app keeps serving, and a malformed file is reported the same way without a stack trace reaching the response. Verify `uv run pytest` passes.

## 2. Shared layout components

- [x] 2.1 Add a numeric field with an inline message to `frontend/src/layout/forms.tsx`, reporting its empty, valid and invalid states in text. Verify new cases in `forms.test.tsx` cover all three states.
- [x] 2.2 Add a data table component to `frontend/src/layout/` with a caption, column headers, an optional per-row action and an announced row count. Verify a new test asserts the table has headers, the caption is present, and the row count is announced when it changes.
- [x] 2.3 Export both from `frontend/src/layout/components.tsx`. Verify `boundary.test.ts` still passes, so no tool imports USWDS directly.

## 3. RO2 data module

- [x] 3.1 Add `frontend/src/tools/ro2/data.ts`: fetch from `/api/ro2/drugs`, treat −99999 as missing before any arithmetic (RO-01), classify the DILI concern case-insensitively by substring (RO-04), compute x = log10(dose) and y = logP keeping the raw values (RO-05), keep fields aligned by index (RO-06), and mark a drug drawable only inside the axis ranges **inclusive** (RO-07). Verify unit tests cover each rule.
- [x] 3.2 Add unit tests against the real `data/ro2.json`: 504 drugs, 329 plotted, 166 Most-DILI and 163 No-DILI, the section 2.6 quadrant counts at the default thresholds, the 21 drugs at exactly dose 100 counting as inside, and the drug at exactly x = −3 still plotted. Verify `npm test` passes.
- [x] 3.3 Add the counts RO-08 needs: how many drugs are plotted out of how many, and how many are excluded for a missing dose, a missing logP or an out-of-range logP. Verify a test asserts 329 of 504 and the three exclusion reasons as disjoint numbers — 170 missing a dose, 1 missing only a logP (`ferumoxsil`), and 4 with a dose but an out-of-range logP (`sucralfate`, `colistimethate`, `phytonadione`, `secretin`) — which a single total of 175 would not catch.

## 4. Plot

- [x] 4.1 Add `frontend/src/tools/ro2/plot.ts` with the coordinate transform between data space and canvas pixels, sized from the container and device pixel ratio. Verify unit tests check the transform round-trips and maps x = 2 and y = 3 to the expected pixels at a known size.
- [x] 4.2 Have `plot.ts` draw through a narrow context interface, and add a test stub that records each call in order. jsdom implements no 2D context, so a test that reaches for `getContext('2d')` gets null. Verify the stub records a known sequence of calls and that no test imports `canvas`.
- [x] 4.3 Draw the base canvas: grid aligned to ticks (RO-15), the X axis from −3 to 5.8 with its dose labels and a blank label at 5 (RO-12, RO-13), the Y axis from −10 to 10 in steps of 2 with its title reading bottom to top (RO-14), and fixed ranges (RO-11). Verify a test asserts the tick labels and axis titles, and the browser test in 7.2 confirms them on screen.
- [x] 4.4 Draw the dashed threshold lines spanning the plot at the thresholds, not interactive and not in the legend (RO-16 to RO-18), and the translucent high-risk region clamped to the grid (RO-24 to RO-26). Verify a test asserts the region's rectangle for the default thresholds and for thresholds beyond the axis ranges.
- [x] 4.5 Draw the points and the legend in the layer order of RO-09, with no connecting lines (RO-19), classes told apart by more than colour (RO-20), overlapping points still distinguishable (RO-21), and an inert legend listing Most-DILI above No-DILI (RO-22, RO-23). Verify a test asserts the draw order and the legend entries.
- [x] 4.6 Add hit-testing to `plot.ts`: nearest drawable point within a 10 px pick distance, searching every class, with ties going to a user drug, then No-DILI, then Most-DILI (RO-37, RO-38), and never hitting a threshold line. Verify unit tests cover a hit, a miss at 30 px, and each tie-break.
- [x] 4.7 Draw the overlay canvas: the crosshair spanning the grid and distinct from the dashed lines (RO-27), and highlight rings as outlines larger than their point (RO-45). Repaint only the overlay on pointer movement, coalesced with `requestAnimationFrame` (RO-10). Verify a test asserts that a pointer move repaints the overlay and not the base.

## 5. Page, state and interactions

- [x] 5.1 Add the `Page.tsx` reducer over thresholds, lock state, user drugs, permanent rings, inputs and messages. Verify unit tests cover GO, RESET, threshold set by click, threshold set by typing, and lock changes, with no rendering.
- [x] 5.2 Wire the lock states: locked on load once data arrives with the plot first showing only the threshold lines (RO-31), crosshair fixed while locked (RO-28) and following the pointer while unlocked (RO-29), and the "Move thresholds" toggle carrying its state in `aria-pressed` and in its text (RO-30). Verify tests cover both states and that using the control while unlocked does nothing.
- [x] 5.3 Wire the clicks: inside the grid while unlocked sets both thresholds without snapping and re-locks there (RO-32); outside the grid does nothing (RO-33); while locked the thresholds never move (RO-34, RO-35); clicking any point makes its ring permanent and rings accumulate (RO-47). Verify tests cover each case.
- [x] 5.4 Wire hover: ring and tooltip for the drug found (RO-39), both withdrawn when none is found or the pointer leaves (RO-40, RO-46), tooltip text `name(DD=… mg, logP=…)` with raw values, no rounding and no trailing zeros (RO-41, RO-42), anchored beside the point and kept inside the plot (RO-43). Verify tests assert the exact tooltip text for a known drug and for −8.67 and 0.001.
- [x] 5.5 Add the threshold inputs as the keyboard route, rejecting a non-numeric or non-positive dose with a message and leaving the thresholds alone (RO-36). Verify tests cover a valid set and a rejected one.
- [x] 5.6 Add the user drug form: empty inputs with actions labelled exactly `GO` and `RESET` (RO-51), validation with the typed values kept (RO-52), coordinates and typed values (RO-53), `NewDrug` for an empty name (RO-54), the region mark fixed at creation and distinguishable without colour (RO-55, RO-56), a marker distinct from the classes with no legend entry and no link (RO-57), drugs accumulating (RO-58), inputs and lock state untouched after GO (RO-59), and an out-of-range drug accepted but not drawn with a note (RO-60). Verify tests cover every one, including dose exactly 100 with logP exactly 3 counting as inside.
- [x] 5.7 Implement RESET: clear the inputs, the user drugs and the permanent rings, and return to the default locked thresholds (RO-61). Verify a test asserts each of the four effects from a changed state.
- [x] 5.8 Handle a runtime dataset failure: show the error, keep the threshold lines and leave the crosshair unlocked (RO-03), and keep the user's typed values, drugs and rings when an action fails (RO-72). Verify tests cover the failed fetch and a failed GO after valid work.

## 6. Table, static content and registration

- [x] 6.1 Add the table of plotted drugs: name, dose, logP, class and region per row, including user drugs, reachable and readable by keyboard (RO-69). Verify a test asserts 329 rows from the reference dataset with the expected columns.
- [x] 6.2 Keep the table in step with the plot: recalculate each row's region when the thresholds move, except user drugs, which keep their mark; add a row on GO; restore the initial contents on RESET (RO-70). Verify tests cover all three.
- [x] 6.3 Give each row the action that makes that drug's ring permanent, so no action needs a pointer (RO-71). Verify a test activates a row by keyboard and asserts the permanent ring.
- [x] 6.4 Add the static content in the order of RO-63: inputs and actions, unlock control, plot, table, logP help text with its two external links opening in a new tab without opener access (RO-64), and the three-item reference block headed "Reference:" with `Abstract` links (RO-65). Verify a test asserts the order, the link targets and `rel="noopener"`.
- [x] 6.5 Register the tool in `frontend/src/registry/index.ts` with the dataset declaration and `hasApi: true`, named `Rule-of-Two (RO2)` (RO-62). Verify `registry.test.ts`, `api-consistency.test.ts` and `routes.test.tsx` pass, and the tool appears in the tool list and the navigation.
- [x] 6.6 Confirm the tool is standalone and stateless: no import from another tool, nothing in the URL or browser storage, and a reload returning to the default state (RO-66). Verify a test asserts the reset-on-reload behaviour, and `check:dist` reports no external reference.

## 7. Integration and accessibility

- [x] 7.1 Add `e2e/data/ro2.json`, a dozen drugs covering one per quadrant, a missing dose, a missing logP, an out-of-range logP, one at exactly dose 100 and logP 3, and two nearly coincident. Declare `ro2` in `e2e/data/manifest.json`. Verify the built e2e image serves `/api/ro2/drugs` from the fixture.
- [x] 7.2 Add `e2e/tests/ro2.spec.ts` covering the acceptance criteria of `ro2/SPEC.md` section 9 that survive this change: fixture point counts, tick labels and axis titles, tooltip text and ring on hover, unlock then click to move the thresholds, GO inside and outside the region, out-of-range and non-numeric input, RESET, and the RO-03 runtime failure. Produce that last state by intercepting `GET /api/ro2/drugs` with `page.route` so the request fails while the file is present: a missing file is the shell's TB-17 path instead, which never renders the tool's own page and is already covered by the `broken-data` fixture. Verify the test asserts the visible message, the threshold lines still drawn and the crosshair unlocked, and that `sh ci/e2e.sh --project=chromium` passes.
- [x] 7.3 Add `/ro2` to `e2e/tests/a11y.spec.ts` in each reachable state: fresh, with a user drug added, with an invalid input message showing, and with the dataset request failing via the same `page.route` interception as 7.2. Verify `sh ci/e2e.sh` passes on Chromium, Firefox and WebKit.
- [x] 7.4 Check the plot redraws correctly when the window is resized, at 200% text size and in a 320 px wide window (RO-68). Verify by resizing in the browser and recording what was checked.
- [x] 7.5 Work through `docs/accessibility-checklist.md` with one screen reader and browser pair, paying attention to whether the table truly carries the plot's information and actions. Verify by recording the pair used and anything found not to apply, here and in the pull request.
  - Done with NVDA + Firefox.
- [x] 7.6 Update `README.md` and `docs/spec-standard.md` where they describe the dataset or the tool's route, and note that the drug detail links (RO-48 to RO-50) were dropped. Verify the documented commands run as written.
- [x] 7.7 Run the full local check: both lint-and-test commands, `sh ci/check-versions.sh` and `sh ci/e2e.sh`. Verify all pass before opening the pull request.

## Workflow follow-up

- Archive the change once it is reviewed and merged, which copies the `ro2` delta into `openspec/specs/ro2/`.
- Tell the user that `ro2/SPEC.md` is then superseded by `openspec/specs/ro2/spec.md`, and do not delete it unasked.
