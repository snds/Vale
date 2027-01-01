# ADR-0130 · A form's main button stays on, and marks what is missing

- **Status:** Accepted. Sean's rule for every app (SEA-217).
- **Date:** 2027-01-01
- **Builds on:** [ADR-0129](0129-shared-rules.md) (the shared rules), [ADR-0087](0087-forms-and-questions.md) (the form layer).
- **Replaces parts of:** [ADR-0094](0094-writing.md): Send off with a visible reason. [ADR-0101](0101-booking.md): Book off until a time is picked.

Before, some forms turned their main button off until they were filled in, and some of those said why beside it. The account forms left it to the browser, which points at one field at a time in its own words.

## Decisions

- The main button is on from the start. Pressing it with something missing or wrong sends nothing. Every such field says so under itself, all at once, and the first one takes focus.
- Nothing is marked before the button is pressed. A mark goes as soon as its field is right.
- What is wrong but is not a field works the same way. Send goes to Open accounts when there is no account, and to the files when too much is attached. Book goes to the first time when none is picked.
- New message needs someone in To or Cc. A contact needs a name, an email or a company. These were the server's errors at the foot of the form, and now they stand at the field.
- The browser's own checks are off in these forms, so email and web addresses are checked here, in Vale's words.
- A button may still be off when no field is missing: while a link is being made, for an empty sketch, or with nothing to restore.

## How

`lib/field-check.ts`: `useFieldCheck` holds each field's problem and shows it once the button is pressed. `focusFirstProblem` moves focus, and `FormLayerForm` calls it for every form in the layer. Warpcore's `useFieldCheck` does the same job.

## Checked

Scenes press the button on an empty form and look for the words, the mark and the focus: New message, Save as template, templates in Settings, calendar sets, booking links, the booking page, contacts, Paste a signature, adding an account, the push relay, the API key, note tags, locked notes, shared links and team comments.
