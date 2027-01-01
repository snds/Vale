import { clockTime, fullTime, shortDate } from "../../lib/when.ts"

const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()

/**
 * A row's time: the clock today (`9:14`), "Yesterday", the weekday this past week (`Wed`), the date
 * before that (`Nov 4`), with the year when it is another year (`Nov 4, 2025`). A time still to come
 * (a snooze, a reminder) keeps its whole time: `Fri 8:00 AM`.
 */
export function rowTime(secs: number, now = new Date()) {
  const d = new Date(secs * 1000)
  const days = Math.round((dayStart(d) - dayStart(now)) / 86_400_000)
  const weekday = d.toLocaleDateString(undefined, { weekday: "short" })
  const date = shortDate(d, now)
  if (days === 0) return d.getTime() > now.getTime() ? fullTime(d) : clockTime(d)
  if (days === -1) return "Yesterday"
  if (days > 0) return `${days < 7 ? weekday : date} ${fullTime(d)}`
  return days > -7 ? weekday : date
}

/**
 * How long ago, for the tooltip on a row's time (cross-app settlement, 2026-11-16): the row writes the
 * clock time, its tooltip the relative age in the device's language ("2 hours ago", "yesterday",
 * "in 3 days").
 */
export function relativeAge(secs: number, now = new Date()): string {
  const diff = secs - now.getTime() / 1000
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" })
  const abs = Math.abs(diff)
  if (abs < 60) return rtf.format(0, "second")
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute")
  if (abs < 86_400) return rtf.format(Math.round(diff / 3600), "hour")
  if (abs < 7 * 86_400) return rtf.format(Math.round(diff / 86_400), "day")
  if (abs < 30 * 86_400) return rtf.format(Math.round(diff / (7 * 86_400)), "week")
  if (abs < 365 * 86_400) return rtf.format(Math.round(diff / (30 * 86_400)), "month")
  return rtf.format(Math.round(diff / (365 * 86_400)), "year")
}
