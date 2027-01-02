# ADR-0136 · Team: comments beside the conversation, and the reply at its foot

- **Status:** Accepted. Sean approved the canvas of the remaining screens on 2027-01-02.
- **Date:** 2027-01-02
- **Ticket:** SEA-259
- **Design:** https://claude.ai/artifact/L21U1FEfqqGvkQ88Mq3Frk, screens 46 to 55.
- **Builds on:** [ADR-0060](0060-team-conversations.md) (conversations shared by link), [ADR-0061](0061-presence-and-shared-files.md) (who is here, and files), [ADR-0063](0063-shared-inbox.md) (a shared inbox), [ADR-0123](0123-mail-columns.md) (the panel beside a message).
- **Replaces parts of:** [ADR-0097](0097-team.md): the four tabs, the block under "Team · Not sent", and the look of the list, the share form and the comments.

## Decisions

### The panel

- Comments and files stand in the right panel, in Team and on your own mail alike. ⌘. shows and hides it, and the choice is kept, as for the sender's panel.
- On your own mail the panel has two tabs when the conversation has a team: the sender, and Team with how many comments there are. Team leads until you pick the other.
- The comment field stays at the panel's foot. It is a plain text field with a round button of its own, and the line under it says "Only the team sees this. It's never mailed."
- On a shared inbox, "Who answers" is a field at the top of the panel: Me, the others, and Nobody after a rule.
- A file has a switch. One over 10 MB has none, and says why.

### A shared conversation

- It reads like mail: the title, a line of facts, and the messages. There are no tabs.
- The reply written together stands where the reply field stands on your own mail. It says who sends it, or the owner gets "Use as reply".
- On your own mail the reply field at the foot is still yours, so the team's reply is in the panel, between the comments and the files.
- A phone has two buttons at the foot: Comments, with how many, and Reply together. Each opens its own sheet.
- "Connecting" is said only while the server can't be reached. Working is not said.
- Words say "server", never "relay".

### The list

- A dot marks a conversation with a message newer than the last time you opened it. This is kept on each device, because the core does not record what you read in Team.
- On a phone the button at the top of Team opens a link, since that is how Team starts.

### One conversation with both teams

A shared inbox's conversation can also be shared by link. Different people read each side. The panel keeps the two lists apart, and two chips over the field say whom a comment goes to. The canvas draws one list; one list would show a comment to people it was not written for, or hide it from people who should see it.

## Left out

- **Who you shared it with** ("You shared it with Priya"). A link has no list of people, so the row says "You shared it".
- **Whom each message was to.** The shared copy does not hold it.

## Gaps in Unicron

The side panel has no slot for a foot that stays in view, and no tabs in its header. `styles/team.css` adds both.
