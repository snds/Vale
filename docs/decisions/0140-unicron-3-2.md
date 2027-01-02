# ADR-0140 · Unicron 3.2: lighter rows, and forms that scroll in a dialog by themselves

- **Status:** Proposed. It changes `package.json`, so it waits for Sean.
- **Date:** 2027-01-02
- **Ticket:** SEA-259
- **Builds on:** [ADR-0132](0132-unicron-3.md) (Unicron 3).
- **Replaces parts of:** [ADR-0132](0132-unicron-3.md): the local rule for a form in a dialog.

## Decisions

- `@unicron/ui` is 3.2.0 and `@unicron/tokens` is 3.1.0, from their GitHub release URLs, pinned by hash in the lockfile. Nothing else in the lockfile moves.
- **The local dialog rule is gone.** Since ui 3.1.0 a dialog keeps its title and buttons in place when its parts stand in a form, which is how Vale builds every form.
- **On light, hovered and selected rows are one step lighter.** That makes status words in a row easier to read. Dark does not change.
- Buttons and day marks that Vale draws itself keep their old shade. They now use the roles Unicron made for that: `state-hover` and `surface-quiet-strong`. Rows use `surface-hover` and `surface-selected`, so they follow Unicron.
