import { useNavPicked } from "@/app/places"
import { FirstGroup } from "@/app/section-switcher"
import type { ContactsPlace } from "@/app/places"
import { useUi } from "@/app/ui-store"
import { IconButton, NavItem, NavSection } from "@unicron/ui"
import { useContacts, useDuplicates } from "@/core/queries"

import { isFavorite } from "./favorite"
import { openRestoreContacts } from "./open-restore"
import { openSmartGroupEditor } from "./open-smart-group"
import { useContactsPlace } from "./use-contacts-place"

/**
 * Contacts' second level (ADR-0084, ADR-0126): everyone and your favorites, then the labels, the
 * smart groups, and the tools that tidy up. Duplicates and Recently deleted are
 * places; Restore contacts opens its form.
 */
export function ContactsNav() {
  const at = useContactsPlace()
  const { place, labels, groups } = at
  // Settings or Search stands in the section's place: then none of its rows is the current one.
  const settings = useUi((s) => !!s.settings || !!s.search)
  const picked = useNavPicked()
  // The whole list's length: the same read the list makes with nothing narrowing it.
  const { data: everyone } = useContacts("", null, null)
  const favorites = everyone?.filter(isFavorite).length ?? 0
  const { data: dupes = [] } = useDuplicates()
  const go = (to: ContactsPlace) => {
    useUi.getState().setContactsPlace(to)
    picked()
  }
  const is = (kind: ContactsPlace["kind"]) => !settings && place.kind === kind
  return (
    <>
      <FirstGroup title="Contacts">
        <NavItem label="All contacts" icon="user--multiple" current={is("all")} mark={everyone ? { count: everyone.length, label: `${everyone.length} people` } : undefined} onClick={() => go({ kind: "all" })} />
        <NavItem label="Favorites" icon="star" current={is("favorites")} mark={favorites ? { count: favorites, label: `${favorites} ${favorites === 1 ? "person" : "people"}` } : undefined} onClick={() => go({ kind: "favorites" })} />
      </FirstGroup>
      {labels.length > 0 && (
        <NavSection title="Labels">
        {labels.map((l) => (
          <NavItem
            key={l.name}
            label={l.name}
            icon="tag"
            current={is("label") && place.kind === "label" && place.name === l.name}
            mark={{ count: l.count, label: `${l.count} people` }}
            onClick={() => go({ kind: "label", name: l.name })}
          />
        ))}
        </NavSection>
      )}
      <NavSection
        title="Smart groups"
        action={
          <IconButton
            label="New smart group"
            icon="add"
            size="icon-xs"
            onClick={() => {
              picked()
              openSmartGroupEditor()
            }}
          />
        }
      >
        {groups.map((g) => (
          <NavItem
            key={g.id}
            label={g.name}
            icon="filter"
            current={is("group") && place.kind === "group" && place.id === g.id}
            mark={{ count: g.count, label: `${g.count} people` }}
            onClick={() => go({ kind: "group", id: g.id })}
            action={
              <IconButton
                label={`Edit smart group ${g.name}`}
                icon="settings--adjust"
                size="icon-xs"
                onClick={() => {
                  picked()
                  openSmartGroupEditor(g)
                }}
              />
            }
          />
        ))}
      </NavSection>
      <NavSection title="Tidy up">
        <NavItem
          label="Duplicates"
          icon="user--multiple"
          current={is("duplicates")}
          mark={dupes.length > 0 ? { count: dupes.length, label: `${dupes.length} ${dupes.length === 1 ? "set" : "sets"}` } : undefined}
          onClick={() => go({ kind: "duplicates" })}
        />
        <NavItem label="Recently deleted" icon="trash-can" current={is("deleted")} onClick={() => go({ kind: "deleted" })} />
        <NavItem
          label="Restore contacts"
          icon="recently-viewed"
          onClick={() => {
            picked()
            openRestoreContacts()
          }}
        />
      </NavSection>
    </>
  )
}
