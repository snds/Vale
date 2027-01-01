# ADR-0124 · Mail on a phone

- **Status:** Accepted. Part of the redesign Sean approved on 2026-11-23.
- **Date:** 2027-01-01
- **Builds on:** [ADR-0122](0122-sidebar-and-title-row.md) (the phone's rows), [ADR-0123](0123-mail-columns.md) (Mail on a desktop).
- **Replaces parts of:** [ADR-0092](0092-conversation.md): Archive and More in the top bar, and the reply field as the bottom row.
- **Design:** the approved canvas, https://claude.ai/artifact/QgtbDnorvuzqZhZsch7U9x.

## Decisions

### The Inbox

The title says Inbox. A line above it shows only when something narrows the list, such as one account. All accounts is the rule, so it isn't said. The title is still the way to the folders and accounts.

### A conversation

- The top bar has Back with the name of the list it goes to, in the accent, and the sender at the end. The sender's button opens their panel as a sheet.
- The foot has one pill with Archive, Snooze and More, and a round Reply beside it. They replace the actions in the top bar and the reply field.
- Reply opens the full message. So does a suggested reply, with its words in it. Writing one line in place is gone from the phone; a desktop keeps it.
- More starts with Star and Mark unread. Snooze left it for the pill, and the sender left it for the top bar.

`PushedChrome` has a new `back` for the list's name. The pill is `components/action-pill.tsx`.

## Not done here

- The canvas draws Delete in the pill. Vale's core can't delete mail.
- The canvas draws the pill and Reply 56 px tall. They take the height of Unicron's bottom row, 48 px, so they line up with the tab bar.
- Unicron gap, reported and not changed here: it has no action pill, and its top bar's Back has no words.
