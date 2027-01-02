# ADR-0128 · Settings takes the whole window on a desktop

- **Status:** Accepted. Part of the redesign Sean approved on 2026-11-23.
- **Date:** 2027-01-01
- **Changed by:** [ADR-0133](0133-settings-cards-and-appearance.md): its cards are every page, at every size.
- **Builds on:** [ADR-0104](0104-settings-frame.md) (one registry of sections, and how a setting saves), [ADR-0122](0122-sidebar-and-title-row.md) (the sidebar).
- **Replaces parts of:** [ADR-0104](0104-settings-frame.md): a desktop's section list beside the sidebar, its groups and each section's line. [ADR-0110](0110-settings-mail-calendar.md): Mail's rows on a desktop and at medium width, and Undo send as a fact.
- **Design:** the approved canvas, https://claude.ai/artifact/QgtbDnorvuzqZhZsch7U9x. It draws Settings on a desktop, with the Mail page open.

## Decisions

### The window

- On a desktop the sections take the sidebar's place, in one list in the canvas's order. Above them is "Back to Mail", or the area you came from.
- The header reads "Settings", a thin rule, then the section's name. They are two labels. Neither is a link, because the list beside them does the moving.
- The open section is one column, 680 wide with its margins, in the middle.
- The section list does not collapse, since it is the only way between sections.
- "Signatures" is "Signatures and templates" again, and "Team members" is "Team". The wider list has room for the first.
- A phone and medium width keep the list that opens each section.

### The Mail page

- Each group is a small heading over one card. A row has the setting's name, one short line where the name is not enough, and its control at the end: a switch, or a button that shows the value and opens the list.
- Reading, Inbox and Sending come first, as drawn. Replying, Checking and the senders you decided about follow, because Vale has them and the canvas does not name them.
- Four rows are new: Bundle newsletters, No reply yet, Undo send (5, 10, 20 or 30 seconds) and Default account. This device keeps them, as it keeps the theme, because the core has no place for them.
- A phone has the same four settings, in the rows it already had.

## What waits for a drawing

- The other sections keep their rows inside the new page. The canvas draws only Mail's page.
- A phone's Settings is not drawn either.

## Where this differs from the canvas

- The canvas has a Reading pane setting with the value Right. Vale opens a conversation on the right and nowhere else, so a list with one choice is left out.
- Switches are Unicron's 44 by 24, and not 36 by 20.
