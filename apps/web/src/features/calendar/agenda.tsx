import { useLayoutEffect, useRef, useState, type ReactNode } from "react"

import { Button, SectionHeader, Skeleton } from "@unicron/ui"
import type { CalendarEventForm } from "@/components/calendar-event"
import type { Occurrence } from "@/core/types"

import { cardLook, dayOrder, spokenEvent, type CardContext } from "./card-context"
import { addDays, eventsOn, fmt, monthDay, sameDay } from "./dates"
import { occurrenceKey } from "./layout"
import { OccurrenceCard } from "./occurrence-card"

// The list views (ADR-0125): Upcoming and a day's list, and the Week without its hours, on Vale's
// CalendarEvent (components/calendar-event.tsx) through OccurrenceCard. The time grid is time-grid.tsx;
// the Month is month-grid.tsx.

/** One event in the look its view gives it (card-context.ts). */
export function EventCard({ o, ctx, form = "row", tight, under }: { o: Occurrence; ctx: CardContext; form?: CalendarEventForm; tight?: boolean; under?: string }) {
  const look = cardLook(o, ctx)
  return <OccurrenceCard occurrence={o} onOpen={() => ctx.onOpen(o)} selected={look.selected} swatch={look.swatch} note={look.note} form={form} tight={tight} under={under} label={spokenEvent(o)} />
}

/** Three events' worth of loading. */
export function CardSkeletons() {
  return (
    <div className="flex flex-col gap-2" aria-hidden>
      {[0, 1, 2].map((i) => (
        <div key={i} className="grid h-16">
          <Skeleton />
        </div>
      ))}
    </div>
  )
}

/** "Nothing planned", under a day with no events. */
export function NothingPlanned() {
  return <p className="type-ui text-text-secondary">Nothing planned</p>
}

/** A day over its events: "Today · Thursday", "Tomorrow", "Saturday"; past a week, or behind today, its date too. */
function dayName(d: Date, today: Date) {
  const weekday = d.toLocaleDateString(undefined, { weekday: "long" })
  if (sameDay(d, today)) return `Today · ${weekday}`
  if (sameDay(d, addDays(today, 1))) return "Tomorrow"
  return d > today && d < addDays(today, 7) ? weekday : `${weekday}, ${monthDay(d)}`
}

/** One day: its name, then its events. `action` stands at the end of the name's line. */
function DaySection({ day, today, list, ctx, action, form }: { day: Date; today: Date; list: Occurrence[]; ctx: CardContext; action?: ReactNode; form?: CalendarEventForm }) {
  const title = dayName(day, today)
  return (
    <section className="flex flex-col gap-2" aria-label={title.replace(" · ", ", ")} data-slot="agenda-day">
      <div className="flex min-h-8 items-center justify-between gap-2">
        <SectionHeader title={title} />
        {action && <div className="flex shrink-0 items-center gap-1">{action}</div>}
      </div>
      {list.length === 0 ? <NothingPlanned /> : list.map((o) => <EventCard key={occurrenceKey(o)} o={o} ctx={ctx} form={form} />)}
    </section>
  )
}

/**
 * Upcoming (the canvas): from `from`, a section for each day that has something. The first day always
 * shows, so you know where you are. An event that runs over several days is listed once, on its first
 * day here. `onMore` adds days; without it the list is those days alone (the Day without its hours).
 */
export function Upcoming({ from, today, days, occurrences, ctx, loading, onMore, action }: { from: Date; today: Date; days: number; occurrences: Occurrence[]; ctx: CardContext; loading: boolean; onMore?: () => void; action?: ReactNode }) {
  const seen = new Set<string>()
  const groups = Array.from({ length: days }, (_, i) => {
    const day = addDays(from, i)
    return { day, list: dayOrder(eventsOn(occurrences, day)).filter((o) => !seen.has(occurrenceKey(o)) && !!seen.add(occurrenceKey(o))) }
  }).filter((g, i) => i === 0 || g.list.length > 0)
  return (
    <div className="flex flex-col gap-5" data-slot="upcoming" role="group" aria-label={onMore ? "Upcoming" : fmt.dayLong(from)} aria-busy={loading || undefined}>
      {loading ? <CardSkeletons /> : groups.map((g, i) => <DaySection key={g.day.toDateString()} day={g.day} today={today} list={g.list} ctx={ctx} action={i === 0 ? action : undefined} />)}
      {!loading && onMore && (
        <div>
          <Button variant="link" size="inline" onClick={onMore}>
            More
          </Button>
        </div>
      )}
    </div>
  )
}

/** A day's head over its column: the weekday and the date on one line; today's date on the accent. */
export function WeekDayHead({ day, today }: { day: Date; today: Date }) {
  const isToday = sameDay(day, today)
  return (
    <h3 className="week-day-head" data-today={isToday ? "" : undefined} aria-label={`${fmt.dayLong(day)}${isToday ? ", today" : ""}`}>
      <span className="week-day-head-name type-caption" aria-hidden>
        {day.toLocaleDateString(undefined, { weekday: "short" })}
      </span>
      <span className="week-day-head-date type-ui-emphasis" aria-hidden>
        {day.getDate()}
      </span>
    </h3>
  )
}

/** The least content width that keeps seven card columns (brief C1, medium width): 720. */
const SEVEN_COLUMNS = 720

/**
 * The Week without its hours: seven day columns, each its events stacked in
 * time order, all-day first, "Nothing planned" under a free day.
 * Narrower than 720 px of content the days stand as sections, as on a phone
 * (brief C1, medium width).
 */
export function WeekCards({ days, today, occurrences, ctx, loading, onKeyDown }: { days: Date[]; today: Date; occurrences: Occurrence[]; ctx: CardContext; loading: boolean; onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [stacked, setStacked] = useState(false)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => setStacked(el.clientWidth < SEVEN_COLUMNS)
    measure()
    if (typeof ResizeObserver !== "function") return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <div ref={box} data-slot="week-cards" data-stacked={stacked ? "" : undefined} onKeyDown={onKeyDown} aria-busy={loading || undefined}>
      {stacked ? (
        <PhoneWeek days={days} today={today} occurrences={occurrences} ctx={ctx} loading={loading} />
      ) : (
        <div className="week-cards-days">
          {days.map((d) => {
            const list = dayOrder(eventsOn(occurrences, d))
            return (
              <section key={d.toDateString()} className="week-cards-day" aria-label={fmt.dayLong(d)} data-col="">
                <WeekDayHead day={d} today={today} />
                <div className="flex flex-col gap-2">
                  {loading ? <CardSkeletons /> : list.length === 0 ? <NothingPlanned /> : list.map((o) => <EventCard key={occurrenceKey(o)} o={o} ctx={ctx} form="card" />)}
                </div>
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}

/** The Week on a phone: the seven days as sections down the screen. */
export function PhoneWeek({ days, today, occurrences, ctx, loading }: { days: Date[]; today: Date; occurrences: Occurrence[]; ctx: CardContext; loading: boolean }) {
  return (
    <div className="flex flex-col gap-5" data-slot="week-sections" aria-busy={loading || undefined}>
      {loading ? <CardSkeletons /> : days.map((d) => <DaySection key={d.toDateString()} day={d} today={today} list={dayOrder(eventsOn(occurrences, d))} ctx={ctx} />)}
    </div>
  )
}
