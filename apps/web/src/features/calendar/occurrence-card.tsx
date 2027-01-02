import type { ReactNode } from "react"

import { Highlight } from "@unicron/ui"
import { CalendarEvent, type CalendarEventForm, type CalendarEventProps } from "@/components/calendar-event"
import type { Occurrence } from "@/core/types"

import { clock, folio, fromSecs, hoursOf, shortClock } from "./dates"
import { placeLabel } from "./meeting"

/**
 * When an occurrence is: `4:30 – 5:15 PM`, or "All day"; with `date`, the day first. On one line, the
 * start alone, and nothing for an all-day event, so the title keeps the room; in a row's own column, the
 * start with its AM or PM.
 */
function occurrenceTime(o: Pick<Occurrence, "start" | "end" | "allDay">, date: boolean, form: CalendarEventForm) {
  if (form === "line" || form === "mark") return o.allDay ? "" : shortClock(o.start)
  if (form === "plain") return o.allDay ? "All day" : shortClock(o.start)
  if (o.allDay && !date) return "All day"
  if (form === "row") return clock(o.start)
  const hours = o.allDay ? "All day" : hoursOf(o.start, o.end)
  return date ? `${folio(fromSecs(o.start))} · ${hours}` : hours
}

export interface OccurrenceCardProps {
  occurrence: Occurrence
  onOpen: () => void
  /** The event open beside the list. */
  selected?: boolean
  /** Say the day before the hours, where the list is not already under a day (search results). */
  date?: boolean
  /** The calendar's swatch (`calendarSwatches`), for the bar. */
  swatch?: CalendarEventProps["swatch"]
  /** The menu-bar window's next event: the primary tone. */
  next?: boolean
  /** How it is drawn (`CalendarEvent`). Default `card`. */
  form?: CalendarEventForm
  /** In the time grid, a slot with room for one line. */
  tight?: boolean
  /** The words a search matched: marked in the title and the place. */
  query?: string
  /** What the event is now: "Next · in 1 h 18 min". */
  note?: ReactNode
  /** What stands under the title in place of the event's own place ("10:30 AM · Zoom"). */
  under?: string
  /** Leave the start's column out (`plain`), where `under` says it. */
  timeless?: boolean
  /** The name it is read by, where its text alone says less than the views need ("Dentist, 4:30 PM to 5:15 PM, 20 min travel before"). */
  label?: string
}

/**
 * An occurrence as Vale's calendar event (ADR-0085): search, mail and contacts list with it, and the
 * calendar's views use it with the optional props they need (ADR-0125).
 */
export function OccurrenceCard({ occurrence: o, onOpen, selected, date = false, swatch, next, form = "card", tight, query, note, under, timeless = false, label }: OccurrenceCardProps) {
  const title = o.title || "(no title)"
  // A bare meeting link reads as its service ("Google Meet"), not a long address.
  const where = placeLabel(o)
  return (
    <CalendarEvent
      tone={next ? "primary" : "neutral"}
      selected={selected}
      swatch={swatch}
      form={form}
      tight={tight}
      time={timeless ? "" : occurrenceTime(o, date, form)}
      title={query ? <Highlight text={title} query={query} /> : title}
      note={note}
      place={under !== undefined ? under : where ? query ? <Highlight text={where} query={query} /> : where : undefined}
      aria-label={label}
      onClick={onOpen}
    />
  )
}
