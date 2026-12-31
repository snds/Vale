# ADR-0120 · Unicron 2, and the redesign's rules for words and numbers

- **Status:** Accepted. Sean approved the redesign on 2026-11-23 and asked for the build to start on 2026-12-31.
- **Date:** 2026-12-31
- **Builds on:** [ADR-0052](0052-unicron-packages.md) (versioned packages), [ADR-0116](0116-unicron-1-1.md) (Unicron 1.1), [ADR-0117](0117-theme-and-calendar-event.md) (Vale's own theme).
- **Replaces parts of:** [ADR-0118](0118-decided-mail-and-core.md) and [ADR-0119](0119-decided-calendar-contacts-settings-notes.md), listed below.
- **Design:** the approved canvas, https://claude.ai/artifact/QgtbDnorvuzqZhZsch7U9x.
- **Tickets:** SEA-181 (the redesign), SEA-182 (this step).

The redesign is drawn with Unicron 2's parts, so Vale moves to Unicron 2 first. This step keeps every screen's layout. The new layouts follow, one area at a time.

## Decisions

### The packages

- `@unicron/ui` 2.35.0 and `@unicron/tokens` 2.7.0 install from their GitHub release URLs, pinned by hash in the lockfile. The override in `pnpm-workspace.yaml` names the same tokens URL. This is the swap ADR-0082 and ADR-0116 promised.
- `vendor/` is gone, and so is the gateway `Dockerfile`'s line that copied it.

### The theme

- A theme in Unicron 2 is ten accent slots. The other 18 slots `styles/theme.css` held are gone: the grounds, text and lines are Unicron's neutral ones.
- The accent is petrol: `#27728F` on graphite and `#186683` on stone.
- `styles/contrast-exceptions.json` keeps five entries, all on graphite: the same five Unicron names for Vale's accent. No new kind of exception.

### Words and numbers

The canvas wins where it and an older decision differ.

| Before | Now | Was decided in |
|---|---|---|
| Counts padded to three digits (`012`) | Plain numbers (`12`) | ADR-0116 (Unicron 13), ADR-0119 |
| Labels in mono capitals | Sentence case, in the text face | ADR-0118, ADR-0119 |
| ` // ` between facts | ` · ` | ADR-0118, ADR-0119 |
| "STEP 01 // 02" | "Step 1 of 2" | ADR-0119 (Vale 61) |
| `// 00` beside an empty list's name | Nothing: the empty state says it | ADR-0119 |
| Carbon icons | Material Symbols Rounded | ADR-0082 |

Dates and times still read the old way (`THU 11.12`, `08:58`). They change next, on their own.

### Icons

Unicron 2 draws Material Symbols Rounded under the names it already had, so no icon in Vale is renamed. The six drawings Vale registers itself (forward, the filled star, zoom in and out, the map of links, leave full screen) are now Material Symbols Rounded too.

## Consequences

- Selection is a neutral fill and unread is blue, because Unicron 2 keeps the accent for actions. Vale's own calendar event still washes a selected event in the accent. The Calendar step changes it.
- The demo Inbox now fits a tall phone without scrolling, so the two scenes that check the scrolled chrome use a shorter phone.
- Unicron still has no trailing mark on `NavItem` for a read-only calendar (reported in ADR-0119).
