# ADR-0129 · The shared rules for every app, in Vale

- **Status:** Accepted. Sean's rules for every app, given between 2026-11-23 and 2026-12-28.
- **Date:** 2027-01-01
- **Builds on:** [ADR-0123](0123-mail-columns.md) (a column's own header), [ADR-0120](0120-unicron-2.md) (Unicron 2).
- **Replaces parts of:** [ADR-0082](0082-unicron-1-0.md): the themes' names. [ADR-0110](0110-settings-mail-calendar.md): the first day of the week before one is chosen.

## Decisions

- One line of text that runs out of room fades at its end, with no dots. Vale's own lines use Unicron's `fade-truncate`. A browser that cannot do it keeps the dots.
- Once a column has scrolled, what passes under its header fades into the ground. At the top nothing is faded.
- The themes are System, Light and Dark, in Settings and in the Search dialog. What is stored does not change.
- Weeks start on Sunday until the person picks Monday in Settings. They followed the device's region before.

## What is left to Unicron

- List rows and field rows still end a long line in dots. Those parts are Unicron's, and the gap is reported.
