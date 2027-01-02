# ADR-0134 · Booking links in Calendar's sidebar, and a booking page in steps

- **Status:** Accepted. Sean approved the canvas of the remaining screens on 2027-01-02.
- **Date:** 2027-01-02
- **Changed by:** [ADR-0137](0137-event-form-month-and-tasks.md): the phone's sheet has a row per booking link.
- **Ticket:** SEA-259
- **Design:** https://claude.ai/artifact/L21U1FEfqqGvkQ88Mq3Frk, screens 14 to 29.
- **Builds on:** [ADR-0026](0026-scheduling-links.md) (scheduling links and what their page may show), [ADR-0031](0031-change-a-booking.md) (the private page to move or cancel), [ADR-0131](0131-main-button-stays-on.md) (a form's main button stays on), [ADR-0133](0133-settings-cards-and-appearance.md) (the card kit).
- **Replaces parts of:** [ADR-0101](0101-booking.md): the list column, the link's rows, the form's rows, and the whole look of the public pages. [ADR-0125](0125-calendar.md): the "Plan" list in Calendar's sidebar.

## Decisions

### Your links

- Each link is a row in Calendar's sidebar, under "Booking links", and it opens as one page. There is no list column.
- The page leads with the address and Copy link. Then come what people can book, and the note they read. Preview and Edit are beside the title, and Delete is behind More.
- Tasks is above the calendars, with how many are open.
- A phone has a screen with the list, and its add button makes a link while that screen is open.
- The form offers 15, 30 and 45 minutes and 1 hour. A link that already has another length keeps it as a choice of its own.

### The page visitors see

- It asks one thing at a time: a day, then a time, then who you are. Pressing a time moves on. Change goes back and keeps what was typed.
- Days come a page at a time: seven, or five on a phone. A weekday with no free time is shown struck through, so the week reads whole. Weekends show only when the link offers one.
- It is a card with the host on the left and the step on the right. Under 680 px it is one column. The page's own width decides, so the owner's preview shows the same page.
- When someone else takes the time first, the page goes back to the times, names the one that went, and keeps the visitor's details.
- After booking, the page becomes the booking's own. Its address changes to the private one, so a reload or a kept tab still opens it. Changing the time or canceling is right there.
- When an invitation was sent, it holds the private link. When none was, the page offers the link to copy.
- While picking a new time, the one you have now stays in sight, and the button says the new one.

## Left out

- **The link's words in its address** ("coffee-chat-7f3k"). The address stays the unguessable token of ADR-0026.

## Gaps in Unicron

No tile for a day, and no even grid of choices: FilterChip is a small pill. `styles/booking.css` sizes the chips for this page, and keeps their keys and their names.
