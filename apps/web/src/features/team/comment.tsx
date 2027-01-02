import { useId, useState } from "react"

import { IconButton, InitialTile, TextField } from "@unicron/ui"
import { focusFirstProblem, useFieldCheck } from "@/lib/field-check"

import { initials } from "../mail/format"
import { rowTime } from "../mail/row-time"

/** One comment or team note, as the list below draws it. */
export interface CommentItem {
  id: string
  author: string
  /** The person reading wrote it: it reads "You". */
  mine: boolean
  /** Unix seconds. */
  at: number
  text: string
  /** The person reading may delete it: their own, or anyone's for a shared inbox's owner. */
  deletable: boolean
}

/**
 * A comment (contract 5.1b #58, app-level in Vale until Unicron has one; ADR-0136): the writer's face,
 * their name and the time on one line, the words under them, and Delete where the reader may take it back.
 */
function CommentRow({ comment: c, onDelete }: { comment: CommentItem; onDelete?: () => void }) {
  return (
    <li className="flex gap-3" data-role="team-comment" aria-label={`Comment from ${c.mine ? "you" : c.author}`}>
      <InitialTile size="s" initials={initials({ name: c.author, email: c.author })} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="flex min-h-6 min-w-0 items-center gap-2">
          <span className="fade-truncate type-ui-emphasis text-foreground">{c.mine ? "You" : c.author}</span>
          <span className="shrink-0 type-meta text-muted-foreground">{rowTime(c.at)}</span>
        </p>
        <p className="type-ui break-words whitespace-pre-wrap text-foreground">{c.text}</p>
      </div>
      {onDelete && c.deletable && <IconButton icon="trash-can" label="Delete comment" tooltip="Delete comment" size="icon-xs" variant="ghost-muted" onClick={onDelete} />}
    </li>
  )
}

/** The comments, oldest first, or the one line that says there are none. */
export function CommentList({ comments, label = "Comments", empty = "No comments yet.", onDelete }: { comments: CommentItem[]; label?: string; empty?: string; /** Left out on a stopped share, which is read-only. */ onDelete?: (id: string) => void }) {
  if (comments.length === 0) return <p className="type-ui text-muted-foreground">{empty}</p>
  return (
    <ol aria-label={label} className="flex flex-col gap-4">
      {comments.map((c) => (
        <CommentRow key={c.id} comment={c} onDelete={onDelete && (() => onDelete(c.id))} />
      ))}
    </ol>
  )
}

/**
 * The comment field at the foot of the Team panel (ADR-0136): one line that grows, with its own round
 * button, and the line that says who reads it. A plain text field, never the reply field, so a comment
 * can never go out as mail. Return makes a new line; ⌘ or Ctrl + Return adds it.
 */
export function CommentField({ note = "Only the team sees this. It's never mailed.", onAdd }: { note?: string; onAdd: (text: string) => void | Promise<unknown> }) {
  const [text, setText] = useState("")
  const [busy, setBusy] = useState(false)
  const noteId = useId()
  const fields = useFieldCheck({ text: !text.trim() && "Write something first." })
  const post = async (form: HTMLFormElement | null) => {
    if (busy) return
    if (!fields.check()) return form && focusFirstProblem(form)
    setBusy(true)
    try {
      await onAdd(text.trim())
      setText("")
      fields.reset()
    } finally {
      setBusy(false)
    }
  }
  return (
    <form
      data-slot="comment-field"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        void post(e.currentTarget)
      }}
    >
      <div data-slot="comment-box">
        <TextField
          multiline
          minRows={1}
          maxRows={6}
          trailing={<IconButton type="submit" icon="arrow--up" label="Add comment" size="icon-sm" variant="secondary" disabled={busy} aria-keyshortcuts="Control+Enter Meta+Enter" />}
          aria-label="Comment"
          aria-describedby={noteId}
          placeholder="Comment for the team"
          value={text}
          onChange={(e) => setText(e.target.value)}
          error={fields.error("text")}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault()
              void post(e.currentTarget.form)
            }
          }}
        />
      </div>
      <p id={noteId} className="type-caption text-muted-foreground">
        {note}
      </p>
    </form>
  )
}
