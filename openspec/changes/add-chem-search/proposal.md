# Proposal

## Why

LTKB Chem Search is the last of the three tools in `docs/spec-standard.md` and the reason the toolbox has a server: it finds every LTKB compound that contains a given substructure and shows its identifiers and DILI classification. Its spec (`chem-search/SPEC.md`, CS-01 to CS-71) is about the size of the other two tools together, and it brings two new dependencies, a chemistry toolkit and a molecule editor. Building it in one change would put both on one long branch, so it ships in three slices, and this change is the first: a usable tool searched by SMILES, with the molecule editor left to the second.

## What Changes

- Add LTKB Chem Search at `/chem-search`, registered with one entry in the frontend registry, with a dataset declaration and a server router.
- Add an **import command** that rebuilds the dataset from the two source exports (`chem-search/drugID.csv` and `chem-search/NCTRScore.csv`) in one repeatable step. It decodes each field in its real encoding, parses every structure, stores a canonical form, InChIKey and molecular formula, and writes a database file plus an import report. A rejected import leaves the previous data untouched. The data is then replaced by copying the file into the data directory and restarting (TB-14).
- Add **substructure search** by SMILES, with fixed and documented matching rules, an option to respect stereochemistry, a match count, a no-results message, a busy state, and a "Show all compounds" action.
- Add a **2D drawing of each compound's structure**, with the matched substructure highlighted, and the query itself shown above the results.
- Add the **results table**: every field available as a column, show and hide by group, sorting, a free-text filter and per-column filters that combine, typed filters for the scoring fields, and a row count that reads "showing X of Y".
- Add readable errors for an empty or invalid query and for a failed search, each leaving the query and the previous results in place.
- Extend the shell's shared data table so it can carry ~2,100 rows with sorting, column visibility, filters and paging. RO2's table keeps working as it does today.
- Requirement changes against the source spec:
  - **CS-72 (new):** the import trims stray whitespace, including non-breaking spaces, from identifier fields and reports it. Ten identifiers in `drugID.csv` end in one, which would break the per-column filters and the external links.
  - **CS-73 (new):** the import maps the DILI concern values to the four categories. The source spells them seven ways (`No-DILI-concern` beside `No-DILI-Concern`, `Ambiguous DILI-concern` with a space), and the typed filters need one spelling.
  - **CS-74 (new):** the import excludes a SMILES of exactly 255 characters as truncated, and reports it. 35 SMILES in `drugID.csv` stop at that length, the source column's limit, and a truncated SMILES can parse as a smaller, wrong molecule. Corticotropin and corticorelin share a SMILES only because both were cut off at the same point.
  - **CS-75 (new):** a failed search keeps the query, results and filters on screen. The source spec's error table states this, but no requirement carried it.
  - **CS-76 (new):** a failure to fetch the compound list at runtime shows a message with Try again and keeps the query. A failure at startup is TB-17's case.
  - **CS-70 withdrawn:** showing the data source, dataset date and app version is TB-08, which the toolbox already provides.
  - **CS-71 withdrawn as a requirement:** it asks for automated tests rather than a behaviour. Its query/result pairs become scenarios on CS-18 and CS-19.
  - **Acceptance criterion 14** uses a character the data really holds (®), since neither export contains µ.

## Capabilities

### New Capabilities

- `chem-search`: the LTKB Chem Search tool (tool prefix CS). This change brings in the data import and derived structure fields, SMILES query input, matching rules, running a search, drawings of matches, the results table and its filters, errors and user feedback, and the tool's performance and input limits. Requirements keep their IDs from `chem-search/SPEC.md`, so the later slices add the IDs this one leaves out and no ID moves.

### Modified Capabilities

None. The tool relies on the toolbox-shell requirements as they stand. It is the first tool with a database and a structure search, so it exercises TB-08, TB-12, TB-14 and TB-17 rather than changing them.

## Impact

- `frontend/src/registry/index.ts`: one new entry with `dataset: { id: 'chem-search' }` and `hasApi: true`.
- New `frontend/src/tools/chem-search/`: the search form, query state, results table wiring, filters and their tests.
- `frontend/src/layout/table.tsx`: sorting, column visibility, per-column filters and paging, added without changing what RO2 shows.
- `backend/app/`: `tools.py` becomes a package, as the RO2 design foresaw for a second router. A new Chem Search router and import module go in, and `api_tools.json` gains `chem-search`.
- **New dependency:** RDKit, on the server only. Release 2026.9.3 ships wheels for Python 3.15 on Linux x86_64 and aarch64, which matches the pinned base image.
- `data/`: a generated `chem-search.sqlite` and its import report, declared in `data/manifest.json`. `e2e/data/` gains a small fixture database built by the same import command.
- `compose.yaml` / `compose.dev.yaml`: a way to run the import command with the data directory writable. The running app keeps it read-only.
- `e2e/tests/`: `/chem-search` added to the accessibility and same-origin pages, plus a browser test for the acceptance criteria.
- No third-party calls. The server does all chemistry locally, and drawings are served by the application itself.

**Out of scope for this change:**

- The molecule editor and everything that depends on it: drawn queries, editor/SMILES sync, MOL/SDF queries, the editor's licensing and outside-call checks (CS-12, CS-14, CS-15, CS-17, CS-67 to CS-69). These are slice 2.
- Compound detail view, external links, CSV and SDF export, and keeping the query, filters and column choices in the URL or browser storage (CS-29, CS-41, CS-42, CS-48 to CS-61). These are slice 3.
- Cleaning structures at import, i.e. removing salts and solvents and neutralising charges (CS-11). Structures are searched as the source supplies them, and the question stays open for whoever owns the science.
- Everything `chem-search/SPEC.md` already leaves out: editing data, accounts, saved searches, compounds without a structure, similarity, exact-match and batch search, and identifier lookup.
- Changing the source exports. They are used as supplied, and the import reports their faults rather than correcting them by hand.
