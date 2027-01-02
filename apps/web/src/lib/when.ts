/**
 * How Vale writes a day and a time (ADR-0121), as the approved redesign draws them, in the device's own
 * language and clock (12 or 24 hours):
 *
 * - `clockTime`: a time that has passed, in a row: `9:41`. No AM or PM: the row says which day it is.
 * - `fullTime`: a time to act on: `9:30 AM`.
 * - `timeRange`: `9:30 – 10:30 AM`.
 * - `dayDate`: `Tue, Nov 24`, with the year when it is another year.
 * - `shortDate`: `Nov 24`, with the year when it is another year.
 */

/** Some languages' formats put narrow spaces beside AM and around the dash. One kind of space keeps them searchable. */
const plain = (s: string) => s.replace(/[\u2009\u202f\u00a0]/g, " ")

const spaced = (range: string) => plain(range).replace(/ ?– ?/, " – ")

const CLOCK = { hour: "numeric", minute: "2-digit" } as const

/** With a `zone`, the clock there. */
export const fullTime = (d: Date, zone?: string) => plain(d.toLocaleTimeString(undefined, { ...CLOCK, timeZone: zone }))

export const clockTime = (d: Date) =>
  plain(
    new Intl.DateTimeFormat(undefined, CLOCK)
      .formatToParts(d)
      .filter((p) => p.type !== "dayPeriod")
      .map((p) => p.value)
      .join(""),
  ).trim()

/** Two times on one day. Different days need their dates too: the caller writes those. */
export const timeRange = (from: Date, to: Date, zone?: string) =>
  from.getTime() === to.getTime() ? fullTime(from, zone) : spaced(new Intl.DateTimeFormat(undefined, { ...CLOCK, timeZone: zone }).formatRange(from, to))

/** An hour beside the time grid: `9 AM`; `9:30 AM` where another zone's hour starts on the half. */
export const hourLabel = (d: Date, zone?: string) => {
  const minute = new Intl.DateTimeFormat("en-US", { minute: "numeric", timeZone: zone }).format(d)
  return plain(d.toLocaleTimeString(undefined, { hour: "numeric", ...(minute === "0" ? {} : { minute: "2-digit" }), timeZone: zone }))
}

const year = (d: Date, now: Date) => (d.getFullYear() === now.getFullYear() ? {} : ({ year: "numeric" } as const))

export const shortDate = (d: Date, now = new Date()) => d.toLocaleDateString(undefined, { month: "short", day: "numeric", ...year(d, now) })

export const dayDate = (d: Date, now = new Date()) => d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", ...year(d, now) })

/** `Nov 9 – 15`, `Nov 30 – Dec 6`; the years only when they differ. */
export const dateRange = (from: Date, last: Date) =>
  spaced(new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", ...year(from, last) }).formatRange(from, last))

/** `November 9 – 15`, for a title: the month in full, and the year when it is another one. */
export const longRange = (from: Date, last: Date, now = new Date()) =>
  spaced(new Intl.DateTimeFormat(undefined, { month: "long", day: "numeric", ...(from.getFullYear() === last.getFullYear() ? year(last, now) : { year: "numeric" }) }).formatRange(from, last))

/** "30 minutes", "1 hour", "1 hour 30 minutes". */
export const spelledLength = (m: number) => [m >= 60 && `${Math.floor(m / 60)} ${m < 120 ? "hour" : "hours"}`, m % 60 && `${m % 60} minutes`].filter(Boolean).join(" ")
