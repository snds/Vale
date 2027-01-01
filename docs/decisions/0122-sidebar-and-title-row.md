# ADR-0122 · The sidebar, the title row, and the phone's two rows

- **Status:** Accepted. Part of the redesign Sean approved on 2026-11-23.
- **Date:** 2026-12-31
- **Builds on:** [ADR-0120](0120-unicron-2.md) (Unicron 2), [ADR-0084](0084-places.md) (places), [ADR-0086](0086-status.md) (status).
- **Replaces parts of:** [ADR-0083](0083-shell.md): the 204 px sidebar with its full-width create button and APPS group, the status line, and the phone's lockup row with Search first and create last.
- **Design:** the approved canvas, https://claude.ai/artifact/QgtbDnorvuzqZhZsch7U9x.

## Decisions

### Desktop: the sidebar

It is Unicron 2's flush sidebar, 240 px wide on the sunken ground. Top to bottom:

1. The mark, the name, and the create button as an icon. A right-click still opens quick create.
2. Search, then Mail, Calendar, Contacts and Notes, in one list with no heading.
3. A hairline, then the open area's own list. Its first group has no heading on screen; a screen reader hears its name.
4. The foot: when mail was last checked, then your name and Settings. Pressing the sync line checks again.

- **One filled row.** When the place you are in has a row in the area's list, that row is filled. The area's own row then reads heavier, with no fill. When the list has no such row (the week, for example), the area's row is filled.
- **Your name** comes from a new core command, `owner_name`: the name on your sent mail, which the core already worked out for invitations. A team member's name comes from the gateway. The command is the owner's only.
- **The foot is the one place for sync.** Checking, first sync, offline, a server update and an account that stopped syncing all read there, on every screen. Mail's "Synced" fact is gone from the header.

### Desktop: the title row

It is 48 px: the sidebar's toggle, the area and the place, then a send with its Undo, then the screen's own fact. Beside the rail the foot has no room for words, so the sync state reads here instead. At medium width a pushed item's Back leads the row.

### Phone

- No logo row. Create and your initials stand on the title's line. Your initials open Settings and carry the update mark.
- The bottom row is the tab bar, then Search as a round button of its own.
- A long press on create still opens quick create. The swipe up is gone, because the button is now at the top.

### Page margins

The flush sidebar takes away the frame's page margins. `shell.css` gives the first and last column the canvas's 20 px.

## Not done here

- The page heads stay until each area's own step moves them into the header.
- The Mac window buttons inside the sidebar need the desktop shell to draw over the title bar. That needs a Mac to check.
- Unicron gaps, reported and not changed here: no look for the open area's row, no lock mark on a row, no labels under the phone's tabs, no name for the sync line's press, and a title row that leaves a pushed page's Back to the app.
