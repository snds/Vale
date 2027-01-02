import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from "react"

import { useSectionSwitcher } from "@/app/places"
import { useSectionBanner, type SectionBanner } from "@/app/section-banner"
import { SectionNotice } from "@/app/section-notice"
import { SectionSwitcher } from "@/app/section-switcher"
import { pendingJump, useUi } from "@/app/ui-store"
import { vertical } from "@/app/verticals"
import {
  AdaptiveMenu,
  AdaptiveMenuCheckboxItem,
  AdaptiveMenuItem,
  AppFrameColumn,
  AppFrameInset,
  Button,
  EmptyState,
  IconButton,
  SegmentedToggle,
  SegmentedToggleItem,
  toast,
  useAppFrame,
} from "@unicron/ui"
import { DemoBar } from "@/app/demo-bar"
import { useRefresh, useScreen, useScreenPlace, useScreenRoot } from "@/app/screen"
import { ColumnHead } from "@/components/column-head"
import { MasterDetail } from "@/components/master-detail"
import { ScreenHead } from "@/components/page"
import { useAccounts, useCollections, useKeyBindings, useOccurrences, usePimAction } from "@/core/queries"
import type { Occurrence } from "@/core/types"
import { useNowSecs } from "@/hooks/use-now"
import { ariaKey, commandFor } from "@/lib/keys"
import { calendarSwatches } from "@/lib/swatches"

import { PhoneWeek, Upcoming, WeekCards } from "./agenda"
import { moveBetweenEvents, type CardContext } from "./card-context"
import { CalendarNav } from "./calendar-nav"
import { SaveSetLayer } from "./calendar-sets"
import { setCalendarDay, useCalendarDay } from "./calendar-day"
import { addDays, addMonths, dateInput, eventsOn, fmt, folio, fromSecs, monthDay, rangeFact, rangeTitle, sameDay, secs, startOfDay, startOfWeek, timeInput, useWeekStarts } from "./dates"
import { EventDetailPane, EventPanel } from "./event-detail"
import { useCalendars } from "./use-calendars"
import { MonthGrid } from "./month-grid"
import { BookingColumn, BookingLayers, BookingLinkPane, BookingList } from "./booking-links"
import { openBookingLink, useBooking } from "./booking-store"
import { AddCalendarsDialog } from "./interesting"
import { TasksBesideDay, TasksPanel } from "./tasks"
import { nextUp } from "./next-up"
import { occurrenceKey } from "./layout"
import { TimeGrid } from "./time-grid"
import { WeekStrip } from "./week-strip"
import { rangeOn, setCalendarHours, setCalendarRange, useCalendarViewPrefs, type CalendarRange } from "./view-prefs"

type View = CalendarRange

interface Selected {
  eventId: string
  start: number
}

/** The ranges as their chips name them (brief C1): the code's `agenda` is Upcoming. */
const RANGE_NAME: Record<View, string> = { agenda: "Upcoming", day: "Day", week: "Week", month: "Month" }
const STEP_NAME: Record<View, string> = { agenda: "week", day: "day", week: "week", month: "month" }

/** The four ranges (the canvas), in the header. A phone has them in its title's sheet. */
function Ranges({ view, onChange, keys }: { view: View; onChange: (v: View) => void; keys: Record<string, string> | undefined }) {
  const defaults: Record<View, string> = { agenda: "a", day: "d", week: "w", month: "m" }
  return (
    <SegmentedToggle size="sm" aria-label="View" value={view} onValueChange={(v) => onChange(v as View)}>
      {(["agenda", "day", "week", "month"] as const).map((r) => (
        <SegmentedToggleItem key={r} value={r} aria-keyshortcuts={ariaKey(keys?.[`calendar.${r}`] ?? defaults[r])}>
          {RANGE_NAME[r]}
        </SegmentedToggleItem>
      ))}
    </SegmentedToggle>
  )
}

/** The way back to today, and the steps of the range. A phone shows Today only while today is out of view. */
function PagingSteps({ view, today, onToday, onStep, keys }: { view: View; today: boolean; onToday: () => void; onStep: (n: number) => void; keys: Record<string, string> | undefined }) {
  return (
    <>
      {today && (
        <Button variant="secondary" size="sm" onClick={onToday} aria-keyshortcuts={ariaKey(keys?.["calendar.today"] ?? "t")}>
          Today
        </Button>
      )}
      <IconButton label={`Previous ${STEP_NAME[view]}`} icon="chevron--left" size="icon-sm" onClick={() => onStep(-1)} />
      <IconButton label={`Next ${STEP_NAME[view]}`} icon="chevron--right" size="icon-sm" onClick={() => onStep(1)} />
    </>
  )
}

/** What the header has no room to name: the hours, and the sidebar. */
function ViewOptions({ hours }: { hours: boolean | null }) {
  const frame = useAppFrame()
  const collapsed = useUi((s) => s.sidebarCollapsed)
  const sidebar = frame.layout === "expanded" && !collapsed && !frame.sidebarRail
  if (hours === null && !sidebar) return null
  return (
    <AdaptiveMenu title="More" align="end" trigger={<IconButton icon="overflow-menu--horizontal" label="View options" size="icon-sm" />}>
      {hours !== null && (
        <AdaptiveMenuCheckboxItem checked={hours} onCheckedChange={setCalendarHours}>
          Show hours
        </AdaptiveMenuCheckboxItem>
      )}
      {sidebar && (
        <AdaptiveMenuItem icon="open-panel--left" onSelect={() => useUi.getState().setSidebarCollapsed(true)}>
          Hide sidebar
        </AdaptiveMenuItem>
      )}
    </AdaptiveMenu>
  )
}

/**
 * The calendar (ADR-0125, the approved canvas). Four ranges, Upcoming, Day, Week and Month, under one
 * 48 px header; the Day and the Week draw their hours unless someone turns them off. The day in view is
 * shared with the sidebar's month (calendar-day.ts).
 *
 * From medium width up every range takes the full width, and an event opens in a panel beside it (a
 * sheet where there is no room). On a phone an event opens as a pushed screen. Tasks and Booking links
 * keep their list and detail.
 */
export function CalendarView() {
  // WEEK STARTS (Vale 46): a change in Settings redraws every week and month at once.
  useWeekStarts((s) => s.day)
  const frame = useAppFrame()
  const phone = frame.phone
  const prefs = useCalendarViewPrefs()
  const view: View = rangeOn(phone, prefs)
  // Hours apply to the Day and the Week, and on a phone to the Day only: seven hour columns at 390 are too narrow to read.
  const hours = phone ? view === "day" : prefs.hours && (view === "day" || view === "week")
  const setView = (v: View) => {
    setCalendarRange(v)
    setPlace("calendar")
  }
  // Calendar's place (ADR-0084): the calendar itself, or one of its two tools.
  const place = useUi((s) => s.calendarPlace)
  const setPlace = useUi((s) => s.setCalendarPlace)
  // Opened from a note's link: show that event, on its day.
  const [jumped] = useState(() => pendingJump("event"))
  useEffect(() => void useUi.getState().takeJump("event"), [])
  const nowSecs = useNowSecs()
  const today = startOfDay(fromSecs(nowSecs))
  const focus = useCalendarDay((s) => s.day) ?? today
  const setFocus = (d: Date) => setCalendarDay(sameDay(d, today) ? null : startOfDay(d))
  // Before the first paint: the day of the event a link opened. Leaving the calendar returns it to today.
  useLayoutEffect(() => {
    if (jumped?.start) setCalendarDay(startOfDay(fromSecs(jumped.start)))
    return () => setCalendarDay(null)
  }, [jumped])
  const [upcomingDays, setUpcomingDays] = useState(30)
  const [selected, setSelected] = useState<Selected | null>(jumped?.start != null ? { eventId: jumped.id, start: jumped.start } : null)
  // The event panel stands until it is closed; closed, it keeps its event, so the toggle brings it back.
  // An event that a link opens rises after the first paint: a sheet opens only from closed.
  const [panelOpen, setPanelOpen] = useState(false)
  useEffect(() => {
    if (!jumped) return
    const t = window.setTimeout(() => setPanelOpen(true))
    return () => window.clearTimeout(t)
  }, [jumped])
  const openEditor = useUi((s) => s.openEventEditor)
  const calendars = useCalendars()
  const { isPending: calendarsPending } = useCollections("calendar")
  const { data: accounts = [] } = useAccounts()
  const { data: keys } = useKeyBindings()
  const bookingOpen = useBooking((s) => s.open)

  const weekStart = startOfWeek(focus)
  const week = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  const monthFirst = new Date(focus.getFullYear(), focus.getMonth(), 1)
  const monthStart = startOfWeek(monthFirst)
  // What to read: the range in view, and on a phone the whole week strip over it.
  const [from, to] =
    view === "month"
      ? [monthStart, addDays(monthStart, 42)]
      : view === "week"
        ? [weekStart, addDays(weekStart, 7)]
        : [phone ? weekStart : focus, addDays(focus, view === "agenda" ? Math.max(upcomingDays, 7) : 7)]
  const { data: occurrences = [], isPending, refetch } = useOccurrences(secs(from), secs(to))
  const loading = isPending && occurrences.length === 0

  // Everything but a phone: one full-width column, and the event panel.
  const wide = !phone && place === "calendar"
  // Tasks opens an event in the same panel; what it shows there is not one of the range's own.
  const besideTasks = place === "tasks" && !phone
  const panelShows = (wide || besideTasks) && !!selected && panelOpen
  const selectedKey = selected ? occurrenceKey(selected) : null
  const open = (eventId: string, start: number) => {
    setSelected({ eventId, start })
    setPanelOpen(true)
  }
  // A jump while the calendar is already open (a result from the search dialog) goes to its day and opens it.
  useEffect(
    () =>
      useUi.subscribe((s) => {
        if (s.jump?.kind !== "event") return
        const { id, start } = s.jump
        if (start != null) {
          setCalendarDay(startOfDay(fromSecs(start)))
          setSelected({ eventId: id, start })
          setPanelOpen(true)
        }
        s.takeJump("event")
      }),
    [],
  )
  // A birthday is the contact's: open the card, not an event view.
  const select = (o: Occurrence) => (o.contactId ? useUi.getState().jumpTo({ kind: "contact", id: o.contactId }) : open(o.eventId, o.start))
  const swatches = useMemo(() => calendarSwatches(calendars.values()), [calendars])
  const ctx: CardContext = {
    swatches,
    selected: panelShows ? selectedKey : null,
    next: nextUp(occurrences, nowSecs),
    now: nowSecs,
    onOpen: select,
  }

  // What the panel's toggle opens with nothing picked yet: what is next, else the first event in view.
  const first = ctx.next ?? occurrences.find((o) => !o.contactId) ?? null
  const togglePanel = () => {
    if (panelShows) setPanelOpen(false)
    else if (selected) setPanelOpen(true)
    else if (first) open(first.eventId, first.start)
  }

  const step = (n: number) => setFocus(view === "week" || view === "agenda" ? addDays(focus, 7 * n) : view === "month" ? addMonths(focus, n) : addDays(focus, n))
  const goToday = () => setFocus(today)
  const todayInView = view === "week" ? week.some((d) => sameDay(d, today)) : view === "month" ? today.getMonth() === focus.getMonth() && today.getFullYear() === focus.getFullYear() : sameDay(focus, today)

  // Keyboard (ADR-0032): your keys for today, the four ranges, and paging. Never while typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      // ⌘. shows and hides the event panel, as it does Mail's sender panel (ADR-0123).
      if (wide && e.key === "." && (e.metaKey || e.ctrlKey) && !t.closest("[role=dialog]")) {
        e.preventDefault()
        togglePanel()
        return
      }
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || t.closest("input, textarea, select, [contenteditable=true], [role=dialog]")) return
      // Settings and Search cover the calendar (ADR-0075, ADR-0085); its keys wait.
      if (useUi.getState().settings || useUi.getState().search) return
      const run: Record<string, () => void> = {
        "calendar.today": goToday,
        "calendar.day": () => setView("day"),
        "calendar.week": () => setView("week"),
        "calendar.agenda": () => setView("agenda"),
        "calendar.month": () => setView("month"),
        "calendar.previous": () => step(-1),
        "calendar.next": () => step(1),
      }
      const command = commandFor(keys, "calendar", e.key)
      if (e.key === "Escape" && panelShows) setPanelOpen(false)
      else if (command) run[command]?.()
      else if (e.key === "?") useUi.getState().setShortcutsOpen(true)
      else return
      e.preventDefault()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  const createAt = (at: Date) => {
    const end = new Date(at.getTime() + 3_600_000)
    openEditor({ initial: { start: `${dateInput(at)}T${timeInput(at)}`, end: `${dateInput(end)}T${timeInput(end)}` } })
  }
  const openEvent = (eventId: string, start: number) => {
    setFocus(fromSecs(start))
    open(eventId, start)
  }

  const tool = place === "tasks" ? "Tasks" : place === "booking" ? "Booking links" : null
  const last = addDays(weekStart, 6)
  // The days in view are the title; a phone's is shorter, with the rest beside it, and so is a narrow header's.
  const short = frame.layout !== "expanded"
  const title =
    view === "agenda"
      ? "Upcoming"
      : view === "day"
        ? phone
          ? focus.toLocaleDateString(undefined, { weekday: "long" })
          : short
            ? folio(focus)
            : fmt.dayLong(focus)
        : view === "week"
          ? phone || short
            ? rangeFact(weekStart, last)
            : rangeTitle(weekStart, last)
          : phone
            ? focus.toLocaleDateString(undefined, { month: "long" })
            : fmt.monthYear(focus)
  const meta = view === "day" ? monthDay(focus) : view === "month" && focus.getFullYear() !== today.getFullYear() ? String(focus.getFullYear()) : undefined
  useScreenPlace(tool ?? title)
  useRefresh(refetch)
  const refresh = useScreen((s) => s.refresh)
  // A second tap on Calendar's tab, or its breadcrumb: back to the calendar itself, with nothing open.
  const toRoot = () => {
    setPlace("calendar")
    setSelected(null)
    openBookingLink(null)
  }
  useScreenRoot(toRoot)

  // An account's calendars that did not sync: Calendar's one banner (brief X4, channel 4).
  const failing = accounts.find((a) => a.davError)
  const banner = useMemo<SectionBanner | null>(
    () =>
      failing
        ? { title: `${failing.displayName} calendars didn't sync`, body: failing.davError ?? undefined, action: { label: "Open Accounts", onClick: () => useUi.getState().openSettings("accounts") } }
        : null,
    [failing],
  )
  useSectionBanner("calendar", banner)

  // The page head opens the calendars wherever the sidebar does not list them (brief X1).
  const switching = useSectionSwitcher("Change calendars.")
  const switcherLayer = (
    <div className="relative">
      <SectionSwitcher state={switching} overline={phone ? undefined : `Calendar · ${tool ?? RANGE_NAME[view]}`} title={phone ? "Calendar" : "Calendars"}>
        <CalendarNav standalone />
      </SectionSwitcher>
    </div>
  )
  // Every calendar hidden: say so, and the one way back (brief C1, States).
  const allHidden = calendars.size > 0 && [...calendars.values()].every((c) => c.hidden)
  // SHOW CALENDARS turns every calendar back on, on every device (Vale 50): the empty state's button fixes the
  // empty state. UNDO hides them all again.
  const setHidden = usePimAction((c, { ids, hidden }: { ids: string[]; hidden: boolean }) => Promise.all(ids.map((id) => c.setCollectionHidden(id, hidden))))
  const showCalendars = () => {
    const ids = [...calendars.values()].filter((c) => c.hidden).map((c) => c.id)
    setHidden.mutate(
      { ids, hidden: false },
      {
        onSuccess: () => toast("Showing every calendar", { action: { label: "Undo", onClick: () => setHidden.mutate({ ids, hidden: true }) } }),
        onError: (e) => toast.error(e instanceof Error ? e.message : String(e)),
      },
    )
  }

  const steps = <PagingSteps view={view} today={!phone || !todayInView} onToday={goToday} onStep={step} keys={keys} />
  const head = tool ? (
    <ScreenHead
      title={tool}
      switcher={switching.switcher}
      below={switcherLayer}
    />
  ) : (
    // A phone. The steps of Upcoming and the Month stand beside the day they list, under what they move.
    <ScreenHead
      title={title}
      meta={meta}
      switcher={switching.switcher}
      below={
        <>
          {switcherLayer}
          {view !== "agenda" && view !== "month" && (
            <div className="flex items-center gap-1" role="group" aria-label="Paging">
              {steps}
            </div>
          )}
        </>
      }
    />
  )

  // The view itself.
  const strip = <WeekStrip start={weekStart} picked={focus} today={today} onPick={setFocus} count={(d) => eventsOn(occurrences, d).length} />
  const upcoming = <Upcoming from={focus} today={today} days={upcomingDays} occurrences={occurrences} ctx={ctx} loading={loading} onMore={() => setUpcomingDays((d) => d + 30)} action={phone ? steps : undefined} />
  const body: ReactNode = allHidden ? (
    <EmptyState overline="Calendar" title="Every calendar is hidden." body="Show a calendar to see its events here." actionLabel="Show calendars" onAction={showCalendars} />
  ) : view === "month" ? (
    <MonthGrid month={focus} occurrences={occurrences} ctx={ctx} loading={loading} names={calendars} action={steps} onPickDay={setFocus} onDay={(d) => (setFocus(d), setView("day"))} />
  ) : phone ? (
    view === "week" ? (
      <PhoneWeek days={week} today={today} occurrences={occurrences} ctx={ctx} loading={loading} />
    ) : (
      <div className="flex flex-col gap-4">
        {strip}
        {view === "day" ? <TimeGrid days={[focus]} occurrences={occurrences} ctx={ctx} header={false} loading={loading} /> : upcoming}
      </div>
    )
  ) : hours ? (
    <TimeGrid days={view === "day" ? [focus] : week} occurrences={occurrences} ctx={ctx} onCreateAt={createAt} loading={loading} fill />
  ) : view === "week" ? (
    <WeekCards days={week} today={today} occurrences={occurrences} ctx={ctx} loading={loading} onKeyDown={moveBetweenEvents} />
  ) : view === "day" ? (
    <Upcoming from={focus} today={today} days={1} occurrences={occurrences} ctx={ctx} loading={loading} />
  ) : (
    upcoming
  )
  // A list reads in a column of its own; the grids take the width.
  const list = allHidden || view === "agenda" || (view === "day" && !hours)

  const detail =
    place === "booking" ? (
      bookingOpen && <BookingLinkPane />
    ) : (
      selected && phone && <EventDetailPane key={selectedKey} eventId={selected.eventId} start={selected.start} calendars={calendars} back={tool ?? "Calendar"} onDeleted={() => setSelected(null)} />
    )
  const forms = (
    <>
      {/* What the calendars list opens (brief X1): the holidays picker by its intent, and the form that names a set. */}
      <AddCalendarsDialog />
      <SaveSetLayer />
      {place === "booking" && <BookingLayers />}
    </>
  )

  // From medium width up, a booking link is one page: the links are in the sidebar (ADR-0134).
  if (place === "booking" && !phone) {
    return (
      <>
        <BookingColumn switcher={switching.switcher} layer={switcherLayer} />
        {forms}
      </>
    )
  }

  const panel = <EventPanel selected={selected} calendars={calendars} open={panelOpen} onOpenChange={setPanelOpen} onDeleted={() => setSelected(null)} />
  // Room for two columns: the tasks, and the day they can go in.
  if (besideTasks && frame.split) {
    return (
      <>
        <TasksBesideDay day={focus} ctx={ctx} switcher={switching.switcher} layer={switcherLayer} onOpen={openEvent} />
        {panel}
        {forms}
      </>
    )
  }

  if (wide) {
    return (
      <>
        <AppFrameColumn aria-label="Calendar" data-scroll-root="" bleed onRefresh={refresh ?? undefined}>
          {/* The time grid fills the column and scrolls its hours inside it; the rest scrolls with the column, under the header. */}
          <div className={hours && !allHidden ? "flex h-full min-h-0 flex-col" : "flex min-h-full flex-col"}>
            <DemoBar in="column" />
            <ColumnHead
              at="page"
              title={title}
              switcher={switching.switcher}
              actions={
                <>
                  <Ranges view={view} onChange={setView} keys={keys} />
                  <div className="ms-2 flex items-center gap-1" role="group" aria-label="Paging">
                    {steps}
                  </div>
                  <span className="mx-1 h-4.5 w-px bg-line-rule" aria-hidden />
                  <IconButton icon="open-panel--right" label="Event panel" shortcut="⌘." size="icon-sm" aria-pressed={panelShows} disabled={!selected && !first} onClick={togglePanel} />
                  <ViewOptions hours={view === "day" || view === "week" ? prefs.hours : null} />
                </>
              }
            />
            {switcherLayer}
            <SectionNotice in="column" />
            <div
              className={hours && !allHidden ? "flex min-h-0 flex-1 flex-col" : view === "month" && !allHidden ? "flex flex-1 flex-col" : list ? "mx-auto w-full max-w-180 px-5 pb-6" : "px-5 pb-6"}
              aria-busy={loading || calendarsPending || undefined}
            >
              {body}
            </div>
          </div>
        </AppFrameColumn>
        {panel}
        {forms}
      </>
    )
  }

  return (
    <>
      <MasterDetail
        section={tool ?? "Calendar"}
        pick={vertical("calendar").pick}
        header={head}
        list={
          <AppFrameInset>
            {tool ? place === "tasks" ? <TasksPanel onOpen={openEvent} onPlanned={() => undefined} /> : <BookingList /> : body}
          </AppFrameInset>
        }
        detail={detail}
        onBack={() => (place === "booking" ? openBookingLink(null) : setSelected(null))}
        onRoot={toRoot}
      />
      {besideTasks && panel}
      {forms}
    </>
  )
}
