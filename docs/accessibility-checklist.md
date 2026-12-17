# Accessibility checklist for tool changes

The automated checks in `e2e/tests/a11y.spec.ts` (axe-core, WCAG 2.1 A and AA) and `e2e/tests/keyboard.spec.ts` run on every page. They catch many problems, but not all of them. Automated tools cannot judge whether a label makes sense or whether a drawing or plot can be used without sight.

Every change that adds or alters a tool's page works through this list. Note anything that does not apply and why.

## Before you start

- [ ] The tool's page is added to the fixture pages in `e2e/tests/a11y.spec.ts`, in every state a user can reach (empty, results, error, data failed to load).
- [ ] `docker compose -f compose.dev.yaml --profile e2e run --rm e2e npx playwright test` passes.

## Keyboard

- [ ] Every control can be reached and used with the keyboard alone, in an order that matches what you see.
- [ ] Focus is always visible, including inside dialogs, menus and custom controls.
- [ ] No keyboard trap: Tab or Escape always gets out.
- [ ] Focus moves somewhere sensible when content appears or changes, such as results or an error message.

## Screen reader

Check with one screen reader and browser pair, for example NVDA with Firefox, or VoiceOver with Safari.

- [ ] The page has one `h1`, and headings follow in order without skipping levels.
- [ ] Every control has a name that says what it does, not just its look.
- [ ] Changes that happen without a page load, such as results, counts and errors, are announced.
- [ ] Tables have headers. Sorting and filtering state is announced.
- [ ] Errors say what went wrong and how to fix it, and are tied to the control they describe.

## Meaning and colour

- [ ] No information depends on colour alone. Status, categories and selection also have text, a shape or a pattern.
- [ ] Text contrast is at least 4.5:1, and 3:1 for large text and for controls and graphics that carry meaning.
- [ ] Text can be enlarged to 200% without loss of content, and the page works at a 320 px wide window (400% zoom) without sideways scrolling, apart from a drawing or plotting canvas.

## Drawings and plots

The standard exempts the canvas itself from WCAG, but not the tool.

- [ ] There is a non-visual way to do what the canvas does, such as a text field for a structure, or a table of the plotted values.
- [ ] The alternative gives the same information and the same actions, and is easy to find.
- [ ] Anything shown on hover is also available on focus or in the alternative.

## Record the result

Add a short note to the change's `tasks.md` or pull request: the screen reader and browser used, and anything checked and found not to apply.
