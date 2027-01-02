import { Highlight, Icon, ListRow } from "@unicron/ui"
import type { NoteSummary } from "@/core/types"
import { noteSwatch, swatchSquare } from "@/lib/swatches"

import { NOTE_COLOR_LABEL } from "./note-color"
import { rowTime } from "./note-meta"

export interface NoteRowProps {
  note: NoteSummary
  onOpen: () => void
  /** The note open beside the list. */
  selected?: boolean
  /** The words a search matched: marked in the title and the snippet. */
  query?: string
  /** The notes list's own row (ADR-0126): the title, small marks and the time on one line, and the first words under it. */
  column?: boolean
}

const shared = (n: NoteSummary) => !!n.share && !n.share.revoked

/**
 * A note as a row (ADR-0085, ADR-0105): the core's `NoteSummary` on unicron's
 * inline row. Search lists it compact, with its snippet; the notes list passes
 * `column`. A locked note shows its title only, as everywhere.
 */
export function NoteRow({ note: n, onOpen, selected, query, column }: NoteRowProps) {
  const title = n.title || "New note"
  if (column) return <ColumnNote note={n} title={title} onOpen={onOpen} selected={selected} />
  const snippet = n.locked ? "Locked" : n.snippet
  return (
    <ListRow
      size="compact"
      selected={selected}
      onClick={onOpen}
      title={query ? <Highlight text={title} query={query} /> : title}
      marks={
        n.pinned || n.locked || shared(n) ? (
          <>
            {n.pinned && <Icon name="pin--filled" size="sm" label="Pinned" />}
            {n.locked && <Icon name="locked" tone="muted" size="sm" label="Locked" />}
            {shared(n) && <Icon name="user--multiple" tone="muted" size="sm" label={n.share?.role === "guest" ? `Shared by ${n.share.from ?? "someone"}` : "Shared"} />}
          </>
        ) : undefined
      }
      // The clock time or the weekday, as the Notes list and Mail's rows write it (decisions §13), in the mono meta.
      meta={rowTime(n.updated)}
      status={n.archived ? "Archived" : undefined}
      detail={snippet ? query && !n.locked ? <Highlight text={snippet} query={query} /> : snippet : undefined}
    />
  )
}

function ColumnNote({ note: n, title, onOpen, selected }: { note: NoteSummary; title: string; onOpen: () => void; selected?: boolean }) {
  const square = swatchSquare(noteSwatch(n.color))
  const under = n.locked ? "Locked" : n.snippet || (n.tags[0] ? `#${n.tags[0]}` : "No more text")
  return (
    <ListRow
      size="compact"
      selected={selected}
      onClick={onOpen}
      marks={
        square || n.locked || shared(n) ? (
          <>
            {square && <span aria-hidden data-role="note-swatch" className={square} />}
            {n.locked && <Icon name="locked" tone="muted" size="sm" label="Locked" />}
            {shared(n) && <Icon name="user--multiple" tone="muted" size="sm" label={n.share?.role === "guest" ? `Shared by ${n.share.from ?? "someone"}` : "Shared"} />}
          </>
        ) : undefined
      }
      title={
        <>
          {title}
          {n.color && <span className="sr-only">, {NOTE_COLOR_LABEL[n.color]}</span>}
        </>
      }
      metaStyle="plain"
      meta={under}
      status={rowTime(n.updated)}
    />
  )
}
