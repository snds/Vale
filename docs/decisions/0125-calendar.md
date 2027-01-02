# ADR-0125 · Calendar: the week's hours, and an event in a panel

- **Status:** Accepted. Part of the redesign Sean approved on 2026-11-23.
- **Date:** 2027-01-01
- **Changed by:** [ADR-0134](0134-booking-page-and-links.md): the sidebar's "Plan" list is gone: Tasks is above the calendars and each booking link is a row. [ADR-0137](0137-event-form-month-and-tasks.md): the Month fills its page, and Tasks stands beside the day.
- **Builds on:** [ADR-0122](0122-sidebar-and-title-row.md) (the sidebar), [ADR-0123](0123-mail-columns.md) (a column's own header).
- **Replaces parts of:** [ADR-0098](0098-calendar-views.md): cards by default, the paging row, Go to date, the list and detail for Upcoming and the Day, and the next event's primary card. [ADR-0099](0099-event.md): the review dialog and the detail column. [ADR-0117](0117-theme-and-calendar-event.md): the selected event's edge.
- **Design:** the approved canvas, https://claude.ai/artifact/QgtbDnorvuzqZhZsch7U9x.

## Decisions

### From medium width up

- Calendar is one full-width column under one 48 px header. The header says the days in view. It holds Upcoming, Day, Week and Month, then Today and the steps, then the event panel's button and View options.
- It opens on the Week with its hours. View options has Show hours, for the Day and the Week. The choice is saved as `grid`. The old `hours` is not read, because it was saved as off beside every range.
- The working day is 9 AM to 6 PM. The hours outside it stand on the darker ground. Every hour of the day is still there to scroll to.
- The sidebar has the month over the calendars, with the days in view as a band. Pressing a day goes to it. It replaces Go to date. Where the sidebar is a rail, the title opens the month with the calendars.

### An event

- Every range opens an event in the same 320 px panel, where the calendar stays in view. It has the calendar, Edit, Delete and Close in its header, then the call, the time, the place, the guests and the notes.
- ⌘. hides the panel and brings it back, as in Mail. Escape closes it. Where there is no room beside the calendar the panel is a sheet.
- An invitation shows Going, Maybe and No, and a link to its email. Both need that email on this device, because the answer is sent from it. The core finds it by the organizer's address and the event's UID (`EventDetail.invite`).
- Every event is the same raised chip with a bar in its calendar's color. Selected is the neutral fill, and the bar stays. The next event says "Next · in 14 min" and takes no color of its own. The menu-bar window keeps its one primary event.

### A phone

- It opens on Upcoming under the week strip, with a section for each day that has something.
- The title's sheet starts with the four ranges, so the screen has no row of chips.
- The Day is always its hours. The Week is seven sections, because seven columns of hours are too narrow to read.
- An event is still a pushed screen, with Edit and Delete in the top bar.

## Not done here

- The canvas lists booking links one by one in the sidebar. They stay one row, which opens the list, because each link has settings of its own.
- Booking links, Tasks and the event form keep their layout. The canvas does not draw them.
- Unicron gaps, reported and not changed here: the side panel has no header of its own, and a panel that mounts open never shows as a sheet, so Vale keeps it mounted.
