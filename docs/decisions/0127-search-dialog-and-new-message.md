# ADR-0127 · One dialog to find and do, and New message as a letter

- **Status:** Accepted. Part of the redesign Sean approved on 2026-11-23.
- **Date:** 2027-01-01
- **Builds on:** [ADR-0085](0085-search-place.md) (the Search page), [ADR-0122](0122-sidebar-and-title-row.md) (the sidebar).
- **Replaces parts of:** [ADR-0094](0094-writing.md): a desktop's boxed fields, the header, and Send with its Send later half. [ADR-0096](0096-search-and-commands.md): the command menu as a list of commands alone, and the sidebar's Search opening the page.
- **Design:** the approved canvas, https://claude.ai/artifact/QgtbDnorvuzqZhZsch7U9x. It draws both on a desktop. A phone's New message and Search page keep their layout.

## Decisions

### Search

- ⌘K and the sidebar's Search open the same dialog, 720 wide and 96 from the top.
- Before you type it lists what you can do, as it did. While you type it shows up to three of each kind: mail, events, contacts and notes. Chips say how many each kind has. Under "Do" are the commands that match.
- The first result has the highlight, so Enter opens it. ↑ and ↓ move. Tab goes to the next kind, because the field and its rows are one stop. The foot says so.
- A result opens where it lives, also when that area is already open.
- The last row opens the Search page with the same words. The page keeps its key (`/`), which starts in the area or the lane you are in. It has every match and shows a result beside the list, which a dialog cannot.
- The dialog reads what the Search page reads, so the two never disagree.

### New message, on a desktop

- The header is one line: what it is, Full screen, and Close. The subject is not repeated there.
- From, To and Subject are lines with the name at the left and a rule under each. The line you are in has the focus color in its rule. The message has no box.
- The foot has Attach, Formatting, Templates, Remind me, More and Discard, then Send later and Send. Discard asks first when there is writing.

## Where this differs from the canvas

- The canvas says "Draft saved". Vale's core keeps no drafts, so it says nothing.
- The canvas has Check writing. Vale has no such check for a whole message, so the button is left out.
- The dialog is 720 wide (the canvas draws 680) and the search field keeps its box, because those are Unicron's. Both are reported as gaps.
- There is no Bcc. Vale does not send one yet, so the line has Cc alone.
- Full screen is one button that stays pressed. Unicron has no icon for going back to the small size.
