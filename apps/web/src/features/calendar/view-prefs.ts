import { useSyncExternalStore } from "react"

import { SHORT_HEIGHT, isExpandedWidth, viewportWidthFor } from "@unicron/ui"

/** How much of the calendar shows at once. */
export type CalendarRange = "agenda" | "day" | "week" | "month"

/**
 * How this device shows the calendar (ADR-0084): the range, and whether the
 * week and the day draw the hours. A per-device choice, so it lives in this
 * browser only, as the second time zone does. Storage can be missing (a
 * private window, blocked site data); then it lasts the session.
 */
export interface CalendarViewPrefs {
  range: CalendarRange
  /** The week and the day as a grid of hours, not cards: on by default from medium width up (ADR-0125). A phone's Day is always hours. */
  hours: boolean
}

const KEY = "vale.calendar.view"
const RANGES: readonly CalendarRange[] = ["agenda", "day", "week", "month"]
const listeners = new Set<() => void>()
let current: CalendarViewPrefs | null = null

/** With nothing chosen yet: Upcoming on a phone's shells, the week as a grid of hours from medium up (ADR-0125). */
function first(): CalendarViewPrefs {
  const width = viewportWidthFor(window.innerWidth)
  // The frame's phone shells: the compact width, or a short screen under the expanded width.
  const phone = width === "compact" || (window.innerHeight < SHORT_HEIGHT && !isExpandedWidth(width))
  return { range: phone ? "agenda" : "week", hours: !phone }
}

function load(): CalendarViewPrefs {
  const start = first()
  try {
    // `hours` was saved as off beside every range before the grid was the default, so a saved "off" says
    // nothing; the choice since is `grid`.
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as { range?: unknown; grid?: unknown } | null
    return {
      range: saved && RANGES.includes(saved.range as CalendarRange) ? (saved.range as CalendarRange) : start.range,
      hours: typeof saved?.grid === "boolean" ? saved.grid : start.hours,
    }
  } catch {
    // No storage, or a bad entry: the first choice.
    return start
  }
}

/** The choice now. The command menu and the place history read it outside React. */
export function calendarViewPrefs(): CalendarViewPrefs {
  return (current ??= load())
}

function save(next: CalendarViewPrefs) {
  current = next
  try {
    localStorage.setItem(KEY, JSON.stringify({ range: next.range, grid: next.hours }))
  } catch {
    // Kept for this session instead.
  }
  listeners.forEach((l) => l())
}

export function setCalendarRange(range: CalendarRange) {
  if (calendarViewPrefs().range !== range) save({ ...calendarViewPrefs(), range })
}

export function setCalendarHours(hours: boolean) {
  if (calendarViewPrefs().hours !== hours) save({ ...calendarViewPrefs(), hours })
}

/** The range a screen shows. A phone's Day is the grid of hours; its list of days is Upcoming, so a Day without hours is that. */
export const rangeOn = (phone: boolean, prefs: CalendarViewPrefs): CalendarRange => (phone && prefs.range === "day" && !prefs.hours ? "agenda" : prefs.range)

/** A range picked on a phone: its Day comes with the hours. */
export function showPhoneRange(range: CalendarRange) {
  save({ range, hours: range === "day" || calendarViewPrefs().hours })
}

export function subscribeCalendarViewPrefs(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export function useCalendarViewPrefs(): CalendarViewPrefs {
  return useSyncExternalStore(subscribeCalendarViewPrefs, calendarViewPrefs, calendarViewPrefs)
}
