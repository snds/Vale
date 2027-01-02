# ADR-0137 · Calendar: the event form, the Month, Tasks beside the day, and the phone's screens

- **Status:** Accepted. Sean approved the canvas of the remaining screens on 2027-01-02.
- **Date:** 2027-01-02
- **Ticket:** SEA-259
- **Design:** https://claude.ai/artifact/L21U1FEfqqGvkQ88Mq3Frk, screens 103 to 114.
- **Builds on:** [ADR-0028](0028-tasks-on-the-calendar.md) (tasks from notes), [ADR-0054](0054-menu-bar-calendar.md) (the menu-bar window), [ADR-0125](0125-calendar.md) (the calendar), [ADR-0131](0131-main-button-stays-on.md) (a form's button stays on), [ADR-0133](0133-settings-cards-and-appearance.md) (cards on a phone).
- **Replaces parts of:** [ADR-0099](0099-event.md): the form's fields and the phone's event. [ADR-0100](0100-calendar-extras.md): a task's plan form and the menu-bar window. [ADR-0098](0098-calendar-views.md) and [ADR-0088](0088-date-parts.md): six weeks in every month.

## Decisions

### The event form

- On a computer it is one window of lines: the title, then When, Guests, Where, Calendar, Alert, Repeat and Notes. Each line names itself at the start. A picked value is a button that opens its menu.
- Travel time, the time zone and a repeat's last day are behind one button at the foot, so the form fits one window. A form that already has one of them opens with it showing.
- An end time before the start means the next day. The end date shows then.
- The button says "Save and invite" when saving sends invitations, and "Save event" when it doesn't.
- On a phone the same form is fields and cards.
- Find a time lists free times as rows, grouped by day. Vale reads only your own calendars, so it says "You're free for 1 hour. Your guests' calendars aren't checked."

### The Month

- It draws the weeks the month touches, four to six, and they fill the page. Weekends are shaded.
- A day shows as many events as fit, then "2 more", which opens the day.
- On a phone today and the picked day are circles, a day has up to three dots, and the picked day's events are listed below.
- A date picker still has six weeks, so its days don't move while you page.

### Tasks

- The list is beside the day's hours, wherever there is room for two columns.
- Plan is one press. It puts the task in your next free half hour between 8 AM and 8 PM, on your first calendar that takes events, and the message has Undo. The form with a day, times and a calendar is gone: to change any of them, open the event.
- A planned task's row shows its time in Plan's place. Pressing it opens the event. On the day its block is dashed.
- A block that passed without the task getting done gives the row its Plan button back.
- "+" adds a task. It becomes a checkbox in your note "Tasks", which is made the first time. A locked or shared note of that name is left alone.

### The menu-bar window

- The month, then what is left of today, then tomorrow. Picking another day lists that day.
- The next event with a call has the one filled Join.
- "New event" opens the field that reads a sentence. It no longer takes room before you want it.

### A phone

- An event is a large title and cards. Edit is at the top, Delete is behind More, and Join call is at the foot.
- The sheet behind the title starts with the four views in one row. Each booking link is a row with its length.

## Left out

- **Due dates on tasks** ("Due Friday", "Overdue"). A checkbox in a note has no date, and Vale's core stores none.
- **Times when your guests are free.** Nothing tells Vale what is on their calendars.

## Gaps in Unicron

- The segmented toggle can't fill its row.
- A sidebar row's end mark takes a number, not words such as "30 min".
- There is no field row without a border, and no small text or time field.
