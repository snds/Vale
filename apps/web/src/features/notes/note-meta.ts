import { reminderLabel } from "@/lib/time"
import { clockTime, shortDate } from "@/lib/when"

/**
 * What a note's row and card say about it (brief N1): when it changed, and when it comes back.
 */

/**
 * When, in a row: the clock today (`8:40`), the weekday within a week (`Wed`), the date this year
 * (`Nov 2`), and the year with it before that (`Nov 2, 2025`).
 */
export function rowTime(secs: number, now = new Date()) {
  const at = new Date(secs * 1000)
  if (at.toDateString() === now.toDateString()) return clockTime(at)
  const days = (new Date(now.toDateString()).getTime() - new Date(at.toDateString()).getTime()) / 86_400_000
  // A week either way: the past for an edit, the coming days for a reminder.
  if (Math.abs(days) < 7) return at.toLocaleDateString(undefined, { weekday: "short" })
  return shortDate(at, now)
}

/** The note's remind button's name: what it does, or when the note comes back (brief N2). */
export const remindLabel = (value: number | null) => (value ? `Reminder: ${reminderLabel(value)}` : "Remind me")
