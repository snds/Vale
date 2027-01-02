import { useState } from "react"

import {
  AdaptiveMenu,
  AdaptiveMenuItem,
  Badge,
  Button,
  EmptyState,
  Icon,
  IconButton,
  MetaItem,
  MetaList,
  Progress,
  SectionHeader,
  formatListCount,
  useAppFrame,
} from "@unicron/ui"
import { ColumnHead } from "@/components/column-head"
import { useAccounts, useOutbox } from "@/core/queries"
import type { OutboxItem } from "@/core/types"
import { useNowSecs } from "@/hooks/use-now"

import { LoadingRows } from "./lane-list"
import { SECTIONS, outboxActions, sectionOf, subjectOf, toNames, useOutboxItems, type OutboxSection } from "./outbox"
import { rowTime } from "./row-time"
import { SendLaterMenu } from "./send-later"
import { useSending } from "./sending"

/** Nothing waits to go. */
export function OutboxEmpty() {
  return <EmptyState icon="vale--outbox" title="Nothing waiting to go" body="Mail you send later waits here until its time." />
}

/**
 * The Outbox (ADR-0095, ADR-0138): Sending, Not sent, and Scheduled, each
 * shown only when it has cards. A card opens the message, and has what can
 * be done with it: Undo; Edit and Try again; or, behind More, the rest.
 */
export function OutboxList({ accountId, selectedId, onOpen }: { accountId: string | null; selectedId: string | null; onOpen: (id: string) => void }) {
  const outbox = useOutboxItems(accountId)
  if (outbox.isPending) return <LoadingRows count={4} label="Loading Outbox" />
  if (outbox.error && !outbox.items.length)
    return <EmptyState tone="critical" title="Can’t load Outbox" body={outbox.error.message} actionLabel="Try again" onAction={() => void outbox.refetch()} />
  if (!outbox.items.length) return <OutboxEmpty />
  return (
    <div className="mail-page">
      {SECTIONS.map(({ id, title }) => {
        const rows = outbox[id]
        if (!rows.length) return null
        return (
          <section key={id} aria-label={title} className="flex flex-col gap-1">
            <SectionHeader title={title} />
            <ul aria-label={title} className="mail-cards">
              {rows.map((item) => (
                <OutboxCard key={item.id} item={item} section={id} selected={item.id === selectedId} onOpen={() => onOpen(item.id)} />
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

const secondsLeft = (item: OutboxItem) => Math.max(1, Math.ceil(item.sendAt - Date.now() / 1000))

function OutboxCard({ item, section, selected, onOpen }: { item: OutboxItem; section: OutboxSection; selected: boolean; onOpen: () => void }) {
  const [moving, setMoving] = useState(false)
  const phone = useAppFrame().phone
  const subject = subjectOf(item.draft)
  const quiet = phone ? "ghost" : "secondary"
  return (
    <li className="mail-card" data-selected={selected || undefined}>
      <div className="outbox-head">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="card-open">
            <Button variant="link" size="inline" onClick={onOpen}>
              {subject}
            </Button>
          </span>
          <span className="fade-truncate type-caption text-muted-foreground">To {toNames(item.draft)}</span>
        </div>
        <div className="card-actions">
          {section === "sending" && (
            <>
              <SendingTime item={item} />
              <Button variant={quiet} size="sm" aria-label={`Undo ${subject}`} onClick={() => outboxActions.undo(item)}>
                Undo
              </Button>
            </>
          )}
          {section === "scheduled" && (
            <span data-slot="outbox-time" className="type-caption text-muted-foreground">
              {rowTime(item.sendAt)}
            </span>
          )}
          {section !== "sending" && (
            <AdaptiveMenu title={subject} align="end" trigger={<IconButton icon="overflow-menu--horizontal" label={`More for ${subject}`} size="icon-sm" />}>
              {section === "scheduled" && (
                <>
                  <AdaptiveMenuItem icon="send--alt" onSelect={() => void outboxActions.sendNow(item)}>
                    Send now
                  </AdaptiveMenuItem>
                  <AdaptiveMenuItem icon="time" onSelect={() => setMoving(true)}>
                    Change time…
                  </AdaptiveMenuItem>
                  <AdaptiveMenuItem icon="edit" onSelect={() => void outboxActions.edit(item)}>
                    Edit
                  </AdaptiveMenuItem>
                </>
              )}
              <AdaptiveMenuItem icon="trash-can" onSelect={() => void (section === "failed" ? outboxActions.removeFailed(item) : outboxActions.remove(item))}>
                Delete
              </AdaptiveMenuItem>
            </AdaptiveMenu>
          )}
        </div>
      </div>
      {section === "failed" && (
        <div className="outbox-why">
          <p className="flex items-start gap-2.5 type-caption text-muted-foreground">
            <Icon name="misuse--outline" size="sm" tone="destructive" />
            {item.error ?? "The server didn’t say why."}
          </p>
          <div className="card-actions">
            <Button variant={quiet} size="sm" aria-label={`Edit ${subject}`} onClick={() => outboxActions.editFailed(item)}>
              Edit
            </Button>
            <Button size="sm" aria-label={`Try again: ${subject}`} onClick={() => void outboxActions.retry(item)}>
              Try again
            </Button>
          </div>
        </div>
      )}
      {/* The menu is gone once a row in it is picked, so the times stand at the card's own corner. */}
      {section === "scheduled" && <SendLaterMenu open={moving} onOpenChange={setMoving} value={item.sendAt} onPick={(at) => void outboxActions.changeTime(item, at)} />}
    </li>
  )
}

/** The seconds a send has left in its undo window, with the bar, or that it waits for a connection (ADR-0138). */
function SendingTime({ item }: { item: OutboxItem }) {
  // Ticks while a send is in its window.
  const sending = useSending()
  if (item.error) return <span className="type-caption text-muted-foreground">Waiting for a connection</span>
  const left = secondsLeft(item)
  return (
    <>
      <span aria-hidden className="outbox-bar">
        <Progress value={left} max={Math.max(sending?.total ?? left, left)} aria-label="Seconds left" />
      </span>
      <span className="type-caption text-muted-foreground">{left} s</span>
    </>
  )
}

/**
 * An Outbox message, read-only, in the detail column (pushed on a phone):
 * TO, FROM, SENDS or FAILED; the subject; the body; then its section's
 * actions as secondary buttons.
 */
export function OutboxMessage({ id, onGone }: { id: string; onGone: () => void }) {
  const { data: outbox, isPending } = useOutbox()
  const { data: accounts = [] } = useAccounts()
  const phone = useAppFrame().phone
  const now = useNowSecs()
  const [moving, setMoving] = useState(false)
  // Ticks while a send is in its window.
  useSending()
  const item = outbox?.find((i) => i.id === id)
  const section = item ? sectionOf(item) : null
  if (!item || !section) {
    if (isPending) return null
    // Sent, taken back or deleted while open: the list has moved on.
    return (
      <>
        <ColumnHead at="detail" />
        <EmptyState title="This message has left the Outbox" actionLabel="Close" onAction={onGone} />
      </>
    )
  }
  const { draft } = item
  const account = accounts.find((a) => a.id === draft.accountId)
  const then = (run: () => unknown) => () => {
    onGone()
    void run()
  }
  return (
    <>
      <ColumnHead at="detail" />
      <div className={phone ? "flex flex-col gap-6 px-4" : "flex flex-col gap-6 px-5 pt-4 pb-6"}>
        <article aria-label={subjectOf(draft)} className="flex flex-col gap-6">
          <MetaList>
            <MetaItem label="To">{toNames(draft)}</MetaItem>
            <MetaItem label="From">{account ? `${account.displayName} · ${account.address}` : "—"}</MetaItem>
            {section === "failed" ? (
              <MetaItem label="Failed">{rowTime(item.sendAt, new Date(now * 1000))}</MetaItem>
            ) : (
              <MetaItem label="Sends">{section === "sending" ? (item.error ? "When there’s a connection" : `In ${secondsLeft(item)} s`) : rowTime(item.sendAt, new Date(now * 1000))}</MetaItem>
            )}
            {(draft.attachments?.length ?? 0) > 0 && <MetaItem label="Attached">{formatListCount(draft.attachments!.length)}</MetaItem>}
          </MetaList>
          <div className="flex flex-col gap-2">
            {section === "failed" && (
              <div>
                <Badge tone="critical">Not sent</Badge>
              </div>
            )}
            <h2 className="type-title break-words text-foreground">{subjectOf(draft)}</h2>
            {section === "failed" && item.error && <p className="type-body text-critical-text">{item.error}</p>}
          </div>
          <p className="type-body whitespace-pre-wrap break-words text-foreground">{draft.body.trim() || "(no text)"}</p>
        </article>
        <div className="relative flex flex-wrap gap-2">
          {section === "sending" && (
            <Button variant="secondary" onClick={then(() => outboxActions.undo(item))}>
              <Icon name="undo" data-icon="inline-start" /> Undo
            </Button>
          )}
          {section === "failed" && (
            <>
              <Button onClick={then(() => outboxActions.retry(item))}>
                <Icon name="renew" data-icon="inline-start" /> Try again
              </Button>
              <Button variant="secondary" onClick={then(() => outboxActions.editFailed(item))}>
                <Icon name="edit" data-icon="inline-start" /> Edit
              </Button>
              <Button variant="secondary" onClick={then(() => outboxActions.removeFailed(item))}>
                <Icon name="trash-can" data-icon="inline-start" /> Delete
              </Button>
            </>
          )}
          {section === "scheduled" && (
            <>
              <Button variant="secondary" onClick={then(() => outboxActions.sendNow(item))}>
                <Icon name="send--alt" data-icon="inline-start" /> Send now
              </Button>
              <SendLaterMenu
                open={moving}
                onOpenChange={setMoving}
                value={item.sendAt}
                onPick={(at) => void outboxActions.changeTime(item, at)}
                trigger={
                  <Button variant="secondary">
                    <Icon name="time" data-icon="inline-start" /> Change time
                  </Button>
                }
              />
              <Button variant="secondary" onClick={then(() => outboxActions.edit(item))}>
                <Icon name="edit" data-icon="inline-start" /> Edit
              </Button>
              <Button variant="secondary" onClick={then(() => outboxActions.remove(item))}>
                <Icon name="trash-can" data-icon="inline-start" /> Delete
              </Button>
            </>
          )}
        </div>
      </div>
    </>
  )
}
