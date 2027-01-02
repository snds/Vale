# ADR-0138 · Mail: the Screener and the Outbox as pages, Sent, and being offline

- **Status:** Accepted. Sean approved the canvas of the remaining screens on 2027-01-02.
- **Date:** 2027-01-02
- **Ticket:** SEA-259
- **Design:** https://claude.ai/artifact/L21U1FEfqqGvkQ88Mq3Frk, screens 115 to 121 and 129 to 134.
- **Builds on:** [ADR-0018](0018-calm-inbox.md) (the Screener), [ADR-0123](0123-mail-columns.md) (columns with their own headers), [ADR-0124](0124-mail-phone.md) (the phone's pill of actions).
- **Replaces parts of:** [ADR-0084](0084-places.md): the order of Mail's folders. [ADR-0086](0086-status.md): the words for getting mail, and offline on a phone. [ADR-0094](0094-writing.md): the phone's fields and tools. [ADR-0095](0095-outbox.md): the Outbox's rows, and what a send without a connection does. [ADR-0096](0096-search-and-commands.md): the phone's Search. [ADR-0113](0113-mail-lists.md) and [ADR-0114](0114-inbox-filters.md): the Screener's rows and swipes, and the empty states.

## Decisions

### The Screener

- It is one page with a card per sender. Keep out and Let in are on the card. Pressing anywhere else on it opens the conversation beside the cards.
- "Keep out" replaces "Screen out" everywhere. The stored value is still `screened_out`.
- "Keep all out" asks first, and covers everyone who waits, past the cards on screen too. Its message has Undo.
- The swipes are gone, since both answers are in sight.

### The Outbox

- It is one page of cards under Sending, Not sent, and Scheduled.
- A failed message has Try again, which sends it at once. Until now the only ways on were to edit a copy or delete it.
- A scheduled message's choices are behind one button: Send now, Change time, Edit, and Delete.

### Sent

- The core has a lane for what you sent, and Mail lists it. Mail's search looks there too, so a message nobody answered can be found.

### No connection

- A message sent with no connection used to fail. Now it waits in the Outbox, and Vale tries again every 15 seconds. After 24 hours it counts as not sent.
- Only a server whose name can't be found counts as no connection. Nothing has left the device then, so a message is never sent twice. A server that answers and refuses is still a failure, in its own words.
- Mail says so in a banner: "You're offline. Mail you write waits in the Outbox and goes when you're back." It comes before the other banners. On a phone it replaces the strip at the foot.
- A conversation that doesn't open says so, with Try again and Report a problem.

### Folders, loading and empty

- The order is Inbox, Screener, Snoozed, Outbox, Sent, Archive, then Team. Unread, Starred, and Waiting stay in the list's Filter. A phone's sheet has them as a group named Filters.
- While mail loads, eight rows of three bars stand in the list, and nothing is said beside it.
- An empty Inbox says "All done". Empty states have no line above the title and no full stop after it.
- The status says "Getting mail" for a first sync and for a check.

### A phone

- A new message has the same lines as on a computer, with To first. Its tools are one pill at the foot: attach, formatting, templates, remind, send later, discard, and more.
- Search starts with its field and a close button beside it. Over every kind it lists each result as an icon and two lines.

## Left out

- **Drafts.** Vale's core keeps no message before it is sent, and a folder of drafts has to hold the ones other mail apps left on the server too. Closing a message you wrote in still asks first.

## Gaps in Unicron

- Skeleton bars are the raised surface, which can't be seen on a dark page. Mail draws its own color over them.
- There is no card with a press area of its own beside its buttons.
