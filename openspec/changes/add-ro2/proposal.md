# Proposal

## Why

DILI Score proved the path for adding a tool to the toolbox shell, but it has no dataset and no server side. RO2 is the next tool in `docs/spec-standard.md` and the first with data: about 500 drugs plotted by daily dose and lipophilicity against the Rule-of-Two thresholds. Building it now exercises the shell's dataset declaration, manifest and read-only data rules (TB-08, TB-14, TB-17) while the shell is still small enough to correct.

## What Changes

- Add the Rule-of-Two (RO2) tool at `/ro2`, registered with one entry in the frontend registry, so it appears in the tool list and the navigation.
- Add the scatter plot: fixed axes (log10 dose from −3 to 5.8, logP from −10 to 10), a grid, the two drug classes, a legend, dashed threshold lines defaulting to dose 100 mg and logP 3, translucent marking of the high-risk region, and a crosshair that locks to the thresholds.
- Add the interactions: hover for the nearest point within a small pick distance with a tooltip and a highlight ring, clicking a point to make its ring permanent, an unlock control, and click-to-move thresholds that re-lock where they are set.
- Add the user-defined drug form (dose, logP, optional name) with GO and RESET. Each GO adds a diamond marked as inside or outside the high-risk region at the moment it was added.
- Add the **table of plotted drugs** as the non-visual alternative to the plot, and numeric threshold inputs as the keyboard route to moving the thresholds. Together they give the same information and the same actions as the canvas (RO-36, RO-44, and the spec's open question on accessibility).
- Move the source dataset into the read-only data directory and declare it in the manifest, so the page frame shows its source and date and the data is replaced by restarting, not by rebuilding.
- Add a server router under `/api/ro2` that serves the dataset from that directory. **This restates RO-66.** `ro2/SPEC.md` says the tool has no backend, which was true of the standalone app that shipped the file beside its page. Inside the toolbox a dataset in the frontend build could only be replaced by a rebuild, which contradicts TB-14. The tool still has no persistence, no accounts, no URL state and no analytics, and the only runtime data is the one dataset.
- **Drop the drug detail page.** `RO-48`, `RO-49` and `RO-50` are withdrawn: the toolbox has no such page, and the spec's default (`index_drug.html`) would 404. Clicking a drug point keeps its highlight ring and opens nothing. The IDs are retired, not reused, and the links can return as a later change once a detail page exists.
- Add the static content: the tool's display name, the order of the page's parts, the logP help text with its two external links, and the three-item reference block.

## Capabilities

### New Capabilities

- `ro2`: the Rule-of-Two tool. It covers the dataset and its missing-value sentinel, classification and plotted coordinates, the plot and its fixed axes, the threshold lines and high-risk region, the crosshair and lock state, hover, tooltips and highlight rings, the user-defined drug form, the table of plotted drugs as the non-visual alternative, the static help and reference content, error handling, and the tool's statelessness. Requirement IDs RO-01 to RO-68 come from `ro2/SPEC.md`, with RO-48 to RO-50 withdrawn and RO-08 raised from May to Must, since the table must not be silently partial. A few gain detail the source spec left implicit: RO-07's off-range points, RO-37's tie-breaking, and RO-55's region mark at the moment of creation. New IDs RO-69 to RO-72 cover the table and the rule that a failure leaves the user's work in place, which `ro2/SPEC.md` raises only as an open question.

### Modified Capabilities

None. The tool relies on the toolbox-shell requirements as they stand. It is the first tool to declare a dataset, so it exercises TB-08, TB-14, TB-16 and TB-17 rather than changing them.

## Impact

- `frontend/src/registry/index.ts`: one new entry, with a dataset declaration and `hasApi: true`.
- New `frontend/src/tools/ro2/`: the data loading and classification module, the plot, the table, the form and their tests.
- `frontend/src/layout/`: any shared form or table component the page needs that does not exist yet. A tool may not import the design system directly.
- `backend/app/`: a new `tools/ro2.py` router, its id added to `api_tools.json`, and tests.
- `data/`: the dataset file moves here from `ro2/`, and `data/manifest.json` declares it. `e2e/data/` gains a small fixture dataset so the browser tests do not carry 500 records.
- `e2e/tests/`: `/ro2` added to the accessibility pages in each state a user can reach, plus a browser test for the acceptance criteria.
- No new third-party calls. The logP help text and the three references are links the user follows, which TB-13 allows. Whether the plot needs a charting library is a design decision; any candidate must work under the strict content policy and be bundled, not loaded from a CDN.

**Out of scope:**

- Everything `ro2/SPEC.md` leaves out: per-drug reactive-metabolite data, legend toggling, point selection beyond the persistent rings, saving state, and keeping state in the URL.
- The drug detail page and the links to it, as above.
- Counts of drugs per region for the current thresholds, and any other future addition in the source spec's section 10.
- Changing the reference dataset or its values. The file is used as supplied.
- Chem Search.
