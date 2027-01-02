import { Button, EmptyState, InitialTile, useAppFrame } from "@unicron/ui"
import type { Address, MessageSummary } from "@/core/types"

import { displayName, initials } from "./format"
import { RowTimeTip } from "./row-time-tip"
import { rowTime } from "./row-time"
import type { useSenderActions } from "./sender-actions"

/** Everyone who waits, newest first, each with their newest conversation and how many more there are. */
function bySender(rows: MessageSummary[]) {
  const senders = new Map<string, { from: Address; newest: MessageSummary; more: number }>()
  for (const m of rows) {
    const key = m.from.email.toLowerCase()
    const known = senders.get(key)
    if (known) known.more++
    else senders.set(key, { from: m.from, newest: m, more: 0 })
  }
  return [...senders.values()]
}

/**
 * The Screener (ADR-0138): a card per first-time sender, with the two answers
 * on it. Pressing anywhere else on the card opens the conversation.
 */
export function ScreenerCards({ rows, now, selectedId, onOpen, senders, onMore, onKeepAllOut }: {
  rows: MessageSummary[]
  now: number
  selectedId: string | null
  onOpen: (m: MessageSummary) => void
  senders: ReturnType<typeof useSenderActions>
  /** Reads the next page, while there is one. */
  onMore?: () => void
  /** A phone's page has no header for it, so it stands under the cards. */
  onKeepAllOut: () => void
}) {
  const phone = useAppFrame().phone
  const size = phone ? "default" : "sm"
  const today = new Date(now * 1000)
  return (
    <div className="mail-page">
      <p className="type-caption text-muted-foreground">First-time senders wait here. They don’t know it.</p>
      <ul aria-label="Screener" className="mail-cards">
        {bySender(rows).map(({ from, newest: m, more }) => {
          const name = displayName(from)
          const subject = m.subject || "(no subject)"
          return (
            <li key={from.email} className="mail-card screener-card" data-selected={m.threadId === selectedId || undefined}>
              <InitialTile initials={initials(from)} />
              <div className="screener-who">
                <span className="card-open">
                  <Button variant="link" size="inline" aria-label={`${name}, ${subject}`} onClick={() => onOpen(m)}>
                    {name}
                  </Button>
                </span>
                {name !== from.email && <span className="fade-truncate type-caption text-muted-foreground">{from.email}</span>}
              </div>
              <span className="screener-time type-meta text-muted-foreground">
                <RowTimeTip at={m.sortAt} now={today}>
                  {rowTime(m.sortAt, today)}
                </RowTimeTip>
              </span>
              <div className="screener-words">
                <p className="type-ui break-words text-foreground">
                  {subject}
                  {more > 0 && <span className="type-meta text-muted-foreground"> and {more} more</span>}
                </p>
                {m.preview && <p className="line-clamp-2 type-caption break-words text-muted-foreground">{m.preview}</p>}
              </div>
              <div className="card-actions">
                <Button variant="secondary" size={size} aria-label={`Keep out ${name}`} onClick={() => senders.decide(from, "screened_out")}>
                  Keep out
                </Button>
                <Button size={size} aria-label={`Let in ${name}`} onClick={() => senders.decide(from, "allowed")}>
                  Let in
                </Button>
              </div>
            </li>
          )
        })}
      </ul>
      {(onMore || phone) && (
        <div className="flex flex-wrap justify-center gap-2">
          {onMore && (
            <Button variant="secondary" onClick={onMore}>
              Show more
            </Button>
          )}
          {phone && (
            <Button variant="ghost" onClick={onKeepAllOut}>
              Keep all out
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

export function ScreenerEmpty() {
  return <EmptyState icon="user--admin" title="Nobody waiting" body="When someone writes to you for the first time, you decide here if they get in." />
}
