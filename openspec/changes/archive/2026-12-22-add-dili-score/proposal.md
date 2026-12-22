# Proposal

## Why

The toolbox shell is built and tested, but no tools are registered, so the app shows only "No tools are available." DILI Score is the simplest of the three planned tools: one formula, three inputs, no dataset and no server. Building it first proves the full path for adding a tool to the shell (a registry entry, a lazily loaded page, shared form components, unit tests and browser accessibility checks) before RO2 and Chem Search bring in data and a server.

## What Changes

- Add the DILI Score tool at `/dili-score`, registered with one entry in the frontend registry. It appears in the tool list and the navigation.
- Add a calculation module that computes `score = 0.608 * ln(dailyDose) + 0.227 * logP + 2.833 * rmf` at full precision. It assigns the risk tier from the unrounded score, with 3 and 6 counting as moderate, and formats the result as `<score to 2 dp> (<tier> risk)`.
- Add the calculator page: three labelled inputs that always say in text whether they are empty, valid or invalid, a Submit action that stays disabled until all inputs are valid, a result area with a pending indicator, the formula and risk legend, and the model citation linking to PubMed.
- Add the shared form components the page needs (numeric input, single choice, submit button, field message, live result) to the shell's layout components. Tools may not import the design system directly, so these components carry its styles.
- Include the real tools in the e2e build alongside the fixture tools, so the existing accessibility and same-origin browser checks cover `/dili-score`.
- The tool declares no dataset and has no server router. The page shows only the app version (TB-08). Nothing is stored or sent to a server.

## Capabilities

### New Capabilities

- `dili-score`: the DILI Score tool. It covers the calculation, the input mapping and precision, the risk tiers, the calculator form and its validation, the result and pending states, the formula, legend and citation, error handling, and the tool's statelessness and no-network rule. Requirement IDs DS-01 to DS-19 come from `dili-score/SPEC.md`. Two of them gain detail: DS-03 covers negative scores and never shows `-0.00`, and DS-07's three field states get a scenario each. DS-20 to DS-22 are new. They give IDs to the page content, the formula and legend, and the citation in SPEC.md section 4.1, which had none. SPEC.md is updated to match only if its owner agrees.

### Modified Capabilities

None. The tool relies on the toolbox-shell requirements as they stand. The new form components implement TB-09 and TB-10 for more kinds of control and change no shell requirement.

## Impact

- `frontend/src/registry/index.ts`: one new entry, and the e2e build lists real tools as well as fixtures.
- New `frontend/src/tools/dili-score/`: the calculation module, the page and their tests.
- `frontend/src/layout/`: new shared form components, built on USWDS.
- `e2e/tests/`: `/dili-score` added to the accessibility pages, plus a browser test for the acceptance criteria.
- No backend change. `backend/app/api_tools.json` and `data/manifest.json` stay empty. No new dependencies are expected.
- No third-party calls. The PubMed citation is a link the user follows, which TB-13 allows.

**Out of scope:**

- Everything `dili-score/SPEC.md` leaves out: saving, comparing or exporting calculations, looking up a drug's values from LTKB data, calculating logP or dose from a structure or name, and linking to other tools.
- The diagnostic log in DS-19 (May). It is not built in this change.
- Changing how the risk tier is decided at a rounding boundary (the spec's open question). This change keeps the spec's rule: the tier comes from the unrounded score.
- RO2 and Chem Search.
