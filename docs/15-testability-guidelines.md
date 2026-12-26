# 15. Testability guidelines for developers

Small habits in the application that make it much easier to automate. Share this page with the developers of the application you test. Most points also help people who use a screen reader.

> **Why it matters.** A test finds things on a page the way a screen reader does: by role, label and name. Without those it has to guess from the layout, and breaks when the layout changes even though the feature still works.

## 1. Offer a way to prepare and remove test data

Without one, every test has to click through long screens before it can start, tests depend on each other, and interrupted runs leave data behind.

Provide a test-support page or, better, API endpoints that can:

- create a record that is already in a chosen status,
- change the status of a record,
- delete the records a test created.

Rules: **never available in production**, restricted to a test role, and limited to records marked as test data. The API flows in this framework can call such endpoints directly (see [API flows](13-api-flows.md)).

## 2. Give every input a real label

- Link the label to its input (`<label for="...">`, or `aria-label`). Text that is only placed next to the field doesn't count.
- A placeholder is a hint, not a label. Use it for the format, e.g. `dd/mm/yyyy`.
- Label dropdowns, checkboxes and radio buttons too.
- Use the same label for the same field on every page.
- Use one apostrophe style: `'` and `’` look alike but don't match.

```js
page.getByPlaceholder('Pick a date')   // without a label: fragile
page.getByLabel('Expiry date')         // with a label
```

## 3. Name icon-only buttons

A button that shows only an icon has no name. Add an `aria-label` that says what it does:

```html
<button aria-label="Delete order"><svg>...</svg></button>
```

## 4. Add stable identifiers where text isn't enough

When elements can't be told apart by their text, add a `data-testid`:

```html
<button data-testid="passport-upload-button">Upload</button>
```

- Name it by purpose, not position or colour: `passport-upload-button`, not `right-button`.
- Use one style everywhere, in the form `<subject>-<action>-<type>`.
- Keep it unique on the page and unchanged when the element moves.
- Avoid generated IDs such as `input-8142`: they change between page loads.
- Low-code platforms often write the widget's name into the page. Replace default names like `button119` with meaningful ones.

## 5. Make results visible

- Show a clear message after every save, delete or upload, so a test knows when it has finished.
- Show a loading state while data loads, and remove it afterwards.
- Say why a value was rejected, next to the field.
- Don't silently change a value the user entered.
- Store dates without shifting them between time zones.

## 6. Tell the testers

When you rename a label, a message or an identifier, tell the test team in the same release. That includes correcting a spelling mistake: tests check the exact text.

## Checklist for a new or changed page

- [ ] Every input, dropdown, checkbox and radio group has a linked label
- [ ] Icon-only buttons have an `aria-label`
- [ ] Look-alike elements have a unique, meaningful `data-testid`
- [ ] Every action ends with a visible result or message
- [ ] Test data for the page can be created and deleted without the UI
- [ ] Test-support features can't be reached in production
- [ ] The test team knows about renamed labels, messages and identifiers
