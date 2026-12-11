# LTKB Chem Search — High-Level Specification

Derived from reverse-engineering the existing repo (FastAPI + SQLite + React). Written to be tech-stack agnostic. Items marked **[Quirk]** are existing behaviors/bugs worth consciously deciding to keep or fix.

---

## 1. Purpose

A small, read-only web application for exploring the **Liver Toxicity Knowledge Base (LTKB)** — a dataset of drugs/compounds with identifiers and drug-induced liver injury (DILI) label-based scoring (NCTR/FDA). Users can:

1. Browse the full compound table.
2. Draw a chemical structure and find all compounds that **contain it as a substructure**.
3. Filter, show/hide columns, and export results as CSV.

There is no authentication, no user data, and no write operations at runtime. The dataset is static and loaded once at build/deploy time.

---

## 2. System Overview

| Piece | Responsibility |
|---|---|
| **Data loader (offline, one-shot)** | Ingest two CSV exports (from LTKB's Access DB) into a relational store. |
| **Backend API** | Serve compound + scoring data as JSON; run substructure search using a cheminformatics toolkit; serve the built frontend as static files. |
| **Frontend SPA** | Structure editor, results table, filtering, column visibility, CSV export. |

Single deployable unit: one process serves both the API (`/api/*`) and the static SPA (`/`). The database is mounted in as a prebuilt file, not built at app start.

---

## 3. Data Model

Two entities, one-to-many (a compound can have 0..N label-score rows).

### 3.1 `drug_ids` (compound / identifiers) — PK `ltkb_id`

| Field | Type | CSV source column | Notes |
|---|---|---|---|
| ltkb_id | string (PK) | LTKBID | e.g. `LT00001` |
| compound_name | string | CompoundName | |
| mesh_id | string | MeshID | |
| pubchem_cid | integer | Pubchem_CID | |
| casn | string | CASN | CAS number; may contain multiple space-separated values |
| drugbank_id | string | DRUGBANK_ID | |
| drug_status | string | Drug_Status | Empty in all current data |
| brand_name | string | BRAND_NAME | |
| smiles_code | string | SmilesCode | Structure; **empty for ~42% of rows** (1496 of 3588) |
| wiki_name | string | WIKIName | |
| unii_id | string | UNII_ID | |
| chemspider_id | string | ChemSpider_ID | numeric-looking, treat as string-or-int |
| kegg_id | string | KEGG_ID | |
| chebi | string | ChEBI | e.g. `CHEBI:50667` |
| chembl | string | ChEMBL | e.g. `CHEMBL1425` |
| atc_code | string | ATC_Code | may contain multiple space-separated codes |
| ver_disp | integer | VER_DISP | values seen: 1, 2, 3, 9, blank |

The CSV also has an `ID` column (row number) that is **not** loaded.

### 3.2 `nctr_scores` (label DILI scoring) — FK `ltkb_id → drug_ids.ltkb_id`

| Field | Type | CSV source column | Notes |
|---|---|---|---|
| ltkb_id | string (FK) | LTKBID | No PK on this table |
| druglabel_set_id | string | DrugLabel_SET_ID | SPL set GUID, or literal `drugs@fda` |
| spl_id | integer | SPL_ID | often blank |
| ltkbbd_index | integer | LTKBBD_Index | |
| routes | string | Routes | Orally / Injection / Topically / Inhalation / Others / Ophthalmic / NASAL / Topical / blank |
| label_section | string | LabelSection | Adverse reactions / Warnings and precautions / Box warning / Withdrawn / Discontinued / `no mentioned` / blank |
| severity_class | integer | SeverityClass | 0–8, blank possible |
| dili_concern | string | DILIConcern | `No-DILI-Concern` / `Less-DILI-Concern` / `Most-DILI-Concern` (case varies: some `...-concern`) / blank |
| dili_description | string | DILIdescription | free text, can be long |
| comments | string | Comments | free text |
| verified_dili_concern | string | VerifiedDILIConcern | `vNo-…`, `vLess-…`, `vMost-DILI-Concern`, `Ambiguous DILI-concern`, blank |
| box_warnings | string | BoxWarnings | `Yes` or blank |

The CSV also has `ID` and `LabelCompoundName` columns that are **not** loaded.

### 3.3 Current dataset facts (for sanity checks)
- 3,588 compounds; 1,381 score rows covering 1,381 distinct compounds (so currently 0..1 per compound in practice, but the schema allows many); no orphan score rows.
- Source CSVs are in `input_data/` (committed). Files contain non-ASCII junk (e.g. `�`) and CRLF/quoting; the current loader **strips all non-ASCII characters** before import. Keep that normalization (or handle encoding properly).
- DILI concern casing is inconsistent (`No-DILI-Concern` vs `No-DILI-concern`); frontend displays it raw. A new version may want to normalize.

### 3.4 Load behavior
- Idempotent full reload: schema created if missing, both tables emptied, then both CSVs imported and mapped column-by-column (table above).
- Empty CSV cells arrive as empty strings; the API layer converts `""` → `null`.

---

## 4. Backend API

Base: single server on port **5000** (container-internal). All JSON.

### 4.1 `GET /api/metadata`
Returns **every compound** left-joined to its score row(s).

Response: array of
```json
{
  "drug_ids":   { ...all drug_ids fields... },
  "nctr_score": { ...all nctr_scores fields... }
}
```
- Left outer join: compounds with no score still appear; their `nctr_score` fields are all `null` (including `ltkb_id` in the score block — **[Quirk]** the frontend type allows `ltkb_id: string|null` for scores, while the backend schema declares it required; behavior with unscored compounds depends on the join row shape, since the shared `ltkb_id` column name collides in the join).
- Compounds with multiple score rows appear once per score row.
- Empty strings normalized to `null`. Non-required fields are nullable.
- Not paginated; ~3.6k rows returned in one response.

### 4.2 `POST /api/structure/molblock`
Substructure search.

Request:
```json
{ "molblock": "<MDL molfile V2000 text>", "carbon_count": null }
```
- `carbon_count` is accepted but **unused** (frontend sends `0`).

Behavior:
1. Parse `molblock` with the cheminformatics toolkit. If it fails to parse → HTTP **404** `{"detail": "Bad molblock"}` **[Quirk: 400/422 would be more appropriate]**.
2. For every compound with a parseable SMILES, test whether the query is a **substructure** of the compound's molecule (query = pattern, compound = target; "compound contains query").
3. Collect the matching compounds' SMILES strings, then return the same joined metadata array as `/api/metadata` for compounds whose `smiles_code` is in that set.

Notes:
- Reference implementation uses RDKit (`MolFromSmiles`, `MolFromMolBlock`, `HasSubstructMatch`). Any toolkit with equivalent SMILES parsing, molfile parsing and substructure matching (e.g. RDKit bindings, CDK, Indigo, OpenBabel) works. Exact match semantics (aromaticity perception, hydrogens, stereo, query atoms/bonds in molfile) are whatever RDKit defaults give; chemically equivalent behavior is the goal.
- All target molecules are parsed **once at server startup** and cached in memory; compounds whose SMILES fail to parse (or are empty) are skipped (never match). Known TODO in repo: "Fix bad SMILES".
- Matching is by SMILES string, so compounds sharing identical SMILES are all returned together (**[Quirk]** — better to match on `ltkb_id`).
- Empty result → `[]` with 200.

### 4.3 `GET /smiles` (legacy / debug)
Optional query params `id_name`, `id_value`. Returns raw SMILES rows (all, or by a given identifier column). Not used by the frontend, no `/api` prefix; **[Quirk]** `getSmileFromID` referenced in `queries.py` does not exist, so the filtered form is broken. Safe to drop.

### 4.4 Static hosting
`/` serves the built SPA (`index.html`, assets, JSDraw files). Registered after API routes.

### 4.5 Not present
No auth, CORS config, pagination, rate limiting, server-side text filtering, or health endpoint. Test file references `/structure/smiles?smiles_code=...`, which does not exist (stale test).

---

## 5. Frontend

Single-page app, one screen. On load it fetches `/api/metadata` and flattens each record (`{...drug_ids, ...nctr_score}`) into one row object. **[Quirk]** key collision: `ltkb_id` exists in both blocks; the score value overwrites the compound value, so unscored compounds would get `ltkb_id = null`. A reimplementation should preserve the compound's ID.

### 5.1 Layout (top to bottom)
1. **Structure editor** (left ~2/3 width, ~320px tall) + **control panel** (right ~1/3):
   - "Query Substructure" button
   - "Row Count: N" (rows currently loaded, *not* filtered count)
   - "Download data as CSV" button (all rows, all columns)
   - "Download filtered data as CSV" button (all rows, only currently visible columns)
2. After data loads:
   - **Column visibility panel** — "Toggle All" checkbox + three groups of checkboxes (Property / ID / Scoring), 3-column grid each.
   - **Search bar row**: "Search All Columns" text input; "Search By Column" form (column dropdown + text input + Search button; placeholder `LT00001`).
   - **Results table**.
3. Footer link: "Vulnerability Disclosure Policy" → `https://www.hhs.gov/vulnerability-disclosure-policy/index.html` (required disclosure, keep).

### 5.2 Structure editor
- Embedded **JSDraw2** (Scilligence) commercial JS molecule editor, loaded from `public/JSDraw2/*` plus Dojo 1.14.1 from Google CDN. License code lives in `public/Service.aspx`; the editor's name-to-structure services point at `elncloud.com`. **[Dependency risk]** A new stack needs a chemical sketcher with molfile export (e.g. Ketcher, JSME, Marvin JS, or JSDraw again under valid licensing). Required capabilities: draw/edit, export as MDL molfile, query atom stats / emptiness check.
- "Query Substructure": if the canvas is empty (no elements), do nothing. Otherwise export molfile, POST to `/api/structure/molblock`, and **replace** the table dataset with the response. Row count updates. There is no UI to "reset" to the full list other than reloading the page. **[Quirk/gap]**: no loading indicator, no error display, no empty-result message.

### 5.3 Results table
- Columns (in order of definition, with SMILES forcibly moved to the **last** column), header labels, group, and default visibility:

| Key | Label | Group | Default visible |
|---|---|---|---|
| ltkb_id | LTKB ID | id | ✔ |
| compound_name | Compound Name | property | ✔ |
| mesh_id | MeSH ID | id | |
| pubchem_cid | PubChem CID | id | |
| casn | CAS | property | |
| drugbank_id | DrugBank ID | id | |
| drug_status | Drug Status | property | |
| brand_name | Brand Name | property | |
| smiles_code | SMILES Code | id | ✔ (displayed last) |
| wiki_name | Wiki Name | property | |
| unii_id | UNII ID | id | |
| chemspider_id | ChemSpider ID | id | |
| kegg_id | KEGG ID | id | |
| chebi | CHEBI | id | |
| chembl | CHEMBL | id | |
| atc_code | ATC Code | id | |
| ver_disp | Ver. Disp. | property | |
| druglabel_set_id | Druglabel Set ID | id | |
| spl_id | SPL ID | id | |
| ltkbbd_index | LTKBBD Index | scoring | |
| routes | Routes | scoring | |
| label_section | Label Section | scoring | |
| severity_class | Severity Class | scoring | |
| dili_concern | DILI Concern | scoring | ✔ |
| dili_description | DILI Description | scoring | |
| comments | Comments | scoring | |
| verified_dili_concern | Verified DILI Concern | scoring | |
| box_warnings | Box Warnings | scoring | |

  **[Quirk]** The `comments` column key is misspelled `commments` in the frontend config, so it never matches data and the Comments column is always empty; fix in the rewrite.
- Rendering: plain table, horizontal scroll, no wrapping, zebra rows, no sorting, no pagination (all rows rendered). Null → blank.
- **Identifier cells are hyperlinks** (new tab) built client-side from the value:

| Column | URL template |
|---|---|
| pubchem_cid | `https://pubchem.ncbi.nlm.nih.gov/compound/{v}` |
| drugbank_id | `https://go.drugbank.com/drugs/{v}` |
| chemspider_id | `http://www.chemspider.com/Chemical-Structure.{v}.html` |
| wiki_name | `https://en.wikipedia.org/wiki/{v}` |
| kegg_id | `https://www.genome.jp/dbget-bin/www_bget?dr:{v}` |
| chebi | `https://www.ebi.ac.uk/chebi/searchId.do?chebiId={v}` |
| chembl | `https://www.ebi.ac.uk/chembl/compound_report_card/{v}` |
| atc_code | `https://www.whocc.no/atc_ddd_index/?code={first space-separated token of v}` |
| unii_id | `https://precision.fda.gov/uniisearch/srs/unii/{v}` |
| mesh_id | `https://www.ncbi.nlm.nih.gov/mesh/?term={v}` |

  Other columns are plain text. (External URL schemes may have rotted — e.g. old ChEBI/KEGG/ChemSpider URLs — verify when rebuilding.)

### 5.4 Filtering (all client-side, case-sensitive substring match on the string form of values)
- **Search All Columns**: typing live-filters rows where *any* field of the row contains the text.
- **Search By Column**: choose a column (dropdown lists all columns, regardless of visibility; labels shown), enter text, submit → rows whose value in that column contains the text.
- Only one filter mode is active at a time; the last one used wins. Empty text matches everything for global (empty string is a substring of anything), though null fields don't match. **[Quirk]** with a non-empty-matching global query a row matches if any field matches, *including hidden columns*.
- Filtering only hides rows; it doesn't change "Row Count" or the unfiltered CSV.

### 5.5 Column visibility
- Per-column checkboxes grouped by Property / ID / Scoring.
- "Toggle All" sets every column visible/hidden.
- Visibility state also drives the "filtered" CSV export column set.

### 5.6 CSV export
- Two download buttons; filenames `drug_data.csv` (all columns) and `filtered_drug_data.csv` (visible columns only). Both export **all loaded rows** (current dataset, i.e. after a structure search if one was run) — *row filters (search boxes) are not applied* despite the "filtered" name; only column visibility is. **[Quirk]** Decide whether the new version should apply row filters too.
- Header row = field keys (e.g. `ltkb_id`), not display labels.

---

## 6. Build, Deploy, Runtime

- **Two-stage workflow**:
  1. *DB build* (one-shot container): input = directory with `drugID.csv` & `NCTRScore.csv`; output = `sql_app.db` SQLite file in a `db/` dir. Needs `sqlite3` CLI, `perl` (ASCII strip), SQLAlchemy to create schema.
  2. *App image*: multi-stage Docker (build frontend with Node 20/Vite → copy static output into the Python 3.10 runtime image together with backend). The DB file is **bind-mounted** at runtime, not baked in.
- Run: `docker run -p 1066:5000 -v $(pwd)/db/sql_app.db:/app/database/db/sql_app.db chem-app` (local; app on host port **1066**). Production systemd unit maps `5000:5000`, `Restart=always`, deployed under `/opt/ltkb-chem-search`, packaged via `build_dist.sh` (saves image tarball + db + service file).
- Config: DB location via env `DB_PATH` (dir containing `sql_app.db`), falling back to a generated `config.json`. Data loader uses `DATA_PATH` and `CHEM_PROD` env vars.
- Dev: frontend dev server proxies `/api` → `127.0.0.1:5000`. Python 3.10+, Node 20+.
- Startup cost: server loads all SMILES and parses each into a molecule before serving (cache for substructure search).
- Logging: very chatty (SQL echo enabled, debug prints, frontend `console.log`s). Not required behavior.

---

## 7. Non-Functional Notes

- Dataset small (~3.6k compounds); the whole table is shipped to the browser and rendered unpaginated; substructure search is a linear scan over cached molecules. Adequate at this scale; a larger dataset would need pagination/virtualization and fingerprint prescreening.
- Security: public read-only; no user input reaches SQL except via parameterized queries (molblock only goes to the chem toolkit). A vulnerability disclosure link is shown on the page (government-hosted context: HHS/FDA).
- Tests: only 2 stale backend tests (a molblock POST for phenol expecting 200; a non-existent `/structure/smiles` endpoint). Useful as a seed fixture: phenol molblock → should return compounds containing a phenol substructure.

---

## 8. Known Gaps / Recommended Decisions for the Rewrite

1. Fix `ltkb_id` collision when flattening compound + score; use `ltkb_id` (not SMILES) as the join key for substructure results.
2. Fix `comments` column key typo.
3. Normalize DILI concern casing and handle encoding rather than dropping non-ASCII characters.
4. Add: reset/clear search results, loading + error + empty states, sort and pagination/virtualization, filtered-row count, applying row filters to CSV export.
5. Proper HTTP status for invalid molfile (400/422).
6. Handle compounds with no SMILES explicitly (UI indication; excluded from structure search).
7. Choose a replacement/licensed molecule editor; the current JSDraw2 license/service endpoints are third-party.
8. Drop the dead `/smiles` endpoint and unused `carbon_count`.
9. Consider whether the DB should remain a prebuilt artifact or be created at app startup (open TODO in repo).
10. Standardize ports (1066 local vs 5000 deployed).
