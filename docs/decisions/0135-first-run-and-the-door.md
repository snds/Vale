# ADR-0135 · First run and the server's door, in the redesign's look

- **Status:** Accepted. Sean approved the canvas of the remaining screens on 2027-01-02.
- **Date:** 2027-01-02
- **Ticket:** SEA-259
- **Design:** https://claude.ai/artifact/L21U1FEfqqGvkQ88Mq3Frk, screens 30 to 45.
- **Builds on:** [ADR-0063](0063-shared-inbox.md) (invitations), [ADR-0131](0131-main-button-stays-on.md), [ADR-0133](0133-settings-cards-and-appearance.md) (the card kit).
- **Replaces parts of:** [ADR-0107](0107-first-run.md): the lockup and the step numbers, the provider list, and every form's words. [ADR-0112](0112-gateway-and-about.md): the door's words, and joining without saying who invited you.

## Decisions

- Vale's mark stands alone above the title on the two screens that open the app: first run and the server's door. The step numbers are gone, because there are only two steps and Back says where you are.
- The providers are the same card of rows as in Settings.
- What a secret is, and where to make one, stands above its field with a link. It is read before the field is typed in.
- When a provider turns a password down, the form says what to use instead. Any other answer from a server stays in its own words.
- "Another provider" puts a server's address, port and security in one row. The username is kept, as an optional field, because some servers need one that is not the email address.
- While Google or Microsoft waits in the browser, the wait stands in the button's place, with Cancel and "Open the page again". Opening it again ends the first wait and starts a new one, because the core waits for one page at a time.
- The optional address field before signing in is gone. Google and Microsoft ask which account on their own page.
- An invitation says who sent it and which address it is for. A used or expired one says so as soon as it opens, before a password is typed. The server answers this at `POST /api/invitation`, only for the invitation's own code, and a wrong code counts as a failed try.
- The word "gateway" is "server" on these screens.

## Left out

- **The owner's name on the sign-in screen.** The drawing says "This server keeps Sean's mail". Anyone who finds the address would then learn whose server it is, so the screen says "your mail".
