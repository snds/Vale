import type { NotesPlace } from "@/app/places"
import { useNavPicked } from "@/app/places"
import { FirstGroup } from "@/app/section-switcher"
import { useUi } from "@/app/ui-store"
import { IconButton, NavItem, NavSection, SectionHeader, SegmentedToggle, SegmentedToggleItem } from "@unicron/ui"
import { useNoteAction, useNotes, useNotesPrefs } from "@/core/queries"
import type { NotesPrefs, NoteSummary } from "@/core/types"

import { openNoteFolderEditor } from "./open-note-folder"
import { openSharedNote } from "./open-shared-note"
import { useNotesPlace } from "./use-notes-place"

type View = "list" | "cards" | "map"

/**
 * Notes' second level (ADR-0084, ADR-0126): the places every note is in, then
 * the smart folders, and the tags, which narrow the open folder one at a time. `more` adds the
 * phone sheet's last group: how the notes are drawn.
 */
export function NotesNav({ more = false }: { more?: boolean }) {
  const { place, folders, tags } = useNotesPlace()
  // Settings or Search stands in the section's place: then none of its rows is the current one.
  const settings = useUi((s) => !!s.settings || !!s.search)
  const picked = useNavPicked()
  const go = (folder: NotesPlace["folder"]) => {
    useUi.getState().setNotesFolder(folder)
    picked()
  }
  // One read of every note says how many each of the first places holds.
  const { data: all } = useNotes({ search: null, tag: null, archived: false, folder: null })
  const held = (has: (n: NoteSummary) => boolean = () => true) => {
    const count = all?.filter(has).length ?? 0
    return count ? { count, label: `${count} ${count === 1 ? "note" : "notes"}` } : undefined
  }
  const is = (kind: NotesPlace["folder"]["kind"]) => !settings && place.folder.kind === kind
  return (
    <>
      <FirstGroup title="Folders">
        <NavItem label="All notes" icon="notebook" current={is("all")} mark={held()} onClick={() => go({ kind: "all" })} />
        <NavItem label="Pinned" icon="pin" current={is("pinned")} mark={held((n) => n.pinned)} onClick={() => go({ kind: "pinned" })} />
        <NavItem label="Shared with me" icon="user--multiple" current={is("shared")} mark={held((n) => n.share?.role === "guest" && !n.share.revoked)} onClick={() => go({ kind: "shared" })} />
        <NavItem label="Locked" icon="locked" current={is("locked")} mark={held((n) => n.locked)} onClick={() => go({ kind: "locked" })} />
        <NavItem label="Archive" icon="archive" current={is("archive")} onClick={() => go({ kind: "archive" })} />
        <NavItem
          label="Open a shared note…"
          icon="user--follow"
          onClick={() => {
            picked()
            openSharedNote()
          }}
        />
      </FirstGroup>
      <NavSection
        title="Smart folders"
        action={
          <IconButton
            label="New smart folder"
            icon="add"
            size="icon-xs"
            onClick={() => {
              picked()
              openNoteFolderEditor()
            }}
          />
        }
      >
        {folders.map((f) => (
          <NavItem
            key={f.id}
            label={f.name}
            icon="folder"
            current={is("folder") && place.folder.kind === "folder" && place.folder.id === f.id}
            mark={{ count: f.count, label: `${f.count} ${f.count === 1 ? "note" : "notes"}` }}
            onClick={() => go({ kind: "folder", id: f.id })}
            action={
              <IconButton
                label={`Edit smart folder ${f.name}`}
                icon="settings--adjust"
                size="icon-xs"
                onClick={() => {
                  picked()
                  openNoteFolderEditor(f)
                }}
              />
            }
          />
        ))}
      </NavSection>
      {tags.length > 0 && (
        // Filters, one at a time: each a checkbox, so the tag in force clears on a second pick. Never "current".
        <NavSection title="Tags" count={tags.length} checkable="multiple">
          {tags.map((t) => (
            <NavItem
              key={t.tag}
              label={`#${t.tag}`}
              checked={place.tag === t.tag}
              onCheckedChange={() => {
                const ui = useUi.getState()
                // The Archive has no tags: a tag picked there narrows all notes.
                if (place.folder.kind === "archive") ui.setNotesFolder({ kind: "all" })
                ui.setNotesTag(t.tag)
                picked()
              }}
            />
          ))}
        </NavSection>
      )}
      {more && <NotesViews />}
    </>
  )
}

/** The phone sheet's last group (canvas 94): the notes as a list, as cards, or as the map of their links. */
function NotesViews() {
  const { data: prefs } = useNotesPrefs()
  const picked = useNavPicked()
  const setPrefs = useNoteAction((c, change: Partial<NotesPrefs>) => c.setNotesPrefs({ sortChecked: true, ...prefs, ...change }))
  const view: View = prefs?.graph ? "map" : prefs?.grid ? "cards" : "list"
  return (
    <section className="notes-views">
      <SectionHeader title="View" level={3} />
      <SegmentedToggle
        aria-label="View"
        value={view}
        onValueChange={(v) => {
          // The map keeps the choice between list and cards underneath it.
          setPrefs.mutate(v === "map" ? { graph: true } : { graph: false, grid: v === "cards" })
          picked()
        }}
      >
        <SegmentedToggleItem value="list">List</SegmentedToggleItem>
        <SegmentedToggleItem value="cards">Cards</SegmentedToggleItem>
        <SegmentedToggleItem value="map">Map</SegmentedToggleItem>
      </SegmentedToggle>
    </section>
  )
}
