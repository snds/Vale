import { useState } from "react"
import { useQuery } from "@tanstack/react-query"

import { AdaptiveDialog, Button, FilterChip, FilterChipGroup, Skeleton } from "@unicron/ui"
import { getCoreClient } from "@/core/client"
import type { TimeSlot } from "@/core/types"
import { spelledLength } from "@/lib/when"

import { clock, folio, fromInputs, fromSecs, secs } from "./dates"

// Working hours for suggestions: 9 to 6, weekdays.
const DAY_START = 9 * 60
const DAY_END = 18 * 60

interface Props {
  /** From this day on ("2026-11-20"), for two weeks. */
  date: string
  minutes: number
  /** People are invited: say whose calendars were read. */
  guests: boolean
}

/** The free times of your own calendars for an event this long. The core never suggests the past. */
function useFreeTimes(date: string, minutes: number) {
  // The day it was opened from: picking a later time does not search again from there.
  const [from] = useState(() => secs(fromInputs(date)))
  const length = Math.max(15, minutes)
  return useQuery({
    queryKey: ["pim", "free-times", from, length],
    queryFn: async () => (await getCoreClient()).findTimes({ from, minutes: length, dayStart: DAY_START, dayEnd: DAY_END, weekdaysOnly: true, limit: 6 }),
  })
}

/** What the times are: "You're free for 1 hour". Vale reads only your own calendars, so with guests it says that. */
const lineOf = (minutes: number, guests: boolean) => `You're free for ${spelledLength(Math.max(15, minutes))}. ${guests ? "Your guests' calendars aren't checked." : ""}`.trim()

/** The times, a row a day, as one choice. */
function Times({ date, minutes, guests, picked, onPick }: Props & { picked: number | null; onPick: (s: TimeSlot) => void }) {
  const { data: slots, error, isPending, refetch } = useFreeTimes(date, minutes)
  if (isPending)
    return (
      <div className="grid h-16" aria-hidden>
        <Skeleton />
      </div>
    )
  if (error)
    return (
      <p className="flex flex-wrap items-center gap-2 type-caption text-critical-text" role="alert">
        {error instanceof Error ? error.message : String(error)}
        <Button type="button" variant="ghost" size="xs" onClick={() => void refetch()}>
          Try again
        </Button>
      </p>
    )
  if (!slots.length) return <p className="type-caption text-text-secondary">{`Nothing is free for ${spelledLength(Math.max(15, minutes))} in the next two weeks, 9 to 6 on weekdays.`}</p>
  const days = [...new Set(slots.map((s) => folio(fromSecs(s.start))))]
  return (
    <>
      <p className="type-caption text-text-secondary">{lineOf(minutes, guests)}</p>
      <div className="free-times">
        <FilterChipGroup
          type="single"
          label="Free times"
          value={picked === null ? null : String(picked)}
          onValueChange={(v) => {
            const s = slots.find((x) => String(x.start) === v)
            if (s) onPick(s)
          }}
        >
          {days.map((d) => (
            <div key={d} className="free-times-day">
              <span className="free-times-name" aria-hidden>
                {d}
              </span>
              {slots
                .filter((s) => folio(fromSecs(s.start)) === d)
                .map((s) => (
                  <FilterChip key={s.start} value={String(s.start)} aria-label={`${d}, ${clock(s.start)}`}>
                    {clock(s.start)}
                  </FilterChip>
                ))}
            </div>
          ))}
        </FilterChipGroup>
      </div>
    </>
  )
}

/**
 * Find a time (ADR-0137): your free times for an event this long, a row a day, under the form's When line.
 * Picking one sets the start and the end.
 */
export function FindATime({ onPick, ...times }: Props & { onPick: (start: Date, end: Date) => void }) {
  const [picked, setPicked] = useState<number | null>(null)
  return (
    <div className="event-find" data-slot="find-a-time">
      <Times
        {...times}
        picked={picked}
        onPick={(s) => {
          setPicked(s.start)
          onPick(fromSecs(s.start), fromSecs(s.end))
        }}
      />
    </div>
  )
}

/** The same in a phone's sheet, where one button takes the time. */
export function FindATimeSheet({ open, onClose, ...rest }: Props & { open: boolean; onClose: () => void; onPick: (start: Date, end: Date) => void }) {
  return (
    <AdaptiveDialog open={open} onOpenChange={(o) => !o && onClose()} title="Find a time">
      {open && <SheetTimes {...rest} onClose={onClose} />}
    </AdaptiveDialog>
  )
}

function SheetTimes({ onPick, onClose, ...times }: Props & { onClose: () => void; onPick: (start: Date, end: Date) => void }) {
  const [slot, setSlot] = useState<TimeSlot | null>(null)
  const [missing, setMissing] = useState(false)
  return (
    <div className="flex flex-col gap-5 pb-2" data-slot="find-a-time">
      <div className="flex flex-col gap-4">
        <Times {...times} picked={slot?.start ?? null} onPick={setSlot} />
      </div>
      {missing && !slot && (
        <p className="type-caption text-critical-text" role="alert">
          Pick a time first.
        </p>
      )}
      <Button
        type="button"
        size="lg"
        block
        onClick={() => {
          if (!slot) return setMissing(true)
          onPick(fromSecs(slot.start), fromSecs(slot.end))
          onClose()
        }}
      >
        Use this time
      </Button>
    </div>
  )
}
