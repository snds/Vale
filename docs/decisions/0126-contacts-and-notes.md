# ADR-0126 · Contacts and Notes: each column's own header, and one card for a person

- **Status:** Accepted. Part of the redesign Sean approved on 2026-11-23.
- **Date:** 2027-01-01
- **Builds on:** [ADR-0122](0122-sidebar-and-title-row.md) (the sidebar), [ADR-0123](0123-mail-columns.md) (a column's own header).
- **Replaces parts of:** [ADR-0102](0102-contacts.md): the list's rows and the person's layout on a desktop. [ADR-0103](0103-contact-edit-and-clean-up.md): the form's head. [ADR-0105](0105-note-lists.md): a desktop row without a snippet, the counts in section headers, and the view chips. [ADR-0106](0106-note.md): the 48 px title and the toolbar beside the top line.
- **Design:** the approved canvas, https://claude.ai/artifact/QgtbDnorvuzqZhZsch7U9x. It draws both on a desktop. A phone keeps its layout until its own drawings are approved.

## Decisions, from medium width up

### Contacts

- The list's header says "All contacts", or the label or smart group that is open, and holds New contact. A search field for this list stands under it.
- A row is the photo, the name, and the company when there is one. Letters stand alone, without counts. Two people with the same name show their address book.
- The sidebar lists All contacts, then Labels, Smart groups and Tidy up. New smart group is the button beside its heading.
- A person is one column, 640 wide. Edit and More are in its header. Under the photo and name are Message, Meet, Call and Share. Meet starts an event with them as a guest.
- One card holds every email, phone, the birthday, the labels and where the contact is kept. Each way to reach them says what it is, with its kind after it ("Work", "Cell"). The note stands under the card in the reading size. Recent mail is one line each.

### Notes

- The sidebar lists All notes, Pinned, Shared with me, Locked and Archive, then the smart folders, then the tags. Shared with me and Locked narrow the same read, as Pinned does, so nothing new is stored.
- The list's header says the place, and holds View (List, Cards, Map) and New note. A row is the title, its small marks and when, then the note's first words. A locked note says "Locked" in their place.
- The note's header says where it is, its title and when it was edited, and holds Share, Lock, Pin, Remind, Color and More. The note is a column 680 wide with a 24 px title.

## Where this differs from the canvas

- The canvas draws Favorites and an address on a contact. Vale's core has neither, so neither shows.
- The canvas draws colored folders. Vale's folders are smart folders with no color, so they have an icon.
- Remind and Color are not on the canvas. They stay beside Pin, because moving them into More would take away a control people have today.
- "Saved in" and Copy stay on the contact's card, because contacts come from several address books.
- The photo is 64 px and a list photo is the small size, because Unicron has no 72 or 28 px size. This is reported to Unicron, not changed here.
