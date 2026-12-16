# LTKB Chem Search: functional specification

Tool: LTKB Chem Search · Route: /chem-search · Updated: 2026-12-16 · Status: Draft

This spec follows the [LTKB Toolbox specification standard](../docs/spec-standard.md). Page frame, navigation, appearance, accessibility, browser support and deployment come from the toolbox and are not repeated here.

## 1. Overview

LTKB Chem Search lets a user draw a chemical structure or enter a SMILES string and get back every compound in the Liver Toxicity Knowledge Base (LTKB) that contains it, with each compound's identifiers and DILI (drug-induced liver injury) classification. Results can be filtered, viewed in detail, followed out to external databases and exported.

**Users:** researchers and reviewers looking up liver-toxicity evidence for compounds that share a structural feature.

**Standalone:** the tool works without any other toolbox tool and shares no data or state with them.

**In scope:** structure search, browsing and filtering results, compound detail, external links, export, and importing the source data.

**Out of scope for this version:**

- Editing data through the tool
- User accounts and saved searches
- Compounds without a structure: they cannot be searched and are excluded
- Similarity search, which is a candidate later addition (see section 9)
- Sharing data or state with other toolbox tools

## 2. Data and terms

The tool holds two record types. Each compound has zero or one DILI annotation, and every result row shows the compound together with its annotation, if it has one. In the current export about 2,100 of ~3,590 compounds have a structure, and ~1,380 have an annotation.

### 2.1 Compound

| Field | Group | Shown by default | Notes |
| --- | --- | --- | --- |
| LTKB ID | ID | Yes | Unique key, e.g. `LT00004` |
| Compound name | Property | Yes |  |
| SMILES | ID | Yes | Structure as supplied by the source |
| Brand name | Property | No |  |
| Wikipedia name | Property | No | Used to build the Wikipedia link |
| CAS number | Property | No | Can hold several values separated by spaces |
| MeSH ID | ID | No |  |
| PubChem CID | ID | No | Integer |
| DrugBank ID | ID | No |  |
| UNII | ID | No |  |
| ChemSpider ID | ID | No |  |
| KEGG ID | ID | No |  |
| ChEBI ID | ID | No | e.g. `CHEBI:46195` |
| ChEMBL ID | ID | No |  |
| ATC code | ID | No | Can hold several values separated by spaces |
| Drug status | Property | No | Meaning unknown; low priority |
| Ver. disp. | Property | No | Integer 1–3; meaning unknown; low priority |

### 2.2 DILI annotation

| Field | Group | Shown by default | Notes |
| --- | --- | --- | --- |
| DILI concern | Scoring | Yes | Most-, Less-, No- or Ambiguous-DILI-Concern |
| Verified DILI concern | Scoring | No | Same categories, prefixed `v` in the source |
| Severity class | Scoring | No | Integer 0–8 |
| Label section | Scoring | No | Section of the drug label the finding comes from |
| DILI description | Scoring | No | Free text quoted from the label |
| Comments | Scoring | No | Free text |
| Boxed warning | Scoring | No | Yes or empty |
| Routes | Scoring | No | e.g. Orally |
| LTKBBD index | Scoring | No | Integer |
| Drug label set ID | ID | No | DailyMed set ID, or text such as `drugs@fda` |
| SPL ID | ID | No | Integer |

### 2.3 Derived structure fields

- **CS-01 Must:** at import, store a parsed, canonical form of each structure alongside the original SMILES.
- **CS-02 Should:** also store the InChIKey and molecular formula, for display, exact-match search and duplicate detection.

### 2.4 Data import

The data comes from two CSV files exported from the LTKB source database: a compound file (`drugID.csv`) and an annotation file (`NCTRScore.csv`). The tool reads the imported data and never writes to it.

- **CS-03 Must:** an operator can rebuild the full dataset from the two files in one repeatable step. Each import replaces the previous data completely.
- **CS-04 Must:** map each source column to its field (e.g. `LTKBID` → LTKB ID, `SmilesCode` → SMILES, `DILIConcern` → DILI concern). Extra source columns, such as `ID` and `LabelCompoundName`, are ignored.
- **CS-05 Must:** treat empty values as missing, not as empty text.
- **CS-06 Must:** read the files in their real encoding and keep legitimate non-ASCII characters (µ, accented names). Fix or flag characters that are corrupt. Do not strip all non-ASCII text, as the current app does.
- **CS-07 Must:** parse every SMILES at import. Compounds with no SMILES, or with a SMILES that will not parse, are excluded.
- **CS-08 Must:** produce an import report that lists:
  - Counts of compounds and annotations loaded
  - Compounds excluded for a missing structure
  - Compounds excluded for an unparseable structure, with the SMILES and the reason
  - Annotations with no matching compound
  - Duplicate LTKB IDs, and different compounds that share the same structure
- **CS-09 Must:** reject the import if a required file or column is missing, and leave the previous data in place.
- **CS-10 Should:** record the import date and source file versions, so the tool can show them.
- **CS-11 May:** clean structures at import (remove salts and solvents, neutralise charges) and keep the original alongside. If adopted, the rules must be stated in the import report and in the tool's help text, because they change which compounds match.

## 3. Structure search

Structure search is the core feature. The user supplies a query structure, and the tool returns every compound that contains it as a substructure.

### 3.1 Query input

- **CS-12 Must:** the user can draw a structure in an embedded molecule editor. The editor supports atoms, bonds (single, double, triple, aromatic), rings, charges and common templates such as benzene.
- **CS-13 Must:** the user can type or paste a SMILES string into a text field.
- **CS-14 Must:** the editor and the SMILES field stay in sync. Entering a valid SMILES draws it in the editor, and editing the drawing updates the SMILES field.
- **CS-15 Should:** the user can paste or upload a MOL/SDF file as the query. Only the first structure is used.
- **CS-16 Should:** the user can clear the query in one action.
- **CS-17 May:** accept SMARTS for advanced queries (atom lists, any-bond, ring membership). If supported, the editor's query features such as wildcard atoms are honoured too.

### 3.2 Matching rules

- **CS-18 Must:** a compound matches if the query structure appears anywhere within it (substructure match). A query identical to a compound matches that compound.
- **CS-19 Must:** the matching rules are fixed and documented, so the same query always gives the same results. The defaults are:
  - Aromaticity is perceived the same way for query and compounds, so a benzene drawn with alternating bonds matches aromatic rings.
  - Hydrogens are implicit. An atom in the query may carry more substituents in the match unless the query fixes them.
  - Stereochemistry is ignored by default.
  - Charges in the query must match.
- **CS-20 Should:** an option to respect stereochemistry.
- **CS-21 Must:** compounds are matched and returned by LTKB ID. Two compounds with the same structure are both returned as separate rows.
- **CS-22 Must:** searches cover every compound with a valid structure (about 2,100 today).

### 3.3 Running a search

- **CS-23 Must:** a Search action runs the query. An empty query does nothing and says why.
- **CS-24 Must:** an invalid query (unparseable SMILES or drawing) shows a message with the reason. The previous results stay on screen.
- **CS-25 Must:** a successful search replaces the results table and shows the match count, e.g. "42 compounds contain this structure".
- **CS-26 Must:** a search with no matches shows an explicit no-results message, not an empty table.
- **CS-27 Must:** a busy indicator shows while a search runs. A second search cannot start until the first finishes, or the first is cancelled.
- **CS-28 Should:** very broad queries (e.g. a single carbon) still complete. If a limit is applied, the tool says so.
- **CS-29 Should:** the query is kept in the page URL, so a search can be bookmarked, shared or reloaded.
- **CS-30 Must:** a "Show all compounds" action clears the search and returns to the full list.

### 3.4 Showing matches

- **CS-31 Must:** each result shows a 2D drawing of the compound's structure. The current app shows only SMILES text.
- **CS-32 Should:** the matched substructure is highlighted in each drawing.
- **CS-33 Should:** the query used is shown above the results as a drawing and SMILES, so exported or shared results stay understandable.

## 4. Results table

The results table shows either all compounds or the latest search's matches, one row per compound.

### 4.1 Browsing

- **CS-34 Must:** on first load the table shows all compounds that have a valid structure.
- **CS-35 Must:** a row count is always visible. When filters are active it reads as "showing X of Y".
- **CS-36 Must:** the table stays responsive with the full dataset, through pagination or by rendering only the visible rows.
- **CS-37 Should:** sort by any column, ascending or descending.

### 4.2 Columns

- **CS-38 Must:** every field in the data model is available as a column, under the labels and groups listed in section 2.
- **CS-39 Must:** the user can show or hide each column. The controls are grouped by ID, Property and Scoring, with show-all and hide-all.
- **CS-40 Must:** the default columns are structure drawing, LTKB ID, compound name, SMILES and DILI concern.
- **CS-41 Should:** column choices are remembered between visits on the same browser.
- **CS-42 Should:** long text fields (DILI description, comments) are shortened in the table and shown in full on hover or in the detail view.

### 4.3 Filtering

Filters narrow the rows already on screen (all compounds or the current search results). They never trigger a new structure search.

- **CS-43 Must:** a free-text box filters rows on any field. Matching is case-insensitive and on substrings, and updates as the user types.
- **CS-44 Must:** a per-column text filter, case-insensitive and on substrings.
- **CS-45 Must:** the free-text and per-column filters combine (AND). Setting one does not clear the other. The current app wrongly shares one value between them.
- **CS-46 Should:** typed filters for the scoring fields: a multi-select for DILI concern and verified DILI concern, a range for severity class, and a yes/no for boxed warning.
- **CS-47 Must:** a "Clear filters" action.
- **CS-48 Should:** active filters are kept in the page URL along with the query.

## 5. Compound detail and external links

### 5.1 Detail view

- **CS-49 Should:** selecting a row opens a detail view with an enlarged structure drawing, every field (empty fields omitted), and all external links.
- **CS-50 Should:** when the view was opened from a search, the matched substructure is highlighted in the drawing.
- **CS-51 Should:** each compound's detail view has its own URL.
- **CS-52 May:** a "Search with this structure" action loads the compound into the editor as a new query.

### 5.2 External links

Identifier values open the matching record on the external site, in a new tab.

| Field | Links to | Link target built from |
| --- | --- | --- |
| PubChem CID | PubChem compound page | CID |
| DrugBank ID | DrugBank drug page | ID |
| ChemSpider ID | ChemSpider structure page | ID |
| Wikipedia name | Wikipedia article | Name |
| KEGG ID | KEGG DRUG entry | ID |
| ChEBI ID | ChEBI entry | ID |
| ChEMBL ID | ChEMBL compound report card | ID |
| ATC code | WHO ATC/DDD index | Each code |
| UNII | FDA UNII search | ID |
| MeSH ID | NCBI MeSH | ID |
| CAS number (Should) | CAS Common Chemistry | Each number |
| Drug label set ID (Should) | DailyMed label | Set ID, when it is a valid set ID |

- **CS-53 Must:** the table above is configuration, not code, so a link that changes can be fixed without rebuilding the tool.
- **CS-54 Must:** fields with several values (CAS, ATC) produce one link per value. The current app links only the first ATC code.
- **CS-55 Must:** empty values produce no link.

## 6. Export

Exports give the user exactly what is on screen: the current rows after filters, in the current column set.

- **CS-56 Must:** CSV export of the rows on screen (after search and filters) and the visible columns.
- **CS-57 Must:** CSV export of the rows on screen with all columns.
- **CS-58 Must:** CSV headers use the display labels, values with commas or line breaks are quoted correctly, and the file is UTF-8.
- **CS-59 Should:** SDF export of the same rows, with each compound's structure and its fields as properties, for use in chemistry tools.
- **CS-60 Should:** the file name includes the date, e.g. `ltkb_search_2026-12-14.csv`.
- **CS-61 Should:** the export records the query SMILES and the dataset import date, either as header comment lines or in a small accompanying note.

## 7. Errors and user feedback

Every failure tells the user what happened and leaves their work in place.

| Situation | What the user sees |
| --- | --- |
| Search with an empty query | "Draw a structure or enter a SMILES to search." No request is sent. |
| Unparseable SMILES or drawing | The reason, e.g. "Ring closure 1 is not closed". The query and previous results stay. |
| Search returns no matches | "No compounds contain this structure." The query stays so it can be edited. |
| Filters hide every row | "No rows match the current filters", with a Clear filters action. |
| Server unreachable or error | "Search failed, try again." The query and previous results stay. |
| Search takes longer than ~1 s | A busy indicator. |
| Data fails to load on startup | A clear error state, not an empty table. |

- **CS-62 Must:** the service reports invalid input as a client error with a readable reason. The current app returns "not found" (404) for a bad structure.
- **CS-63 Must:** service errors are logged with the query that caused them.

## 8. Non-functional requirements

- **CS-64 Must:** a substructure search over the full dataset returns in under 1 second for typical queries and under 5 seconds for the broadest.
- **CS-65 Must:** the first page of the full compound list loads in under 2 seconds.
- **CS-66 Must:** the tool accepts no uploads beyond the query structure, and limits query size, e.g. 200 atoms or a 100 KB MOL file.
- **CS-67 Must:** the molecule editor makes no calls to third-party services. The current editor is configured to call an outside name-to-structure service. That must be removed or approved.
- **CS-68 Must:** the molecule editor is licensed for this deployment, and its license key is not exposed in public files. The current app exposes its editor license key.
- **CS-69 Must:** the SMILES field is the accessible alternative to drawing.
- **CS-70 Should:** the tool shows the data source (LTKB/DILIrank, NCTR), the dataset import date and the app version.
- **CS-71 Should:** automated tests cover the search rules with known query/result pairs, e.g. phenol matches acetaminophen, and benzene drawn in Kekulé form matches aromatic rings.

## 9. Acceptance criteria

1. On first load the table lists every compound with a valid structure (about 2,100), showing the default columns.
2. Entering `c1ccccc1O` (phenol) and searching returns a match count and a table that includes acetaminophen.
3. Drawing benzene in Kekulé form returns the same results as the SMILES `c1ccccc1`.
4. Entering a SMILES redraws it in the editor, and editing the drawing updates the SMILES field.
5. Searching with an empty query sends no request and shows the empty-query message.
6. Entering an unparseable SMILES shows the reason and keeps the previous results.
7. A query with no matches shows "No compounds contain this structure." and keeps the query.
8. "Show all compounds" restores the full list.
9. Typing in the free-text box and a per-column filter together applies both. Matching ignores case.
10. Exporting after filtering writes only the rows on screen. The visible-columns and all-columns variants both work.
11. A compound with two ATC codes shows two links.
12. Two compounds with the same structure both appear as separate rows.
13. An import with a missing required column is rejected and the previous data stays.
14. A compound named with non-ASCII characters (e.g. µ) displays correctly after import.

## 10. Open questions and future additions

### Open questions

- What do Drug status and Ver. disp. mean? Low priority. They are shown as plain fields until this is known.
- Who maintains the source export, and how often is it refreshed?
- Should a search respect stereochemistry by default? The spec says no.
- Is a commercial molecule editor acceptable, or must it be free/open-source?

### Future additions

None of these have been requested. The design should leave room for them without building them now.

- **Similarity search.** Return compounds that are structurally similar to the query, ranked by a similarity score with a threshold the user can adjust. It is a separate search mode next to substructure, and it adds a score column to the results. It reuses the same query input, results table and export. The one design implication is to keep "search mode" as a parameter of a search from the start.
- **Exact-match search.** Find the compound whose structure is identical to the query, using the stored InChIKey. This is cheap once the derived fields exist.
- **Text lookup by identifier.** Jump straight to a compound by LTKB ID, CAS, name or another ID. The current backend started an endpoint for this but never finished it.
- **Batch search.** Upload a list of SMILES and get back the matches for each.
- **Drug status and Ver. disp.** Give these fields proper labels and filters once their meaning is confirmed.

### Current app behaviour not to carry over

These are defects or gaps in the existing app. The requirements above already correct each one, and this list helps whoever tests the rebuild against the old app.

| Current behaviour | Correct behaviour |
| --- | --- |
| SMILES cannot be entered; only drawing works | Drawing and SMILES input, kept in sync |
| Search results are matched back to compounds by SMILES text | Matched by LTKB ID |
| SMILES that fail to parse are dropped without notice | Listed in the import report |
| No way to return to the full list after a search | "Show all compounds" action |
| Comments column is always empty (a misspelled field key) | Comments shown |
| Free-text and column filters overwrite each other | Filters combine |
| Text filters are case-sensitive | Case-insensitive |
| "Filtered" CSV export ignores the row filters | Exports match the rows on screen |
| No structure drawings in results | Drawing per row, with the match highlighted |
| Invalid structure returns "not found" and the UI shows nothing | Readable error message |
| Import strips all non-ASCII characters | Correct encoding, with corrupt characters flagged |
| Only the first ATC code is linked | Every code is linked |
| Editor license key is public and the editor calls an outside service | No exposed keys, and no outside calls |
