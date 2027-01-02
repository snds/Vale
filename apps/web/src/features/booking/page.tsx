import { useQuery } from "@tanstack/react-query"
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"

import { AppFrame, Banner, Button, EmptyState, FilterChip, FilterChipGroup, Icon, InitialTile, Skeleton, TextField, useAppFrame } from "@unicron/ui"
import { visitorBook, visitorBooking, visitorChange, visitorManaged } from "@/core/client"
import type { Booked, ManagedBooking, TimeSlot } from "@/core/types"
import { useConfirm } from "@/lib/confirm"
import { useCopy } from "@/lib/copy"
import { NOT_EMAIL, focusFirstProblem, isEmail, useFieldCheck } from "@/lib/field-check"
import { spelledLength } from "@/lib/when"

import { addDays, clock, fromSecs, hoursOf, sameDay, startOfDay } from "../calendar/dates"
import { initials } from "../mail/format"

const LONG_DAY = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" })
const WEEKDAY = new Intl.DateTimeFormat(undefined, { weekday: "short" })
const LONG_WEEKDAY = new Intl.DateTimeFormat(undefined, { weekday: "long" })
const MONTH_DAY = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" })
/** The visitor's own zone, in words: "Pacific Time". */
const zoneName = () => {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  try {
    return new Intl.DateTimeFormat(undefined, { timeZoneName: "longGeneric" }).formatToParts(new Date()).find((p) => p.type === "timeZoneName")?.value ?? zone
  } catch {
    // An older browser has no long generic names.
    return zone
  }
}
/** A time in words: "Friday, November 13, 10:00 – 10:30 AM". */
const spoken = (start: number, end: number) => `${LONG_DAY.format(start * 1000)}, ${hoursOf(start, end)}`
const message = (e: unknown) => (e instanceof Error ? e.message : String(e))
const capital = (s: string) => s.replace(/^./, (c) => c.toUpperCase())
/** The core's answer when someone else took the time first (ADR-0026). */
const taken = (e: unknown) => /just taken/i.test(message(e))

interface Day {
  key: string
  date: Date
  slots: TimeSlot[]
}

/**
 * The days to pick from, each with its free times: from the first free day to
 * the last. A day with none stands between them, off, so the week reads
 * whole; weekends only show when the link offers one.
 */
function daysOf(slots: TimeSlot[]): Day[] {
  if (!slots.length) return []
  const byKey = new Map<string, TimeSlot[]>()
  for (const s of slots) {
    const key = fromSecs(s.start).toDateString()
    byKey.set(key, [...(byKey.get(key) ?? []), s])
  }
  const weekend = (d: Date) => d.getDay() === 0 || d.getDay() === 6
  const weekends = slots.some((s) => weekend(fromSecs(s.start)))
  const days: Day[] = []
  const last = fromSecs(Math.max(...slots.map((s) => s.start)))
  for (let d = startOfDay(fromSecs(Math.min(...slots.map((s) => s.start)))); d <= last; d = startOfDay(addDays(d, 1))) {
    if (weekend(d) && !weekends) continue
    days.push({ key: d.toDateString(), date: d, slots: byKey.get(d.toDateString()) ?? [] })
  }
  return days
}

interface About {
  title: string
  host: string
  minutes?: number
  note?: string | null
}

/**
 * The page for a visitor (ADR-0134; ADR-0026, ADR-0031): who they book and
 * what, beside the one thing to do now. Visitors book a person, so it leads
 * with the host and never Vale's lockup. Its own width decides one column or
 * two, so the owner's preview shows the same page.
 */
function Visitor({ preview, about, lead = true, children }: { preview: boolean; about?: About; /** Off on the page whose own heading leads (booked). */ lead?: boolean; children: ReactNode }) {
  const page = (
    <div className="booking-page" data-preview={preview || undefined} data-slot="booking-page">
      <div className="booking-card" data-lead={lead || undefined}>
        {about && (
          <section className="booking-about" aria-label="What you're booking">
            <InitialTile size="l" initials={initials({ name: about.host, email: about.host })} name="" />
            <div className="flex min-w-0 flex-col gap-1">
              <p className="type-ui text-text-secondary" data-slot="booking-host">
                {about.host}
              </p>
              {lead ? <h1 className="type-title text-text-body">{about.title}</h1> : <p className="type-title text-text-body">{about.title}</p>}
            </div>
            <div className="booking-facts type-ui text-text-secondary">
              {about.minutes ? (
                <span className="flex items-center gap-2.5">
                  <Icon name="time" />
                  {spelledLength(about.minutes)}
                </span>
              ) : null}
              <span className="flex items-center gap-2.5">
                <Icon name="earth" />
                {zoneName()}, yours
              </span>
            </div>
            {about.note && <p className="booking-note type-body whitespace-pre-line text-text-secondary">{about.note}</p>}
          </section>
        )}
        <div className="booking-steps">{children}</div>
      </div>
    </div>
  )
  if (preview) return page
  return (
    <AppFrame>
      <main className="contents">{page}</main>
    </AppFrame>
  )
}

/** Free times are loading: bars where the days and times will be, and the words for a screen reader. */
function Loading({ what }: { what: string }) {
  return (
    <div className="flex flex-col gap-6" data-slot="booking-loading">
      <p className="sr-only" role="status">
        {what}
      </p>
      <div className="h-6 w-32" aria-hidden>
        <Skeleton />
      </div>
      <div className="grid h-16" aria-hidden>
        <Skeleton />
      </div>
      <div className="h-6 w-48" aria-hidden>
        <Skeleton />
      </div>
      <div className="grid grid-cols-2 gap-2" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="grid h-10">
            <Skeleton />
          </div>
        ))}
      </div>
    </div>
  )
}

/** The link is off or was never one: the same answer for both, as the server gives (ADR-0026). */
function Inactive({ preview }: { preview: boolean }) {
  const words = <EmptyState icon="unlink" title="This link isn't active" body="Ask whoever sent it for a new one." />
  if (preview) return words
  return (
    <AppFrame>
      <main className="col-span-full grid min-h-dvh w-full place-items-center">{words}</main>
    </AppFrame>
  )
}

/** A time that is picked or booked, as one bar. */
function TimeBar({ start, end, before, onChange }: { start: number; end: number; /** "Now:", while picking another. */ before?: string; onChange?: () => void }) {
  return (
    <div className="booking-time" data-slot="booking-time">
      <Icon name="calendar" tone="muted" />
      <p className="flex min-w-0 flex-1 flex-col">
        <span className="type-ui-emphasis text-text-body">
          {before && `${before} `}
          {LONG_DAY.format(start * 1000)}
        </span>
        <span className="type-meta text-text-secondary">{hoursOf(start, end)}</span>
      </p>
      {onChange && (
        <Button type="button" variant="link" onClick={onChange}>
          Change
        </Button>
      )}
    </div>
  )
}

/**
 * Pick a day, then a time on it. The days come a page at a time. Each is one
 * single-choice group, so the arrow keys run through it, and each time's name
 * says its day.
 */
function Times({ title, slots, value, onPick, error }: { title: string; slots: TimeSlot[]; value: number | null; onPick: (s: TimeSlot) => void; /** What the form's check says: no time is picked. */ error?: string }) {
  const perPage = useAppFrame().phone ? 5 : 7
  const days = useMemo(() => daysOf(slots), [slots])
  const [picked, setPicked] = useState<string | null>(null)
  const dayOfValue = value === null ? undefined : days.find((d) => d.slots.some((s) => s.start === value))
  const day = days.find((d) => d.key === picked && d.slots.length) ?? dayOfValue ?? days.find((d) => d.slots.length)
  const [asked, setPage] = useState<number | null>(null)
  const pages = Math.ceil(days.length / perPage)
  const page = Math.min(asked ?? Math.floor(Math.max(0, day ? days.indexOf(day) : 0) / perPage), pages - 1)
  const shown = days.slice(page * perPage, (page + 1) * perPage)
  if (!day) return null
  // A page opens on its first free day, so the times under it are always that page's.
  const turn = (to: number) => {
    setPage(to)
    setPicked(days.slice(to * perPage, (to + 1) * perPage).find((d) => d.slots.length)?.key ?? day.key)
  }
  return (
    <>
      <div className="flex min-h-8 items-center justify-between gap-2">
        <h2 className="booking-heading text-text-body">{title}</h2>
        {pages > 1 && (
          <div className="flex items-center gap-1">
            {page > 0 && (
              <Button type="button" variant="ghost" size="sm" onClick={() => turn(page - 1)}>
                Earlier
              </Button>
            )}
            {page < pages - 1 && (
              <Button type="button" variant="ghost" size="sm" onClick={() => turn(page + 1)}>
                More days
              </Button>
            )}
          </div>
        )}
      </div>
      <div className="booking-days">
        <FilterChipGroup type="single" label="Day" value={day.key} onValueChange={(v) => v && setPicked(v)}>
          {shown.map((d, i) => (
            <FilterChip key={d.key} value={d.key} disabled={!d.slots.length} aria-label={`${LONG_DAY.format(d.date)}, ${d.slots.length ? `${d.slots.length} free ${d.slots.length === 1 ? "time" : "times"}` : "no free times"}`}>
              <span className="type-meta">{WEEKDAY.format(d.date)}</span>
              <span className="booking-day-number">{i > 0 && shown[i - 1]!.date.getMonth() !== d.date.getMonth() ? MONTH_DAY.format(d.date) : d.date.getDate()}</span>
            </FilterChip>
          ))}
        </FilterChipGroup>
      </div>
      <h3 className="booking-heading text-text-body">{LONG_DAY.format(day.date)}</h3>
      {error && (
        <p role="alert" className="type-caption text-critical-text">
          {error}
        </p>
      )}
      <div className="booking-times" data-problem={error ? "" : undefined}>
        <FilterChipGroup
          type="single"
          label="Time"
          value={value === null ? null : String(value)}
          onValueChange={(v) => {
            const s = day.slots.find((x) => String(x.start) === v)
            if (s) onPick(s)
          }}
        >
          {day.slots.map((s) => (
            <FilterChip key={s.start} value={String(s.start)} aria-label={spoken(s.start, s.end)}>
              {clock(s.start)}
            </FilterChip>
          ))}
        </FilterChipGroup>
      </div>
    </>
  )
}

/** No day has a free time. */
function NoTimes({ host }: { host: string }) {
  return <EmptyState size="sm" icon="calendar" title="No free times right now" body={`New times open every day. Check back tomorrow, or reply to ${host}.`} />
}

/** A step that replaces the one before it takes the focus, so a keyboard and a screen reader follow. */
function useStepFocus<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  useEffect(() => {
    ref.current?.focus()
  }, [])
  return ref
}

/**
 * A scheduling link's public page (ADR-0026, ADR-0134): pick a day and a
 * time, say who you are, and it is booked. It only ever reads the link's free
 * times and writes one booking.
 */
export function BookingPage({ token, preview = false }: { token: string; preview?: boolean }) {
  const { data, error, isPending, refetch } = useQuery({ queryKey: ["pim", "booking-page", token], queryFn: () => visitorBooking(token), retry: false, refetchOnMount: "always" })
  const [done, setDone] = useState<(Booked & { email: string }) | null>(null)
  // Booked: this page becomes the booking's own (ADR-0031), so a reload or a kept tab still opens it.
  if (done) return <ManageBookingPage token={token} code={done.code} preview={preview} fresh={done} about={data} />
  if (error || (!isPending && !data)) return <Inactive preview={preview} />
  return (
    <Visitor preview={preview} about={data}>
      {!data ? <Loading what="Loading free times…" /> : data.slots.length ? <BookForm token={token} slots={data.slots} onBooked={setDone} onTaken={() => void refetch()} /> : <NoTimes host={data.host} />}
    </Visitor>
  )
}

function BookForm({ token, slots, onBooked, onTaken }: { token: string; slots: TimeSlot[]; onBooked: (b: Booked & { email: string }) => void; onTaken: () => void }) {
  const phone = useAppFrame().phone
  const [pick, setPick] = useState<TimeSlot | null>(null)
  // The time last picked, so Change opens on its day.
  const [last, setLast] = useState<number | null>(null)
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<{ field: "name" | "email" | null; text: string } | null>(null)
  const [gone, setGone] = useState<number | null>(null)
  const fields = useFieldCheck({
    name: !name.trim() && "Add your name.",
    email: !email.trim() ? "Add your email address." : !isEmail(email) && NOT_EMAIL,
  })
  const submit = async () => {
    if (!fields.check() || !pick) return
    setBusy(true)
    setProblem(null)
    setGone(null)
    try {
      onBooked({ ...(await visitorBook(token, { start: pick.start, name, email, note: note || null })), email: email.trim() })
    } catch (e) {
      if (taken(e)) {
        // Someone else took it first: back to the times, which load again without it. What was typed stays.
        setGone(pick.start)
        setPick(null)
        onTaken()
      } else {
        const text = capital(message(e))
        setProblem({ field: /email/i.test(text) ? "email" : /name/i.test(text) ? "name" : null, text })
      }
    } finally {
      setBusy(false)
    }
  }
  if (!pick)
    return (
      <section className="flex flex-col gap-5" aria-label="Free times">
        {gone !== null && <Banner size="compact" tone="critical" body={`Someone just took ${clock(gone)}. Pick another time.`} />}
        <Times
          key={last ?? "first"}
          title="Pick a day"
          slots={gone === null ? slots : slots.filter((s) => s.start !== gone)}
          value={last}
          onPick={(s) => {
            setPick(s)
            setLast(s.start)
          }}
        />
      </section>
    )
  return (
    <form
      className="flex flex-col gap-5"
      aria-label="Your details"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
        focusFirstProblem(e.currentTarget)
      }}
    >
      <TimeBar start={pick.start} end={pick.end} onChange={() => setPick(null)} />
      <TextField autoFocus label="Your name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" error={fields.error("name") ?? (problem?.field === "name" ? problem.text : undefined)} />
      <TextField label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" error={fields.error("email") ?? (problem?.field === "email" ? problem.text : undefined)} />
      <TextField multiline minRows={3} label="Anything to share first? (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
      {problem && !problem.field && <Banner size="compact" tone="critical" body={problem.text} />}
      <div className="flex justify-end">
        <Button type="submit" size={phone ? "lg" : "default"} block={phone} loading={busy}>
          Book it
        </Button>
      </div>
    </form>
  )
}

/**
 * A booking's own page (ADR-0031, ADR-0134), opened by its private code, and
 * what a visitor sees right after booking: the time, and changing or
 * canceling it. No sign-in: the code is the key, and it opens this one
 * booking only.
 */
export function ManageBookingPage({ token, code, preview = false, fresh, about }: { token: string; code: string; preview?: boolean; /** Just booked on this page. */ fresh?: Booked & { email: string }; about?: About }) {
  const { data, error, isPending, refetch } = useQuery({ queryKey: ["pim", "managed-booking", token, code], queryFn: () => visitorManaged(token, code), retry: false, refetchOnMount: "always" })
  const [moving, setMoving] = useState(false)
  useEffect(() => {
    if (fresh && !preview) history.replaceState(null, "", `/book/${token}/b/${code}`)
  }, [fresh, preview, token, code])
  if (error || (!isPending && !data)) return <Inactive preview={preview} />
  const shown = about ?? (data && { title: data.title, host: data.host, minutes: Math.round((data.end - data.start) / 60) })
  return (
    <Visitor preview={preview} about={shown} lead={moving || !data}>
      {data ? <Manage token={token} code={code} data={data} fresh={fresh} moving={moving} setMoving={setMoving} refetch={refetch} /> : <Loading what="Loading your booking…" />}
    </Visitor>
  )
}

function Manage({
  token,
  code,
  data,
  fresh,
  moving,
  setMoving,
  refetch,
}: {
  token: string
  code: string
  data: ManagedBooking
  fresh?: Booked & { email: string }
  moving: boolean
  setMoving: (on: boolean) => void
  refetch: () => Promise<unknown>
}) {
  const phone = useAppFrame().phone
  const confirm = useConfirm()
  const [moved, setMoved] = useState(false)
  const { copied, copy } = useCopy({ what: "link", label: "Your booking's link" })
  const cancel = () =>
    void confirm.ask({
      title: "Cancel this booking?",
      description: `${data.title}, ${LONG_WEEKDAY.format(data.start * 1000)} at ${clock(data.start)}. ${data.host} will see it's off.`,
      confirmLabel: "Cancel booking",
      cancelLabel: "Keep it",
      run: async () => {
        await visitorChange(token, code, { action: "cancel" })
        setMoved(false)
        await refetch()
      },
    })

  if (moving)
    return (
      <Move
        token={token}
        code={code}
        data={data}
        refetch={refetch}
        onDone={(did) => {
          setMoved(did)
          setMoving(false)
        }}
      />
    )

  const [title, line] = data.cancelled
    ? ["This booking is canceled", `${data.title} with ${data.host}.`]
    : [data.past ? "This booking has started" : moved ? "Your booking moved" : "You're booked", `${data.title} with ${data.host}.${fresh && !moved ? (fresh.invited ? ` An invitation is on its way to ${fresh.email}.` : ` It's in ${data.host}'s calendar.`) : ""}`]
  const spent = data.movesLeft === 0
  return (
    <section className="flex flex-col gap-5" aria-label="Your booking" data-slot="booking-booked">
      <BookedHead key={title} title={title} line={line} done={!data.cancelled && !data.past} />
      <div data-off={data.cancelled || undefined}>
        <TimeBar start={data.start} end={data.end} before={data.cancelled ? "Was:" : undefined} />
      </div>
      {!data.cancelled && data.past && <p className="type-body text-text-secondary">It can't be changed here. Write to {data.host} instead.</p>}
      {!data.cancelled && !data.past && (
        <>
          <div className="booking-choices" role="group" aria-label="Change this booking">
            <Button variant="secondary" size={phone ? "lg" : "default"} block={phone} onClick={() => setMoving(true)} disabled={spent} disabledReason={spent ? `It has moved as often as it can. Write to ${data.host}.` : undefined}>
              Change the time
            </Button>
            <Button variant="ghost" size={phone ? "lg" : "default"} block={phone} onClick={cancel}>
              Cancel booking
            </Button>
          </div>
          {fresh &&
            (fresh.invited ? (
              <p className="type-meta text-text-secondary">The invitation has a private link, so you can change or cancel later.</p>
            ) : (
              <p className="type-meta text-text-secondary">
                Keep this booking's private link to change or cancel later.{" "}
                <Button variant="link" size="inline" onClick={() => void copy(`${location.origin}/book/${token}/b/${code}`)}>
                  {copied ? "Copied" : "Copy link"}
                </Button>
              </p>
            ))}
        </>
      )}
      {confirm.question()}
    </section>
  )
}

function BookedHead({ title, line, done }: { title: string; line: string; done: boolean }) {
  const ref = useStepFocus<HTMLDivElement>()
  return (
    <div ref={ref} tabIndex={-1} role="status" className="flex flex-col gap-2.5 outline-none">
      {done && (
        <span className="booking-done" aria-hidden>
          <Icon name="checkmark" />
        </span>
      )}
      <h1 className="type-title text-text-body">{title}</h1>
      <p className="type-body text-text-secondary">{line}</p>
    </div>
  )
}

/** Picking another time: the one it has now stays in sight, and the button says the new one. */
function Move({ token, code, data, refetch, onDone }: { token: string; code: string; data: ManagedBooking; refetch: () => Promise<unknown>; onDone: (moved: boolean) => void }) {
  const phone = useAppFrame().phone
  const [pick, setPick] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const ref = useStepFocus<HTMLElement>()
  const picked = pick !== null && data.slots.some((s) => s.start === pick) ? pick : null
  const fields = useFieldCheck({ time: picked === null && "Pick a time." })
  const move = async () => {
    if (!fields.check() || picked === null) return ref.current ? focusFirstProblem(ref.current) : undefined
    setBusy(true)
    setProblem(null)
    try {
      await visitorChange(token, code, { action: "reschedule", start: picked })
      await refetch()
      onDone(true)
    } catch (e) {
      setProblem(taken(e) ? `Someone just took ${clock(picked)}. Pick another time.` : capital(message(e)))
      setPick(null)
      void refetch()
    } finally {
      setBusy(false)
    }
  }
  const day = picked === null ? null : fromSecs(picked)
  return (
    <section ref={ref} tabIndex={-1} className="flex flex-col gap-5 outline-none" aria-label="New times">
      <TimeBar start={data.start} end={data.end} before="Now:" />
      {problem && <Banner size="compact" tone="critical" body={problem} />}
      {data.slots.length ? <Times title="Pick a new time" slots={data.slots} value={picked} onPick={(s) => setPick(s.start)} error={fields.error("time")} /> : <NoTimes host={data.host} />}
      <div className="booking-choices" data-end="">
        <Button variant="ghost" size={phone ? "lg" : "default"} block={phone} onClick={() => onDone(false)} disabled={busy}>
          Keep the old time
        </Button>
        {data.slots.length > 0 && (
          <Button size={phone ? "lg" : "default"} block={phone} loading={busy} onClick={() => void move()}>
            {day ? `Move to ${sameDay(day, fromSecs(data.start)) ? "" : `${WEEKDAY.format(day)}, `}${clock(picked!)}` : "Move"}
          </Button>
        )}
      </div>
    </section>
  )
}
