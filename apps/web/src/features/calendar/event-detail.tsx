import { cloneElement, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactElement, type ReactNode, type RefObject } from "react"

import { useQueryClient } from "@tanstack/react-query"

import { ColumnHead } from "@/components/column-head"
import { usePushedChrome } from "@/app/screen"
import { useUi } from "@/app/ui-store"
import {
  AdaptiveMenu,
  AdaptiveMenuItem,
  AppFrameInset,
  AppFramePageHead,
  AppFrameSidePanel,
  Badge,
  Button,
  EmptyState,
  FieldRow,
  FieldRowAction,
  FieldRowValue,
  FloatButton,
  Icon,
  IconButton,
  InitialTile,
  ListRow,
  RadioGroup,
  RadioRow,
  SectionHeader,
  Skeleton,
  toast,
  useAppFrame,
  type IconName,
} from "@unicron/ui"
import { getCoreClient } from "@/core/client"
import { useAccounts, useEvent, usePimAction } from "@/core/queries"
import type { Collection, EditScope, EventDetail as Detail, InviteResponse, Repeat } from "@/core/types"
import { useConfirm } from "@/lib/confirm"
import { mapLink } from "@/lib/maps"
import { calendarSwatches, swatchSquare } from "@/lib/swatches"
import { timeRange } from "@/lib/when"

import { displayName, initials } from "../mail/format"
import { LinkedNotes } from "../notes/linked-notes"
import { useQuickContext } from "../notes/use-quick-context"
import { addDays, clock, dayLabel, fmt, folio, fromSecs, hoursOf, sameDay } from "./dates"
import { MeetingPanel } from "./meeting-panel"
import { placeLabel, useJoin } from "./meeting"
import { inputFromDetail } from "./quick-add"
import { reminderLabel, travelLabel } from "./reminders"
import { deviceZone, zoneAbbr, zoneCity } from "./zones"

const REPEAT_TEXT: Record<Repeat, string | null> = {
  none: null,
  daily: "Every day",
  weekly: "Every week",
  monthly: "Every month",
  yearly: "Every year",
  custom: "Repeats (custom rule)",
}

/** A guest's answer, as the row's mono status says it (brief C2). */
const ANSWER: Record<string, string> = { accepted: "Going", declined: "Not going", tentative: "Maybe", "needs-action": "No reply" }

/** Only web links become links; anything else in URL stays text. */
const safeUrl = (u: string | null) => (u && /^https?:\/\//i.test(u) ? u : null)

/** A map search for the place, in the browser (brief C2, MAP). OpenStreetMap: no account, no tracking, any device. */
// MAP: the maps app on Apple devices, OpenStreetMap elsewhere (Vale 48).
const mapSearch = (place: string) => mapLink(place)

/** A place a map can find: not a call's link or its name ("Microsoft Teams Meeting"). */
function mappable(e: Pick<Detail, "location" | "meetingUrl">) {
  const place = e.location?.trim()
  if (!place || /:\/\//.test(place)) return null
  if (e.meetingUrl && /\b(meeting|call|zoom|teams|meet|webex|jitsi|whereby|facetime)\b/i.test(place)) return null
  return place
}

/** WHEN, as the frames write it: `4:30 – 5:15 PM`, `All day`, or the days a span covers. */
function whenText(e: Pick<Detail, "start" | "end" | "allDay">) {
  const a = fromSecs(e.start)
  const b = fromSecs(e.end)
  if (e.allDay) {
    const last = addDays(b, -1)
    return sameDay(a, last) || last < a ? "All day" : `${folio(a)} – ${folio(last)}`
  }
  if (e.end === e.start) return clock(e.start)
  return sameDay(a, b) ? hoursOf(e.start, e.end) : `${folio(a)} ${clock(e.start)} – ${folio(b)} ${clock(e.end)}`
}

/** What the event's own rows need around it: its calendar, that calendar's account and swatch, and the people. */
function useEventFacts(e: Detail | undefined, calendars: Map<string, Collection>) {
  const { data: accounts = [] } = useAccounts()
  const swatches = useMemo(() => calendarSwatches(calendars.values()), [calendars])
  if (!e) return null
  const cal = calendars.get(e.calendarId)
  const account = accounts.find((a) => a.id === cal?.accountId)
  // Invited: the organizer owns the guest list (and the real copy of the event).
  const organizerIsMe = !e.organizer || accounts.some((a) => a.address.toLowerCase() === e.organizer!.email.toLowerCase())
  return { cal, account, swatch: cal ? (swatches.get(cal.id) ?? null) : null, organizerIsMe }
}

/**
 * EDIT and DELETE (brief C2): EDIT opens the form, after a menu of scopes for
 * a repeating event; DELETE asks first (decisions §10, DC10), with the three
 * scopes as RadioRows for a series. Deleting closes what showed it, with the
 * toast "Deleted {title}".
 */
function useEventActions(e: Detail | undefined, organizerIsMe: boolean, eventId: string, onDeleted: () => void) {
  const openEditor = useUi((s) => s.openEventEditor)
  const remove = usePimAction((c, { occurrence, scope }: { occurrence: number | null; scope: EditScope }) => c.deleteEvent(eventId, occurrence, scope))
  const confirm = useConfirm()
  const [scope, setScope] = useState<EditScope>("this")
  const picked = useRef<EditScope>("this")

  const edit = async (to: EditScope) => {
    if (!e) return
    const guests = e.attendees.filter((a) => !e.organizer || a.email.toLowerCase() !== e.organizer.email.toLowerCase()).map(({ name, email }) => ({ name, email }))
    // The whole series is edited from its first occurrence, so the dates apply
    // to all; one occurrence (or the rest of the series) from the one picked.
    const base: Detail = e.recurring && to === "all" ? await (await getCoreClient()).getEvent(e.eventId) : e
    openEditor({
      eventId: e.eventId,
      initial: { ...inputFromDetail(base), reminders: base.reminders, attendees: organizerIsMe ? guests : undefined },
      scope: e.recurring ? to : "all",
      occurrence: e.originalStart,
      guestOf: organizerIsMe ? undefined : displayName(e.organizer!),
    })
  }

  const askDelete = async () => {
    if (!e) return
    const title = e.title || "(no title)"
    setScope("this")
    picked.current = "this"
    const done = await confirm.ask({
      title: `Delete ${title}?`,
      confirmLabel: "Delete",
      run: () => remove.mutateAsync({ occurrence: e.recurring ? e.originalStart : null, scope: e.recurring ? picked.current : "all" }),
    })
    if (!done) return
    toast(`Deleted ${title}`)
    onDeleted()
  }

  const day = e ? folio(fromSecs(e.start)) : ""
  const question = confirm.question(
    e?.recurring ? (
      <RadioGroup
        aria-label="Which events"
        value={scope}
        onValueChange={(v) => {
          setScope(v as EditScope)
          picked.current = v as EditScope
        }}
      >
        <RadioRow value="this" label="This event" description={`Only ${day}.`} />
        <RadioRow value="following" label="This and following" description={`${day} and every one after it.`} />
        <RadioRow value="all" label="All events" description="The whole series." />
      </RadioGroup>
    ) : undefined,
  )
  return { edit, askDelete, question }
}

/** EDIT: a button, or for a series a menu of the three scopes. `trigger` draws it (a phone's float button). */
function EditControl({ recurring, onEdit, trigger }: { recurring: boolean; onEdit: (scope: EditScope) => void; trigger: ReactElement<Record<string, unknown>> }) {
  if (!recurring) return cloneElement(trigger, { onClick: () => onEdit("all") })
  return (
    <AdaptiveMenu title="Edit" trigger={trigger} align="start">
      <AdaptiveMenuItem onSelect={() => onEdit("this")}>This event</AdaptiveMenuItem>
      <AdaptiveMenuItem onSelect={() => onEdit("following")}>This and following</AdaptiveMenuItem>
      <AdaptiveMenuItem onSelect={() => onEdit("all")}>All events</AdaptiveMenuItem>
    </AdaptiveMenu>
  )
}

/** The secondary pair, as Desktop / 07 draws it. */
function EditDelete({ e, onEdit, onDelete }: { e: Detail; onEdit: (scope: EditScope) => void; onDelete: () => void }) {
  return (
    <>
      <EditControl
        recurring={e.recurring}
        onEdit={onEdit}
        trigger={
          <Button variant="secondary">
            <Icon name="edit" /> Edit
          </Button>
        }
      />
      <Button variant="secondary" onClick={onDelete}>
        <Icon name="trash-can" /> Delete
      </Button>
    </>
  )
}

/** A read-only calendar's one line, in place of EDIT and DELETE (brief C2). */
function ReadOnly({ cal }: { cal: Collection | undefined }) {
  return (
    <p className="flex items-center gap-2 type-caption text-text-secondary" data-slot="read-only">
      <Icon name="locked" size="sm" /> {`${cal?.name ?? "This calendar"} is read-only.`}
    </p>
  )
}

/**
 * Everything about one event, in the order of brief C2: the call, the Field
 * Rows that have a value, the guests, the notes, and the notes linked to it.
 * A pushed screen on a phone, and the detail column beside Tasks.
 */
function EventBody({ e, facts, join }: { e: Detail; facts: NonNullable<ReturnType<typeof useEventFacts>>; join: boolean }) {
  const frame = useAppFrame()
  const size = frame.phone ? "stacked" : "default"
  const { cal, account, swatch } = facts
  const repeat = REPEAT_TEXT[e.repeat]
  const place = placeLabel(e)
  const map = mappable(e)
  const zone = e.timeZone && !e.allDay && e.timeZone !== deviceZone() ? e.timeZone : null
  const link = safeUrl(e.url)
  const square = swatchSquare(swatch)
  return (
    <div className="flex flex-col gap-8">
      {(e.meeting || e.manage?.length || e.meetingUrl) && (
        <div className="flex flex-col">
          {e.meeting || e.manage?.length ? <MeetingPanel meeting={e.meeting} manage={e.manage} join={join} /> : join && e.meetingUrl ? <BareJoin url={e.meetingUrl} appUrl={e.meetingAppUrl} /> : null}
        </div>
      )}
      <div className="flex flex-col" role="group" aria-label="Details">
        <FieldRow size={size} label="When">
          {whenText(e)}
        </FieldRow>
        {repeat && (
          <FieldRow size={size} label="Repeats">
            {repeat}
          </FieldRow>
        )}
        {place && (
          <FieldRow
            size={size}
            label="Where"
            action={
              map ? (
                <FieldRowAction href={mapSearch(map)} target="_blank" rel="noreferrer noopener" aria-label={`Map of ${map}`}>
                  Map
                </FieldRowAction>
              ) : undefined
            }
          >
            {place}
          </FieldRow>
        )}
        {e.travel && !e.allDay ? (
          <FieldRow size={size} label="Travel">
            {`${travelLabel(e.travel)} · leave by ${clock(e.start - e.travel * 60)}`}
          </FieldRow>
        ) : null}
        {zone && (
          <FieldRow size={size} label="Time zone">
            {`${zoneCity(zone)} time: ${timeRange(fromSecs(e.start), fromSecs(e.end), zone)} ${zoneAbbr(zone, fromSecs(e.start))}`}
          </FieldRow>
        )}
        {e.reminders.length > 0 && (
          <FieldRow size={size} label="Alert">
            {e.reminders.map((m) => reminderLabel(m, e.allDay)).join(", ")}
          </FieldRow>
        )}
        <FieldRow size={size} label="Calendar">
          <FieldRowValue truncate="end">
            {square && <span className={square} aria-hidden data-slot="swatch" />}
            {square && " "}
            {cal?.name ?? "Calendar"}
            {cal?.accountId && account && account.displayName !== cal.name && <span className="text-text-label">{` · ${account.displayName}`}</span>}
            {cal && !cal.accountId && <span className="text-text-label">{" · not synced"}</span>}
          </FieldRowValue>
        </FieldRow>
        {link && (
          <FieldRow
            size={size}
            label="Link"
            action={
              <FieldRowAction href={link} target="_blank" rel="noreferrer noopener">
                Open
              </FieldRowAction>
            }
          >
            <FieldRowValue truncate="middle">{link}</FieldRowValue>
          </FieldRow>
        )}
      </div>

      <Guests e={e} />
      <EventNotes e={e} />
    </div>
  )
}

/** The organizer, then everyone asked, each with their answer. `narrow` is the event panel's: the answer under the name, flush with the panel's other parts. */
function Guests({ e, narrow = false }: { e: Detail; narrow?: boolean }) {
  // The organizer first, then the guests; the organizer is in the list once.
  const people = [...(e.organizer && !e.attendees.some((a) => a.email.toLowerCase() === e.organizer!.email.toLowerCase()) ? [{ ...e.organizer, status: null as string | null }] : []), ...e.attendees]
  const isOrganizer = (email: string) => !!e.organizer && e.organizer.email.toLowerCase() === email.toLowerCase()
  if (people.length === 0) return null
  const answer = (p: (typeof people)[number]) => (p.status ? (ANSWER[p.status] ?? undefined) : undefined)
  return (
    <section className="flex flex-col gap-2" aria-label="Guests">
      <SectionHeader title="Guests" count={people.length} level={3} />
      <ul className={narrow ? "flex flex-col gap-2" : "flex flex-col"}>
        {people.map((p) =>
          narrow ? (
            <li key={p.email} className="flex items-center gap-2.5">
              <InitialTile size="s" initials={initials(p)} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="fade-truncate type-ui text-foreground">{displayName(p)}</span>
                {isOrganizer(p.email) && <span className="type-meta text-muted-foreground">Organizer</span>}
              </span>
              {answer(p) && <span className="shrink-0 type-meta text-muted-foreground">{answer(p)}</span>}
            </li>
          ) : (
            <ListRow
              key={p.email}
              render={<li />}
              size="compact"
              leading={<InitialTile size="s" initials={initials(p)} />}
              title={displayName(p)}
              badge={isOrganizer(p.email) ? <Badge>Organizer</Badge> : undefined}
              status={answer(p)}
            />
          ),
        )}
      </ul>
    </section>
  )
}

/** The event's own notes, then Vale's notes linked to it. */
function EventNotes({ e }: { e: Detail }) {
  return (
    <>
      {e.notes && (
        <section className="flex flex-col gap-1" aria-labelledby={`notes-${e.eventId}`}>
          <h3 id={`notes-${e.eventId}`} className="type-overline text-text-label">
            Notes
          </h3>
          <p className="type-body break-words whitespace-pre-line">{e.notes}</p>
        </section>
      )}

      {!e.eventId.startsWith("special:") && (
        <LinkedNotes target={{ kind: "event", id: e.eventId }} title={`${e.title} · ${fromSecs(e.start).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`} />
      )}
    </>
  )
}

/** A call the invitation says nothing more about than its link: JOIN alone. */
function BareJoin({ url, appUrl }: { url: string; appUrl: string | null | undefined }) {
  return <MeetingPanel meeting={{ service: "", url, appUrl: appUrl ?? null, meetingId: null, passcode: null, dialIn: [] }} join />
}

/** Loading (brief 4.0): a title bar and three lines. */
function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy data-slot="event-loading">
      <div className="grid h-12 w-2/3">
        <Skeleton />
      </div>
      {[0, 1, 2].map((i) => (
        <div key={i} className="grid h-5">
          <Skeleton />
        </div>
      ))}
    </div>
  )
}

/**
 * One event (ADR-0099; brief C2, Desktop / 07, Mobile / 09) in the detail
 * column beside Upcoming and the Day, or pushed over the calendar on a phone
 * and at medium width. On a phone the top bar holds Edit and Delete, and the
 * bottom row the place button and, when there is a call, Join call.
 */
export function EventDetailPane({ eventId, start, calendars, onDeleted }: { eventId: string; start: number; calendars: Map<string, Collection>; onDeleted: () => void }) {
  const frame = useAppFrame()
  const { data: e, error, isPending } = useEvent(eventId, start)
  // Quick Note links to the event that's open (ADR-0037); holidays aren't linkable.
  useQuickContext(e && !eventId.startsWith("special:") ? { kind: "event", id: eventId, label: e.title } : null)
  const facts = useEventFacts(e, calendars)
  const actions = useEventActions(e, facts?.organizerIsMe ?? true, eventId, onDeleted)
  const latest = useRef(actions)
  useEffect(() => {
    latest.current = actions
  })
  usePhoneChrome(frame.phone ? e : undefined, latest)

  let content: ReactNode
  if (isPending) content = <DetailSkeleton />
  else if (error || !e || !facts)
    content = <EmptyState size="sm" overline="Calendar" title="That event is gone." body={error instanceof Error ? error.message : undefined} />
  else
    content = (
      <article className="flex flex-col gap-8" aria-label={e.title || "(no title)"} data-slot="event-detail">
        <EventBody e={e} facts={facts} join={!frame.phone} />
        {e.writable ? (
          !frame.phone && (
            <div className="flex flex-wrap gap-4" role="group" aria-label="Event actions">
              <EditDelete e={e} onEdit={(s) => void actions.edit(s)} onDelete={() => void actions.askDelete()} />
            </div>
          )
        ) : (
          <ReadOnly cal={facts.cal} />
        )}
      </article>
    )

  return (
    <AppFrameInset>
      {e && !isPending && <AppFramePageHead overline={`Event · ${folio(fromSecs(e.start))}`} title={e.title || "(no title)"} size={frame.phone ? "sm" : "md"} />}
      {content}
      {actions.question}
    </AppFrameInset>
  )
}

/**
 * A phone's pushed event (Mobile / 09): Edit and Delete in the top bar; the
 * bottom row's start is the place button (a map search), its end the one
 * primary, Join call, when there is a call.
 */
function usePhoneChrome(e: Detail | undefined, latest: RefObject<ReturnType<typeof useEventActions>>) {
  const place = e ? mappable(e) : null
  const call = e?.meeting?.url ?? e?.meetingUrl ?? null
  const appUrl = e?.meeting?.appUrl ?? e?.meetingAppUrl ?? null
  const join = useJoin(call ?? "", appUrl)
  const joining = useRef(join)
  useEffect(() => {
    joining.current = join
  })
  const chrome = useMemo(
    () =>
      e
        ? {
            actions: e.writable ? (
              <>
                <EditControl recurring={e.recurring} onEdit={(s) => void latest.current.edit(s)} trigger={<FloatButton label="Edit" icon="edit" size="l" />} />
                <FloatButton label="Delete" icon="trash-can" size="l" onClick={() => void latest.current.askDelete()} />
              </>
            ) : undefined,
            start: place ? <FloatButton label={`Map of ${place}`} icon="location" size="l" onClick={() => window.open(mapSearch(place), "_blank", "noopener,noreferrer")} /> : undefined,
            end: call ? <FloatButton label="Join call" icon="video" kind="primary" size="l" onClick={() => joining.current.open()} /> : undefined,
          }
        : null,
    [e, place, call, latest],
  )
  usePushedChrome(chrome)
}

/** A fact about the event: a mark, what it is, and a quieter line under it. */
function Fact({ icon, name, children, sub, action }: { icon: IconName; name: string; children: ReactNode; sub?: ReactNode; action?: ReactNode }) {
  return (
    <li className="flex items-start gap-3 py-2" aria-label={name} data-slot="event-fact">
      <span className="flex pt-0.5 text-muted-foreground">
        <Icon name={icon} size="sm" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col break-words">
        <span className="type-ui text-foreground">{children}</span>
        {sub && <span className="type-caption text-muted-foreground">{sub}</span>}
      </span>
      {action}
    </li>
  )
}

const GOING: { value: InviteResponse; label: string }[] = [
  { value: "accepted", label: "Going" },
  { value: "tentative", label: "Maybe" },
  { value: "declined", label: "No" },
]

/** Your answer to an invitation, and the mail it came in. Only where that mail is on this device: the answer goes back through it. */
function YourAnswer({ invite }: { invite: NonNullable<Detail["invite"]> }) {
  const qc = useQueryClient()
  const respond = usePimAction((c, answer: InviteResponse) => c.respondToInvite(invite.messageId, answer))
  const answer = (to: InviteResponse) =>
    respond.mutate(to, {
      onSuccess: () => void qc.invalidateQueries({ queryKey: ["thread"] }),
      onError: (e) => toast.error(e instanceof Error ? e.message : String(e)),
    })
  // Mail opens a conversation by its row, which may not be in the lane that shows.
  const openMail = async () => {
    try {
      const row = (await (await getCoreClient()).getThread(invite.threadId)).find((m) => m.id === invite.messageId)
      if (!row) throw new Error("That email isn't on this device anymore.")
      useUi.getState().jumpTo({ kind: "thread", id: row.threadId, row })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    }
  }
  return (
    <section className="flex flex-col items-start gap-2" aria-label="Going?">
      <SectionHeader title="Going?" level={3} />
      <div className="grid w-full grid-cols-3 gap-1.5" role="group" aria-label="Your answer">
        {GOING.map((g) => {
          const on = invite.myStatus === g.value
          return (
            <Button key={g.value} variant={on ? "quiet" : "secondary"} aria-pressed={on} disabled={respond.isPending} onClick={() => !on && answer(g.value)}>
              {g.label}
            </Button>
          )
        })}
      </div>
      <Button variant="link" size="inline" onClick={() => void openMail()}>
        <Icon name="email" size="sm" /> Open the invitation email
      </Button>
    </section>
  )
}

/** "Sightglass Coffee, 270 7th St, San Francisco": the name, then the address under it. */
function splitPlace(place: string) {
  const comma = place.indexOf(",")
  return comma > 0 ? [place.slice(0, comma), place.slice(comma + 1).trim()] : [place, undefined]
}

function PanelBody({ e, facts }: { e: Detail; facts: NonNullable<ReturnType<typeof useEventFacts>> }) {
  const start = fromSecs(e.start)
  const oneDay = sameDay(start, e.allDay ? addDays(fromSecs(e.end), -1) : fromSecs(e.end)) || e.end === e.start
  const near = oneDay ? { Today: "today", Tomorrow: "tomorrow", Yesterday: "yesterday" }[dayLabel(start)] : undefined
  const zone = e.timeZone && !e.allDay && e.timeZone !== deviceZone() ? e.timeZone : null
  const place = placeLabel(e)
  const [where, address] = place ? splitPlace(place) : []
  const map = mappable(e)
  const link = safeUrl(e.url)
  const repeat = REPEAT_TEXT[e.repeat]
  return (
    <>
      {e.meeting || e.manage?.length ? <MeetingPanel meeting={e.meeting} manage={e.manage} join narrow /> : e.meetingUrl ? <BareJoin url={e.meetingUrl} appUrl={e.meetingAppUrl} /> : null}
      <ul className="flex flex-col rule-t rule-b py-1" aria-label="Details">
        <Fact icon="time" name="When" sub={[oneDay ? whenText(e) : null, near].filter(Boolean).join(" · ") || undefined}>
          {oneDay ? fmt.dayLong(start) : whenText(e)}
        </Fact>
        {zone && (
          <Fact icon="earth" name="Time zone" sub={`${zoneCity(zone)} time`}>
            {`${timeRange(fromSecs(e.start), fromSecs(e.end), zone)} ${zoneAbbr(zone, fromSecs(e.start))}`}
          </Fact>
        )}
        {repeat && (
          <Fact icon="renew" name="Repeats">
            {repeat}
          </Fact>
        )}
        {where && (
          <Fact
            icon="location"
            name="Where"
            sub={[address, e.travel && !e.allDay ? `${travelLabel(e.travel)} away · leave by ${clock(e.start - e.travel * 60)}` : null].filter(Boolean).join(" · ") || undefined}
            action={
              map ? (
                <FieldRowAction href={mapSearch(map)} target="_blank" rel="noreferrer noopener" aria-label={`Map of ${map}`}>
                  Map
                </FieldRowAction>
              ) : undefined
            }
          >
            {where}
          </Fact>
        )}
        {!where && e.travel && !e.allDay ? (
          <Fact icon="location" name="Travel" sub={`Leave by ${clock(e.start - e.travel * 60)}`}>
            {`${travelLabel(e.travel)} away`}
          </Fact>
        ) : null}
        {e.reminders.length > 0 && (
          <Fact icon="notification" name="Alert">
            {e.reminders.map((m) => reminderLabel(m, e.allDay)).join(", ")}
          </Fact>
        )}
        {link && (
          <Fact
            icon="link"
            name="Link"
            action={
              <FieldRowAction href={link} target="_blank" rel="noreferrer noopener">
                Open
              </FieldRowAction>
            }
          >
            <FieldRowValue truncate="middle">{link}</FieldRowValue>
          </Fact>
        )}
      </ul>
      <Guests e={e} narrow />
      {e.invite && <YourAnswer invite={e.invite} />}
      <EventNotes e={e} />
      {!e.writable && <ReadOnly cal={facts.cal} />}
    </>
  )
}

/**
 * The open event beside the calendar (ADR-0125, the canvas): a 320 px column with its calendar, Edit,
 * Delete and Close in its own header, and a sheet where the calendar has no room beside it. It replaces
 * the review dialog and the detail column: every range opens an event the same way.
 *
 * It stays mounted with nothing open: the frame's panel opens as a sheet only when it was closed there first.
 */
export function EventPanel({ selected, calendars, open, onOpenChange, onDeleted }: { selected: { eventId: string; start: number } | null; calendars: Map<string, Collection>; open: boolean; onOpenChange: (open: boolean) => void; onDeleted: () => void }) {
  const [title, setTitle] = useState("Event")
  return (
    <AppFrameSidePanel open={open && !!selected} onOpenChange={onOpenChange} minContent="detail" title={title}>
      {selected && <OpenEvent key={`${selected.eventId}:${selected.start}`} eventId={selected.eventId} start={selected.start} calendars={calendars} onTitle={setTitle} onClose={() => onOpenChange(false)} onDeleted={onDeleted} />}
    </AppFrameSidePanel>
  )
}

function OpenEvent({ eventId, start, calendars, onTitle, onClose, onDeleted }: { eventId: string; start: number; calendars: Map<string, Collection>; onTitle: (title: string) => void; onClose: () => void; onDeleted: () => void }) {
  const { data: e, error, isPending } = useEvent(eventId, start)
  useQuickContext(e && !eventId.startsWith("special:") ? { kind: "event", id: eventId, label: e.title } : null)
  const facts = useEventFacts(e, calendars)
  const actions = useEventActions(e, facts?.organizerIsMe ?? true, eventId, onDeleted)
  const square = swatchSquare(facts?.swatch ?? null)
  const title = e ? e.title || "(no title)" : isPending ? "Event" : "That event is gone."
  // The panel's name, and a sheet's title.
  useLayoutEffect(() => onTitle(title), [onTitle, title])
  return (
    <>
      <ColumnHead
        at="side"
        lead={square && <span className={square} aria-hidden data-slot="swatch" />}
        sub={facts?.cal?.name}
        actions={
          <>
            {e?.writable && (
              <>
                <EditControl recurring={e.recurring} onEdit={(s) => void actions.edit(s)} trigger={<IconButton label="Edit" icon="edit" size="icon-sm" />} />
                <IconButton label="Delete" icon="trash-can" size="icon-sm" onClick={() => void actions.askDelete()} />
              </>
            )}
            <IconButton label="Close panel" icon="close" shortcut="⌘." size="icon-sm" onClick={onClose} />
          </>
        }
      />
      <article data-slot="event-panel-body" className="flex flex-col gap-4" aria-label={title}>
        {isPending ? (
          <DetailSkeleton />
        ) : error || !e || !facts ? (
          <EmptyState size="sm" title="That event is gone." body={error instanceof Error ? error.message : undefined} />
        ) : (
          <>
            {/* A sheet has the title, and its close, in a header of its own. */}
            <h2 className="type-title break-words text-foreground in-[[role=dialog]]:hidden">{title}</h2>
            <PanelBody e={e} facts={facts} />
            {e.writable && (
              <div className="hidden flex-wrap gap-2 in-[[role=dialog]]:flex" role="group" aria-label="Event actions">
                <EditDelete e={e} onEdit={(s) => void actions.edit(s)} onDelete={() => void actions.askDelete()} />
              </div>
            )}
          </>
        )}
      </article>
      {actions.question}
    </>
  )
}
