import { cloneElement, useEffect, useMemo, useRef, type ReactElement, type ReactNode, type RefObject } from "react"

import { usePushedChrome } from "@/app/screen"
import { useUi } from "@/app/ui-store"
import {
  AdaptiveMenu,
  AdaptiveMenuItem,
  AppFrameInset,
  Badge,
  Banner,
  Button,
  buttonVariants,
  EmptyState,
  FieldRow,
  FieldRowAction,
  FloatButton,
  Icon,
  IconButton,
  InitialTile,
  SectionHeader,
  Skeleton,
  toast,
  useAppFrame,
} from "@unicron/ui"
import { ColumnHead } from "@/components/column-head"
import { getCoreClient } from "@/core/client"
import { useAccounts, useCollections, useContact, useContactActivity, useContactCopies, useDuplicates, usePimAction } from "@/core/queries"
import type { Account, Collection, ContactActivity, ContactDetail, ContactField, MessageSummary, Occurrence } from "@/core/types"
import { useNowSecs } from "@/hooks/use-now"
import { useCopy } from "@/lib/copy"
import { calendarSwatches, eventSwatch } from "@/lib/swatches"

import { OccurrenceCard } from "../calendar/occurrence-card"
import { MessageRow } from "../mail/message-row"
import { rowTime } from "../mail/row-time"
import { LinkedNotes } from "../notes/linked-notes"
import { useQuickContext } from "../notes/use-quick-context"
import { birthdayLabel, contactInitials, fieldLabel } from "./contact-format"
import { isFavorite, plainLabels, withFavorite } from "./favorite"
import { useShareContact } from "./share"

/** A number as `tel:` and `sms:` want it: digits and a leading +. */
const dial = (phone: string) => phone.replace(/[^\d+]/g, "")

/** A book's name for SAVED IN and ALSO IN: the account's, with the book's own when it says more; "On this device" when it has no account. */
function bookName(books: Collection[], accounts: Account[], id: string) {
  const b = books.find((x) => x.id === id)
  const a = accounts.find((x) => x.id === b?.accountId)
  if (!a) return "On this device"
  return b && b.name !== a.displayName && b.name !== "Contacts" ? `${a.displayName} · ${b.name}` : a.displayName
}

/** One way to reach them on a phone: the value, what it is under it, and what can be done with it at the end. */
function Way({ value, kind, action }: { value: string; kind: string; action?: ReactNode }) {
  return (
    <li className="contact-row" role="group" aria-label={kind}>
      <span className="contact-row-words">
        <span className="contact-row-name">{value}</span>
        <span className="contact-row-hint">{kind}</span>
      </span>
      {action}
    </li>
  )
}

/** A value to copy: an email or an address. The mark turns to a check for 2 s, and no toast says it (decisions §1). */
function CopyWay({ field, what, fallback }: { field: ContactField; what: string; fallback: string }) {
  const { copied, copy } = useCopy({ what, label: fallback })
  return (
    <Way
      value={field.value}
      // An address says so, since its words alone may not: "Work address".
      kind={fallback === "Address" && field.label ? `${fieldLabel(field.label, "")} address` : fieldLabel(field.label, fallback)}
      action={
        <>
          <span role="status" className="sr-only">
            {copied ? `Copied ${field.value}` : ""}
          </span>
          <IconButton icon={copied ? "checkmark" : "copy"} label={`Copy ${field.value}`} onClick={() => void copy(field.value)} />
        </>
      }
    />
  )
}

/** WRITE: a new message to the card's address, or a menu of them when it has more than one. `trigger` draws it. */
function WriteControl({ c, trigger }: { c: ContactDetail; trigger: ReactElement<Record<string, unknown>> }) {
  const openComposer = useUi((s) => s.openComposer)
  const write = (email: string) => openComposer({ to: [{ name: c.fullName, email }] })
  if (c.emails.length < 2) return cloneElement(trigger, { onClick: () => write(c.emails[0]!.value) })
  return (
    <AdaptiveMenu title="Write to" trigger={trigger} align="start">
      {c.emails.map((e) => (
        <AdaptiveMenuItem key={e.value} icon="email" onSelect={() => write(e.value)}>
          {e.value}
        </AdaptiveMenuItem>
      ))}
    </AdaptiveMenu>
  )
}

/** EDIT, DELETE, QUICK NOTE, and the favorites: what the person's buttons and a phone's top bar run. */
function usePersonActions(c: ContactDetail | undefined, onDeleted: () => void) {
  const jumpTo = useUi((s) => s.jumpTo)
  const openEditor = useUi((s) => s.openContactEditor)
  const openQuickNote = useUi((s) => s.openQuickNote)
  const remove = usePimAction((core, cid: string) => core.deleteContact(cid))
  const edit = () => {
    if (!c) return
    openEditor({ contactId: c.id, initial: { bookId: c.bookId, fullName: c.fullName, org: c.org, title: c.title, emails: c.emails, phones: c.phones, addresses: c.addresses, birthday: c.birthday, note: c.note, labels: c.labels, photo: c.photo } })
  }
  const favorite = !!c && isFavorite(c)
  const star = usePimAction((core, on: boolean) => core.updateContact(c!.id, { bookId: c!.bookId, fullName: c!.fullName, org: c!.org, title: c!.title, emails: c!.emails, phones: c!.phones, birthday: c!.birthday, note: c!.note, labels: withFavorite(c!.labels, on) }))
  const setFavorite = async () => {
    if (!c) return
    try {
      await star.mutateAsync(!favorite)
      toast(favorite ? `Removed ${c.fullName} from Favorites` : `Added ${c.fullName} to Favorites`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    }
  }
  // The code can undo a delete (Recently deleted), so it does not ask (decisions §10).
  const del = async () => {
    if (!c) return
    // Close the card first: the delete refreshes contact queries, and an open card would ask for itself again.
    onDeleted()
    try {
      await remove.mutateAsync(c.id)
      // Undo restores it from Recently deleted (its newest copy there).
      const core = await getCoreClient()
      const kept = (await core.deletedContacts()).find((d) => d.fullName === c.fullName)
      toast(`Deleted ${c.fullName}`, {
        action: kept ? { label: "Undo", onClick: () => void core.restoreContact(kept.id).then((back) => jumpTo({ kind: "contact", id: back.id })).catch((e) => toast.error(String(e))) } : undefined,
      })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
      // It's still there: show it again.
      jumpTo({ kind: "contact", id: c.id })
    }
  }
  const quickNote = () => c && openQuickNote({ kind: "contact", id: c.id, label: c.fullName })
  return { edit, del, quickNote, favorite, setFavorite, deleting: remove.isPending }
}

/** Loading (brief 4.0): the tile and the name's line. */
function PersonSkeleton() {
  return (
    <div className="flex items-center gap-4" aria-busy data-slot="contact-loading">
      <div className="grid size-16 shrink-0">
        <Skeleton />
      </div>
      <div className="grid h-9 w-1/2">
        <Skeleton />
      </div>
    </div>
  )
}

/**
 * One person (ADR-0102; brief P2, Desktop / 09, Mobile / 12): the head, a
 * Field Row for each way to reach them, where the card is kept, a row of
 * buttons, then what you have going with them. In the detail column beside
 * the list, or pushed on a phone and at medium width. Search opens it too
 * (a7), so its props stay as they are. `back` is where a phone's Back goes.
 */
export function ContactDetailPane({ id, back, onDeleted }: { id: string; back: string; onDeleted: () => void }) {
  const { data: c, error, isPending } = useContact(id)
  const phone = useAppFrame().phone
  // Quick Note links to the person that's open (ADR-0037).
  useQuickContext(c ? { kind: "contact", id, label: c.fullName } : null)
  let content: ReactNode
  if (isPending) content = <PersonSkeleton />
  else if (error || !c) content = <EmptyState size="sm" title="That contact is gone" body={error instanceof Error ? error.message : undefined} />
  else if (!phone) return <PersonColumn c={c} onDeleted={onDeleted} />
  else content = <Person c={c} back={back} onDeleted={onDeleted} />
  return (
    <>
      <ColumnHead at="detail" />
      <AppFrameInset>{content}</AppFrameInset>
    </>
  )
}

/** What both layouts of a person read and do. */
function usePerson(c: ContactDetail, onDeleted: () => void) {
  const { data: books = [] } = useCollections("contacts")
  const { data: accounts = [] } = useAccounts()
  // Cross-vertical context: conversations and meetings with this person.
  const { data: activity } = useContactActivity(c.id)
  // The same person's cards in other address books (ADR-0027).
  const { data: copies = [] } = useContactCopies(c.id)
  const { data: dupes = [] } = useDuplicates()
  const twins = dupes.find((set) => set.some((k) => k.id === c.id))
  const share = useShareContact(c)
  const actions = usePersonActions(c, onDeleted)
  return { books, accounts, activity, copies, twins, share, actions }
}

/** This person is on another card too: the way to Duplicates. */
function Twins({ count }: { count: number }) {
  const setPlace = useUi((s) => s.setContactsPlace)
  return (
    <Banner
      size="compact"
      tone="info"
      body={`${count} cards look like this person.`}
      action={
        <Button variant="secondary" size="sm" onClick={() => setPlace({ kind: "duplicates" })}>
          Review
        </Button>
      }
    />
  )
}

/** "Designer, Okafor Interiors". A company's own card does not say its name twice. */
const jobLine = (c: ContactDetail) => [c.title, c.org !== c.fullName ? c.org : null].filter(Boolean).join(", ")

const CardValue = ({ children, kind }: { children: ReactNode; kind?: string | null }) => (
  <span className="flex min-w-0 items-baseline gap-2">
    <span className="min-w-0 type-ui break-words text-foreground">{children}</span>
    {kind && <span className="shrink-0 type-meta text-muted-foreground">{fieldLabel(kind, "")}</span>}
  </span>
)

/** An email or a postal address on a desktop's card: its kind ("Work") after it, and Copy, which says "Copied" for 2 s. */
function CopyLine({ field, label, what }: { field: ContactField; label: string; what: string }) {
  const { copied, copy } = useCopy({ what, label })
  return (
    <FieldRow
      inset
      label={label}
      action={
        <>
          <span role="status" className="sr-only">
            {copied ? `Copied ${field.value}` : ""}
          </span>
          <FieldRowAction onClick={() => void copy(field.value)}>{copied ? "Copied" : "Copy"}</FieldRowAction>
        </>
      }
    >
      <CardValue kind={field.label}>{field.value}</CardValue>
    </FieldRow>
  )
}

/**
 * One person from medium width up (ADR-0126, the canvas): a column 640 wide with Edit and More in its
 * header; the photo and the name; Message, Meet, Call and Share; then one card with every way to reach
 * them and where the card is kept; the note; and what you have going with them.
 */
function PersonColumn({ c, onDeleted }: { c: ContactDetail; onDeleted: () => void }) {
  const { books, accounts, activity, copies, twins, share, actions } = usePerson(c, onDeleted)
  const jumpTo = useUi((s) => s.jumpTo)
  const openEvent = useUi((s) => s.openEventEditor)
  const email = c.emails[0]?.value
  const phone = c.phones[0]?.value
  const line = jobLine(c)
  const labels = plainLabels(c.labels)
  return (
    <>
      <ColumnHead
        at="detail"
        actions={
          <>
            {c.writable && (
              <Button variant="secondary" size="sm" onClick={actions.edit}>
                Edit
              </Button>
            )}
            <AdaptiveMenu title="More" align="end" trigger={<IconButton icon="overflow-menu--horizontal" label="More" size="icon-sm" />}>
              {c.writable && (
                <AdaptiveMenuItem icon={actions.favorite ? "star--filled" : "star"} onSelect={() => void actions.setFavorite()}>
                  {actions.favorite ? "Remove from Favorites" : "Add to Favorites"}
                </AdaptiveMenuItem>
              )}
              <AdaptiveMenuItem icon="notebook" onSelect={actions.quickNote}>
                Quick note
              </AdaptiveMenuItem>
              {c.writable && (
                <AdaptiveMenuItem icon="trash-can" variant="destructive" disabled={actions.deleting} onSelect={() => void actions.del()}>
                  Delete
                </AdaptiveMenuItem>
              )}
            </AdaptiveMenu>
          </>
        }
      />
      <article className="mx-auto flex w-full max-w-160 flex-col gap-6 px-8 pt-3 pb-8" aria-label={c.fullName} data-slot="contact-detail">
        <div className="flex items-center gap-4">
          <InitialTile size="l" initials={contactInitials(c.fullName)} src={c.photo ?? undefined} />
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="type-lead font-semibold break-words">{c.fullName}</h2>
            {line && <p className="type-ui text-text-secondary">{line}</p>}
          </div>
        </div>
        {(email || phone || share.items) && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Contact actions">
            {email && (
              <WriteControl
                c={c}
                trigger={
                  <Button>
                    <Icon name="email" /> Message
                  </Button>
                }
              />
            )}
            {email && (
              <Button variant="secondary" onClick={() => openEvent({ initial: { attendees: [{ name: c.fullName, email }] } })}>
                <Icon name="calendar" /> Meet
              </Button>
            )}
            {phone && (
              <a href={`tel:${dial(phone)}`} className={buttonVariants({ variant: "secondary" })}>
                <Icon name="phone" /> Call
              </a>
            )}
            <ShareMenu
              items={share.items}
              trigger={
                <Button variant="secondary">
                  <Icon name="share" /> Share
                </Button>
              }
            />
          </div>
        )}
        {twins && <Twins count={twins.length} />}
        <div className="flex flex-col rounded-lg rule-box [--c-field-row-label-width:calc(var(--spacing)*30)]" role="group" aria-label="Details">
          {c.emails.map((e) => (
            <CopyLine key={`e-${e.value}`} field={e} label="Email" what="email address" />
          ))}
          {c.phones.map((p) => (
            <FieldRow
              key={`p-${p.value}`}
              inset
              label="Phone"
              action={
                <FieldRowAction href={`tel:${dial(p.value)}`} aria-label={`Call ${p.value}`}>
                  Call
                </FieldRowAction>
              }
            >
              <CardValue kind={p.label}>{p.value}</CardValue>
            </FieldRow>
          ))}
          {c.addresses.map((a) => (
            <CopyLine key={`a-${a.value}`} field={a} label="Address" what="address" />
          ))}
          {c.birthday && (
            <FieldRow inset label="Birthday">
              <CardValue>{birthdayLabel(c.birthday)}</CardValue>
            </FieldRow>
          )}
          {labels.length > 0 && (
            <FieldRow inset label="Labels">
              <ul className="flex flex-wrap gap-1.5 py-2" aria-label="Labels">
                {labels.map((l) => (
                  <li key={l}>
                    <Badge>{l}</Badge>
                  </li>
                ))}
              </ul>
            </FieldRow>
          )}
          <FieldRow inset label="Saved in">
            <CardValue>{bookName(books, accounts, c.bookId)}</CardValue>
          </FieldRow>
          {copies.map((k) => (
            <FieldRow
              key={k.id}
              inset
              label="Also in"
              action={
                <FieldRowAction onClick={() => jumpTo({ kind: "contact", id: k.id })} aria-label={`Open ${k.fullName} in ${bookName(books, accounts, k.bookId)}`}>
                  Open
                </FieldRowAction>
              }
            >
              <CardValue>{`${bookName(books, accounts, k.bookId)}${k.fullName !== c.fullName ? ` · as ${k.fullName}` : ""}`}</CardValue>
            </FieldRow>
          ))}
        </div>
        {!c.writable && <ReadOnlyBook />}
        {c.note && (
          <section className="flex flex-col gap-1.5" aria-label="Note">
            <SectionHeader title="Note" level={3} />
            <p className="type-body break-words whitespace-pre-line text-text-secondary">{c.note}</p>
          </section>
        )}
        {activity && <Activity activity={activity} lines />}
        <LinkedNotes target={{ kind: "contact", id: c.id }} title={c.fullName} />
        {share.layer}
      </article>
    </>
  )
}

function ReadOnlyBook() {
  return (
    <p className="flex items-center gap-2 type-meta text-text-secondary" data-slot="read-only">
      <Icon name="locked" size="sm" /> This address book is read-only.
    </p>
  )
}

/** A phone's pushed person (ADR-0139): the photo and the name, four ways to start something, then a card for each group of facts. */
function Person({ c, back, onDeleted }: { c: ContactDetail; back: string; onDeleted: () => void }) {
  const { books, accounts, activity, copies, twins, share, actions } = usePerson(c, onDeleted)
  const jumpTo = useUi((s) => s.jumpTo)
  const openEvent = useUi((s) => s.openEventEditor)
  const latest = useRef({ actions, share })
  useEffect(() => {
    latest.current = { actions, share }
  })
  usePhoneChrome(c, back, latest)
  const line = jobLine(c)
  const labels = plainLabels(c.labels)
  const email = c.emails[0]?.value
  const phone = c.phones[0]?.value

  return (
    <article className="flex flex-col gap-6 pt-2" aria-label={c.fullName} data-slot="contact-detail">
      <div className="flex flex-col items-center gap-4 text-center">
        <span className="person-photo">
          <InitialTile size="fill" initials={contactInitials(c.fullName)} src={c.photo ?? undefined} />
        </span>
        <div className="flex max-w-full flex-col gap-1.5">
          <h2 className="type-title break-words">{c.fullName}</h2>
          {line && <p className="type-body text-text-secondary">{line}</p>}
        </div>
        {labels.length > 0 && (
          <ul className="flex flex-wrap justify-center gap-2" aria-label="Labels">
            {labels.map((l) => (
              <li key={l}>
                <Badge>{l}</Badge>
              </li>
            ))}
          </ul>
        )}
      </div>

      {(email || phone || share.items) && (
        <div className="person-acts" role="group" aria-label="Contact actions">
          {email && (
            <WriteControl
              c={c}
              trigger={
                <Button>
                  <Icon name="email" /> Message
                </Button>
              }
            />
          )}
          {email && (
            <Button variant="secondary" onClick={() => openEvent({ initial: { attendees: [{ name: c.fullName, email }] } })}>
              <Icon name="calendar" /> Meet
            </Button>
          )}
          {phone && (
            <a href={`tel:${dial(phone)}`} className={buttonVariants({ variant: "secondary" })}>
              <Icon name="phone" /> Call
            </a>
          )}
          <ShareMenu
            items={share.items}
            trigger={
              <Button variant="secondary">
                <Icon name="share" /> Share
              </Button>
            }
          />
        </div>
      )}
      {twins && <Twins count={twins.length} />}

      <ul className="contact-card" aria-label="Details">
        {c.emails.map((e) => (
          <CopyWay key={`e-${e.value}`} field={e} what="email address" fallback="Email" />
        ))}
        {c.phones.map((p) => (
          <Way
            key={`p-${p.value}`}
            value={p.value}
            kind={fieldLabel(p.label, "Phone")}
            action={
              <span className="flex">
                <IconButton icon="chat" label={`Text ${p.value}`} onClick={() => window.open(`sms:${dial(p.value)}`, "_self")} />
                <IconButton icon="phone" label={`Call ${p.value}`} onClick={() => window.open(`tel:${dial(p.value)}`, "_self")} />
              </span>
            }
          />
        ))}
        {c.addresses.map((a) => (
          <CopyWay key={`a-${a.value}`} field={a} what="address" fallback="Address" />
        ))}
        {c.birthday && <Way value={birthdayLabel(c.birthday)} kind="Birthday" />}
        <Way value={bookName(books, accounts, c.bookId)} kind="Saved in" />
        {copies.map((k) => (
          <Way
            key={k.id}
            value={`${bookName(books, accounts, k.bookId)}${k.fullName !== c.fullName ? ` · as ${k.fullName}` : ""}`}
            kind="Also in"
            action={
              <Button variant="ghost" onClick={() => jumpTo({ kind: "contact", id: k.id })} aria-label={`Open ${k.fullName} in ${bookName(books, accounts, k.bookId)}`}>
                Open
              </Button>
            }
          />
        ))}
      </ul>

      {!c.writable && <ReadOnlyBook />}

      {c.note && (
        <section className="flex flex-col gap-2" aria-label="Note">
          <h3 className="px-1 type-overline text-text-secondary">Note</h3>
          <div className="contact-card">
            <p className="p-4 type-body break-words whitespace-pre-line text-text-secondary">{c.note}</p>
          </div>
        </section>
      )}
      {activity && <Activity activity={activity} lines />}
      <LinkedNotes target={{ kind: "contact", id: c.id }} title={c.fullName} />
      {share.layer}
    </article>
  )
}

/** A phone's top bar over a person: where Back goes, Edit, and More (Favorites, Quick note, Delete). A read-only card has only Quick note. */
function usePhoneChrome(c: ContactDetail, back: string, latest: RefObject<{ actions: ReturnType<typeof usePersonActions>; share: ReturnType<typeof useShareContact> }>) {
  const chrome = useMemo(
    () => ({
      back,
      actions: (
        <>
          {c.writable && <FloatButton label="Edit" icon="edit" size="l" onClick={() => latest.current.actions.edit()} />}
          <AdaptiveMenu title={c.fullName} align="end" trigger={<FloatButton label="More" icon="overflow-menu--horizontal" size="l" />}>
            <MoreItems writable={c.writable} latest={latest} />
          </AdaptiveMenu>
        </>
      ),
    }),
    [c, back, latest],
  )
  usePushedChrome(chrome)
}

/** The phone's More menu, read from the latest actions when it opens. */
function MoreItems({ writable, latest }: { writable: boolean; latest: RefObject<{ actions: ReturnType<typeof usePersonActions>; share: ReturnType<typeof useShareContact> }> }) {
  const { actions } = latest.current
  return (
    <>
      {writable && (
        <AdaptiveMenuItem icon={actions.favorite ? "star--filled" : "star"} onSelect={() => void actions.setFavorite()}>
          {actions.favorite ? "Remove from Favorites" : "Add to Favorites"}
        </AdaptiveMenuItem>
      )}
      <AdaptiveMenuItem icon="notebook" onSelect={actions.quickNote}>
        Quick note
      </AdaptiveMenuItem>
      {writable && (
        <AdaptiveMenuItem icon="trash-can" variant="destructive" onSelect={() => void actions.del()}>
          Delete
        </AdaptiveMenuItem>
      )}
    </>
  )
}

/**
 * What you have going with someone (brief P2), each section only with rows:
 * UPCOMING and MET RECENTLY as event cards, RECENT MAIL as message rows. Each
 * opens where it lives. The sender panel beside a message shows it too. `lines`
 * draws the mail as one line each, the subject and when (the person's own page, ADR-0126); on a phone they are a card.
 */
export function Activity({ activity: { threads, upcoming, past }, onThread, lines = false }: { activity: ContactActivity; onThread?: (row: MessageSummary) => void; lines?: boolean }) {
  const jumpTo = useUi((s) => s.jumpTo)
  const now = new Date(useNowSecs(60_000) * 1000)
  const { data: calendars = [] } = useCollections("calendar")
  const swatches = useMemo(() => calendarSwatches(calendars), [calendars])
  const phone = useAppFrame().phone
  if (!threads.length && !upcoming.length && !past.length) return null
  const meetings = (title: string, list: Occurrence[]) =>
    list.length > 0 && (
      <section className="flex flex-col gap-2" aria-label={title}>
        <SectionHeader title={title} count={list.length} level={3} />
        <ul className="flex flex-col gap-2">
          {list.map((o) => (
            <li key={`${o.eventId}-${o.start}`}>
              <OccurrenceCard occurrence={o} date swatch={eventSwatch(swatches.get(o.calendarId))} onOpen={() => jumpTo({ kind: "event", id: o.eventId, start: o.start })} />
            </li>
          ))}
        </ul>
      </section>
    )
  // Its own column, read from the start: the sender panel around it centres its text.
  return (
    <div className="flex w-full flex-col gap-8 text-left">
      {meetings("Upcoming", upcoming)}
      {threads.length > 0 && (
        <section className="flex flex-col gap-2" aria-label="Recent mail">
          <SectionHeader title="Recent mail" count={threads.length} level={3} />
          <ul className={lines && phone ? "contact-card" : "flex flex-col"}>
            {threads.map((t) => (
              <li key={t.threadId} className={lines && !phone ? "rule-b" : undefined}>
                {lines && phone ? (
                  <Button variant="ghost" onClick={() => jumpTo({ kind: "thread", id: t.threadId, row: t })}>
                    <span className="min-w-0 flex-1 fade-truncate text-left type-body text-foreground">{t.subject || "(no subject)"}</span>
                    <span className="shrink-0 type-caption text-muted-foreground">{rowTime(t.date, now)}</span>
                  </Button>
                ) : lines ? (
                  <Button variant="ghost" className="h-10 w-full justify-start gap-3 px-0" onClick={() => jumpTo({ kind: "thread", id: t.threadId, row: t })}>
                    <span className="min-w-0 flex-1 fade-truncate text-left type-ui text-foreground">{t.subject || "(no subject)"}</span>
                    <span className="shrink-0 type-meta text-muted-foreground">{rowTime(t.date, now)}</span>
                  </Button>
                ) : (
                  <MessageRow message={t} onOpen={() => (onThread ? onThread(t) : jumpTo({ kind: "thread", id: t.threadId, row: t }))} />
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {meetings("Met recently", past)}
    </div>
  )
}

/** SHARE on the person: the three ways, as a menu under the button. */
function ShareMenu({ items, trigger }: { items: ReturnType<typeof useShareContact>["items"]; trigger: ReactElement<Record<string, unknown>> }) {
  return (
    <AdaptiveMenu title="Share" trigger={trigger} align="start">
      {items}
    </AdaptiveMenu>
  )
}
