# Tasks

All of this work belongs to the DILI Score tool and ships on its own. Commands run in the dev containers. `ci/lint-test.sh` runs lint and unit tests for both sides, and `ci/e2e.sh` runs the browser tests.

## 1. Shared form components (shell)

- [x] 1.1 Add `TextField`, `SelectField`, `SubmitButton`, `Form` and `ExternalLink` to `frontend/src/layout/` (design D6), built on USWDS form patterns, each with a visible linked label and a status message (`empty`, `valid` or `invalid`, design D4) tied by `aria-describedby`, with `aria-invalid` and the error style only when invalid; verify with component tests that the label names the control, the status text is announced with it in each of the three states, only the invalid state is marked as an error, `Form` prevents the page reload on submit and Enter, and `ExternalLink` sets `target="_blank"`, `rel="noopener noreferrer"` and the hidden "(opens in a new tab)" text, and that `layout/boundary.test.ts` still passes
- [x] 1.2 Make the registry export real tools in every build and fixtures added only in `--mode e2e` (design D7), and update any shell unit or browser test that counts every registered tool so it looks for the fixtures by name instead; verify `ci/lint-test.sh` and `ci/e2e.sh` pass with the registry still empty of real tools

## 2. Calculation

- [x] 2.1 Add `frontend/src/tools/dili-score/calc.ts` (design D2): `calculateScore`, the reactive-metabolite mapping, `riskTier` on the raw score and `formatResult`, throwing `RangeError` for a dose ≤ 0 or not finite, a logP not finite, or an unsupported reactive-metabolite value; verify with `calc.test.ts` covering DS-01 to DS-04 and DS-16: `100/3/Yes` gives `6.31 (high risk)`, `100/3/No` gives `3.48 (moderate risk)`, `1/0/No` gives `0.00 (low risk)`, `0.5/0/No` gives `-0.42 (low risk)`, raw `-0.001` formats as `0.00 (low risk)`, raw `3.0` and `6.0` are moderate, `6.001` is high, `2.996` formats as `3.00 (low risk)`, `Yes`/`true`/`1` and `No`/`false`/`0` agree, and `Maybe`, `0`, `-1`, `Infinity` and `NaN` throw
- [x] 2.2 Add the input parser (design D3) that turns field text into `empty`, `valid` with a number, or `invalid` with a reason, using the strict decimal pattern and a finite check, with the extra `> 0` rule for dose; verify with unit tests that `0`, `-2.5`, `.5` and ` 3 ` parse, that `abc`, `0x10`, `1,5` and `1e400` are invalid, and that the dose rejects `0`, `0.0`, `0.00` and `-5` (DS-09, DS-10, DS-16)

## 3. Calculator page and registration

- [x] 3.1 Add `frontend/src/tools/dili-score/Page.tsx` using the layout components: the form, the `role="status"` result reading `DILIscore:` and either the result or "Waiting for input", the formula and legend, the note that the tier is decided before rounding, and the reference with its PubMed `ExternalLink` (design D4, D5); verify with `Page.test.tsx` covering DS-05 to DS-13, DS-18 and DS-20 to DS-22: initial state with "Required" on all three fields and no errors, "Valid" after a valid value, the reason after an invalid one, a cleared field returning to "Required", Submit enabling and disabling, logP `0`, Enter submitting, edits returning the result to pending, content order and wording, and nothing written to the console or browser storage
- [x] 3.2 Register the tool in the toolbox tool list with one entry in `frontend/src/registry/index.ts` (`id: 'dili-score'`, name "DILI Score", one-line description, route `/dili-score`, lazy page, no `dataset`, no `hasApi`); verify the registry unit test passes, `backend/app/api_tools.json` stays `[]` and the consistency test passes, and in the dev app the tool list and navigation show "DILI Score", `/dili-score` loads directly and on reload, the tab title names it, and the footer shows the app version and no data source
- [x] 3.3 Ask the owner of `dili-score/SPEC.md` whether it may be brought in step with the delta spec. If yes, add the DS-03 negative-score rule, DS-07's three states and DS-20 to DS-22 (section 4.1), with today's Updated date and every other requirement unchanged; verify its requirement IDs and rules match the delta spec. If no, leave SPEC.md untouched and record the decision under Workflow follow-up


## 4. Browser checks

- [x] 4.1 Add `/dili-score` to `e2e/tests/a11y.spec.ts` in four states: empty, all three fields valid, an invalid dose (`-5`), and a shown result; verify `ci/e2e.sh` reports no WCAG 2.1 AA violations for each
- [x] 4.2 Add `e2e/tests/dili-score.spec.ts` for the acceptance criteria in a real browser: the three worked examples, doses `0`/`0.0`/`-5` keeping Submit disabled, Enter calculating without a reload, edits returning to pending, the mouse wheel over a focused dose leaving `100` unchanged (DS-14), reload clearing everything, no network request on submit (DS-17), nothing in cookies, storage or the URL (DS-18), and the citation link's address, `target` and `rel` (DS-15); verify `ci/e2e.sh` passes, and that the existing same-origin and keyboard tests also pass with the tool registered
- [x] 4.3 Work through `docs/accessibility-checklist.md` for the page with one screen reader and browser pair, including keyboard order, focus visibility, invalid-field announcements, the result being announced without moving focus, and a 320 px wide window; verify by recording the pair used and any item that does not apply, with the reason, under Workflow follow-up below

## 5. Integration

- [x] 5.1 Run `ci/lint-test.sh`, `ci/e2e.sh` and `ci/build-image.sh`, start the built image, and open `/dili-score`; verify all pass, the production page works end to end with `100/3/Yes` showing `6.31 (high risk)`, and the browser console shows no Content-Security-Policy errors

## 6. Code review fixes

- [x] 6.1 Drop `inputMode="decimal"` from the logP field so touch keyboards keep the minus key (design D3); verify the browser tests still pass and the logP input has no `inputmode="decimal"`
- [x] 6.2 Add the DS-23 summary after Submit (design D4): one `role="status"` region reading "Not ready to calculate." and each field that is not valid with its status text, empty once the form is valid; add DS-23 to `dili-score/SPEC.md`; verify with browser tests for the load, invalid-dose and ready states and the accessibility checks
- [x] 6.3 Add a `required` prop to `TextField` and `SelectField` that sets `aria-required`, use it on all three fields, and reuse the page's status helper for the reactive-metabolite field; verify with component tests and the browser tests
- [x] 6.4 Add a registry unit test that the production tool list is exactly DILI Score, so fixture tools cannot reach a production build; verify it passes, and that it fails if the fixtures are added to the production list
- [x] 6.5 Update the two README passages that say the browser-test build holds only fixture tools; verify the wording matches `registry/index.ts`

## Workflow follow-up

- 4.3, 2026-12-22: manual pass by the user with NVDA and Firefox (versions not recorded). Keyboard navigation, screen reader announcements, 200% zoom and a 320 px wide window all pass. Not applicable: drawings and plots (the tool has no canvas or chart).
- 3.3, 2026-12-18: the owner approved updating `dili-score/SPEC.md`. It now has DS-03's negative-score rule, DS-07's three states (and the matching rows of the errors table) and DS-20 to DS-22, with the same 22 IDs as the delta spec.
- 3.1, 2026-12-22: `Page.test.tsx` added (33 tests covering DS-05 to DS-14, DS-16, DS-18 to DS-23); `ci/lint-test.sh frontend` passes. DS-14 is checked in jsdom only as both numeric inputs being `type="text"`; the real wheel check stays in the 4.2 browser test.
- Open a pull request; archive this change after review and merge.
