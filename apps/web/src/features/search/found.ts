import { useUi } from "@/app/ui-store"
import { useAccounts } from "@/core/queries"
import type { ContactSummary, MessageSummary, NoteSummary, Occurrence } from "@/core/types"
import { rowTime } from "@/features/mail/row-time"
import { rowTime as noteTime } from "@/features/notes/note-meta"
import { useNowSecs } from "@/hooks/use-now"
import { useSettled } from "@/hooks/use-settled"
import { clockTime } from "@/lib/when"
import type { IconName } from "@unicron/ui"

import { useContactResults, useEventResults, useMailResults, useNoteResults, type Results } from "./use-results"

/** What the search dialog finds (ADR-0127): the Search page's own reads, a few rows of each kind, each as a title and one line. */
export type FoundKind = "mail" | "calendar" | "contacts" | "notes"

export const FOUND_KINDS: { id: FoundKind; label: string; icon: IconName }[] = [
  { id: "mail", label: "Mail", icon: "email" },
  { id: "calendar", label: "Events", icon: "calendar" },
  { id: "contacts", label: "Contacts", icon: "user--multiple" },
  { id: "notes", label: "Notes", icon: "notebook" },
]

/** How many rows a kind shows beside the others, and alone. The Search page has the rest. */
const PEEK = 3
const ALONE = 12
/** How long typing pauses before the dialog reads: it asks four kinds at once. */
const AFTER_MS = 120

export interface Found {
  value: string
  title: string
  detail: string
  open: () => void
}

/** "Thu, Dec 4 · 8:00 AM", or the day alone for an all-day event. */
const eventTime = (start: number, allDay: boolean) => {
  const at = new Date(start * 1000)
  const day = at.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })
  return allDay ? day : `${day} · ${clockTime(at)}`
}

/** A result as a title and one line under it: the dialog's rows, and a phone's page over every kind (ADR-0138). */
export const LINE = {
  mail: (m: MessageSummary, now: number) => ({ title: m.subject || "(no subject)", detail: `${m.from.name || m.from.email} · ${rowTime(m.date, new Date(now * 1000))}` }),
  calendar: (e: Occurrence) => ({ title: e.title, detail: eventTime(e.start, e.allDay) }),
  contacts: (c: ContactSummary) => ({ title: c.fullName, detail: [c.org !== c.fullName ? c.org : null, c.emails[0]?.value].filter(Boolean).join(" · ") }),
  notes: (n: NoteSummary) => ({ title: n.title || "New note", detail: [n.archived ? "Archive" : n.tags[0] ? `#${n.tags[0]}` : null, noteTime(n.updated)].filter(Boolean).join(" · ") }),
}

export function useFound(typed: string, kind: FoundKind | "all", member: boolean) {
  const settled = useSettled(typed, AFTER_MS)
  const query = typed === "" ? "" : settled
  const on = query !== ""
  const now = useNowSecs(60_000)
  const { data: accounts = [] } = useAccounts()
  const chosen = useUi((s) => s.mailAccount)
  const jumpTo = useUi((s) => s.jumpTo)
  const account = accounts.find((a) => a.id === chosen)?.id ?? null
  const mail = useMailResults(account, query, on)
  const events = useEventResults(query, now, on && !member)
  const people = useContactResults(query, on && !member)
  const notes = useNoteResults(query, on && !member)

  const limit = kind === "all" ? PEEK : ALONE
  const rows: Record<FoundKind, () => Found[]> = {
    mail: () =>
      mail.rows.slice(0, limit).map((m) => ({
        value: `found thread ${m.threadId}`,
        ...LINE.mail(m, now),
        open: () => jumpTo({ kind: "thread", id: m.threadId, row: m }),
      })),
    calendar: () =>
      events.rows.slice(0, limit).map((e) => ({
        value: `found event ${e.eventId} ${e.start}`,
        ...LINE.calendar(e),
        // A birthday is its person's, as on the calendar.
        open: () => jumpTo(e.contactId ? { kind: "contact", id: e.contactId } : { kind: "event", id: e.eventId, start: e.start }),
      })),
    contacts: () =>
      people.rows.slice(0, limit).map((c) => ({
        value: `found person ${c.id}`,
        ...LINE.contacts(c),
        open: () => jumpTo({ kind: "contact", id: c.id }),
      })),
    notes: () =>
      notes.rows.slice(0, limit).map((n) => ({
        value: `found note ${n.id}`,
        ...LINE.notes(n),
        open: () => jumpTo({ kind: "note", id: n.id }),
      })),
  }
  const all: Record<FoundKind, Results<unknown>> = { mail, calendar: events, contacts: people, notes }
  const shown = FOUND_KINDS.filter((k) => (member ? k.id === "mail" : kind === "all" || kind === k.id))
  const groups = on ? shown.map((k) => ({ kind: k.id, label: k.label, icon: k.icon, items: rows[k.id]() })).filter((g) => g.items.length > 0) : []
  // A chip counts once every row is in, as the Search page's do.
  const counts = Object.fromEntries(FOUND_KINDS.map((k) => [k.id, on && all[k.id].complete && !all[k.id].pending ? all[k.id].rows.length : undefined])) as Record<FoundKind, number | undefined>
  return { groups, counts }
}
