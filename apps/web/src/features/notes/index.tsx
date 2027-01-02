import { type ReactNode, useMemo } from "react"

import type { NotesPlace } from "@/app/places"
import { factTime, useRefresh, useScreenFact, useScreenPlace } from "@/app/screen"
import { useSectionBanner } from "@/app/section-banner"
import { useSectionSwitcher } from "@/app/places"
import { SectionSwitcher } from "@/app/section-switcher"
import { useUi } from "@/app/ui-store"
import { vertical } from "@/app/verticals"
import {
  AdaptiveMenu,
  AdaptiveMenuRadioGroup,
  AdaptiveMenuRadioItem,
  AppFrameInset,
  EmptyState,
  IconButton,
  Icon,
  SectionHeader,
  SegmentedToggle,
  SegmentedToggleItem,
  Skeleton,
  Tile,
  useAppFrame,
} from "@unicron/ui"
import { ColumnHead } from "@/components/column-head"
import { LoadState } from "@/components/load-state"
import { MasterDetail } from "@/components/master-detail"
import { ScreenHead } from "@/components/page"
import { useNoteAction, useNotes, useNotesPrefs } from "@/core/queries"
import type { NoteSummary, NotesPrefs } from "@/core/types"
import { useNowSecs } from "@/hooks/use-now"
import { noteSwatch, swatchSquare } from "@/lib/swatches"

import { NOTE_COLOR_LABEL } from "./note-color"
import { NoteDetailPane } from "./note-detail"
import { NoteFolderEditor } from "./note-folders"
import { NoteGraphView } from "./note-graph"
import { NoteCover } from "./note-image"
import { rowTime } from "./note-meta"
import { NoteRow } from "./note-row"
import { NotesNav } from "./notes-nav"
import { closeSharedNote, useOpenSharedNote } from "./open-shared-note"
import { openNotesImport, openSyncSetup } from "./open-sync-setup"
import { OpenSharedLink } from "./share-dialog"
import { type SyncStatus, useSyncStatus } from "./sync"
import { useNewNote } from "./use-new-note"
import { useNotesPlace } from "./use-notes-place"

/** The relay's state as the status line says it (brief N1). The line sets the capitals. */
const RELAY_FACT: Record<SyncStatus, string> = { off: "Sync off", connecting: "Connecting", synced: "Synced", error: "Not synced" }

type View = "list" | "cards" | "map"

/** What a place holds, where the core's own read does not narrow it. */
const WITHIN: Partial<Record<NotesPlace["folder"]["kind"], (n: NoteSummary) => boolean>> = {
  pinned: (n) => n.pinned,
  shared: (n) => n.share?.role === "guest" && !n.share.revoked,
  locked: (n) => n.locked,
}

export function NotesView() {
  // In the shared store, so a jump (a new note, or a link from mail,
  // calendar, or contacts) can open a note from anywhere.
  const selected = useUi((s) => s.openNote)
  const setSelected = useUi((s) => s.setOpenNote)
  const frame = useAppFrame()
  // Notes' place (ADR-0084): a folder, narrowed by one tag. A folder or a tag that is gone just stops filtering.
  const { place, folder: activeFolder, name: placeName } = useNotesPlace()
  const tag = place.tag
  const archived = place.folder.kind === "archive"
  // Opened by its intent, so the folders list and the command menu reach it too.
  const openingShared = useOpenSharedNote((s) => s.open)
  // Finding a note by its words is Search's (ADR-0085); the list is the folder, narrowed by the tag.
  const noteQuery = { search: null, tag, archived, folder: archived ? null : (activeFolder?.id ?? null) }
  const { data: found = [], isPending, error, refetch, isRefetching } = useNotes(noteQuery)
  // Pinned, Shared with me and Locked are places the core has no query for: the same read, narrowed here.
  const notes = found.filter(WITHIN[place.folder.kind] ?? (() => true))
  const sync = useSyncStatus()
  const { data: prefs } = useNotesPrefs()
  const setPrefs = useNoteAction((c, change: Partial<NotesPrefs>) => c.setNotesPrefs({ sortChecked: true, ...prefs, ...change }))
  // The map (ADR-0053) wins over cards (ADR-0038), which keep their choice underneath it.
  const view: View = prefs?.graph ? "map" : prefs?.grid ? "cards" : "list"
  const setView = (v: View) => setPrefs.mutate(v === "map" ? { graph: true } : { graph: false, grid: v === "cards" })

  // A reminder that has come due lifts its note above everything, pinned
  // included, until it's marked done (ADR-0039).
  const now = useNowSecs(30_000)
  const isDue = (n: NoteSummary) => !!n.remindAt && n.remindAt <= now
  const due = archived ? [] : notes.filter(isDue).sort((a, b) => a.remindAt! - b.remindAt!)
  const pinned = notes.filter((n) => n.pinned && !due.includes(n))
  const rest = notes.filter((n) => !n.pinned && !due.includes(n))
  const sections = [
    { label: "Due", notes: due },
    { label: "Pinned", notes: pinned },
    { label: "Notes", notes: rest },
  ].filter((s) => s.notes.length > 0)

  const open = (n: NoteSummary) => setSelected({ id: n.id, fresh: false })

  // What the shell says about this screen (ADR-0083): the folder as the place; the relay's state, and when a note here was last edited.
  useScreenPlace(placeName)
  const edited = notes.reduce((latest, n) => Math.max(latest, n.updated), 0)
  // On a desktop the note's own header says when it was edited, and a relay that is off or in step is not said.
  useScreenFact(frame.phone ? [RELAY_FACT[sync.status], edited ? `edited ${factTime(edited)}` : null].filter(Boolean).join(" · ") : sync.status === "connecting" ? RELAY_FACT.connecting : null)
  useRefresh(refetch)
  // A relay that refused or failed (brief N1; channel 4): one critical banner over Notes, with the way to fix it.
  const banner = useMemo(
    () => (sync.status === "error" ? { title: "Notes didn't sync", body: sync.error ?? undefined, action: { label: "Open sync", onClick: openSyncSetup } } : null),
    [sync.status, sync.error],
  )
  useSectionBanner("notes", banner)
  // The page head opens the folders and tags wherever the sidebar does not list them (brief X1).
  const switching = useSectionSwitcher("Change folder or tag.")
  const headName = place.folder.kind === "all" ? "Notes" : placeName

  const newNote = useNewNote()
  const folders = (
    <SectionSwitcher state={switching} title="Notes">
      <NotesNav more={switching.sheet} />
    </SectionSwitcher>
  )
  const empty = <NotesEmpty place={place.folder.kind} name={placeName} tag={tag} onImport={openNotesImport} />
  const body =
    isPending ? (
      <AppFrameInset>
        <div className="flex flex-col gap-5 pt-2" aria-busy="true" aria-label="Loading notes">
          <Skeleton variant="row" />
          <Skeleton variant="row" />
          <Skeleton variant="row" />
        </div>
      </AppFrameInset>
    ) : view === "map" ? (
      <NoteGraphView query={noteQuery} selectedId={selected?.id ?? null} onOpenNote={(id) => setSelected({ id, fresh: false })} />
    ) : (
      <LoadState place="your notes" error={error} hasData={found.length > 0} onRetry={() => void refetch()} retrying={isRefetching}>
        {notes.length === 0 ? (
          empty
        ) : (
          <div data-role="notes-list" className="flex flex-col gap-4 pb-6">
            {sections.map((s) => (
              <section key={s.label} aria-label={s.label} className="flex flex-col">
                <div className={frame.phone ? "px-4" : "px-3"}>
                  <SectionHeader title={s.label} level={3} />
                </div>
                {view === "cards" ? (
                  <div className={frame.phone ? "px-4" : "px-3"}>
                    <Cards columns={frame.phone || !!selected ? 2 : frame.layout === "medium" ? 3 : 4}>
                      {s.notes.map((n) => (
                        <NoteTile key={n.id} note={n} selected={n.id === selected?.id} onOpen={() => open(n)} />
                      ))}
                    </Cards>
                  </div>
                ) : (
                  <div role="list" aria-label={`${s.label} notes`} className="flex flex-col">
                    {s.notes.map((n) => (
                      <div role="listitem" key={n.id}>
                        <NoteRow note={n} selected={n.id === selected?.id} onOpen={() => open(n)} column />
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ))}
          </div>
        )}
      </LoadState>
    )

  return (
    <>
      <MasterDetail
        section="Notes"
        pick={vertical("notes").pick}
        listFills={view !== "list"}
        onBack={() => setSelected(null)}
        listHead={
          <>
            <ColumnHead
              at="list"
              alone={view !== "list" && !selected}
              title={placeName}
              sub={tag ? `#${tag}` : null}
              switcher={switching.switcher}
              actions={
                <>
                  {/* Cards and the map have the whole width, so the three views stand in the header (canvas 126, 127). */}
                  {view !== "list" && !selected ? (
                    <SegmentedToggle aria-label="View" size="sm" value={view} onValueChange={(v) => setView(v as View)}>
                      <SegmentedToggleItem value="list">List</SegmentedToggleItem>
                      <SegmentedToggleItem value="cards">Cards</SegmentedToggleItem>
                      <SegmentedToggleItem value="map">Map</SegmentedToggleItem>
                    </SegmentedToggle>
                  ) : (
                  <AdaptiveMenu title="View" align="end" trigger={<IconButton icon="filter" label="View" size="icon-sm" />}>
                    <AdaptiveMenuRadioGroup label="View" value={view} onValueChange={(v) => setView(v as View)}>
                      <AdaptiveMenuRadioItem value="list">List</AdaptiveMenuRadioItem>
                      <AdaptiveMenuRadioItem value="cards">Cards</AdaptiveMenuRadioItem>
                      <AdaptiveMenuRadioItem value="map">Map</AdaptiveMenuRadioItem>
                    </AdaptiveMenuRadioGroup>
                  </AdaptiveMenu>
                  )}
                  <IconButton icon="add" label="New note" size="icon-sm" onClick={() => void newNote()} />
                </>
              }
            />
            {folders}
          </>
        }
        header={
          <ScreenHead title={headName} meta={tag ? `#${tag}` : undefined} switcher={switching.switcher} below={folders} />
        }
        list={body}
        // The note's color no longer tints the pane (DC3, ADR-0105): it is the row's square and the card's edge.
        detail={selected && <NoteDetailPane key={selected.id} id={selected.id} fresh={selected.fresh} onClosed={() => setSelected(null)} />}
      />
      <OpenSharedLink open={openingShared} onOpenChange={(o) => !o && closeSharedNote()} />
      <NoteFolderEditor />
    </>
  )
}

/** The empty list, by where it is (brief 5.2). */
function NotesEmpty({ place, name, tag, onImport }: { place: NotesPlace["folder"]["kind"]; name: string; tag: string | null; onImport: () => void }) {
  if (tag) return <EmptyState title={`No notes here have #${tag}`} />
  if (place === "archive") return <EmptyState title="No archived notes" />
  if (place === "pinned") return <EmptyState title="Nothing pinned" body="Pin a note from its menu to keep it here." />
  if (place === "shared") return <EmptyState title="Nothing shared with you" body="Open a link someone sent you, and the note stays here." />
  if (place === "locked") return <EmptyState title="No locked notes" body="Lock a note to keep its text sealed." />
  if (place === "folder") return <EmptyState title={`No notes in ${name} yet`} body="They join when they match." />
  return <EmptyState title="No notes yet" body="Start one, or bring them in from another app." actionLabel="Import" onAction={onImport} />
}

/** Cards in even columns, each row one height (canvas 101, 126): 2 on a phone or beside an open note, 3 at medium width, 4 on a desktop. */
function Cards({ columns, children }: { columns: 2 | 3 | 4; children: ReactNode }) {
  const grid = columns === 2 ? "grid-cols-2" : columns === 3 ? "grid-cols-3" : "grid-cols-4"
  return (
    <div role="list" aria-label="Note cards" className={`note-cards pt-2 ${grid}`}>
      {children}
    </div>
  )
}

/**
 * A note as a card (canvas 101, 126): the title with its color's square, the cover image, the first
 * words, and at its foot when it changed and one mark. A locked note shows its title only.
 */
function NoteTile({ note: n, selected, onOpen }: { note: NoteSummary; selected: boolean; onOpen: () => void }) {
  const square = swatchSquare(noteSwatch(n.color))
  const shared = !!n.share && !n.share.revoked
  return (
    <div role="listitem" className="min-w-0">
      <Tile edge="none" size="compact" selected={selected} onClick={onOpen}>
        <span className="note-card">
          {n.cover && !n.locked && <NoteCover id={n.cover} />}
          <span className="type-ui-emphasis break-words">
            {n.title || "New note"}
            {n.color && <span className="sr-only">, {NOTE_COLOR_LABEL[n.color]}</span>}
            {square && <span aria-hidden data-role="note-swatch" className={`ml-2 inline-block align-middle ${square}`} />}
          </span>
          <span className="line-clamp-4 type-caption break-words whitespace-pre-line text-text-secondary">{n.locked ? "Locked" : n.snippet}</span>
          <span className="note-card-foot type-meta text-muted-foreground">
            <span className="min-w-0 flex-1 fade-truncate">{rowTime(n.updated)}</span>
            {n.pinned && <Icon name="pin" size="sm" label="Pinned" />}
            {n.locked && <Icon name="locked" size="sm" label="Locked" />}
            {shared && <Icon name="user--multiple" size="sm" label={n.share?.role === "guest" ? `Shared by ${n.share.from ?? "someone"}` : "Shared"} />}
          </span>
        </span>
      </Tile>
    </div>
  )
}
