import { useState, type KeyboardEvent } from "react"

import { useUi, type EventEditorState } from "@/app/ui-store"
import { DatePicker } from "@/components/date-picker"
import { FormLayer, FormLayerForm } from "@/components/editor-frame"
import { RecipientField } from "@/components/recipient-field"
import { hasWrongAddress } from "@/components/recipients"
import { ZonePicker } from "@/components/zone-picker"
import { AdaptiveMenuCheckboxItem, AdaptiveMenuRadioGroup, AdaptiveMenuRadioItem, Banner, Button, Checkbox, Icon, TextField, toast, useAppFrame } from "@unicron/ui"
import { useAccounts, useCollections, usePimAction } from "@/core/queries"
import type { EventInput, Repeat } from "@/core/types"
import { useLeaveGuard } from "@/lib/leave-guard"
import { useFieldCheck } from "@/lib/field-check"
import { meetingLink } from "@/lib/meeting-info"
import { calendarSwatches, swatchSquare } from "@/lib/swatches"

import { shortDate } from "@/lib/when"

import { formatRecipients, parseRecipients } from "../mail/format"
import { PickedValue, SettingCard, SettingRow, SettingSwitch } from "../settings/setting-card"
import { addDays, clock, dateInput, dayLabel, deviceTimeZone, folio, fromInputs, secs, timeInput } from "./dates"
import { EventLine, TypedLine, PickLine, ValueLine } from "./event-lines"
import { FindATime, FindATimeSheet } from "./find-a-time"
import { parseQuickAdd, type QuickEvent } from "./quick-add"
import { REMINDER_PRESETS, reminderLabel, travelLabel } from "./reminders"
import { meetingService } from "./meeting"
import { deviceZone, zoneLabel, zonedDate, zonedInput } from "./zones"

/** A fresh Jitsi room: unguessable, readable in a link. */
function jitsiRoom() {
  const bytes = crypto.getRandomValues(new Uint8Array(9))
  const id = Array.from(bytes, (b) => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31]).join("")
  return `https://meet.jit.si/Vale-${id.slice(0, 3)}-${id.slice(3, 6)}-${id.slice(6)}`
}

/** Minutes; how long getting there takes, blocked out before the start (brief C3: 5 to 120). */
const TRAVEL_PRESETS = [5, 10, 15, 20, 30, 45, 60, 90, 120]

const REPEAT_LABELS: [Repeat, string][] = [
  ["none", "Never"],
  ["daily", "Every day"],
  ["weekly", "Every week"],
  ["monthly", "Every month"],
  ["yearly", "Every year"],
]

/** Mounted once at the app root; opens whenever `useUi().eventEditor` is set. */
export function EventEditor() {
  const state = useUi((s) => s.eventEditor)
  const close = useUi((s) => s.closeEventEditor)
  return (
    <FormLayer open={state !== null} onClose={close} lines>
      {state && <EventForm key={JSON.stringify(state)} state={state} onDone={close} />}
    </FormLayer>
  )
}

/** Splits "2026-10-14T09:30" (or a date) into the form's date and time fields. */
function split(s: string | undefined, fallback: Date) {
  if (!s) return { date: dateInput(fallback), time: timeInput(fallback) }
  const [date, time] = s.split("T")
  return { date: date!, time: time?.slice(0, 5) ?? timeInput(fallback) }
}

function nextHalfHour() {
  const d = new Date()
  d.setMinutes(d.getMinutes() < 30 ? 30 : 60, 0, 0)
  return d
}

const spokenDate = (name: string, value: string) => `${name}, ${fromInputs(value).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}`

/** A day as a small box that opens the month grid: "Wed, Nov 25", and on a phone "Nov 25". */
function DateBox({ name, value, onPick, min }: { name: string; value: string; onPick: (date: string) => void; min?: string }) {
  const phone = useAppFrame().phone
  const d = fromInputs(value)
  return (
    <DatePicker
      title={name}
      value={value}
      onPick={onPick}
      min={min}
      trigger={
        <Button type="button" variant="secondary" size={phone ? "default" : "sm"} aria-label={spokenDate(name, value)}>
          {phone ? shortDate(d) : folio(d)}
        </Button>
      }
    />
  )
}

/** A time beside it: the platform's own time input. */
const TimeBox = ({ name, value, onTime }: { name: string; value: string; onTime: (t: string) => void }) => (
  <span className="when-time">
    <TextField type="time" aria-label={name} value={value} onChange={(ev) => ev.target.value && onTime(ev.target.value)} />
  </span>
)

/** What quick add read from the title, as a card's mono line would say it: "Lunch with Ana · Tomorrow 13:00 · Bricks Cafe". */
const quickRead = (q: QuickEvent) => [q.title, q.allDay ? dayLabel(q.start) : `${dayLabel(q.start)} ${clock(secs(q.start))}`, q.location].filter(Boolean).join(" · ")

/**
 * The event form (ADR-0137) in the form layer. On a desktop it is one window
 * of lines that needs no scrolling: the title, then when, who, where, and
 * three values to pick. A phone has the same as fields and cards. Travel time
 * and the time zone stand behind one button, since few events need them; an
 * event that has either opens with them showing.
 * A new event's title reads a sentence (ADR-0099): the line under it says
 * what it read, and Use this fills the times and the place.
 */
function EventForm({ state, onDone }: { state: EventEditorState; onDone: () => void }) {
  const phone = useAppFrame().phone
  const { initial, eventId, guestOf } = state
  const scope = state.scope ?? "all"
  const single = eventId !== undefined && scope === "this"
  const series = eventId !== undefined && !!initial.repeat && initial.repeat !== "none"
  const { data: calendars = [], isPending: calendarsPending } = useCollections("calendar")
  const { data: accounts = [] } = useAccounts()
  const writable = calendars.filter((c) => c.writable)
  const save = usePimAction((c, input: EventInput) => (eventId ? c.updateEvent(eventId, input, scope, state.occurrence ?? null) : c.createEvent(input)))
  const [reminders, setReminders] = useState<number[]>(initial.reminders ?? [])
  const [guests, setGuests] = useState(formatRecipients(initial.attendees ?? []))

  const startDefault = nextHalfHour()
  const s = split(initial.start, startDefault)
  const e = split(initial.end, new Date(startDefault.getTime() + 3_600_000))
  const [title, setTitle] = useState(initial.title ?? "")
  const [location, setLocation] = useState(initial.location ?? "")
  const [notes, setNotes] = useState(initial.notes ?? "")
  const [allDay, setAllDay] = useState(initial.allDay ?? false)
  const [startDate, setStartDate] = useState(s.date)
  const [startTime, setStartTime] = useState(s.time)
  // All-day ends are exclusive in iCalendar; people think in the last day.
  const [endDate, setEndDate] = useState(initial.allDay && initial.end ? dateInput(addDays(fromInputs(e.date), -1)) : e.date)
  const [endTime, setEndTime] = useState(e.time)
  const [repeat, setRepeat] = useState<Repeat>(initial.repeat ?? "none")
  const [zone, setZone] = useState(initial.timeZone ?? deviceTimeZone())
  const [travel, setTravel] = useState(initial.travel ?? 0)
  const [chosen, setCalendarId] = useState(initial.calendarId ?? "")
  const calendarId = chosen || writable[0]?.id || ""
  const calendar = calendars.find((c) => c.id === calendarId)
  const [error, setError] = useState<string | null>(null)
  const [finding, setFinding] = useState(false)
  const [more, setMore] = useState((initial.travel ?? 0) > 0 || (!!initial.timeZone && initial.timeZone !== deviceZone()))
  const fields = useFieldCheck({ title: !title.trim() && "Add a title." })
  // Quick add reads the title until a time is changed by hand (brief C4).
  const [timesByHand, setTimesByHand] = useState(false)
  // Closing asks first once a value differs from when the form opened (ADR-0087).
  const values = JSON.stringify([title, location, notes, allDay, startDate, startTime, endDate, endTime, repeat, zone, travel, chosen, reminders, guests])
  const [opened] = useState(values)
  useLeaveGuard(values !== opened)
  // A call link pasted into the location or notes (an invitation's text, say).
  const found = meetingLink(location, notes)
  const quick = !eventId && !timesByHand ? parseQuickAdd(title) : null
  const read = quick?.dated ? quick : null

  // Moving the start keeps the length, like every calendar app.
  const moveStart = (date: string, time: string) => {
    const before = fromInputs(startDate, startTime)
    const after = fromInputs(date, time)
    const end = new Date(fromInputs(endDate, endTime).getTime() + (after.getTime() - before.getTime()))
    setStartDate(date)
    setStartTime(time)
    setEndDate(dateInput(end))
    setEndTime(timeInput(end))
    setTimesByHand(true)
  }
  // An end before the start on the same day is the next day: 10 PM to 1 AM.
  const moveEnd = (time: string) => {
    setEndTime(time)
    setTimesByHand(true)
    if (endDate === startDate && time <= startTime) setEndDate(dateInput(addDays(fromInputs(startDate), 1)))
    else if (endDate === dateInput(addDays(fromInputs(startDate), 1)) && time > startTime) setEndDate(startDate)
  }
  const takeRead = (q: QuickEvent) => {
    setTitle(q.title)
    setAllDay(q.allDay)
    setStartDate(dateInput(q.start))
    setStartTime(timeInput(q.start))
    // The parser's all-day end is the day after; the form shows the last day.
    setEndDate(dateInput(q.allDay ? addDays(q.end, -1) : q.end))
    setEndTime(timeInput(q.end))
    if (q.location) setLocation(q.location)
  }

  const submit = async () => {
    setError(null)
    // No calendar to save in already says so at the top; the form puts focus there.
    if (!fields.check() || !calendarId) return
    // A guest that is not an address: the field says so; nothing is saved until it is fixed or removed.
    if (!guestOf && !single && hasWrongAddress(guests)) return
    const input: EventInput = {
      calendarId,
      title: title.trim(),
      location: location.trim() || null,
      notes: notes.trim() || null,
      allDay,
      start: allDay ? startDate : `${startDate}T${startTime}`,
      end: allDay ? dateInput(addDays(fromInputs(endDate), 1)) : `${endDate}T${endTime}`,
      timeZone: allDay ? deviceTimeZone() : zone,
      travel: allDay ? 0 : travel,
      // One occurrence doesn't repeat; the series keeps its rule.
      repeat: single ? "none" : repeat,
      reminders,
      // Guests belong to the organizer; one-occurrence edits keep the series' list.
      attendees: guestOf || single ? undefined : parseRecipients(guests),
    }
    try {
      await save.mutateAsync(input)
      toast.success(eventId ? `Updated ${input.title}` : `Added ${input.title}`)
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }
  // Enter in a one-line field does not save (brief C4); ⌘ or Ctrl + Enter does, through the form layer.
  const noEnter = (ev: KeyboardEvent<HTMLFormElement>) => {
    if (ev.key === "Enter" && !ev.metaKey && !ev.ctrlKey && ev.target instanceof HTMLInputElement) ev.preventDefault()
  }

  const accountName = (id: string | null) => (id ? (accounts.find((a) => a.id === id)?.displayName ?? "Account") : "On this device")
  const groups = [...new Set(writable.map((c) => c.accountId))]
  const swatches = calendarSwatches(calendars)

  // One notice at the top: which events change, and whose event it is.
  const scopeNote = series ? (scope === "this" ? "Changes apply to this event only." : scope === "following" ? "Changes apply to this and following events." : "Changes apply to every event in this series.") : null
  const guestNote = guestOf ? `${guestOf} organizes this event. Your changes stay on your calendar.` : null
  const notice = [scopeNote, guestNote].filter(Boolean).join(" ")
  const noCalendar = !calendarsPending && writable.length === 0
  const invites = !guestOf && !single
  const invited = invites && parseRecipients(guests).length > 0
  // The button says that invitations go out. What it can't say stands under the guests: that none can.
  const canInvite = !!calendar?.accountId
  const inviteNote = invited && calendar && !canInvite ? "Invitations need a calendar on a mail account." : undefined

  const at = zonedDate(startDate, startTime, zone)
  const until = zonedDate(endDate, endTime, zone)
  const zoneValid = !Number.isNaN(at.getTime()) && !Number.isNaN(until.getTime())
  const leaveAt = zoneValid && travel > 0 ? clock(secs(at) - travel * 60) : null
  const what = eventId ? "Edit event" : "New event"
  const minutes = Math.round((fromInputs(endDate, endTime).getTime() - fromInputs(startDate, startTime).getTime()) / 60_000) || 60

  const findable = !allDay && !guestOf
  const takeTime = (from: Date, to: Date) => {
    // Free times are instants; write them as the event's own zone's clock.
    const [sd, st] = zonedInput(from.getTime() / 1000, zone).split("T")
    const [ed, et] = zonedInput(to.getTime() / 1000, zone).split("T")
    setStartDate(sd!)
    setStartTime(st!)
    setEndDate(ed!)
    setEndTime(et!)
    setTimesByHand(true)
  }
  const find = { date: startDate, minutes, guests: invited, onPick: takeTime }

  const top = (
    <>
      {notice && <Banner size="compact" tone="info" body={notice} />}
      {noCalendar && (
        <Banner
          data-problem=""
          size="compact"
          tone="critical"
          title="No calendar you can write to."
          action={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                onDone()
                useUi.getState().openSettings("accounts")
              }}
            >
              Open accounts
            </Button>
          }
        />
      )}
    </>
  )
  const titleField = (
    <TextField
      label="Title"
      placeholder={phone ? undefined : "Title"}
      value={title}
      onChange={(ev) => setTitle(ev.target.value)}
      data-form-focus=""
      error={fields.error("title")}
      helper={
        read ? (
          <span className="flex flex-wrap items-center gap-x-2" data-slot="quick-read">
            <span>{quickRead(read)}</span>
            <Button type="button" variant="ghost" size="xs" onClick={() => takeRead(read)}>
              Use this
            </Button>
          </span>
        ) : undefined
      }
    />
  )
  const guestsField = <RecipientField id="event-guests" label="Guests" value={guests} onChange={setGuests} placeholder="Name or email" />
  const guestsNote = inviteNote && (
    <p className="type-caption text-text-secondary" data-slot="invite-note">
      {inviteNote}
    </p>
  )
  // A Jitsi room needs no account and no sign-up: anyone with the link joins (ADR-0030).
  const addCall = !found && (
    <Button type="button" variant={phone ? "link" : "ghost"} size="sm" aria-label="Add video call" onClick={() => setLocation(location.trim() ? `${location.trim()} · ${jitsiRoom()}` : jitsiRoom())}>
      {phone ? (
        "Video call"
      ) : (
        <>
          <Icon name="video" /> Add video call
        </>
      )}
    </Button>
  )
  const whereField = <TextField label="Where" value={location} onChange={(ev) => setLocation(ev.target.value)} helper={found ? `${meetingService(found)} call. Join shows on the event.` : undefined} trailing={(phone && addCall) || undefined} />
  const notesField = <TextField label="Notes" multiline minRows={phone ? 3 : 2} placeholder={phone ? undefined : "Add notes"} value={notes} onChange={(ev) => setNotes(ev.target.value)} />
  const picks = (
    <>
      {!single && (
        <PickLine name="Calendar" value={calendar?.name ?? "None"} mark={<Square name={swatchSquare(calendar ? swatches.get(calendar.id) : null)} />}>
          {groups.map((g) => (
            <AdaptiveMenuRadioGroup key={g ?? "local"} label={accountName(g)} value={calendarId} onValueChange={setCalendarId}>
              {writable
                .filter((c) => c.accountId === g)
                .map((c) => (
                  <AdaptiveMenuRadioItem key={c.id} value={c.id}>
                    {c.name}
                  </AdaptiveMenuRadioItem>
                ))}
            </AdaptiveMenuRadioGroup>
          ))}
        </PickLine>
      )}
      {/* An event may have more than one alert, so this menu stays open. */}
      <PickLine name="Alert" value={reminders.length ? reminders.map((m) => reminderLabel(m, allDay)).join(", ") : "None"}>
        {[...new Set([...REMINDER_PRESETS, ...reminders])]
          .sort((a, b) => a - b)
          .map((m) => (
            <AdaptiveMenuCheckboxItem key={m} checked={reminders.includes(m)} onCheckedChange={(on) => setReminders(on ? [...reminders, m].sort((a, b) => a - b) : reminders.filter((x) => x !== m))}>
              {reminderLabel(m, allDay)}
            </AdaptiveMenuCheckboxItem>
          ))}
      </PickLine>
      {!single && (
        <PickLine name="Repeat" value={repeat === "custom" ? "Custom (kept as is)" : (REPEAT_LABELS.find(([v]) => v === repeat)?.[1] ?? "Never")}>
          <AdaptiveMenuRadioGroup value={repeat} onValueChange={(v) => setRepeat(v as Repeat)}>
            {REPEAT_LABELS.map(([v, l]) => (
              <AdaptiveMenuRadioItem key={v} value={v}>
                {l}
              </AdaptiveMenuRadioItem>
            ))}
            {initial.repeat === "custom" && <AdaptiveMenuRadioItem value="custom">Custom (kept as is)</AdaptiveMenuRadioItem>}
          </AdaptiveMenuRadioGroup>
        </PickLine>
      )}
    </>
  )
  const moreLines = more && !allDay && (
    <>
      <PickLine name="Travel" value={travel ? travelLabel(travel) : "None"} note={leaveAt ? `Leave at ${leaveAt}. You get an alert then.` : undefined}>
        <AdaptiveMenuRadioGroup value={String(travel)} onValueChange={(v) => setTravel(Number(v))}>
          <AdaptiveMenuRadioItem value="0">None</AdaptiveMenuRadioItem>
          {[...new Set([...TRAVEL_PRESETS, ...(travel ? [travel] : [])])]
            .sort((a, b) => a - b)
            .map((m) => (
              <AdaptiveMenuRadioItem key={m} value={String(m)}>
                {travelLabel(m)}
              </AdaptiveMenuRadioItem>
            ))}
        </AdaptiveMenuRadioGroup>
      </PickLine>
      <ValueLine
        name="Time zone"
        note={
          zone !== deviceZone() && zoneValid ? (
            <span data-slot="zone-note">{`${folio(at)}, ${clock(secs(at))} – ${at.toDateString() === until.toDateString() ? "" : `${folio(until)}, `}${clock(secs(until))} your time`}</span>
          ) : undefined
        }
        value={
          // Every zone, found by typing: "Yours" first (ADR-0088).
          <ZonePicker
            value={zone}
            onPick={(z) => setZone(z ?? deviceZone())}
            at={zoneValid ? at : undefined}
            align={phone ? "end" : "start"}
            trigger={
              <Button type="button" variant="ghost" size="sm" aria-label={`Time zone, ${zoneLabel(zone, zoneValid ? at : undefined)}`} data-slot="event-zone">
                <PickedValue>{zoneLabel(zone, zoneValid ? at : undefined)}</PickedValue>
              </Button>
            }
          />
        }
      />
    </>
  )
  // One day is enough for most events. An event over several days, or all day, says the last one too.
  const spans = allDay || endDate !== startDate
  const layer = {
    title: title.trim() || what,
    phoneKind: true,
    primary: { label: invited && canInvite ? "Save and invite" : "Save event", loading: save.isPending },
    error,
    onSubmit: () => void submit(),
    onKeyDown: noEnter,
  }

  if (phone)
    return (
      <FormLayerForm overline={calendar ? `${what} · ${calendar.name}` : what} {...layer}>
        <div className="flex flex-col gap-5 pb-4" data-slot="event-form">
          {top}
          {titleField}
          <SettingCard label="When">
            <SettingSwitch label="All day" checked={allDay} onChange={setAllDay} />
            <SettingRow label="Starts">
              <span className="when-boxes">
                <DateBox name="Start date" value={startDate} onPick={(d) => moveStart(d, startTime)} />
                {!allDay && <TimeBox name="Start time" value={startTime} onTime={(t) => moveStart(startDate, t)} />}
              </span>
            </SettingRow>
            <SettingRow label="Ends">
              <span className="when-boxes">
                <DateBox name="End date" value={endDate} min={startDate} onPick={(d) => (setEndDate(d), setTimesByHand(true))} />
                {!allDay && <TimeBox name="End time" value={endTime} onTime={moveEnd} />}
              </span>
            </SettingRow>
            {findable && (
              <div className="px-4 pb-4">
                <Button type="button" variant="secondary" size="lg" block onClick={() => setFinding(true)}>
                  <Icon name="time" /> Find a time
                </Button>
              </div>
            )}
          </SettingCard>
          {invites && (
            <div className="flex flex-col gap-1">
              {guestsField}
              {guestsNote}
            </div>
          )}
          {whereField}
          <SettingCard label="Details">
            {picks}
            {!allDay && (more ? moreLines : <SettingRow label="Travel time, time zone" onOpen={() => setMore(true)} />)}
          </SettingCard>
          {notesField}
        </div>
        <FindATimeSheet open={finding} onClose={() => setFinding(false)} {...find} />
      </FormLayerForm>
    )

  const findButton = findable && (
    <Button type="button" variant="ghost" size="sm" aria-expanded={finding} onClick={() => setFinding(!finding)}>
      <Icon name="time" /> Find a time
    </Button>
  )
  return (
    <FormLayerForm
      overline={what}
      {...layer}
      headerActions={<></>}
      footerStart={
        !allDay && (
          <Button type="button" variant="ghost" aria-expanded={more} onClick={() => setMore(!more)}>
            Travel time, time zone
          </Button>
        )
      }
    >
      <div className="event-lines" data-slot="event-form">
        {(notice || noCalendar) && <div className="event-notices">{top}</div>}
        <TypedLine kind="title">{titleField}</TypedLine>
        <EventLine
          name="When"
          end={
            <label className="flex shrink-0 items-center gap-2 type-ui text-text-secondary">
              <Checkbox checked={allDay} onCheckedChange={(on) => setAllDay(on === true)} />
              All day
            </label>
          }
        >
          <span className="when-boxes" role="group" aria-label="Starts">
            <DateBox name="Start date" value={startDate} onPick={(d) => moveStart(d, startTime)} />
            {!allDay && <TimeBox name="Start time" value={startTime} onTime={(t) => moveStart(startDate, t)} />}
          </span>
          <span className="type-ui text-text-secondary">to</span>
          <span className="when-boxes" role="group" aria-label="Ends">
            {spans && <DateBox name="End date" value={endDate} min={startDate} onPick={(d) => (setEndDate(d), setTimesByHand(true))} />}
            {!allDay && <TimeBox name="End time" value={endTime} onTime={moveEnd} />}
          </span>
          {!invites && findButton}
        </EventLine>
        {finding && findable && <FindATime {...find} />}
        {invites && (
          <TypedLine end={findButton}>
            {guestsField}
          </TypedLine>
        )}
        {guestsNote && <div className="event-line-under">{guestsNote}</div>}
        <TypedLine end={addCall}>{whereField}</TypedLine>
        {picks}
        {moreLines}
        {more && !allDay && !spans && (
          <EventLine name="Last day">
            <DateBox name="End date" value={endDate} min={startDate} onPick={(d) => (setEndDate(d), setTimesByHand(true))} />
          </EventLine>
        )}
        <TypedLine kind="notes">{notesField}</TypedLine>
      </div>
    </FormLayerForm>
  )
}

/** A calendar's color before its name. */
function Square({ name }: { name: string | null }) {
  return name ? <span className={name} aria-hidden data-slot="swatch" /> : null
}
