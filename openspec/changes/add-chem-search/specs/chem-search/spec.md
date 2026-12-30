# Spec Delta

## Purpose

LTKB Chem Search lets researchers and reviewers enter a chemical structure and get back every compound in the Liver Toxicity Knowledge Base that contains it, with each compound's identifiers and DILI (drug-induced liver injury) classification, so that liver-toxicity evidence can be compared across compounds that share a structural feature.

This capability is built in slices. Requirement IDs follow `chem-search/SPEC.md`, and an ID that is not in this spec yet is reserved for a later slice, not free for reuse. CS-70 is withdrawn: the data source, dataset date and app version are shown by the toolbox (TB-08). CS-71 is withdrawn as a requirement because it asks for tests rather than a behaviour; its query/result pairs are scenarios of CS-18 and CS-19.

## ADDED Requirements

### Requirement: CS-01 (Must) Canonical structure stored
The import SHALL store, for each compound it accepts, a parsed canonical form of its structure alongside the SMILES as the source supplied it. The tool SHALL show the source SMILES, not the canonical form.

#### Scenario: Source SMILES kept
- **WHEN** acetaminophen (`LT00004`) is imported with the SMILES `CC(=O)NC1=CC=C(C=C1)O`
- **THEN** its row shows the SMILES `CC(=O)NC1=CC=C(C=C1)O` exactly as supplied

### Requirement: CS-02 (Should) InChIKey and formula
The import SHALL compute and store each accepted compound's InChIKey and molecular formula, and the tool SHALL offer both as columns in the ID group.

#### Scenario: Acetaminophen's derived fields
- **WHEN** acetaminophen (`LT00004`) has been imported and the user shows the InChIKey and Formula columns
- **THEN** its InChIKey reads `RZVAJINKPMORJF-UHFFFAOYSA-N` and its formula reads `C8H9NO2`

### Requirement: CS-03 (Must) One-step repeatable import
An operator SHALL be able to rebuild the full dataset from the compound file and the annotation file in one step. Each import SHALL replace the previous dataset completely, and importing the same two files twice SHALL give the same dataset.

#### Scenario: Import is repeatable
- **WHEN** the operator imports `drugID.csv` and `NCTRScore.csv`, then imports the same two files again
- **THEN** both imports hold the same compounds, annotations and fields, and the second holds nothing left over from the first

#### Scenario: Removed compound disappears
- **WHEN** the operator imports a compound file that no longer holds `LT00001`, and restarts the application
- **THEN** a search or browse never returns `LT00001`

### Requirement: CS-04 (Must) Column mapping
The import SHALL map each source column to its field, for example `LTKBID` to LTKB ID, `SmilesCode` to SMILES and `DILIConcern` to DILI concern, and SHALL ignore source columns that map to no field, such as `ID` and `LabelCompoundName`.

#### Scenario: Ignored source column
- **WHEN** the annotation file holds the column `LabelCompoundName`
- **THEN** the import succeeds and no column of that name is offered in the table

### Requirement: CS-05 (Must) Empty values are missing
The import SHALL store an empty source value, or one holding only whitespace, as missing rather than as empty text. A missing value SHALL show as an empty cell and SHALL NOT match a text filter.

#### Scenario: Empty brand name
- **WHEN** 2-acetylaminofluorene (`LT00001`) has no brand name in the source
- **THEN** its Brand name cell is empty, and the per-column filter `a` on Brand name does not return it

### Requirement: CS-06 (Must) Text decoded in its real encoding
The import SHALL decode each source value in the encoding it was written in, keeping legitimate non-ASCII characters, and SHALL NOT strip non-ASCII text. A byte that cannot be decoded in any encoding SHALL be dropped and the field listed in the import report.

#### Scenario: UTF-8 character kept
- **WHEN** cetrorelix (`LT00484`) is imported with a DILI description containing `Cetrotide®`
- **THEN** its DILI description shows `Cetrotide®`

#### Scenario: Windows-1252 character recovered
- **WHEN** felodipine (`LT00397`) is imported with a DILI description containing the Windows-1252 byte for an em dash after `Liver Enzymes`
- **THEN** its DILI description shows `Liver Enzymes—`

#### Scenario: Corrupt byte reported
- **WHEN** deferiprone (`LT00541`) is imported with a DILI description holding a byte that is valid in neither encoding
- **THEN** the byte is not shown, and the import report lists `LT00541` and the DILI description field as corrupt

### Requirement: CS-07 (Must) Only parseable structures are searchable
The import SHALL parse every compound's SMILES. A compound with no SMILES, or with a SMILES that does not parse, SHALL be excluded from the dataset.

#### Scenario: Compound without a structure
- **WHEN** a compound in the source has an empty `SmilesCode`
- **THEN** it does not appear in the table and is listed in the import report as excluded for a missing structure

#### Scenario: Unparseable structure
- **WHEN** a compound's SMILES is `C1CC` (an unclosed ring)
- **THEN** it does not appear in the table and is listed in the import report with its SMILES and the reason it did not parse

### Requirement: CS-08 (Must) Import report
Each import SHALL produce a report listing: the counts of compounds and annotations loaded; compounds excluded for a missing structure; compounds excluded for an unparseable or truncated structure, with the SMILES and the reason; annotations with no matching compound; duplicate LTKB IDs; different compounds that share a structure; and every value it trimmed, normalised or found corrupt.

#### Scenario: Report from the current exports
- **WHEN** the operator imports the current `drugID.csv` and `NCTRScore.csv`
- **THEN** the report gives the number of compounds and annotations loaded, lists each excluded compound by LTKB ID with its reason, and lists ambenonium chloride (`LT00104`) and ambenonium (`LT01629`) as sharing a structure

### Requirement: CS-09 (Must) Rejected import keeps the previous data
The import SHALL be rejected, with a message naming the missing file or column, if either file or a required column is missing. A rejected import SHALL leave the previous dataset untouched.

#### Scenario: Missing column
- **WHEN** the operator imports a compound file that has no `SmilesCode` column
- **THEN** the import stops with a message naming `SmilesCode`, and the previous dataset file is unchanged

#### Scenario: Missing file
- **WHEN** the operator runs the import without an annotation file
- **THEN** the import stops with a message naming the annotation file, and the previous dataset file is unchanged

### Requirement: CS-10 (Should) Import provenance recorded
The import SHALL record the date it ran and a fingerprint of each source file in both the dataset and the report, so the dataset in use can be traced to the files it came from.

#### Scenario: Provenance in the report
- **WHEN** the operator imports the two files on 2026-12-30
- **THEN** the report and the dataset both record 2026-12-30 and a fingerprint for each of the two files, and importing a changed file gives a different fingerprint

### Requirement: CS-72 (Must) Identifier values trimmed
The import SHALL remove leading and trailing whitespace, including non-breaking spaces, from every identifier and property value, and SHALL list each trimmed value in the import report.

#### Scenario: Non-breaking space after a UNII
- **WHEN** acrolein (`LT02305`) is imported with a UNII of `7864XYD3JJ` followed by a non-breaking space
- **THEN** its UNII is stored as `7864XYD3JJ`, the per-column filter `7864XYD3JJ` on UNII returns it, and the report lists the trimmed value

### Requirement: CS-73 (Must) DILI concern values normalised
The import SHALL map each DILI concern and verified DILI concern value to one of Most-DILI-Concern, Less-DILI-Concern, No-DILI-Concern or Ambiguous-DILI-Concern, ignoring case, a leading `v`, and a space in place of a hyphen. A value that maps to none SHALL be stored as missing and listed in the report.

#### Scenario: Case variant
- **WHEN** an annotation's DILI concern is `No-DILI-concern`
- **THEN** it is stored and shown as `No-DILI-Concern`, and selecting No-DILI-Concern in the DILI concern filter returns it

#### Scenario: Verified value with prefix and space
- **WHEN** an annotation's verified DILI concern is `Ambiguous DILI-concern`, and another's is `vMost-DILI-Concern`
- **THEN** they are shown as `Ambiguous-DILI-Concern` and `Most-DILI-Concern`

#### Scenario: Unrecognised value
- **WHEN** an annotation's DILI concern is `Unknown`
- **THEN** the compound's DILI concern cell is empty and the report lists the value `Unknown` with its LTKB ID

### Requirement: CS-74 (Must) Truncated structures excluded
The import SHALL treat a SMILES of exactly 255 characters as cut off by the source export, SHALL exclude the compound, and SHALL list it in the report as a suspected truncation, because a truncated SMILES can parse as a different, smaller molecule.

#### Scenario: Truncated peptide
- **WHEN** corticotropin (`LT00077`) is imported with a SMILES of exactly 255 characters
- **THEN** it does not appear in the table, and the report lists it as excluded for a suspected truncated structure

#### Scenario: Structure just under the limit
- **WHEN** a compound's SMILES is 254 characters long and parses
- **THEN** the compound is imported and searchable

### Requirement: CS-13 (Must) SMILES query input
The tool SHALL let the user type or paste a SMILES string as the search query.

#### Scenario: Pasted SMILES
- **WHEN** the user pastes `c1ccccc1O` into the SMILES field and runs the search
- **THEN** the search runs on phenol

### Requirement: CS-16 (Should) Clear the query
The tool SHALL let the user clear the query in one action. Clearing the query SHALL NOT change the results on screen.

#### Scenario: Clear after a search
- **WHEN** the user has searched for `c1ccccc1O` and chooses Clear query
- **THEN** the SMILES field is empty and the phenol results stay on screen

### Requirement: CS-18 (Must) Substructure match
A compound SHALL match a query if the query structure appears anywhere within it. A query identical to a compound's structure SHALL match that compound.

#### Scenario: Phenol finds acetaminophen
- **WHEN** the user searches for `c1ccccc1O`
- **THEN** the results include acetaminophen (`LT00004`)

#### Scenario: Whole structure as query
- **WHEN** the user searches for `CC(=O)NC1=CC=C(C=C1)O`
- **THEN** the results include acetaminophen (`LT00004`)

#### Scenario: Structure not contained
- **WHEN** the user searches for `c1ccccc1Cl` (chlorobenzene)
- **THEN** acetaminophen (`LT00004`) is not in the results

### Requirement: CS-19 (Must) Fixed matching rules
The tool SHALL apply one fixed set of matching rules to every search: aromaticity perceived the same way for query and compounds; hydrogens implicit, so a query atom may carry more substituents in a match unless the query fixes them; stereochemistry ignored unless the user asks for it (CS-20); and a charge given in the query required in the match. The tool's help text SHALL state these rules.

#### Scenario: Kekulé and aromatic forms match the same compounds
- **WHEN** the user searches for `C1=CC=CC=C1`, then for `c1ccccc1`
- **THEN** both searches return the same compounds and the same count

#### Scenario: Implicit hydrogens
- **WHEN** the user searches for `CC(=O)O`
- **THEN** the results include aspirin (`LT00053`), whose matching oxygen carries a ring instead of a hydrogen

#### Scenario: Charge required
- **WHEN** the user searches for `C[N+](C)(C)C`
- **THEN** every compound returned has a positively charged nitrogen bearing four carbons, and no compound with only a neutral nitrogen is returned

#### Scenario: Same query, same results
- **WHEN** the user runs the search `c1ccccc1O` twice, with the same dataset loaded
- **THEN** both searches return the same compounds

### Requirement: CS-20 (Should) Respect stereochemistry on request
The tool SHALL offer an option, off by default, to respect stereochemistry. With it on, a query atom or bond with a stated configuration SHALL match only the same configuration.

#### Scenario: Stereochemistry ignored by default
- **WHEN** the user searches for `C[C@H](N)C(=O)O` with the option off
- **THEN** the results include compounds holding either configuration of that carbon

#### Scenario: Stereochemistry respected
- **WHEN** the user searches for `C[C@H](N)C(=O)O` with the option on
- **THEN** no compound whose matching carbon has the opposite configuration is returned

### Requirement: CS-21 (Must) Matches returned by compound
The tool SHALL return each matching compound as its own row, identified by LTKB ID, even when two compounds share the same structure.

#### Scenario: Two compounds with one structure
- **WHEN** the user searches for a query that ambenonium chloride (`LT00104`) contains
- **THEN** both `LT00104` and ambenonium (`LT01629`) appear, as two rows

### Requirement: CS-22 (Must) Search covers every structure
A search SHALL cover every compound in the dataset.

#### Scenario: Search after import
- **WHEN** a dataset of 12 compounds, 11 of which contain a carbon atom, is loaded and the user searches for `C`
- **THEN** the search returns those 11 compounds and the page shows "11 compounds contain this structure"

### Requirement: CS-23 (Must) Search action
The tool SHALL run the query when the user chooses Search. With an empty query, the tool SHALL send no search and SHALL say "Draw a structure or enter a SMILES to search."

#### Scenario: Empty query
- **WHEN** the SMILES field is empty and the user chooses Search
- **THEN** no search request is sent, the page shows "Draw a structure or enter a SMILES to search.", and the rows on screen are unchanged

#### Scenario: Whitespace only
- **WHEN** the SMILES field holds only spaces and the user chooses Search
- **THEN** the same message shows and no search request is sent

### Requirement: CS-24 (Must) Invalid query explained
The tool SHALL show, for a query that does not parse, a message giving the reason in plain words. The query and the previous results SHALL stay on screen.

#### Scenario: Unclosed ring
- **WHEN** the user has phenol results on screen and searches for `C1CC`
- **THEN** the page shows a message saying ring closure 1 is not closed, the SMILES field still holds `C1CC`, and the phenol results stay on screen

### Requirement: CS-25 (Must) Results and match count
A successful search SHALL replace the rows in the table with the matching compounds and SHALL show the match count, in the form "42 compounds contain this structure". The count SHALL be announced to assistive technology.

#### Scenario: Count after a search
- **WHEN** a search returns 42 compounds
- **THEN** the table holds those 42 compounds and the page shows "42 compounds contain this structure"

#### Scenario: One match
- **WHEN** a search returns one compound
- **THEN** the page shows "1 compound contains this structure"

### Requirement: CS-26 (Must) No matches stated
A search with no matches SHALL show "No compounds contain this structure." in place of the table, and SHALL keep the query so it can be edited.

#### Scenario: No match
- **WHEN** the user searches for `[U]`
- **THEN** the page shows "No compounds contain this structure." and the SMILES field still holds `[U]`

### Requirement: CS-27 (Must) Busy state and one search at a time
While a search runs, the tool SHALL show that it is busy, announced to assistive technology, and SHALL NOT start a second search until the first finishes.

#### Scenario: Search in progress
- **WHEN** the user chooses Search and the search has not finished
- **THEN** the page states that a search is running, and choosing Search again sends no second request

### Requirement: CS-28 (Should) Broad queries complete
A query that matches most of the dataset SHALL complete and return every match, with no limit on the number of results.

#### Scenario: Single carbon
- **WHEN** the user searches for `C`
- **THEN** the search completes and returns every compound containing a carbon atom, with its count

### Requirement: CS-30 (Must) Show all compounds
The tool SHALL offer a "Show all compounds" action after a search, which clears the search and returns the table to the full list.

#### Scenario: Back to the full list
- **WHEN** the user has phenol results on screen and chooses "Show all compounds"
- **THEN** the table lists every compound in the dataset and the match count is no longer shown

### Requirement: CS-31 (Must) Structure drawing per compound
Each row SHALL show a 2D drawing of the compound's structure, with a text alternative naming the compound.

#### Scenario: Drawing in the row
- **WHEN** the table shows acetaminophen (`LT00004`)
- **THEN** its row holds a structure drawing whose text alternative is "Structure of acetaminophen"

### Requirement: CS-32 (Should) Matched substructure highlighted
After a search, each row's drawing SHALL mark the atoms and bonds that matched the query. The match SHALL also be identifiable without colour.

#### Scenario: Phenol in acetaminophen
- **WHEN** the user searches for `c1ccccc1O` and the results show acetaminophen (`LT00004`)
- **THEN** its drawing marks the benzene ring and the hydroxyl oxygen, and its text alternative says the matched substructure is marked

#### Scenario: Browsing without a search
- **WHEN** the table shows all compounds after "Show all compounds"
- **THEN** no drawing marks a match

### Requirement: CS-33 (Should) Query shown with the results
After a successful search, the tool SHALL show the query that produced the results, as a drawing and as SMILES, above the results.

#### Scenario: Query above the results
- **WHEN** the user searches for `c1ccccc1O`
- **THEN** a drawing of phenol and the text `c1ccccc1O` appear above the results, and they stay the same if the user then edits the SMILES field without searching

### Requirement: CS-34 (Must) Full list on first load
On first load the table SHALL list every compound in the dataset.

#### Scenario: First load
- **WHEN** the user opens `/chem-search`
- **THEN** the table lists every compound in the dataset, and the page states how many there are

### Requirement: CS-35 (Must) Row count always shown
The tool SHALL always show how many rows are in the table. When a filter is active it SHALL read "Showing X of Y", where Y is the number of rows before filtering. The count SHALL be announced when it changes.

#### Scenario: Filter applied
- **WHEN** a search has returned 42 compounds and a filter leaves 7 of them
- **THEN** the page shows "Showing 7 of 42"

### Requirement: CS-36 (Must) Full dataset stays usable
The table SHALL stay responsive with every compound in it, and SHALL let the user reach every row by keyboard.

#### Scenario: Last row reachable
- **WHEN** the table lists every compound
- **THEN** the user can reach the last compound by keyboard alone, and typing in a filter updates the table without a perceptible pause

### Requirement: CS-37 (Should) Sort by column
The user SHALL be able to sort the table by any column, ascending or descending. The current sort column and direction SHALL be announced and identifiable without colour. Missing values SHALL sort last in both directions.

#### Scenario: Sort by LTKB ID descending
- **WHEN** the user sorts by LTKB ID descending
- **THEN** the compound with the highest LTKB ID is first, and the LTKB ID header states that it is sorted descending

#### Scenario: Missing values last
- **WHEN** the user sorts by Severity class ascending, then descending
- **THEN** compounds with no severity class come last both times

### Requirement: CS-38 (Must) Every field available as a column
Every compound field, annotation field and derived field SHALL be available as a column, under the display labels and groups of the data model: ID, Property and Scoring.

#### Scenario: Show an annotation field
- **WHEN** the user shows the Label section column
- **THEN** the table gains a Label section column, filled for annotated compounds and empty for the rest

### Requirement: CS-39 (Must) Show and hide columns
The user SHALL be able to show or hide each column. The controls SHALL be grouped by ID, Property and Scoring, and each group SHALL offer show all and hide all.

#### Scenario: Hide all scoring columns
- **WHEN** the user chooses hide all in the Scoring group
- **THEN** no Scoring column is in the table, and the ID and Property columns are unchanged

### Requirement: CS-40 (Must) Default columns
The default columns SHALL be Structure, LTKB ID, Compound name, SMILES and DILI concern, in that order.

#### Scenario: Default set
- **WHEN** the user opens `/chem-search`
- **THEN** the table shows the columns Structure, LTKB ID, Compound name, SMILES and DILI concern, and no other

### Requirement: CS-43 (Must) Free-text filter
A free-text filter SHALL keep the rows in which any field contains the text, ignoring case, and SHALL update as the user types. It SHALL filter the rows on screen and SHALL NOT run a new search.

#### Scenario: Case ignored
- **WHEN** the table lists every compound and the user types `ACETAMINO`
- **THEN** acetaminophen (`LT00004`) is among the rows shown, and no search request is sent

#### Scenario: Filter hides every row
- **WHEN** the user types `zzzz` in the free-text filter
- **THEN** the page shows "No rows match the current filters" with a Clear filters action, and the search results remain once the filter is cleared

### Requirement: CS-44 (Must) Per-column text filter
Each text column SHALL have its own filter that keeps the rows whose value in that column contains the text, ignoring case.

#### Scenario: Filter on compound name
- **WHEN** the user types `profen` in the Compound name filter
- **THEN** ibuprofen (`LT00199`) is among the rows shown, and every row shown has `profen` in its compound name

### Requirement: CS-45 (Must) Filters combine
The free-text filter, the per-column filters and the typed filters SHALL all apply together, and setting one SHALL NOT change another.

#### Scenario: Two filters together
- **WHEN** the user types `profen` in the free-text filter and `Most` in the DILI concern column filter
- **THEN** only rows that satisfy both are shown, and each filter still holds the text the user typed

### Requirement: CS-46 (Should) Typed filters for scoring fields
The tool SHALL offer a choice of one or more categories for DILI concern and for verified DILI concern, a range for severity class from 0 to 8, and a yes or no choice for boxed warning.

#### Scenario: Two categories and a range
- **WHEN** the user selects Most-DILI-Concern and Less-DILI-Concern, and sets severity class from 5 to 8
- **THEN** every row shown has one of the two categories and a severity class from 5 to 8 inclusive

#### Scenario: Boxed warning
- **WHEN** the user sets boxed warning to yes
- **THEN** every row shown has a boxed warning, and azathioprine (`LT00006`) is among them

### Requirement: CS-47 (Must) Clear filters
The tool SHALL offer a Clear filters action that removes every filter and SHALL leave the search results and the query in place.

#### Scenario: Clear after filtering search results
- **WHEN** a search has returned 42 compounds, filters leave 7, and the user chooses Clear filters
- **THEN** all 42 compounds are shown, every filter is empty, and the query is unchanged

### Requirement: CS-62 (Must) Invalid input is a client error
The tool's service SHALL answer a query that does not parse, or that exceeds the query limits, as a client error with a readable reason, never as "not found".

#### Scenario: Unparseable query to the service
- **WHEN** the search service receives the query `C1CC`
- **THEN** it answers with a client error whose reason says ring closure 1 is not closed

### Requirement: CS-63 (Must) Service errors logged
The tool's service SHALL log every error it answers with, together with the query that caused it.

#### Scenario: Error logged with its query
- **WHEN** the search service fails while handling the query `c1ccccc1O`
- **THEN** the service log holds an entry naming the failure and the query `c1ccccc1O`

### Requirement: CS-75 (Must) Search failure keeps the user's work
When a search fails for a reason other than the query itself, or the service cannot be reached, the tool SHALL say "Search failed, try again." and SHALL keep the query, the previous results and the filters on screen.

#### Scenario: Service unreachable
- **WHEN** the user has phenol results on screen, types `c1ccccc1Cl`, and the search request fails
- **THEN** the page shows "Search failed, try again.", the SMILES field holds `c1ccccc1Cl`, and the phenol results and filters stay on screen

### Requirement: CS-76 (Must) Compound list fails to load
When the dataset loaded at startup but the browser's request for the compound list fails, the tool SHALL say "The compound list could not be loaded. Try again later." in place of the table, SHALL keep the SMILES field and its text, and SHALL offer a way to try the request again.

#### Scenario: Compound list request fails
- **WHEN** the user opens `/chem-search`, types `c1ccccc1O`, and the request for the compound list fails
- **THEN** the page shows "The compound list could not be loaded. Try again later." with a Try again action, and the SMILES field still holds `c1ccccc1O`

#### Scenario: Trying again succeeds
- **WHEN** the compound list failed to load and the user chooses Try again and the request succeeds
- **THEN** the table lists every compound, and the SMILES field still holds `c1ccccc1O`

### Requirement: CS-64 (Must) Search speed
A substructure search over the full dataset SHALL return in under 1 second for a typical query and under 5 seconds for the broadest.

#### Scenario: Typical and broad queries
- **WHEN** the user searches for `c1ccccc1O`, then for `C`, on the full dataset
- **THEN** the first returns in under 1 second and the second in under 5 seconds

### Requirement: CS-65 (Must) First page speed
The first page of the full compound list SHALL be shown within 2 seconds of opening the tool.

#### Scenario: Opening the tool
- **WHEN** the user opens `/chem-search` with the full dataset loaded
- **THEN** the first rows of the table appear within 2 seconds

### Requirement: CS-66 (Must) Query limits
The tool SHALL accept no input beyond the query, and SHALL reject a query of more than 200 heavy atoms or more than 2,000 characters with a message stating the limit. The query and the previous results SHALL stay on screen.

#### Scenario: Query too large
- **WHEN** the user searches for a SMILES of 201 carbon atoms
- **THEN** the page says that a query may have at most 200 atoms, the SMILES field keeps the query, and the previous results stay on screen
