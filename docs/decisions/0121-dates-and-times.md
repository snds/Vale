# ADR-0121 · Dates and times in the device's own words

- **Status:** Accepted. Part of the redesign Sean approved on 2026-11-23.
- **Date:** 2026-12-31
- **Builds on:** [ADR-0120](0120-unicron-2.md) (Unicron 2, and the redesign's rules for words and numbers).
- **Replaces parts of:** [ADR-0118](0118-decided-mail-and-core.md) and [ADR-0119](0119-decided-calendar-contacts-settings-notes.md): dates as `THU 11.12`, times as `08:58`.
- **Design:** the approved canvas, https://claude.ai/artifact/QgtbDnorvuzqZhZsch7U9x.

## Decisions

One file, `apps/web/src/lib/when.ts`, writes every day and time on screen. It uses the device's language and its 12 or 24 hour clock.

| What | Reads | Read before |
|---|---|---|
| A time that passed, in a row | `9:41` | `09:41` |
| A time to act on | `9:30 AM` | `09:30` |
| An event's hours | `9:30 – 10:30 AM` | `09:30 – 10:30` |
| A day | `Tue, Nov 24` | `TUE 11.24` |
| A range of days | `Nov 22 – 28` | `Nov 22 – Nov 28` |
| An hour beside the week | `9 AM` | `09:00` |
| Yesterday's mail | `Yesterday` | `WED` |
| A day's number | `8` | `08` |

- A row leaves out AM and PM when the time has passed, as the canvas draws it. A time still to come keeps them, because it is a time to act on.
- Another year adds the year: `Nov 2, 2025`.
- Time fields still take and hold `09:30`, the form the browser and the core use.

## Consequences

- The scenes run in US English, so they expect the 12 hour clock. A device set to 24 hours reads `09:41`.
