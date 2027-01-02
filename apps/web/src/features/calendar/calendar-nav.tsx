import { useState } from "react"

import { useNavPicked } from "@/app/places"
import { useUi } from "@/app/ui-store"
import { IconButton, NavItem, NavSection, SegmentedToggle, SegmentedToggleItem, Skeleton, useAppFrame } from "@unicron/ui"
import { useAccounts, useBookingLinks, useCollections, usePimAction } from "@/core/queries"
import type { Collection } from "@/core/types"

import { MonthGrid } from "@/components/month-grid"
import { useNowSecs } from "@/hooks/use-now"
import { calendarSwatches } from "@/lib/swatches"
import { newBookingLink, openBookingLink, useOpenLink } from "./booking-store"
import { setCalendarDay, useCalendarDay } from "./calendar-day"
import { addDays, fromSecs, startOfDay, startOfWeek, useWeekStarts } from "./dates"
import { openAddCalendars } from "./open-add-calendars"
import { useOpenTasks } from "./planning"
import { useCalendars } from "./use-calendars"
import { openSaveSet, useSets } from "./use-sets"
import { rangeOn, showPhoneRange, useCalendarViewPrefs, type CalendarRange } from "./view-prefs"

/**
 * Calendar's second level (ADR-0084; brief X1): the calendars to show, one
 * group per account, then this device's and the added holidays; saved sets;
 * and the two tools: Tasks over the calendars, and a row per booking link
 * under them. `standalone` (the page head's sheet and popover, where APPS is
 * not beside it) adds the calendar itself as the first place, so there is a
 * row to return by.
 * Above them, the month (ADR-0125): the days in view as a band, and a press on a day goes to it. A
 * phone has its strip and its Month instead, and its sheet starts with the ranges, as it has no room
 * for them in its head.
 * Quick add left the list for the event form's title (ADR-0099; brief C4, Q5).
 */
export function CalendarNav({ standalone = false }: { standalone?: boolean }) {
  const calendars = useCalendars()
  const { isPending } = useCollections("calendar")
  const { data: accounts = [] } = useAccounts()
  const place = useUi((s) => s.calendarPlace)
  // Settings or Search stands in the section's place: then none of its rows is the current one.
  const settings = useUi((s) => !!s.settings || !!s.search)
  const picked = useNavPicked()
  const toggle = usePimAction((c, { id, hidden }: { id: string; hidden: boolean }) => c.setCollectionHidden(id, hidden))
  const { sets, active, apply, remove } = useSets(calendars)
  const { data: openTasks = [] } = useOpenTasks()
  const all = [...calendars.values()]
  const swatches = calendarSwatches(all)
  // Added holidays and moon phases get their own group, after the rest.
  const groupOf = (c: Collection) => (c.id.startsWith("interesting:") ? "interesting" : c.accountId)
  const groups = [...new Set(all.map(groupOf))].sort((a, b) => Number(a === "interesting") - Number(b === "interesting"))
  // An account whose calendars did not sync: its rows say so (brief C5). NavSection has no critical tone of its own.
  const failing = new Set(accounts.filter((a) => a.davError).map((a) => a.id))
  const range = rangeOn(true, useCalendarViewPrefs())
  const phoneSheet = useAppFrame().phone && standalone
  const name = (id: string | null) => (id === "interesting" ? "Holidays and more" : id ? (accounts.find((a) => a.id === id)?.displayName ?? "Account") : "On this device")
  const add = (
    <IconButton
      label="Add calendars"
      icon="add"
      size="icon-xs"
      onClick={() => {
        picked()
        openAddCalendars()
      }}
    />
  )
  const go = (to: "calendar" | "tasks" | "booking") => {
    useUi.getState().setCalendarPlace(to)
    picked()
  }
  return (
    <>
      {phoneSheet ? (
        <div className="calendar-sheet-views px-2">
          {/* In Tasks or a booking link none is chosen, and picking any goes back to the calendar. */}
          <SegmentedToggle
            aria-label="View"
            value={place === "calendar" ? range : ""}
            onValueChange={(r) => {
              showPhoneRange(r as CalendarRange)
              go("calendar")
            }}
          >
            {PHONE_RANGES.map((r) => (
              <SegmentedToggleItem key={r.id} value={r.id}>
                {r.label}
              </SegmentedToggleItem>
            ))}
          </SegmentedToggle>
        </div>
      ) : (
        <SidebarMonth onPicked={() => go("calendar")} />
      )}
      <div className="flex flex-col gap-1">
        {standalone && !phoneSheet && <NavItem label="Calendar" icon="calendar" current={!settings && place === "calendar"} onClick={() => go("calendar")} />}
        <NavItem label="Tasks" icon="task" count={openTasks.length || undefined} current={!settings && place === "tasks"} onClick={() => go("tasks")} />
      </div>
      {groups.length === 0 && (
        <NavSection title="Calendars" action={add} aria-busy={isPending || undefined}>
          {/* Sized by a plain box: the library owns the bar's look (brief X1: three skeleton rows). */}
          {isPending &&
            [0, 1, 2].map((i) => (
              <div key={i} className="grid h-9">
                <Skeleton />
              </div>
            ))}
        </NavSection>
      )}
      {groups.map((g, i) => (
        <NavSection key={g ?? "local"} title={name(g)} checkable="multiple" action={i === 0 ? add : undefined}>
          {all
            .filter((c) => groupOf(c) === g)
            .map((c) => (
              <NavItem
                key={c.id}
                label={c.name}
                swatch={swatches.get(c.id)}
                checked={!c.hidden}
                // Toggling a calendar keeps the list open: it is a filter, and more than one may change.
                onCheckedChange={(on) => toggle.mutate({ id: c.id, hidden: !on })}
                // Read-only as a mark on the one line, its words in the row's name (Vale 53), not a second line.
                // Unicron's NavItem has no trailing icon mark yet, so it is the neutral square; the lock asked for
                // is a Unicron gap (hand-off), and swaps in here when NavItem takes `mark={{ icon, label }}`.
                mark={c.writable ? undefined : { square: true, label: "Read-only" }}
                tone={g && failing.has(g) ? "critical" : undefined}
                toneLabel={g && failing.has(g) ? "didn't sync" : undefined}
              />
            ))}
        </NavSection>
      ))}
      <div className="flex flex-col gap-1">
        <NavSection title="Sets" count={sets.length || undefined} checkable={sets.length > 0 ? "single" : undefined}>
          {sets.map((s) => (
            <NavItem
              key={s.id}
              label={s.name}
              checked={active === s.id}
              // Picking a set shows exactly its calendars, and says so: "Showing Work" (brief C5).
              onCheckedChange={() => apply(s)}
              // Deleting it can be taken back: the toast's UNDO saves it again (brief X6).
              action={<IconButton label={`Delete set ${s.name}`} icon="close" size="icon-xs" onClick={() => remove(s)} />}
            />
          ))}
          {sets.length === 0 && <SaveAsSet onPick={picked} />}
        </NavSection>
        {sets.length > 0 && <SaveAsSet onPick={picked} />}
      </div>
      <BookingNav current={!settings && place === "booking"} onGo={() => go("booking")} />
    </>
  )
}

/**
 * Booking links (ADR-0134): each link is a row here, so Calendar needs no list
 * column for them. A phone's sheet says how long each one is.
 */
function BookingNav({ current, onGo }: { current: boolean; onGo: () => void }) {
  const { data: links = [] } = useBookingLinks()
  const open = useOpenLink()
  const phone = useAppFrame().phone
  const create = () => {
    onGo()
    newBookingLink()
  }
  return (
    <NavSection title="Booking links" action={links.length > 0 ? <IconButton label="New booking link" icon="add" size="icon-xs" onClick={create} /> : undefined}>
      {links.map((l) => (
        <NavItem
          key={l.id}
          label={l.title}
          icon="link"
          // A row's end mark only takes a number (a Unicron gap), so the length stands where its control would.
          action={phone ? <span className="px-2 type-caption text-text-secondary">{`${l.minutes} min`}</span> : undefined}
          current={current && open?.id === l.id}
          onClick={() => {
            openBookingLink(l.id)
            onGo()
          }}
        />
      ))}
      {/* With none yet, the page says what they are, and makes the first. */}
      {links.length === 0 && <NavItem label="Booking links" icon="link" current={current} onClick={onGo} />}
    </NavSection>
  )
}

const PHONE_RANGES: { id: CalendarRange; label: string }[] = [
  { id: "agenda", label: "Upcoming" },
  { id: "day", label: "Day" },
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
]

/** The month over the calendars (the canvas): the days in view as a band, today on the accent. It pages on its own until the day in view moves. */
function SidebarMonth({ onPicked }: { onPicked: () => void }) {
  useWeekStarts((s) => s.day)
  const today = startOfDay(fromSecs(useNowSecs()))
  const focus = useCalendarDay((s) => s.day) ?? today
  const { range } = useCalendarViewPrefs()
  const place = useUi((s) => s.calendarPlace)
  const [paged, setPaged] = useState<{ month: Date; from: number } | null>(null)
  const week = startOfWeek(focus)
  const band = place !== "calendar" || range === "agenda" || range === "month" ? null : range === "week" ? { from: week, last: addDays(week, 6) } : { from: focus, last: focus }
  return (
    <section aria-label="Month">
      <MonthGrid
        variant="sidebar"
        month={paged?.from === focus.getTime() ? paged.month : focus}
        onMonthChange={(month) => setPaged({ month, from: focus.getTime() })}
        band={band}
        onPick={(d) => {
          setCalendarDay(startOfDay(d))
          onPicked()
        }}
      />
    </section>
  )
}

/** Outside the sets' radio group when there are sets: it opens a form, it is not one of them. */
function SaveAsSet({ onPick }: { onPick: () => void }) {
  return (
    <NavItem
      label="Save as set…"
      icon="add"
      onClick={() => {
        onPick()
        openSaveSet()
      }}
    />
  )
}
