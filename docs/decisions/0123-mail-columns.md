# ADR-0123 · Mail's columns on a desktop

- **Status:** Accepted. Part of the redesign Sean approved on 2026-11-23.
- **Date:** 2027-01-01
- **Builds on:** [ADR-0122](0122-sidebar-and-title-row.md) (the sidebar and the title row), [ADR-0092](0092-conversation.md) (the conversation), [ADR-0093](0093-message-carries.md) (the sender panel).
- **Replaces parts of:** [ADR-0113](0113-mail-lists.md): the page head over the list and the account name in each row. [ADR-0092](0092-conversation.md): the meta line, and the toolbar beside it. [ADR-0093](0093-message-carries.md): a panel that opens only when asked and needs 960 px beside it.
- **Design:** the approved canvas, https://claude.ai/artifact/QgtbDnorvuzqZhZsch7U9x.

## Decisions

### Each column has its own header

On a desktop Mail has no title row across the screen. Each column starts with a 48 px header that stays at the top while the column scrolls (`components/column-head.tsx`). `MasterDetail` takes the list's as `listHead`, and then both columns reach the top edge. At 1440 px the columns are 240, 360, 520, and 320 wide. A banner stands over all of them.

What the title row said moves with it. A send with its Undo, and the sync state beside the rail, read in the open conversation's header, or in the list's when only the list shows. Hiding the sidebar is in the list's More, and still on `⌘\`.

### The list

- The header says the folder, then the account in force, then Filter and More.
- **Filter** opens Unread, Starred and Waiting. They narrow mail instead of filing it, so the sidebar no longer lists them, except the one that is open. The phone's folder sheet still lists them all.
- **More** holds Check for new mail, New split, Edit split and Hide sidebar.
- The chips start with Everything. Those that don't fit fold into one "+2" chip with a menu.
- Long lists read Today, then Earlier. Snoozed and Waiting run by when they come back, so they have neither. A reminder that came due counts as today's.
- What waits on you (a reminder with no reply, an invitation) is a quiet card with an amber dot, here and in the conversation, in place of the yellow block.
- A row no longer names its account. The header names the filter, and the open conversation names the account.
- Accounts in the sidebar are a colored dot and a name. The chosen one is filled.

### The conversation

- The toolbar is in the header: Archive, Snooze, Reply, Forward, More, and the sender panel. Star and Mark unread are the first two rows of More, and keep their keys.
- Under the title, one line says how many messages, the account, the files and a reminder.
- Each message starts with a face, the name, and who it went to and when. A closed message shows a small face. The text is at most 760 px wide.

### The sender panel

- It stands open beside the conversation where the conversation keeps its least width (480 px), which 1440 px allows. Closing it is remembered on that device. `⌘.` shows and hides it.
- It starts with the person, then the next meeting with them, then recent mail, then other meetings and notes.
- Where there is no room, and on a phone, it stays a sheet that opens only when asked.

## Not done here

- The canvas draws Delete in the toolbar, and Sent and Drafts in the sidebar. Vale's core can't delete mail and has no such lanes, so none of the three is shown.
- The canvas lists the sender's files. The core's sender profile has no files.
- The phone's inbox and conversation are the next step.
- Unicron gaps, reported and not changed here: a side panel has no header of its own and no edge-to-edge option, a round nav dot needs CSS, and a radio row always draws its box.
