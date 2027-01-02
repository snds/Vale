import { useMemo, useState } from "react"

import { Button, Icon } from "@unicron/ui"
import { MonthGrid } from "@/components/month-grid"
import { getCoreClient, type AppJump } from "@/core/client"
import { useCoreEvents, useOccurrences } from "@/core/queries"
import type { Occurrence } from "@/core/types"
import { useNowSecs } from "@/hooks/use-now"
import { APP_JUMP_KEY } from "@/lib/app-jump"
import { calendarSwatches, eventSwatch } from "@/lib/swatches"

import { dayOrder, spokenEvent } from "./card-context"
import { addDays, clock, dayLabel, fromSecs, sameDay, secs, startOfDay, startOfWeek } from "./dates"
import { JoinButton } from "./join-button"
import { occurrenceKey } from "./layout"
import { placeLabel } from "./meeting"
import { AHEAD, nextUp, whenLabel } from "./next-up"
import { OccurrenceCard } from "./occurrence-card"
import { QuickAdd } from "./quick-add-field"
import { useCalendars } from "./use-calendars"

/**
 * The menu-bar calendar (ADR-0054, ADR-0137): a month to pick a day from,
 * then what is left of today, and tomorrow, without Vale open. The desktop's
 * small window under the tray icon; `/?mini` in a browser shows the same.
 * 320 px wide, no shell (styles/calendar.css, `.mini-calendar`).
 *
 * - The month as the sidebar draws it: this week as a band, today on the accent.
 *   Pressing a day lists that day instead; pressing today comes back.
 * - Each event is one press from its page in Vale. The next one with a call has
 *   Join as the window's one primary; a later call's is outlined.
 * - New event opens one field that reads a sentence (ADR-0099), so adding an
 *   event needs no other window. Open Vale is beside it.
 */
export function MiniCalendar() {
  useCoreEvents()
  const calendars = useCalendars()
  const swatches = useMemo(() => calendarSwatches(calendars.values()), [calendars])
  const now = useNowSecs(30_000)
  const today = startOfDay(fromSecs(now))
  // The window stays open for days: a new day starts back at today.
  const todayKey = today.getTime()
  const [chosen, setChosen] = useState({ on: todayKey, picked: today, month: today })
  const { picked, month } = chosen.on === todayKey ? chosen : { picked: today, month: today }
  const setPicked = (d: Date) => setChosen({ on: todayKey, picked: startOfDay(d), month: d })
  const setMonth = (d: Date) => setChosen({ on: todayKey, picked, month: d })

  const { data: soon = [] } = useOccurrences(now - AHEAD, now + AHEAD)
  const { data: dayAll = [] } = useOccurrences(secs(picked), secs(addDays(picked, 1)))
  const { data: dayAfter = [] } = useOccurrences(secs(addDays(today, 1)), secs(addDays(today, 2)))
  const isToday = sameDay(picked, today)
  const next = nextUp(soon, now)
  const nextKey = next && occurrenceKey(next)
  // What is over today is no longer news here.
  const left = dayOrder(isToday ? dayAll.filter((o) => o.allDay || o.end > now) : dayAll)
  const [adding, setAdding] = useState(false)
  const week = startOfWeek(today)

  // The desktop brings its main window forward; a browser (the gateway) has
  // only this one, so it opens the app page in its place.
  const open = async (jump: AppJump | null) => {
    try {
      await (await getCoreClient()).showApp(jump)
    } catch {
      try {
        if (jump) sessionStorage.setItem(APP_JUMP_KEY, JSON.stringify(jump))
      } catch {
        // No storage: the app opens without the jump.
      }
      location.assign("/")
    }
  }
  const openEvent = (o: Occurrence) => void open({ kind: "event", id: o.eventId, start: o.start })
  const label = dayLabel(picked, today)
  // Today and tomorrow, until another day is picked. An event over both stands once.
  const days = isToday ? [{ label: "Today", list: left }, { label: "Tomorrow", list: dayOrder(dayAfter).filter((o) => !left.some((t) => occurrenceKey(t) === occurrenceKey(o))) }] : [{ label, list: left }]

  return (
    <div className="mini-calendar" data-slot="mini-calendar">
      <h1 className="sr-only">Calendar</h1>
      <MonthGrid variant="sidebar" month={month} onMonthChange={setMonth} selected={picked} onPick={setPicked} band={{ from: week, last: addDays(week, 6) }} />

      <div className="mini-calendar-days">
        {days.map((day) => (
          <section key={day.label} aria-label={day.label} className="flex flex-col gap-1">
            <h2 className="type-overline text-text-secondary">{day.label}</h2>
            {day.list.length === 0 ? (
              <p className="type-ui text-text-secondary">{day.label === "Today" ? "Nothing else today" : "Nothing planned"}</p>
            ) : (
              <ul aria-label={`Events, ${day.label}`} className="flex flex-col">
                {day.list.map((o) => {
                  const isNext = occurrenceKey(o) === nextKey
                  return (
                    <li key={occurrenceKey(o)} className="flex items-center gap-2" data-next={isNext ? "" : undefined}>
                      <div className="min-w-0 flex-1">
                        <OccurrenceCard
                          occurrence={o}
                          form="plain"
                          timeless
                          swatch={eventSwatch(swatches.get(o.calendarId))}
                          under={[o.allDay ? "All day" : clock(o.start), placeLabel(o)].filter(Boolean).join(" · ")}
                          label={isNext ? `${spokenEvent(o)}, ${whenLabel(o, now)}` : spokenEvent(o)}
                          onOpen={() => openEvent(o)}
                        />
                      </div>
                      {o.meetingUrl && o.end > now && <JoinButton url={o.meetingUrl} appUrl={o.meetingAppUrl} variant={isNext ? undefined : "outline"} />}
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        ))}
      </div>

      <footer className="mini-calendar-foot">
        {adding && (
          <QuickAdd
            calendars={calendars}
            onAdded={(start) => {
              setPicked(fromSecs(start))
              setAdding(false)
            }}
          />
        )}
        <div className="flex items-center justify-between gap-2">
          <Button variant="ghost" size="sm" aria-expanded={adding} onClick={() => setAdding(!adding)}>
            <Icon name="add" /> New event
          </Button>
          <Button variant="ghost" size="sm" onClick={() => void open(null)}>
            Open Vale
          </Button>
        </div>
      </footer>
    </div>
  )
}
