import { useQueryClient } from "@tanstack/react-query"
import { useMemo, useState, type ReactNode } from "react"

import { DemoBar } from "@/app/demo-bar"
import type { SectionSwitch } from "@/app/places"
import { useScreen } from "@/app/screen"
import { SectionNotice } from "@/app/section-notice"
import { ColumnHead } from "@/components/column-head"
import { FormLayer, FormLayerForm } from "@/components/editor-frame"
import { AppFrameDetail, AppFrameList, Button, Checkbox, EmptyState, Icon, IconButton, ListRow, Skeleton, TextField, toast, useAppFrame } from "@unicron/ui"
import { getCoreClient } from "@/core/client"
import { useNotesPrefs, useOccurrences } from "@/core/queries"
import type { NoteTask } from "@/core/types"
import { useNowSecs } from "@/hooks/use-now"
import { useFieldCheck } from "@/lib/field-check"
import { useLeaveGuard } from "@/lib/leave-guard"

import { addTask, setTaskDone } from "../notes/checklists"
import type { CardContext } from "./card-context"
import { setCalendarDay } from "./calendar-day"
import { addDays, clock, fmt, fromSecs, sameDay, secs, startOfDay } from "./dates"
import { blockOf, keyOf, openTaskForm, plannedFor, useOpenTasks, usePlanTask, useTaskForm } from "./planning"
import { TimeGrid } from "./time-grid"

const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

/**
 * Tasks (ADR-0028, ADR-0137): the open checkboxes of your notes, so an
 * intention becomes a block of time. A task stays in its note; checking it
 * here checks it there, with Undo. Each row has the task, its note, and Plan,
 * or the time it is planned for, which opens that event.
 */
export function TasksPanel({ onOpen, onPlanned }: { onOpen: (eventId: string, start: number) => void; /** A task got its block: the day beside the list goes there. */ onPlanned: (start: number) => void }) {
  const { data: tasks = [], isPending, error, refetch } = useOpenTasks()
  const { data: prefs } = useNotesPrefs()
  const now = useNowSecs()
  const { phone, split } = useAppFrame()
  const qc = useQueryClient()
  const plan = usePlanTask((_, start) => onPlanned(start))
  const [planning, setPlanning] = useState<string | null>(null)

  const check = async (t: NoteTask, done: boolean) => {
    try {
      const core = await getCoreClient()
      await setTaskDone(core, t, done, prefs?.sortChecked ?? true)
      await qc.invalidateQueries({ queryKey: ["notes"], predicate: (q) => q.queryKey[1] !== "note" })
      if (done) toast(`Done: ${t.text}`, { action: { label: "Undo", onClick: () => void check(t, false) } })
    } catch (e) {
      toast.error(message(e))
    }
  }
  const planIt = async (t: NoteTask) => {
    setPlanning(keyOf(t))
    await plan(t)
    setPlanning(null)
  }

  let body: ReactNode
  if (isPending)
    body = (
      <div className="flex flex-col gap-5 px-3" aria-hidden>
        {/* Sized by plain boxes: the library owns the bar's look (brief 4.0: two bars a row). */}
        {[0, 1, 2].map((i) => (
          <div key={i} className="grid h-12 gap-2">
            <Skeleton />
            <Skeleton />
          </div>
        ))}
      </div>
    )
  else if (error && !tasks.length) body = <EmptyState tone="critical" title="Can't load tasks." body={message(error)} actionLabel="Try again" onAction={() => void refetch()} />
  else if (!tasks.length) body = <EmptyState icon="task" title="No open tasks" body="Every open checkbox in your notes shows here." actionLabel="New task" onAction={openTaskForm} />
  else
    body = (
      <>
        <ul aria-label="Open tasks" className="flex flex-col">
          {tasks.map((t) => {
            const block = blockOf(t, now)
            return (
              <ListRow
                key={keyOf(t)}
                render={<li />}
                leading={<Checkbox checked={false} onCheckedChange={(on) => on && void check(t, true)} aria-label={`Done: ${t.text}`} />}
                title={t.text}
                meta={t.noteTitle || "Untitled note"}
                action={
                  block ? (
                    <Button variant="ghost" size="sm" onClick={() => onOpen(block.eventId, block.start)} aria-label={`Planned ${plannedFor(block.start)}, open the event`}>
                      <Icon name="calendar" size="sm" tone="muted" />
                      {`${fromSecs(block.start).toLocaleDateString(undefined, { weekday: "short" })} ${clock(block.start)}`}
                    </Button>
                  ) : (
                    <Button variant="secondary" size={phone ? "default" : "sm"} loading={planning === keyOf(t)} onClick={() => void planIt(t)} aria-label={`Plan: ${t.text}`}>
                      Plan
                    </Button>
                  )
                }
              />
            )
          })}
        </ul>
        <p className="px-3 pt-4 type-caption text-text-secondary">Every open checkbox in your notes shows here.</p>
        {/* One column has no list header to hold it, and only a phone has it in the top row. */}
        {!phone && !split && (
          <div className="px-1 pt-3">
            <Button variant="ghost" size="sm" onClick={openTaskForm}>
              <Icon name="add" /> New task
            </Button>
          </div>
        )}
      </>
    )

  return (
    <section aria-label="Tasks" className="flex flex-col" aria-busy={isPending || undefined}>
      {body}
      <NewTask />
    </section>
  )
}

/** New task: one field. It becomes a checkbox in your note "Tasks", which is made the first time. */
function NewTask() {
  const open = useTaskForm((s) => s.open)
  const close = () => useTaskForm.setState({ open: false })
  return (
    <FormLayer open={open} onClose={close}>
      {open && <NewTaskForm onDone={close} />}
    </FormLayer>
  )
}

function NewTaskForm({ onDone }: { onDone: () => void }) {
  const [text, setText] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const qc = useQueryClient()
  useLeaveGuard(text.trim() !== "")
  const fields = useFieldCheck({ text: !text.trim() && "Say what to do." })
  const submit = async () => {
    setError(null)
    if (!fields.check()) return
    setBusy(true)
    try {
      await addTask(await getCoreClient(), text)
      await qc.invalidateQueries({ queryKey: ["notes"] })
      onDone()
    } catch (e) {
      setError(message(e))
      setBusy(false)
    }
  }
  return (
    <FormLayerForm overline="New task" title="New task" primary={{ label: "Add task", loading: busy }} error={error} onSubmit={() => void submit()}>
      <TextField label="Task" data-form-focus="" value={text} onChange={(e) => setText(e.target.value)} helper="It goes in your note “Tasks”." error={fields.error("text")} />
    </FormLayerForm>
  )
}

/**
 * Tasks where there is room for two columns (ADR-0137): the list, and beside
 * it the day's hours, where a planned task stands as a dashed block. An event
 * opens in the calendar's own panel.
 */
export function TasksBesideDay({ day, ctx, switcher, layer, onOpen }: { day: Date; ctx: CardContext; switcher?: SectionSwitch["switcher"]; layer?: ReactNode; onOpen: (eventId: string, start: number) => void }) {
  const { data: tasks = [] } = useOpenTasks()
  const { data: occurrences = [], isPending } = useOccurrences(secs(day), secs(addDays(day, 1)))
  const planned = useMemo(() => new Set(tasks.flatMap((t) => (t.planned ? [t.planned.eventId] : []))), [tasks])
  const today = startOfDay(fromSecs(ctx.now))
  const refresh = useScreen((s) => s.refresh)
  const go = (d: Date) => setCalendarDay(sameDay(d, today) ? null : startOfDay(d))
  return (
    <>
      <AppFrameList aria-label="Tasks" data-scroll-root="" bleed onRefresh={refresh ?? undefined}>
        <DemoBar in="column" />
        <ColumnHead at="list" title="Tasks" switcher={switcher} actions={<IconButton icon="add" label="New task" size="icon-sm" onClick={openTaskForm} />} />
        {layer}
        <SectionNotice in="column" />
        <div className="px-2 pb-6">
          <TasksPanel onOpen={onOpen} onPlanned={(start) => go(fromSecs(start))} />
        </div>
      </AppFrameList>
      <AppFrameDetail bleed open onBack={() => undefined} aria-label={fmt.dayLong(day)}>
        <div className="flex h-full min-h-0 flex-col">
          <ColumnHead
            at="detail"
            title={fmt.dayLong(day)}
            actions={
              <div className="flex items-center gap-1" role="group" aria-label="Paging">
                <Button variant="secondary" size="sm" onClick={() => go(today)}>
                  Today
                </Button>
                <IconButton label="Previous day" icon="chevron--left" size="icon-sm" onClick={() => go(addDays(day, -1))} />
                <IconButton label="Next day" icon="chevron--right" size="icon-sm" onClick={() => go(addDays(day, 1))} />
              </div>
            }
          />
          <TimeGrid key={day.toDateString()} days={[day]} occurrences={occurrences} ctx={ctx} header={false} loading={isPending} planned={planned} fill />
        </div>
      </AppFrameDetail>
    </>
  )
}
