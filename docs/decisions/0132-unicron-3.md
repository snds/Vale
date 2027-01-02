# ADR-0132 · Unicron 3: purple for needs you, soft messages, pinned dialogs

- **Status:** Accepted. Sean chose "Move now" and approved the screens on 2027-01-02.
- **Date:** 2027-01-02
- **Ticket:** SEA-245
- **Builds on:** [ADR-0120](0120-unicron-2.md) (Unicron 2), [ADR-0117](0117-theme-and-calendar-event.md) (Vale's own theme), [ADR-0127](0127-search-dialog-and-new-message.md) (New message).
- **Replaces parts of:** the approved canvas and every older decision where they draw "needs you" in amber. [ADR-0087](0087-forms-and-questions.md): form dialogs of 640 and 720.
- **Changed by:** [ADR-0140](0140-unicron-3-2.md): the versions, and the rule for a form in a dialog is gone.
- **Steps followed:** https://github.com/snds/unicron/blob/main/docs/11-migrating-to-3.0.md

## Decisions

### The packages

- `@unicron/ui` and `@unicron/tokens` are both 3.0.1, from their GitHub release URLs, pinned by hash in the lockfile. The override in `pnpm-workspace.yaml` names the same tokens URL.
- 3.0.1 and not 3.0.0: it stops installing an AGPL package (`colorparsley`, through the contrast tool).

### The colors

- "Needs you" is purple. Yellow means warning and nothing else.
- Messages (banners, strips, colored toasts) are soft surfaces with a thin edge. Buttons and counts stay solid.
- What waits on you in Mail stays the quiet card of ADR-0123. Its dot is purple, where it was amber.
- Vale's theme is 14 slots, copied from Unicron's file for Vale. The accent's fills do not change: `#27728F` on dark and `#186683` on light. Its text, soft and hover colors are now steps of the accent's Radix palette.
- `styles/contrast-exceptions.json` is empty. The five misses it listed are gone.
- On dark, a raised surface is now the same color as the ground. Anything told apart by that color alone needs an edge or another fill. The bars in the swipe picture in Settings were the one such place, and they now use the strong line color.

### The dialogs

- A dialog's header and footer stay put while its content scrolls. Keyboard shortcuts and Add calendars had their own dialogs for that, and now use Unicron's `AdaptiveDialog` at every size.
- Vale's forms wrap the header, body and footer in one `<form>`, and Unicron pins them only when nothing is in between. One rule in `styles/shell.css` gives the body inside that form the same scrolling. It goes when Unicron covers a form.
- The window sets a dialog's width. In a 1440 window a form is 632 (it was 640) and New message is 752 (it was 720). The screenshot scenes work the width out from the window.
