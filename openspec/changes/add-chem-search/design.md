# Design

## Context

See proposal.md for motivation and slicing. The shell gives every tool a frame, navigation, the data manifest and its startup validators, the TB-17 failure page, and a strict same-origin content policy (`img-src 'self' data:`, no inline scripts or styles). Two shell rules shape this design more than any other. No route may accept POST, PUT, PATCH or DELETE (TB-12, tested over every route), so a search is a GET. A dataset changes only by replacing its file and restarting (TB-14), and the running container mounts the data directory read-only.

RO2 left three things ready for Chem Search: a shared `DataTable` with no sorting, filtering or paging; a flat `backend/app/tool_ro2.py` with a note that `tools.py` becomes a package "when a second tool needs a router"; and the shell design's D4, which reserves SQLite opened `mode=ro` for this tool.

The source exports were checked while writing this change:

- `drugID.csv` has 3,588 compounds, 2,092 with a SMILES, and no duplicate LTKB IDs.
- `NCTRScore.csv` has 1,381 annotations. All of them match a compound, and none is duplicated. 1,137 belong to compounds with a SMILES.
- Neither file is valid UTF-8. Most non-ASCII bytes are Windows-1252 (`92`, `96`, `97`, `a0`, `d7`), a few are real UTF-8 (`c2ae`, `e28093`, `c397`, `e289a5`), and 14 lone `c2` bytes are corrupt.
- Ten identifier values end in a non-breaking space.
- 35 SMILES are exactly 255 characters long, which is the source column's limit (CS-74).
- DILI concern is spelled seven ways (CS-73).

## Goals / Non-Goals

**Goals:**

- An import that is deterministic, atomic and fully reported, so an operator can trust a refresh without reading code.
- Search rules that live in one place on the server and are pinned by tests, so the frontend never decides what matches.
- A shared table that copes with ~2,050 rows. Chem Search builds it now, and RO2 can pick up sorting from it later.

**Non-Goals:**

- A chemistry database or cartridge. At ~2,050 structures, a scan in memory is fast enough (D4).
- Chemistry in the browser. The page sends SMILES text and shows images; it parses no structures itself.
- Keeping anything in the URL or browser storage. That is slice 3, and this slice keeps all state in the page (D7).
- A place for the molecule editor. Slice 2 adds it beside the SMILES field. The search API takes SMILES so the editor can feed it unchanged.

## Decisions

### D1. Tool layout and standalone check

Backend: `backend/app/tools.py` becomes the package `backend/app/tools/`. `__init__.py` holds what `tools.py` holds today, `ro2.py` is `tool_ro2.py` moved as it is, and `chem_search/` holds `fields.py` (the field table: source column, label, group, kind), `decode.py`, `importer.py` (the command), `store.py` (reading the database), `search.py`, `depict.py` and `router.py`. `api_tools.json` becomes `["ro2", "chem-search"]`. `TOOL_ROUTERS` and `DATASET_VALIDATORS` gain `chem-search`.

Frontend: `frontend/src/tools/chem-search/` holds `api.ts` (fetch and response checks), `model.ts` (filtering, sorting and paging over rows, with no React), `reducer.ts` (page state), `Page.tsx` and their tests. The registry entry is `{ id: 'chem-search', name: 'LTKB Chem Search', description: 'Find LTKB compounds that contain a substructure.', route: '/chem-search', page: () => import('../tools/chem-search/Page'), dataset: { id: 'chem-search' }, hasApi: true }`.

The tool stays standalone. It has its own route, its own dataset declaration (`chem-search`, separate from `ro2` even though both come from LTKB), and its own router prefix `/api/chem-search`. It imports nothing from another tool. The only code it shares is in `layout/`, and the only server code it shares is in `app/data.py`.

*Alternative:* keep flat modules (`tool_chem_search.py`, `tool_chem_search_import.py`, ...). Rejected: Chem Search alone is seven modules, and the RO2 design already named this point as the time to convert.

### D2. RDKit on the server, pinned

RDKit is added to `backend/pyproject.toml` with an exact pin (`rdkit==2026.9.3`) and locked in `uv.lock`. It is used only on the server: in the import command, the search and the drawings. Release 2026.9.3 ships `cp315` `manylinux_2_28` wheels for x86_64 and aarch64, so the pinned `python:3.15.3-slim` images install it with no build step.

RDKit is called with fixed options in one module, `search.py`. Queries are read with `MolFromSmiles` and sanitised, so aromaticity is perceived the same way for queries and compounds, and a Kekulé benzene becomes aromatic (CS-19). Matching uses `SubstructMatchParameters` with `useChirality` set from the stereo option (CS-20), and every other option at its default. Under those defaults a query atom with no charge matches an atom of any charge, while a charge given in the query must be present in the match. That is how this design reads CS-19's "charges in the query must match", and the help text states it in those words.

*Alternative:* RDKit compiled to WebAssembly in the browser. Rejected: it needs `'wasm-unsafe-eval'` in the content policy, a multi-megabyte download, and a second copy of the matching rules that could drift from the server's. A different toolkit (Open Babel, CDK) was not considered further: RDKit has the Python wheels, the SVG drawing with highlights, and the MIT-style licence this deployment needs.

### D3. The import command

`python -m app.tools.chem_search.importer --compounds <csv> --annotations <csv> --out <dir>` writes `chem-search.sqlite` and `chem-search-import-report.md` into `<dir>`.

- **Atomic (CS-09).** Both files are written under temporary names in `<dir>` and renamed over the old ones with `os.replace` only after every check passes. A rejected import exits non-zero with a plain message and leaves both old files in place. A missing file or required column is found before anything is written.
- **Deterministic (CS-03).** Rows are written in LTKB ID order, with fixed column order and no row IDs taken from the source. Rebuilding the same files gives the same rows. Only the recorded import date differs.
- **Decoding (CS-06).** Each field is read as bytes and decoded as UTF-8 with a custom error handler. A byte that is not valid UTF-8 is mapped through Windows-1252, except where that would produce `Â` or `Ã`. Those are the lead bytes of UTF-8 sequences that lost their second byte, so they are treated as corrupt: dropped and reported. The rows listed in the spec's CS-06 scenarios are the handler's unit tests. Every recovered and every corrupt value goes in the report, so a person can check the heuristic against the real data.
- **Clean-up (CS-05, CS-72, CS-73).** Values are trimmed of whitespace, including U+00A0. Empty values become NULL. DILI concern values are mapped through one function to the four categories.
- **Structures (CS-01, CS-02, CS-07, CS-74).** A SMILES of exactly 255 characters is excluded before parsing. Otherwise the SMILES is parsed with RDKit's errors captured, and the canonical SMILES, InChIKey and formula are stored. RDKit's own log is redirected into the import report, never to the console only.
- **Provenance (CS-10).** A `meta` table holds the import date, the SHA-256 of each source file, the RDKit version and a schema version that the server checks at startup.

Tables: `compound` (every compound field plus `canonical_smiles`, `inchikey` and `formula`), `annotation` (keyed by LTKB ID) and `meta`. The report is Markdown, so it is readable in a pull request diff.

**Running it.** A `chem-search-import` service in `compose.yaml` and `compose.dev.yaml`, under the profile `tools`, uses the same image with `./chem-search` mounted read-only as the source and `./data` mounted writable as the output. The running app's mounts stay read-only. Refreshing the data is therefore: replace the two CSVs, run `docker compose --profile tools run --rm chem-search-import`, check the report, restart. The README documents those steps.

**What is committed.** The generated `data/chem-search.sqlite` and its report are committed, as `data/ro2.json` is, so a fresh checkout runs without an import step. A backend test checks that the SHA-256 values recorded in the committed database match the CSVs in `chem-search/`. A CSV that changes without a re-import therefore fails CI.

*Alternative:* import at server start (B in the exploration). Rejected with the user: a rejected import would leave the tool down instead of on its previous data, and the app would need a writable directory.

### D4. Search in memory, screened by fingerprints

At startup the dataset validator for `chem-search` opens the database read-only (`open_sqlite_readonly`), checks the schema version, and loads every row. It parses each canonical SMILES into an RDKit molecule and computes its pattern fingerprint. Everything is held on the data state, as RO2's payload is. Parsing ~2,050 SMILES takes well under a second. A database that is missing, unreadable or the wrong version is reported through `DatasetInvalid`, so the TB-17 page and the 503 health check apply unchanged.

`GET /api/chem-search/search?q=<smiles>&stereo=<0|1>` parses the query, applies CS-66's limits (2,000 characters, then 200 heavy atoms), screens the compounds whose fingerprint does not contain the query's, and runs the substructure match on the rest. It answers `{"count": n, "ids": [...]}` in LTKB ID order. A query error answers 400 with `{"detail": "<plain reason>"}` (CS-62). RDKit's parse errors are captured and turned into plain words, for example `Ring closure 1 is not closed`, with a fallback of `The SMILES could not be read.`. Every 4xx and 5xx is logged with the query (CS-63).

There is no result limit (CS-28). Even `C` returns ~2,050 short IDs. A benchmark test runs `c1ccccc1O` and `C` against the full committed dataset and asserts CS-64's limits with margin to spare.

*Alternative:* store pickled molecules in SQLite to skip parsing at startup. Rejected: the pickle format is tied to the RDKit version, and parsing is already fast. *Alternative:* return full rows from the search. Rejected: the page already holds every row (D6), so IDs are enough, and the response stays small.

### D5. Drawings are SVG images served by the tool

`GET /api/chem-search/compounds/<ltkb-id>/structure.svg` draws a compound. With `q` and `stereo`, it marks the atoms and bonds of the first match (CS-32). `GET /api/chem-search/query.svg?q=<smiles>` draws the query (CS-33). Both use RDKit's SVG drawer and are shown with `<img>`, which the content policy already allows from the same origin. An SVG loaded through `<img>` cannot run script. Responses carry `Content-Type: image/svg+xml` and a cache header keyed to the dataset's import date.

The match highlight is drawn as a halo around the matched atoms and a widened band along the matched bonds. Both are shapes, not only a colour change. Each image's text alternative says whether a match is marked (CS-31, CS-32). The SMILES column is the text equivalent of every drawing, so no canvas exemption is needed.

The page asks only for the drawings on the current page of the table, and the images load lazily.

*Alternative:* inline SVG strings in the row data. Rejected: ~2,050 drawings in one response, and inline SVG markup inside a React tree for no gain over `<img>`. *Alternative:* PNG. Rejected: bigger, blurry when zoomed, and no simpler to make.

### D6. The page holds every row; the shared table pages them

`GET /api/chem-search/compounds` returns every compound and its annotation once, as `{"columns": [...], "rows": [...]}`. The column list (key, label, group, kind) comes from `fields.py`, so the labels and groups have one source (CS-38). Its size is about 1 MB of JSON. The app gains Starlette's `GZipMiddleware` for responses over 1 KB, which brings this to about 200 KB and also helps RO2. That is a change to `main.py`, not to any shell requirement.

Filtering, sorting and paging run in `model.ts` over the rows in memory, as pure functions:

- Free text matches any field, ignoring case (CS-43).
- Per-column text filters match only their own column (CS-44).
- Typed filters cover DILI concern, verified DILI concern, severity class and boxed warning (CS-46).
- All filters are joined with AND (CS-45).
- Sorting is stable, puts missing values last in both directions, and compares numbers as numbers (CS-37).

Search results are a set of IDs that restricts the base rows, and filters apply on top of that. So clearing filters never loses the search (CS-47), and Show all compounds clears only the set (CS-30).

The shared `DataTable` in `layout/table.tsx` gains optional props:

- Sortable headers, using `aria-sort` and a text label.
- Paging, with a page-size choice and controls labelled in text.
- A custom cell renderer for the drawing column.
- A caller-supplied row-count text, used for "Showing X of Y".

New shared components join it: a grouped column picker (fieldsets of checkboxes, each group with Show all and Hide all) and a checkbox group for the category filters. With no new props, `DataTable` renders exactly what it does today, and RO2's tests pin that. Paging is used instead of virtual scrolling because screen readers handle paged tables well and virtual scroll poorly, and every row stays reachable by keyboard (CS-36).

*Alternative:* filter and sort on the server. Rejected: every keystroke would be a request, for a dataset the page can hold, and CS-43 asks the filter to update as the user types.

### D7. Page state

One reducer in `reducer.ts` holds the page state: `{ query, stereo, search: idle | running | {ids, querySmiles, stereo} , message, filters, sort, visibleColumns, page, compounds: loading | failed | rows }`. Each requirement with a state change is one case, tested without rendering:

- Search with an empty query (CS-23)
- A query error (CS-24) or a failed request (CS-75), each keeping the results and filters
- A search with results (CS-25) or none (CS-26)
- Show all compounds (CS-30), Clear query (CS-16) and Clear filters (CS-47)
- A failed or retried compound list (CS-76)

While a search runs, the Search button says "Searching…" and is unavailable, so a second request cannot start (CS-27). The match count, the row count and the busy state are announced through the shell's live-region component. Nothing is written to the URL or to storage in this slice.

### D8. Fixture data for the browser tests

`e2e/data/chem-search/` holds two small CSVs of about a dozen compounds, chosen to cover the spec's scenarios:

- acetaminophen, aspirin and ibuprofen
- the two ambenonium rows
- one compound with no SMILES, one with an unparseable SMILES and one of 255 characters
- a charged quaternary nitrogen
- a stereo pair
- a Windows-1252 byte, a corrupt byte and a trailing non-breaking space

The fixture `e2e/data/chem-search.sqlite` is built from them by the same import command and committed. The same fingerprint test keeps it in step with its CSVs. The e2e manifest declares `chem-search` beside `ltkb` and `ro2`.

`/chem-search` is added to the accessibility pages in each state a user can reach: first load, results with a match highlighted, no results, an invalid query, the column picker open, and the compound list failing.

## Risks / Trade-offs

- **RDKit grows the image, and the image scan may flag what it bundles** → the wheel is ~40 MB. `ci/scan-image.sh` runs on the new image as a task, and any finding goes through `.trivyignore` with a reason and a review date, as the scan's rules require. It is never silenced in bulk.
- **The decoding heuristic is a guess about how the export went wrong** → every recovered and every dropped byte is listed in the report by LTKB ID and field, and the real rows are unit-test fixtures. A wrong guess shows up in the report diff, not silently in the data.
- **The 255-character rule could exclude a real 255-character SMILES** → such a SMILES is very unlikely to be genuine, given that 35 end at exactly that length and none is longer. The report lists every exclusion, so one can be restored once the source supplies the full string.
- **Fingerprint screening must never drop a true match** → RDKit's pattern fingerprint is built for this. A test runs every query in the spec with and without screening and asserts the same IDs.
- **A committed binary database is hard to review** → the Markdown report beside it is the reviewable diff, and the fingerprint test ties the binary to its sources.
- **One response of every row** → ~200 KB compressed, fetched once. CS-65 is measured by an e2e timing check on the full dataset as well as the fixture.
- **Third-party calls:** none. RDKit runs inside the application, drawings are served by the application, and this slice has no molecule editor. No approval is needed. The editor in slice 2 is where CS-67's check applies.

## Migration Plan

`tool_ro2.py` moves to `tools/ro2.py`, and its imports and tests move with it. RO2's behaviour does not change, and its tests and e2e suite must pass unchanged. Deploying needs nothing beyond the new image and the new `data/` files, both committed. To roll back, revert the merge. RO2 does not depend on anything this change adds.

## Open Questions

- Who maintains the source export, and how often is it refreshed? The dataset date in `data/manifest.json` is `unknown` until that is known, following RO2's precedent. It is one field and changes no requirement.
- What Drug status and Ver. disp. mean. Until then they are plain Property columns.
- Whether structures should be cleaned at import (CS-11). This is a scientific decision for whoever owns the data, and it would come as its own change with its rules published.
- Which molecule editor slice 2 uses, and whether a commercial one is acceptable (CS-12, CS-67, CS-68).
- The default page size of the table. The design starts at 50 rows, and it can be tuned after use without changing a requirement.
