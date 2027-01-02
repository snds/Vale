# ADR-0133 · Every Settings page as cards, a phone's Settings, and how Vale looks on this device

- **Status:** Accepted. Sean approved the canvas of the remaining screens on 2027-01-02.
- **Date:** 2027-01-02
- **Ticket:** SEA-259
- **Design:** https://claude.ai/artifact/L21U1FEfqqGvkQ88Mq3Frk, screens 56 to 86.
- **Builds on:** [ADR-0128](0128-settings-in-the-window.md) (Settings takes the window, Mail's cards), [ADR-0131](0131-main-button-stays-on.md) (a form's main button stays on), [ADR-0082](0082-unicron-1-0.md) (the theme's three choices).
- **Replaces parts of:** [ADR-0104](0104-settings-frame.md): the phone's list on `SettingsFrame`, each section's line, Find a setting. [ADR-0110](0110-settings-mail-calendar.md), [ADR-0111](0111-settings-notes-keys-ai.md) and [ADR-0112](0112-gateway-and-about.md): the rows of every section except how they save. [ADR-0065](0065-relay-key-secret-field.md): the encryption key can be shown.

## Decisions

### One kit

- Every page is made of `settings/setting-card.tsx`: a small heading over a bordered card, and a row for each setting. It is the same at every size.
- A row that opens something is one button with a chevron. There are no Edit, Manage or Change buttons beside it.
- On a phone a select opens a sheet, and a row's small buttons are words in the accent color.

### A phone's Settings

- You are the first row, with how many accounts you have. The row is marked when one of them needs you.
- The sections follow in three cards: mail, time and notes, and the app itself.
- Back says where it goes ("Settings", "Accounts").
- "Find a setting" is gone, and so is the line under each section's title. Ten sections fit one screen, and search finds them too.
- A phone lists swipes and no keys. It has no Menu bar card.

### Appearance

- Beside the theme, Settings now has text size, density, preview lines, sender photos, more contrast, less motion, underlined links, and whether messages are darkened in the dark theme.
- They are kept on this device, like the theme (`lib/look.ts`, the key `vale.look`). Each one is an attribute or a font size on the page's root, so the sheets follow it. Nothing waits for a Save.
- Text size has six steps, from 14 to 22 px, and each is checked with no sideways scrolling. "Match this computer" follows the system's text size where the system tells us (Apple's devices). Elsewhere the browser already starts from it.
- "Less motion" has no Off. When the system asks for less motion, Vale follows it.
- "Sender photos" shows a contact's photo or else initials.

### The sections

- **Accounts:** a signed-out account says who signed it out and that new mail has stopped. IMAP and JMAP are one row, "Another provider", and its form asks which.
- **Signatures and templates:** deleting a template is inside its form, with Undo after.
- **Notes:** encryption is a switch that turns on after a question and never off. Its key is copied and not shown, and the clipboard is cleared 90 seconds later.
- **Shortcuts:** "Use no key" shows while a key waits to be pressed. It was in a menu on every row.
- **Team:** inviting someone is one form. The link shows in the same form, once.
- **About:** version and update in one row, and a Help card.
- The words "gateway" and "relay" are "server" in Settings.

### Report a problem

- It asks what happened, and shows what goes with it: the version, where Vale runs, the browser, and the window's size. You can change or empty all of it.
- The button opens a new GitHub issue in your own browser with both filled in. Vale sends nothing itself, so there is nothing to sign in to here. No mail, names or addresses are added.

## Left out

- **Notify for, and Summaries:** the core has no setting behind them.
- **A reading pane choice:** Vale has one place for it (ADR-0128).
- **Renaming an account:** the name shows as a fact, because the core has no call to change it.
- **Logs in a report:** Vale keeps none a person could review.

## Gaps in Unicron

No settings card, no slider, no choice with a picture, no outlined destructive button, no words on TopBar's Back, no density on ListRow, and no support for more contrast. Vale's own parts for these are in `settings/setting-card.tsx`, `styles/settings.css` and `styles/look.css`.
