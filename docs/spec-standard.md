# LTKB Toolbox: specification standard

This document defines how every tool in the LTKB Toolbox is specified, and what the toolbox itself provides to every tool. Each tool has one spec at `<tool-folder>/SPEC.md` that follows this standard.

## The toolbox

The LTKB Toolbox is a single application made of standalone tools. Each tool does one job, has its own address, and can be opened, bookmarked and used without any other tool.

| Tool | Folder | Route | Purpose |
| --- | --- | --- | --- |
| LTKB Chem Search | `chem-search/` | `/chem-search` | Find LTKB compounds that contain a drawn or typed substructure |
| DILI Score | `dili-score/` | `/dili-score` | Calculate a DILI severity score and risk tier for one drug |
| Rule-of-Two (RO2) | `ro2/` | `/ro2` | Plot LTKB drugs by dose and lipophilicity against the Rule-of-Two thresholds |

### Tool contract

1. **Standalone.** A tool works with no other tool present. It does not read another tool's state, data or results.
2. **Own route.** A tool is reached at its own route and keeps its working state (query, inputs, filters) within that route.
3. **Own data.** A tool declares the data it needs. Data is read-only at runtime. Two tools that need the same dataset each declare it. They do not depend on each other to supply it.
4. **Registered.** A tool appears in the toolbox's tool list with a name, a one-line description and its route. Adding a tool means adding its spec and one list entry.
5. **No tool-specific page chrome.** A tool specifies its own content and behaviour. The toolbox supplies everything in the next section.

### What the toolbox provides to every tool

Tool specs do not repeat these. A tool spec lists a deviation only when it needs one.

| Concern | Provided by the toolbox |
| --- | --- |
| Navigation | A way to reach the tool list and move between tools from any page |
| Page frame | Page title, header, footer, institutional branding and copyright |
| Policy links | A link to the HHS Vulnerability Disclosure Policy on every page |
| Data source and version | The data source, dataset date and app version, shown where a tool has data |
| Appearance | One shared visual design: layout, typography, spacing, colour palette and component styles |
| Accessibility | Section 508 / WCAG 2.1 AA for everything outside a drawing or plotting canvas. A tool with a canvas provides a non-visual alternative where feasible. Tool changes follow the [accessibility checklist](accessibility-checklist.md) |
| Browsers | Current versions of Chrome, Edge, Firefox and Safari on desktop. Mobile use is not required |
| Access model | Public and read-only. No accounts. No uploads beyond what a tool states |
| Third-party calls | None from the browser or server, except when the user follows an external link. A tool that needs one must say so and have it approved |
| Licensing | Third-party components are licensed for this deployment, and no license key is exposed in public files |
| Deployment | One deployable application. Data is a read-only input, updated by replacing it and restarting |

## Rules for writing a spec

### No styling or sizing

A spec describes **what a tool does**, never **how it looks**. A spec must not state:

- Pixel, percentage or viewport sizes, widths, margins or padding
- Colours as hex or RGB values, fonts, font sizes, borders, shadows, gradients or opacity
- Animation timing or effects
- Layout dimensions or positions beyond order and grouping

Where meaning depends on appearance, state the meaning and let the shared design carry it out. Write "the drug is marked as in the high-risk region", not "the marker is `#ff00ff`". Information must not depend on colour alone.

Behavioural numbers stay. These are data ranges, validation limits, precision, timing targets and interaction tolerances. They define behaviour, not appearance.

### Requirement tags and IDs

- Every requirement is tagged **Must**, **Should** or **May**.
- Every requirement has an ID made of the tool prefix and a number, e.g. `CS-12`. IDs are never reused. A removed requirement keeps its number, marked *Withdrawn*.
- A requirement states one testable behaviour.
- Prefixes: `CS` Chem Search, `DS` DILI Score, `RO` RO2, `TB` the toolbox itself (what it provides to every tool).

### Required sections

Every tool spec has these sections, in this order. A section with nothing to say is kept and reads "None."

| # | Section | Contents |
| --- | --- | --- |
| 1 | **Overview** | Purpose, users, **Route**, in scope, out of scope. A line that the tool is standalone. |
| 2 | **Data and terms** | Domain terms, inputs, datasets and their fields, formats, missing-value rules |
| 3 – n | **Feature sections** | The tool's behaviour, one section per feature area, in the order a user meets it |
| n+1 | **Errors and user feedback** | A table of situations and what the user sees. Every failure leaves the user's work in place |
| n+2 | **Non-functional requirements** | Only requirements specific to this tool: performance, limits, data handling. Toolbox-wide concerns are not repeated |
| n+3 | **Acceptance criteria** | A numbered checklist a tester can run, using concrete values |
| n+4 | **Open questions and future additions** | Unresolved decisions, and candidate features the design should leave room for but not build |

Document header, directly under the title:

```
Tool: <display name> · Route: /<slug> · Updated: <date> · Status: <Draft | Agreed>
```

Specs describe behaviour only. They name no libraries, frameworks or storage technology.
