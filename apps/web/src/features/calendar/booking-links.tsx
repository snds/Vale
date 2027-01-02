import { useEffect, useMemo, useRef, useState } from "react"

import { DemoBar } from "@/app/demo-bar"
import { usePushedChrome, useRefresh, useScreen, useScreenPlace } from "@/app/screen"
import { SectionNotice } from "@/app/section-notice"
import type { SectionSwitch } from "@/app/places"
import { ColumnHead } from "@/components/column-head"
import { FormLayer, FormLayerForm } from "@/components/editor-frame"
import {
  AdaptiveDialog,
  AdaptiveMenu,
  AdaptiveMenuItem,
  AppFrameColumn,
  AppFrameInset,
  Banner,
  Button,
  EmptyState,
  FilterChip,
  FilterChipGroup,
  FloatButton,
  Icon,
  IconButton,
  Skeleton,
  TextField,
  toast,
  useAppFrame,
} from "@unicron/ui"
import { isDesktopApp } from "@/core/client"
import { useBookingLinks, useCollections, useCore, usePimAction } from "@/core/queries"
import type { BookingLink, BookingLinkInput, Collection } from "@/core/types"
import { useConfirm } from "@/lib/confirm"
import { useCopy } from "@/lib/copy"
import { useLeaveGuard } from "@/lib/leave-guard"
import { useFieldCheck } from "@/lib/field-check"
import { calendarSwatches, swatchSquare } from "@/lib/swatches"
import { hourLabel, spelledLength, timeRange } from "@/lib/when"

import { BookingPage } from "../booking/page"
import { SettingCard, SettingCards, SettingOneOf, SettingPad, SettingRow, SettingSwitch, SettingValue } from "../settings/setting-card"
import { closeBooking, editBookingLink, newBookingLink, openBookingLink, previewBookingLink, useBooking, useOpenLink } from "./booking-store"

const message = (e: unknown) => (e instanceof Error ? e.message : String(e))
const two = (n: number) => String(n).padStart(2, "0")
/** Minutes after midnight as a time field holds them: `09:00`. */
const hhmm = (m: number) => `${two(Math.floor(m / 60))}:${two(m % 60)}`
const minutesOf = (v: string) => {
  const [h, m] = v.split(":").map(Number)
  return (h ?? 0) * 60 + (m ?? 0)
}
/** The page's address. On a server it is the server's own; elsewhere the page opens only in Preview. */
const urlOf = (l: BookingLink) => `${location.origin}/book/${l.token}`
/** The same on a chip: "30 min", "1 hour". */
const chip = (m: number) => (m < 60 ? `${m} min` : spelledLength(m))
/** The hours a link offers, `9:00 AM – 5:00 PM`. */
const hours = (l: BookingLinkInput) => timeRange(new Date(2026, 0, 1, 0, l.dayStart), new Date(2026, 0, 1, 0, l.dayEnd))
/** The same where there is little room: "9 AM – 5 PM". */
const shortHours = (l: BookingLinkInput) => [l.dayStart, l.dayEnd].map((m) => hourLabel(new Date(2026, 0, 1, 0, m))).join(" – ")
/** A phone's row: "30 minutes · weekdays". */
const detailLine = (l: BookingLinkInput) => `${spelledLength(l.minutes)} · ${l.weekdaysOnly ? "weekdays" : "every day"}`

/**
 * The desktop and phone apps have no address other people can reach, so a
 * booking page can't be shared from them (ADR-0026). A server can.
 */
function useWhere() {
  const { data: core } = useCore()
  const native = core?.kind === "native" || isDesktopApp()
  return { noAddress: !!core && native && !core.remote, shareable: !!core?.remote }
}

/** Delete, after one question: the page stops working at once, and nothing can bring its address back. */
function useDeleteLink(link: BookingLink) {
  const confirm = useConfirm()
  const remove = usePimAction((c) => c.deleteBookingLink(link.id))
  const ask = async () => {
    const yes = await confirm.ask({ title: "Delete this link?", description: "Its page stops working now.", confirmLabel: "Delete", run: () => remove.mutateAsync(undefined) })
    if (!yes) return
    openBookingLink(null)
    toast(`Deleted ${link.title}`)
  }
  return { ask, question: confirm.question() }
}

/** What stands where a link would, while there is none: loading, a failure, or the first one to make. */
function NoLink() {
  const { isPending, error, refetch } = useBookingLinks()
  const { noAddress } = useWhere()
  if (noAddress) return <EmptyState overline="Booking links" title="Booking links need a server." body="People open them on the web. Set them up in Vale on your own server." />
  if (isPending)
    return (
      <div className="flex flex-col gap-5" aria-hidden>
        <Skeleton variant="row" />
        <Skeleton variant="row" />
      </div>
    )
  if (error) return <EmptyState tone="critical" overline="Booking links" title="Can't load booking links." body={message(error)} actionLabel="Try again" onAction={() => void refetch()} />
  return <EmptyState overline="Booking links" title="No booking links yet." body="People pick one of your free times, and it lands in your calendar." actionLabel="New booking link" onAction={newBookingLink} />
}

/** The form and the preview, over whichever screen asked for them. Leaving Booking links closes what it had open. */
export function BookingLayers() {
  const { data: links = [] } = useBookingLinks()
  useEffect(() => closeBooking, [])
  return (
    <>
      <LinkFormLayer links={links} />
      <PreviewLayer links={links} />
    </>
  )
}

/**
 * Booking links from medium width up (ADR-0134): one link, as a page. The
 * links themselves are in Calendar's sidebar, so there is no list column.
 */
export function BookingColumn({ switcher, layer }: { switcher?: SectionSwitch["switcher"]; layer?: React.ReactNode }) {
  const link = useOpenLink()
  const refresh = useScreen((s) => s.refresh)
  const { refetch } = useBookingLinks()
  useRefresh(refetch)
  useScreenPlace(link?.title ?? "Booking links")
  return (
    <AppFrameColumn aria-label="Booking links" data-scroll-root="" bleed onRefresh={refresh ?? undefined}>
      <DemoBar in="column" />
      <ColumnHead at="page" title={link?.title ?? "Booking links"} switcher={switcher} actions={link && <LinkActions key={link.id} link={link} />} />
      {layer}
      <SectionNotice in="column" />
      <div className="mx-auto w-full max-w-170 px-8 py-6">{link ? <LinkPage link={link} /> : <NoLink />}</div>
    </AppFrameColumn>
  )
}

/** A phone's list: a row per link, which pushes its page. */
export function BookingList() {
  const { data: links = [] } = useBookingLinks()
  return (
    <section aria-label="Booking links">
      {links.length ? (
        <SettingCard label="Your booking links">
          {links.map((l) => (
            <SettingRow key={l.id} lead={<Icon name="link" tone="muted" />} label={l.title} hint={detailLine(l)} onOpen={() => openBookingLink(l.id)} />
          ))}
        </SettingCard>
      ) : (
        <NoLink />
      )}
    </section>
  )
}

/** A phone's pushed link. */
export function BookingLinkPane() {
  const open = useBooking((s) => s.open)
  const { data: links = [] } = useBookingLinks()
  const link = links.find((l) => l.id === open)
  if (!link) return null
  return <PushedLink key={link.id} link={link} />
}

function PushedLink({ link }: { link: BookingLink }) {
  const del = useDeleteLink(link)
  // The top bar's Delete runs the latest question, without rebuilding the bar on every render.
  const latest = useRef(del.ask)
  useEffect(() => {
    latest.current = del.ask
  })
  usePushedChrome(
    useMemo(
      () => ({
        back: "Booking links",
        actions: (
          <>
            <FloatButton label="Preview" icon="view" size="l" onClick={() => previewBookingLink(link.id)} />
            <FloatButton label="Edit" icon="edit" size="l" onClick={() => editBookingLink(link.id)} />
            <AdaptiveMenu title={link.title} align="end" trigger={<FloatButton label="More" icon="overflow-menu--horizontal" size="l" />}>
              <AdaptiveMenuItem icon="trash-can" variant="destructive" onSelect={() => void latest.current()}>
                Delete
              </AdaptiveMenuItem>
            </AdaptiveMenu>
          </>
        ),
      }),
      [link.id, link.title, latest],
    ),
  )
  return (
    <AppFrameInset>
      <div className="flex flex-col gap-5 pb-8">
        <h1 className="type-large-title text-text-body">{link.title}</h1>
        <LinkPage link={link} />
      </div>
      {del.question}
    </AppFrameInset>
  )
}

/** The page's header: Preview, Edit, and Delete behind More. */
function LinkActions({ link }: { link: BookingLink }) {
  const del = useDeleteLink(link)
  return (
    <div className="flex items-center gap-2" role="group" aria-label="Link actions">
      <Button variant="secondary" size="sm" onClick={() => previewBookingLink(link.id)}>
        Preview
      </Button>
      <Button variant="secondary" size="sm" onClick={() => editBookingLink(link.id)}>
        Edit
      </Button>
      <AdaptiveMenu title={link.title} align="end" trigger={<IconButton icon="overflow-menu--horizontal" label="More" size="icon-sm" />}>
        <AdaptiveMenuItem icon="trash-can" variant="destructive" onSelect={() => void del.ask()}>
          Delete
        </AdaptiveMenuItem>
      </AdaptiveMenu>
      {del.question}
    </div>
  )
}

/** One link: its address to send, then what people can book, then the note they read. */
function LinkPage({ link }: { link: BookingLink }) {
  const phone = useAppFrame().phone
  const { shareable } = useWhere()
  const { data: calendars = [] } = useCollections("calendar")
  const calendar = calendars.find((c) => c.id === link.calendarId)
  const { copied, copy } = useCopy({ what: "link", label: "Booking link" })
  const copyIt = (
    <Button type="button" size={phone ? "lg" : "sm"} block={phone} disabled={!shareable} disabledReason={shareable ? undefined : "Only Vale on a server can share it. Preview shows the page here."} onClick={() => void copy(urlOf(link))}>
      <Icon name="copy" data-icon="inline-start" />
      {copied ? "Copied" : "Copy link"}
    </Button>
  )
  return (
    <div role="region" aria-label={link.title} data-slot="booking-link">
      <SettingCards>
        {phone ? (
          copyIt
        ) : (
          <div className="link-box" role="group" aria-label="Link">
            <Icon name="link" tone="muted" />
            <span className="type-ui min-w-0 flex-1 truncate select-text">{urlOf(link).replace(/^https?:\/\//, "")}</span>
            {copyIt}
          </div>
        )}
        <SettingCard title="What people can book">
          <SettingRow label="Length">
            <SettingValue>{spelledLength(link.minutes)}</SettingValue>
          </SettingRow>
          <SettingRow label="Hours">
            <SettingValue>{`${link.weekdaysOnly ? "Weekdays" : "Every day"}, ${phone ? shortHours(link) : hours(link)}`}</SettingValue>
          </SettingRow>
          <SettingRow label="How far ahead">
            <SettingValue>{`${link.daysAhead} days`}</SettingValue>
          </SettingRow>
          <SettingRow label="Goes in">
            <SettingValue>
              <CalendarName calendar={calendar} calendars={calendars} />
            </SettingValue>
          </SettingRow>
        </SettingCard>
        {link.note && (
          <SettingCard title="Note on the page">
            <SettingPad>
              <p className="type-body whitespace-pre-line">{link.note}</p>
            </SettingPad>
          </SettingCard>
        )}
      </SettingCards>
    </div>
  )
}

/** A calendar by its color and its name. */
function CalendarName({ calendar, calendars }: { calendar: Collection | undefined; calendars: Collection[] }) {
  const square = calendar ? swatchSquare(calendarSwatches(calendars).get(calendar.id)) : null
  return (
    <span className="flex min-w-0 items-center gap-2">
      {square && <span className={square} aria-hidden data-slot="swatch" />}
      <span className="fade-truncate">{calendar?.name ?? "None"}</span>
    </span>
  )
}

/** The lengths a link can offer. One set before with another length keeps it, as a chip of its own. */
const LENGTHS = [15, 30, 45, 60]
/** How far ahead, in days. */
const DAYS = [3, 7, 14]

/** The form on the form layer (ADR-0087): new, or the link being edited. */
function LinkFormLayer({ links }: { links: BookingLink[] }) {
  const editing = useBooking((s) => s.editing)
  const close = () => useBooking.setState({ editing: null })
  const link = editing?.id ? links.find((l) => l.id === editing.id) : undefined
  return (
    <FormLayer open={!!editing && (!editing.id || !!link)} onClose={close}>
      {editing && <LinkForm key={editing.id ?? "new"} link={link} onDone={close} />}
    </FormLayer>
  )
}

/**
 * The form (ADR-0134): the title people see, how long, which hours, how far
 * ahead, the calendar it goes in, and a note. A failed save stays open with
 * the core's words above the actions.
 */
function LinkForm({ link, onDone }: { link?: BookingLink; onDone: () => void }) {
  const { data: calendars = [] } = useCollections("calendar")
  const writable = useMemo(() => calendars.filter((c) => c.writable && !c.id.startsWith("interesting:")), [calendars])
  const [initial] = useState(() => ({
    title: link?.title ?? "",
    minutes: link?.minutes ?? 30,
    start: hhmm(link?.dayStart ?? 9 * 60),
    end: hhmm(link?.dayEnd ?? 17 * 60),
    weekdays: link?.weekdaysOnly ?? true,
    days: link?.daysAhead ?? 7,
    note: link?.note ?? "",
  }))
  const [title, setTitle] = useState(initial.title)
  const [minutes, setMinutes] = useState(initial.minutes)
  const [start, setStart] = useState(initial.start)
  const [end, setEnd] = useState(initial.end)
  const [weekdays, setWeekdays] = useState(initial.weekdays)
  const [days, setDays] = useState(initial.days)
  const [note, setNote] = useState(initial.note)
  const [picked, setCalendarId] = useState<string | null>(null)
  const calendarId = picked ?? link?.calendarId ?? (writable.find((c) => !c.hidden) ?? writable[0])?.id ?? ""
  const calendar = writable.find((c) => c.id === calendarId)
  const [error, setError] = useState<string | null>(null)
  const dirty =
    title !== initial.title || minutes !== initial.minutes || start !== initial.start || end !== initial.end || weekdays !== initial.weekdays || days !== initial.days || note !== initial.note || picked !== null
  useLeaveGuard(dirty)
  const endError = minutesOf(end) <= minutesOf(start) ? "End after it starts." : null
  const save = usePimAction((c, input: BookingLinkInput) => c.saveBookingLink(link?.id ?? null, input))
  const fields = useFieldCheck({ title: !title.trim() && "Add a title. It's what people see." })
  const submit = async () => {
    setError(null)
    // A wrong end and no calendar already say so where they stand.
    if (!fields.check() || endError || !writable.length) return
    try {
      const l = await save.mutateAsync({ title, minutes, calendarId, dayStart: minutesOf(start), dayEnd: minutesOf(end), weekdaysOnly: weekdays, daysAhead: days, note: note || null })
      toast(link ? `Saved ${l.title}` : `Created ${l.title}`)
      onDone()
      openBookingLink(l.id)
    } catch (e) {
      // The core's words, with a capital.
      setError(message(e).replace(/^./, (c) => c.toUpperCase()))
    }
  }
  return (
    <FormLayerForm
      overline={link ? "Edit booking link" : "New booking link"}
      title={link ? "Edit booking link" : "New booking link"}
      primary={{ label: link ? "Save" : "Create link", loading: save.isPending }}
      error={error}
      onSubmit={() => void submit()}
    >
      <div className="flex flex-col gap-5">
        {!link && <p className="type-ui text-text-secondary">People pick one of your free times and it lands in your calendar. They see nothing else.</p>}
        <TextField label="Title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Studio visit" data-form-focus="" error={fields.error("title")} />
        <Chips label="Length" value={minutes} options={LENGTHS.includes(initial.minutes) ? LENGTHS : [...LENGTHS, initial.minutes].sort((a, b) => a - b)} name={chip} onPick={setMinutes} />
        <div className="grid grid-cols-2 gap-3">
          <TextField type="time" label="From" step={1800} value={start} onChange={(e) => e.target.value && setStart(e.target.value)} />
          <TextField type="time" label="To" step={1800} value={end} onChange={(e) => e.target.value && setEnd(e.target.value)} error={endError ?? undefined} />
        </div>
        <Chips label="How far ahead" value={days} options={DAYS.includes(initial.days) ? DAYS : [...DAYS, initial.days].sort((a, b) => a - b)} name={(d) => `${d} days`} onPick={setDays} />
        {!writable.length && <Banner data-problem="" tabIndex={-1} size="compact" tone="critical" body="No calendar takes new events. Add an account with a calendar first." />}
        <SettingCard label="Days and calendar">
          <SettingSwitch label="Weekdays only" checked={weekdays} onChange={setWeekdays} />
          {writable.length > 0 && (
            <SettingOneOf
              label="Calendar"
              // Only a calendar on a mail account can send one (ADR-0026).
              hint={calendar?.accountId ? "Guests get an email invitation." : "Guests get no email from this one."}
              value={calendarId}
              options={writable.map((c) => ({ value: c.id, label: c.name, mark: <span className={swatchSquare(calendarSwatches(calendars).get(c.id)) ?? undefined} aria-hidden data-slot="swatch" /> }))}
              onChange={setCalendarId}
            />
          )}
        </SettingCard>
        <TextField multiline label="Note on the page (optional)" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Parking is behind the building." />
      </div>
    </FormLayerForm>
  )
}

/** One of a few short choices, under its name. */
function Chips({ label, value, options, name, onPick }: { label: string; value: number; options: number[]; name: (v: number) => string; onPick: (v: number) => void }) {
  return (
    <div className="flex flex-col items-start gap-1.5">
      <span className="type-label text-text-secondary" aria-hidden>
        {label}
      </span>
      <FilterChipGroup type="single" label={label} value={String(value)} onValueChange={(v) => v && onPick(Number(v))}>
        {options.map((o) => (
          <FilterChip key={o} value={String(o)}>
            {name(o)}
          </FilterChip>
        ))}
      </FilterChipGroup>
    </div>
  )
}

/**
 * The preview (brief C7): viewer 960, a sheet on a phone. A compact info
 * banner says what it is, above the real page: a booking made here is a
 * real one.
 */
function PreviewLayer({ links }: { links: BookingLink[] }) {
  const id = useBooking((s) => s.preview)
  const link = links.find((l) => l.id === id)
  return (
    <AdaptiveDialog
      open={!!link}
      onOpenChange={(o) => !o && useBooking.setState({ preview: null })}
      size="viewer"
      height="full"
      overline="Preview"
      title={link?.title ?? "Preview"}
    >
      {link && (
        <div className="flex flex-col gap-8 pb-4" data-slot="booking-preview">
          <Banner size="compact" tone="info" body="Preview: what visitors see. Booking here adds a real event." />
          <BookingPage token={link.token} preview />
        </div>
      )}
    </AdaptiveDialog>
  )
}
