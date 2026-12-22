# Design

## Context

See proposal.md (Why) for the reasons this tool comes first. The shell constrains the approach in four ways (see the archived `toolbox-shell` design):

- A tool is one entry in `frontend/src/registry/index.ts`, with a lazily loaded page. Today that list is empty in production and holds only fixture tools in `--mode e2e` builds.
- Only files in `frontend/src/layout/` may import USWDS (enforced by `layout/boundary.test.ts`). A tool builds its page from shared layout components. Today those are only `Page` and `Section`, so there are no form controls to use.
- The browser tests (`e2e/tests/a11y.spec.ts`, `keyboard.spec.ts`, `same-origin.spec.ts`) run against the e2e build, which has no real tools.
- The server sends a strict same-origin Content-Security-Policy, so inline scripts and styles injected at runtime fail.

## Goals / Non-Goals

**Goals:**

- A pure calculation module that a test can check against every acceptance value without rendering anything.
- Form components in the shell that RO2 (its user-drug form) and Chem Search (its SMILES field) can reuse, so a tool's page never imports USWDS directly.
- Real tools covered by the same browser accessibility, keyboard and same-origin checks as the fixtures.

**Non-Goals:**

- A form library or a validation framework. The form has three fields.
- Server code. The tool has no router and declares no dataset.
- Changes to shell behavior or to any TB requirement.

## Decisions

### D1. Tool layout and standalone check

`frontend/src/tools/dili-score/` holds `calc.ts` (the formula, the reactive-metabolite mapping, the tier rule and the formatting, with no React), `Page.tsx` (the form and its state) and their tests. The registry entry is `{ id: 'dili-score', name: 'DILI Score', route: '/dili-score', page: () => import('../tools/dili-score/Page') }`, with no `dataset` and no `hasApi`.

The tool stays standalone. It has its own route, declares no dataset, imports nothing from another tool, and keeps all state in the page's component state. Nothing goes in the URL, browser storage or a context shared with other tools (DS-18).

**Third-party calls: none.** The PubMed citation is a link the user follows, which TB-13 allows, so it needs no approval.

### D2. `calc.ts` throws on bad input and the page validates first

`calculateScore(dailyDose, logP, rmf)` throws a `RangeError` for a dose that is not finite or is ≤ 0, for a logP that is not finite, and for any unsupported reactive-metabolite value (DS-02, DS-16). `riskTier(score)` uses `< 3`, `<= 6` and `> 6` on the raw score (DS-04). `formatResult(score)` uses `toFixed(2)` plus the label (DS-03). The score is negative whenever `0.608 * ln(dailyDose) + 0.227 * logP` is below zero and reactive metabolite formation is `No`, for example a dose below 1 mg with logP `0`. Negative scores display as negative. A formatted `-0.00` is replaced by `0.00`.

`toFixed` rounds the stored binary value, so a score that looks like an exact half, such as `2.675`, can round down (`2.67`). That is acceptable for a risk estimate shown to 2 decimal places. The tier is unaffected, because it uses the raw score.

The page validates first and enables Submit only for valid input (DS-08). So a thrown error can only come from a bug. The page catches it, shows no score and keeps the pending indicator, so the user's inputs stay in place.

*Alternative:* return `null` or a result object for bad input. Throwing matches DS-02's "an error, not a silent default", and it cannot be ignored by mistake.

### D3. Numeric fields are text inputs with a strict decimal parse

The dose and logP fields use `type="text"`, not `type="number"`. Dose also sets `inputMode="decimal"`, so touch devices offer a number keypad. logP does not: the iOS and most Android decimal keypads have no minus key, and logP can be negative, so logP keeps the full keyboard. Reasons for text inputs:

- A text input does not change on the mouse wheel, so DS-14 needs no event handling.
- The page sees the raw text. `type="number"` reports `""` for both an empty field and an unparsable one, so it cannot tell "empty" from "invalid" for DS-07 without reading `validity.badInput`, which browsers implement unevenly.

Parsing trims the text, accepts only plain decimal or exponent notation (`^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$`), then calls `Number` and requires a finite result. That rejects `abc`, `0x10`, `1,5` and `1e400` (DS-16), and accepts `0`, `-2.5` and `.5`. A dose must also be greater than 0 (DS-09). Each field's state is `empty`, `valid` or `invalid`, with a reason.

*Alternative:* `type="number"` with a wheel handler. More code, and the browser's own spinner and parsing would differ between Chrome, Firefox and Safari.

### D4. Every field always shows its state in text

Each of the three fields carries a status message tied to it by `aria-describedby`, and the message always matches the current value (DS-07):

- **Empty:** "Required". It is plain hint text, not an error, so the page does not open full of errors (DS-06).
- **Valid:** "Valid".
- **Invalid:** the reason, for example "Enter a number greater than 0". The field gets `aria-invalid="true"` and the USWDS error style.

The status updates as the user types. It is not a live region, so a screen reader reads it when the user reaches the field, not on every keystroke. Each field also sets `aria-required="true"`.

Field status alone leaves a screen reader user stranded: the message changes while focus stays in the field, so nothing is announced, and a disabled Submit is out of the tab order. So the page adds one polite `role="status"` summary after Submit (DS-23). While Submit is disabled it reads "Not ready to calculate." followed by "<label>: <status text>." for each field that is not valid. When the form is valid it is empty. Being one region, it speaks only when the summary text changes. Typing `10` after `1` changes nothing, so it does not chatter on every keystroke.

*Alternatives:* show the state only after a field is touched, and say nothing for valid fields. That keeps the form quieter, but it fails DS-07, which asks for all three states, and it leaves a disabled Submit unexplained on load. Making each field's status a live region would announce errors, but it would also speak "Valid" or "Required" on many keystrokes. Keeping Submit enabled and reporting problems on submit is a common accessible pattern, but it contradicts DS-08.

### D5. Result is an `aria-live` status region

The result is a `role="status"` (polite live region). It always starts `DILIscore:` and then holds either the formatted result or the pending text "Waiting for input" (DS-13). The pending text is real text, not an icon, so assistive technology reads it. A new result is announced without moving focus (DS-13 second scenario). Any input change sets the result back to pending (DS-12).

### D6. New shared form components in `layout/`

Add to `frontend/src/layout/` small wrappers over the USWDS form patterns, each with a visible label linked to its control and a status message (D4):

- `TextField`: label, value, `inputMode`, `required` (sets `aria-required`), a status of `empty`, `valid` or `invalid`, and the message text.
- `SelectField`: label, a disabled "Select an option" prompt, options, `required`, and the same status and message.
- `SubmitButton`: a button whose disabled state is set by the tool.
- `Form`: a `<form noValidate>` whose `onSubmit` calls `preventDefault()` and then the tool's handler, so Enter submits without a reload (DS-11). The handler runs only when the tool says the form is valid.
- `ExternalLink`: `target="_blank"`, `rel="noopener noreferrer"`, and visually hidden text "(opens in a new tab)" (DS-15). SPEC.md asks only for the new tab and the protected opener. The hidden text goes beyond it: it warns screen reader users of the new tab, in line with TB-10, and the spec's DS-15 scenario records it.

These carry no DILI-specific behavior, which keeps them reusable by RO2 and Chem Search. The formula's subscript `e` (DS-21) is plain `<sub>` markup in the tool's page and needs no component.

*Alternative:* build the controls inside the tool. That would break the USWDS boundary test and repeat the work in every tool.

### D7. Real tools are in the e2e build too

`registry/index.ts` exports `productionTools` and, in `--mode e2e`, `[...productionTools, ...e2eTools]`. Browser tests then run against `/dili-score` in the same build as the fixtures, and every later tool gets the same coverage for free. Shell tests that assume only the fixtures are registered are updated to look for the fixtures by name, not to count every entry.

*Alternative:* a second e2e build for real tools. That doubles the build time and the Compose setup for no gain.

### D8. Tests

- `calc.test.ts` (Vitest): every acceptance value, the boundaries `3`, `6`, `6.001` and `2.996`, the negative score `-0.42` and the `-0.001` to `0.00` case, all six reactive-metabolite spellings, the bad values, and that `calculateScore` never returns a non-finite number.
- `Page.test.tsx` (Testing Library): initial state, the empty, valid and invalid status text on each field, Submit enabling, `0`/`0.0`/`-5` doses, logP `0`, clearing on edit, Enter, the wheel, and content order and text (DS-20 to DS-22).
- e2e: add `/dili-score` to `a11y.spec.ts` in its empty, invalid-input and result states. Add a `dili-score.spec.ts` that checks the acceptance criteria in a real browser, including no network request on submit, nothing written to storage, reload clearing the inputs, and the citation link's `target` and `rel`.

### D9. Diagnostic log (DS-19) is not built

DS-19 is a May. Not building it is the simplest way to keep it off in production. The `Page.test.tsx` check that nothing is written to the console stays, so a later log has to be gated on the build mode.

## Risks / Trade-offs

- [Floating-point results at a boundary differ from the original tool by one unit in the last place] → the tier uses the same plain arithmetic the formula states, and the tests check the boundaries with the exact values from the spec.
- [Strict parsing rejects input a user might expect to work, such as `1,000` or a comma as a decimal point] → the error text says to enter a plain number, for example `100` or `2.5`. Locale-aware input is not in the spec.
- [Adding real tools to the e2e build breaks a shell test that counts tools] → D7 updates those tests in the same change.
- [Form components designed around one tool fit later tools poorly] → they wrap plain USWDS patterns with no tool-specific options. RO2 and Chem Search can extend them in their own changes.
- [A status message on every field adds text to read, and "Valid" on each field can feel noisy] → the messages are short, only invalid ones are styled as errors, and they are not live regions, so a screen reader does not repeat them while the user types.

## Migration Plan

None. The tool is new, and adding it changes only the tool list and navigation. Rollback is removing the registry entry.

## Open Questions

- Should the risk tier use the rounded score, so `2.996` shows `3.00 (moderate risk)`? The spec keeps the unrounded rule (DS-04), which matches the original tool. Changing it later would be a one-line change in `riskTier` plus a spec update, and DS-05's note would go away.
- `dili-score/SPEC.md` is a Draft that may have an owner outside this change, and it now duplicates the main spec. Task 3.3 brings it in step (the DS-03 negative-score rule, DS-07's three states, and the new DS-20 to DS-22) only once the owner agrees. If they do not, the new rules and IDs live in the OpenSpec spec only, and SPEC.md is left as it is. Separately: should SPEC.md stay the human-facing spec long term, or be removed once the change is archived?
