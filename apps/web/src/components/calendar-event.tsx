import * as React from "react"
import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva } from "class-variance-authority"
import { swatchFillClasses, type SwatchId } from "@unicron/ui"

import { cn } from "@/lib/utils"

/**
 * One event, wherever Vale draws one (ADR-0125, from the approved canvas; ADR-0117 made it Vale's own).
 * A raised chip with a hairline edge and a bar in its calendar's color, inset from the left. The bar is
 * the one calendar marker in every form, and a selected event keeps it: selected is the neutral fill.
 */

/** `primary`: the menu-bar window's next event. `neutral`: every other. */
export type CalendarEventTone = "primary" | "neutral"

/**
 * - `card`: time, title and place, stacked (the sender panel, a contact, search).
 * - `row`: the start in a column of its own, then the title and the place (Upcoming, a day's list).
 * - `line`: one line, title first (the all-day row).
 * - `mark`: one line with no ground of its own, the bar and the title (a month's cell).
 * - `plain`: a list's row with no ground of its own: the bar, the start if there is one, then the title over the place.
 * - `block`: fills its slot in the time grid; `tight` when that slot holds one line.
 */
export type CalendarEventForm = "card" | "row" | "line" | "mark" | "plain" | "block"

const event = cva(
  // The hover and press washes are laid over the fill, so it stays opaque over the grid's lines.
  "group/calendar-event relative flex w-full min-w-0 text-left select-none after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] hover:after:bg-state-hover active:after:bg-state-pressed disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      look: { primary: "bg-primary-soft", neutral: "bg-surface-raised", selected: "bg-surface-selected", bare: "" },
      form: {
        card: "rule-box rounded-(--radius) py-2 ps-4 pe-3",
        row: "rule-box rounded-lg gap-3 p-3",
        // 24 tall, so on a coarse pointer its target widens to 44 (`hit-area`; the washes use ::after).
        line: "rule-box hit-area h-6 items-center rounded-(--radius) ps-3.5 pe-2",
        mark: "hit-area h-5.5 items-center rounded-sm ps-2.5 pe-1",
        plain: "items-center gap-3 rounded-lg py-1.5 pe-1",
        block: "rule-box h-full overflow-hidden rounded-(--radius) ps-3.5 pe-1.5",
      },
      tight: { true: "items-center", false: "" },
    },
    compoundVariants: [{ form: "block", tight: false, className: "py-1" }],
    defaultVariants: { look: "neutral", form: "card", tight: false },
  }
)

export type CalendarEventProps = Omit<useRender.ComponentProps<"button">, "children" | "title" | "className"> & {
  /** Default `neutral`. */
  tone?: CalendarEventTone
  /** When ("4:30 – 5:15 PM", "All day"; a `row` has the start alone). */
  time: React.ReactNode
  /** What ("Dentist"). */
  title: React.ReactNode
  /** Where. Not shown on one line. */
  place?: React.ReactNode
  /** What the event is now, over its title in a `row` and in the place's line of a `card`: "Next · in 40 min". */
  note?: React.ReactNode
  /** The calendar's color, for the bar. */
  swatch?: SwatchId
  form?: CalendarEventForm
  /** A `block` with room for one line only. */
  tight?: boolean
  /** The event open in the panel beside it: the neutral selected fill, and `aria-current`. */
  selected?: boolean
  /** Makes the event a link. Without it, it is a button. */
  href?: string
}

/** A button (or a link with `href`), named by its text in reading order unless the caller names it. */
export function CalendarEvent({ tone = "neutral", time, title, place, note, swatch, form = "card", tight = false, selected = false, href, render, ...props }: CalendarEventProps) {
  const timeNode = (className: string) => (
    <span data-slot="calendar-event-time" className={className}>
      {time}
    </span>
  )
  const titleNode = (className: string) => (
    <span data-slot="calendar-event-title" className={cn("text-foreground", className)}>
      {title}
    </span>
  )
  const placeNode = (className: string, what: React.ReactNode = place) =>
    what ? (
      <span data-slot="calendar-event-place" className={cn("text-muted-foreground", className)}>
        {what}
      </span>
    ) : null

  // The spaces between the parts are not drawn (they sit between flex items); they keep the words
  // apart in the event's name.
  const bare = form === "mark" || form === "plain"
  const content = (
    <>
      <span
        aria-hidden="true"
        data-slot="calendar-event-bar"
        className={cn(
          "shrink-0 rounded-full",
          form === "row" || form === "plain" ? "w-0.75 self-stretch" : form === "mark" ? "absolute start-0.5 inset-y-1 w-0.5" : cn("absolute start-1.5 w-0.5", form === "line" || tight ? "inset-y-1" : "inset-y-1.5"),
          swatch ? swatchFillClasses[swatch] : tone === "primary" ? "bg-primary-fill" : "bg-line-strong"
        )}
      />
      {form === "row" ? (
        <>
          {timeNode("w-16 shrink-0 type-ui text-text-secondary tabular-nums")}{" "}
          <span data-slot="calendar-event-text" className="flex min-w-0 flex-1 flex-col gap-0.5">
            {note ? (
              <span data-slot="calendar-event-note" className="type-caption font-semibold text-muted-foreground">
                {note}
              </span>
            ) : null}{" "}
            {titleNode("type-body font-medium leading-5")} {placeNode("type-ui")}
          </span>
        </>
      ) : form === "plain" ? (
        <>
          {time ? timeNode("w-13 shrink-0 type-body text-text-secondary tabular-nums") : null}{" "}
          <span data-slot="calendar-event-text" className="flex min-w-0 flex-1 flex-col">
            {titleNode("fade-truncate type-body leading-5")} {placeNode("fade-truncate type-caption", note ?? place)}
          </span>
        </>
      ) : form === "mark" ? (
        titleNode("min-w-0 fade-truncate type-caption")
      ) : form === "card" ? (
        <span data-slot="calendar-event-text" className="flex min-w-0 flex-1 flex-col gap-0.5">
          {timeNode("type-caption text-muted-foreground tabular-nums")} {titleNode("type-ui-emphasis")} {placeNode("type-caption", note ?? place)}
        </span>
      ) : form === "line" || tight ? (
        <span data-slot="calendar-event-text" className="flex min-w-0 flex-1 items-baseline gap-2">
          {titleNode("min-w-0 fade-truncate type-meta font-medium")} {form === "line" ? timeNode("shrink-0 type-meta text-muted-foreground") : null}
        </span>
      ) : (
        <span data-slot="calendar-event-text" className="flex min-w-0 flex-1 flex-col">
          {titleNode("fade-truncate type-meta font-medium")} {placeNode("fade-truncate type-meta", note ?? place ?? time)}
        </span>
      )}
    </>
  )

  return useRender({
    defaultTagName: href ? "a" : "button",
    render,
    props: mergeProps<"button">(
      {
        ...(href ? { href } : render ? null : { type: "button" }),
        "aria-current": selected ? "true" : undefined,
        className: event({ look: selected ? "selected" : bare ? "bare" : tone, form, tight }),
        children: content,
      },
      props
    ),
    state: { slot: "calendar-event", tone, selected, form },
  })
}
