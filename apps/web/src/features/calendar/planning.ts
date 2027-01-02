import { useQueryClient } from "@tanstack/react-query"
import { create } from "zustand"
import { toast } from "@unicron/ui"

import { useUi } from "@/app/ui-store"
import { getCoreClient } from "@/core/client"
import { useNoteTasks } from "@/core/queries"
import type { NoteTask } from "@/core/types"

import { clock, deviceTimeZone, dateInput, folio, fromSecs, secs, timeInput } from "./dates"

/** The open checklist items across your notes (ADR-0028): Tasks lists them, and the sidebar counts them. */
export const useOpenTasks = () => useNoteTasks()

/** A task's key: its note and its place among the note's items. */
export const keyOf = (t: NoteTask) => `${t.noteId}:${t.index}`

/** "Wed, Nov 25 4:30 PM": when a task is planned, in words. */
export const plannedFor = (s: number) => `${folio(fromSecs(s))} ${clock(s)}`

/** The block a task has on the calendar, while it is not over. One that passed without the task getting done can be planned again. */
export const blockOf = (t: NoteTask, now: number) => (t.planned && (t.planned.end ?? t.planned.start) > now ? t.planned : null)

/** The new task's form (ADR-0137): its button is in the list's header, and in a phone's top row. */
export const useTaskForm = create<{ open: boolean }>(() => ({ open: false }))
export const openTaskForm = () => useTaskForm.setState({ open: true })

/** How long a task's block is, and the hours it may stand in. */
const MINUTES = 30
const HOURS = { dayStart: 8 * 60, dayEnd: 20 * 60 }

/**
 * Plan (ADR-0137): puts the task on the calendar at once, in your next free
 * half hour between 8 AM and 8 PM. Undo takes it off again; to move it, open it.
 * The task's note links to the block, which is what makes the task planned.
 */
export function usePlanTask(onPlanned: (eventId: string, start: number) => void) {
  const qc = useQueryClient()
  const refresh = () =>
    Promise.all([qc.invalidateQueries({ queryKey: ["notes"], predicate: (q) => q.queryKey[1] !== "note" }), qc.invalidateQueries({ queryKey: ["pim"] })])
  return async (task: NoteTask) => {
    try {
      const core = await getCoreClient()
      const writable = (await core.listCollections("calendar")).filter((c) => c.writable && !c.id.startsWith("interesting:"))
      const calendar = writable.find((c) => !c.hidden) ?? writable[0]
      if (!calendar) {
        toast.error("No calendar takes new events.", { action: { label: "Open accounts", onClick: () => useUi.getState().openSettings("accounts") } })
        return
      }
      const [slot] = await core.findTimes({ from: secs(new Date()), minutes: MINUTES, ...HOURS, weekdaysOnly: false, limit: 1 })
      if (!slot) {
        toast.error("Nothing is free in the next two weeks between 8 AM and 8 PM.")
        return
      }
      const [from, to] = [fromSecs(slot.start), fromSecs(slot.end)]
      const e = await core.createEvent({
        calendarId: calendar.id,
        title: task.text,
        notes: `From your note “${task.noteTitle || "Untitled note"}”.`,
        start: `${dateInput(from)}T${timeInput(from)}`,
        end: `${dateInput(to)}T${timeInput(to)}`,
        allDay: false,
        timeZone: deviceTimeZone(),
        repeat: "none",
      })
      const link = await core.noteLinkFor({ kind: "event", id: e.eventId })
      const before = link ? (await core.getNote(task.noteId)).links : []
      if (link) await core.setNoteMeta(task.noteId, { links: [...before, link] })
      await refresh()
      onPlanned(e.eventId, e.start)
      const undo = async () => {
        try {
          await core.deleteEvent(e.eventId, null, "all")
          if (link) await core.setNoteMeta(task.noteId, { links: (await core.getNote(task.noteId)).links.filter((l) => !(l.kind === link.kind && l.key === link.key)) })
          await refresh()
        } catch (err) {
          toast.error(err instanceof Error ? err.message : String(err))
        }
      }
      toast(`Planned for ${plannedFor(e.start)}`, { action: { label: "Undo", onClick: () => void undo() } })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err))
    }
  }
}
