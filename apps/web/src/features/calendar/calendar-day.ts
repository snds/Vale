import { create } from "zustand"

/**
 * The day the calendar is on (ADR-0125). The sidebar's month and the view beside it both move it, so it
 * is not the view's own. Null is today, whichever day that is by then; leaving the calendar returns to it.
 */
export const useCalendarDay = create<{ day: Date | null }>(() => ({ day: null }))

export const setCalendarDay = (day: Date | null) => useCalendarDay.setState({ day })
