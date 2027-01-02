# ADR-0139 · Contacts and Notes: Favorites, telling people apart, and the phone's screens

- **Status:** Accepted. Sean approved the canvas of the remaining screens on 2027-01-02.
- **Date:** 2027-01-02
- **Ticket:** SEA-259
- **Design:** https://claude.ai/artifact/L21U1FEfqqGvkQ88Mq3Frk, screens 87 to 102 and 122 to 128.
- **Builds on:** [ADR-0126](0126-contacts-and-notes.md) (both areas on a desktop), [ADR-0124](0124-mail-phone.md) (the phone's pill of actions), [ADR-0043](0043-locked-notes.md) (locks), [ADR-0053](0053-map-of-notes.md) (the map).
- **Replaces parts of:** [ADR-0102](0102-contacts.md) and [ADR-0103](0103-contact-edit-and-clean-up.md): a person, the form, Duplicates, and Recently deleted. [ADR-0105](0105-note-lists.md): the phone's rows, the cards, and the map's marks. [ADR-0106](0106-note.md): the phone's note and the way into a locked one.

## Decisions

### Contacts

- **Favorites is a label.** Starring a person puts the label "Favorites" on their card, and the Favorites place lists everyone who has it. It travels with the card, so other devices and other apps see it. No new field was needed.
- **A card shows and edits its postal addresses.** An address reads as one line. Vale keeps the card's own parts (street, city, and so on) until the line is changed.
- **Duplicates asks one question per group.** You pick the card to keep and press Merge. A line says what the kept card gains.
- **"Not the same" is remembered.** The pair is stored on this device, and Vale doesn't suggest it again.
- **Recently deleted** says how many days each card has left. Restore is on the row.
- **Fill in from a signature** is a button on the form, where it was a field that always showed.
- A person on a phone is a page of cards under four actions: Message, Meet, Call, and Share.

### Notes

- **Every size has the same row:** the title and when it changed, then the note's first words. A phone's row no longer says "Edited" or counts checklist items.
- **Cards** in a row are one height. A card says when it changed, and has a pin, a lock, or a mark for shared. The color is a small square after the title, as in the list. The bar on the card's top edge is gone.
- **The view choice** (List, Cards, Map) stands in the header wherever the notes have the whole width. The list keeps it in a menu, and a phone keeps it at the end of the folders sheet.
- **The map** draws rounded tiles with an icon, and a round initial for a person. "Notes with no links" is a chip beside Events and People.
- **A note on a phone** has a pill at its foot: checklist item, image, sketch, and Share. Write is beside it. While you write, Done is at the top, and the formatting stands in a rounded bar above the keyboard.
- A phone says nothing above an ordinary note's title. It does say Shared, Locked, or Archived.
- **A locked note** has its way in at the middle of the page. A phone that holds your identity offers that first, with the passphrase one press away. A wrong passphrase brings up your hint without asking.

## Left out

- **A note's folder in its menu.** Vale's folders are rules, so a note joins one by matching it and can't be put in one.
- **Adding people by name to a shared note.** Vale shares a note by its link.
- **A due line under a checklist item,** and colors on folders. The core has neither.
- **Face ID and Touch ID.** The drawing names them. Vale's own way in without typing is your identity, so the button says that.

## Gaps in Unicron

- A list row with a 40 px tile and only a title stands at the top, not in the middle.
- A segmented toggle can't fill its row.
- A tile can't round its corners or fill its grid cell.
