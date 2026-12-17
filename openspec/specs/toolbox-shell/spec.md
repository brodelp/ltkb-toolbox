# toolbox-shell Specification

## Purpose

Defines what the LTKB Toolbox provides to every tool: finding and reaching tools, a shared page frame and design, accessibility, and the rules for data, access and deployment. Tool specs rely on this and do not repeat it.

## Requirements

### Requirement: TB-01 (Must) Tool list
The toolbox SHALL show a tool list at its root route. Each entry shows the tool's name, a one-line description and a link to its route.

#### Scenario: Tool list shows registered tools
- **WHEN** a user opens the root route and three tools are registered
- **THEN** the page lists three entries, each with a name, a one-line description and a link to that tool's route

#### Scenario: No tools registered
- **WHEN** a user opens the root route and no tools are registered
- **THEN** the page says "No tools are available." and the page frame and policy link still appear

### Requirement: TB-02 (Must) Tool registration
The toolbox SHALL make a tool available by adding one registry entry holding its name, one-line description and route. No other toolbox file SHALL need to change for the tool to appear.

#### Scenario: Registering a tool
- **WHEN** a registry entry with name "Example", description "An example tool" and route "/example" is added
- **THEN** the tool list shows "Example", and the navigation lists it, with no other toolbox change

### Requirement: TB-03 (Must) Tool routes
The toolbox SHALL serve each registered tool at its own route, and the route SHALL open that tool directly when loaded or bookmarked.

#### Scenario: Direct load of a tool route
- **WHEN** a user pastes the route "/example" into a new browser tab
- **THEN** the Example tool opens without visiting the tool list first

#### Scenario: Reload keeps the route
- **WHEN** a user reloads the page while on "/example"
- **THEN** the same tool opens at the same route

### Requirement: TB-04 (Must) Navigation between tools
The toolbox SHALL offer, on every page, a way to reach the tool list and every registered tool. The current tool SHALL be identified in text or structure, not by colour alone.

#### Scenario: Move between tools
- **WHEN** a user is on "/example" and chooses another tool in the navigation
- **THEN** the other tool opens at its own route

#### Scenario: Current tool identified without colour
- **WHEN** a user is on "/example"
- **THEN** the navigation marks "Example" as the current page in a way that a screen reader announces

### Requirement: TB-05 (Must) Unknown routes
The toolbox SHALL show a "Page not found" page for a route that matches no tool, with a link to the tool list, inside the normal page frame.

#### Scenario: Unknown route
- **WHEN** a user opens "/no-such-tool"
- **THEN** the page says "Page not found", links to the tool list, and shows the page frame and navigation

### Requirement: TB-06 (Must) Page frame
The toolbox SHALL show a page title, header, footer, institutional branding and copyright notice on every page. The browser tab title SHALL name the current tool, or the toolbox on the tool list.

#### Scenario: Frame on every page
- **WHEN** a user opens the tool list, a tool route and the not-found page
- **THEN** each shows the header, footer, branding and copyright notice

#### Scenario: Tab title names the tool
- **WHEN** a user opens "/example"
- **THEN** the browser tab title contains "Example"

### Requirement: TB-07 (Must) Policy link
The toolbox SHALL show a link to the HHS Vulnerability Disclosure Policy on every page.

#### Scenario: Policy link present
- **WHEN** a user opens any page
- **THEN** a link labelled "HHS Vulnerability Disclosure Policy" is present and goes to the policy's published address

### Requirement: TB-08 (Must) Data source and version
The toolbox SHALL show the data source, dataset date and app version on a tool that declares a dataset. A tool that declares no dataset SHALL show the app version only.

#### Scenario: Tool with a dataset
- **WHEN** a user opens a tool that declares the dataset "LTKB" dated 2026-01-15, and the app version is 1.0.0
- **THEN** the page shows "LTKB", "2026-01-15" and "1.0.0"

#### Scenario: Tool without a dataset
- **WHEN** a user opens a tool that declares no dataset
- **THEN** the page shows the app version and no data source or dataset date

### Requirement: TB-09 (Must) Shared appearance
The toolbox SHALL give every page one shared visual design for layout, typography, spacing, colour and component styles, so that a tool adds no page chrome of its own.

#### Scenario: Consistent design across tools
- **WHEN** a user moves between two tools
- **THEN** the header, footer, navigation and text styles are identical on both

### Requirement: TB-10 (Must) Accessibility
The toolbox SHALL meet Section 508 and WCAG 2.1 AA for every page and component outside a drawing or plotting canvas, including keyboard operation and a way to skip the navigation.

#### Scenario: Automated accessibility check
- **WHEN** an automated WCAG 2.1 AA check runs on the tool list and the not-found page
- **THEN** it reports no violations

#### Scenario: Keyboard use
- **WHEN** a user presses Tab from the top of any page
- **THEN** the first stop is a "Skip to main content" link, and every navigation link is reachable in a logical order with a visible focus indicator

### Requirement: TB-11 (Must) Browser support
The toolbox SHALL work in the current versions of Chrome, Edge, Firefox and Safari on desktop. Mobile use SHALL NOT be required.

#### Scenario: Supported browsers
- **WHEN** the tool list and a tool route are opened in current Chrome, Edge, Firefox and Safari
- **THEN** each page shows the full frame and works without errors

### Requirement: TB-12 (Must) Public read-only access
The toolbox SHALL be public and read-only, with no sign-in, no accounts and no uploads beyond what a tool states.

#### Scenario: No sign-in
- **WHEN** a new visitor opens any route
- **THEN** the page loads with no sign-in prompt

#### Scenario: Write request refused
- **WHEN** a request that would change toolbox data is sent to the application
- **THEN** the application refuses it

### Requirement: TB-13 (Must) No third-party calls
The toolbox SHALL load every script, style, font and image from the application itself and SHALL NOT call any third-party service from the browser or the server. A link the user follows to an external site is not a call.

#### Scenario: Page load makes no external requests
- **WHEN** the tool list and a tool route are loaded with network recording on
- **THEN** every request goes to the application's own origin

### Requirement: TB-14 (Must) Read-only data
The toolbox SHALL treat every dataset as read-only at runtime. A dataset SHALL change only by replacing it and restarting the application.

#### Scenario: Dataset replaced
- **WHEN** a dataset dated 2026-01-15 is replaced by one dated 2026-06-01 and the application restarts
- **THEN** a tool using it shows "2026-06-01"

#### Scenario: No change without a restart
- **WHEN** the dataset is replaced and the application is not restarted
- **THEN** a tool using it keeps showing "2026-01-15"

### Requirement: TB-15 (Must) Single application
The toolbox SHALL start as one application that serves the pages and any data every registered tool needs, from one address.

#### Scenario: One start serves every tool
- **WHEN** the application is started once
- **THEN** the tool list and every registered tool route respond from that one address

### Requirement: TB-16 (Should) Health check
The toolbox SHALL report whether it is running and its data is loaded, at a fixed address that needs no sign-in, so a host can monitor it.

#### Scenario: Healthy
- **WHEN** a health request is sent to a running application whose data loaded
- **THEN** it answers success

#### Scenario: Data failed to load
- **WHEN** a health request is sent and a declared dataset failed to load
- **THEN** it answers failure and names the dataset

### Requirement: TB-17 (Must) Data load failure
The toolbox SHALL show a message and keep the page frame and navigation usable when a tool's data cannot be loaded. The message SHALL name the problem in plain words and SHALL NOT expose file paths or stack traces.

#### Scenario: Dataset missing
- **WHEN** a user opens a tool whose dataset failed to load
- **THEN** the page shows "This tool's data could not be loaded. Try again later." inside the normal frame, and the navigation still works

#### Scenario: Application start with a missing dataset
- **WHEN** the application starts and a declared dataset file is missing
- **THEN** the application logs which dataset is missing and the health check reports failure
