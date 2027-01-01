import { AppFrameSidebar, AppLockup, NavItem, Separator, SidebarFoot, useAppFrame } from "@unicron/ui"
import { useKeyBindings } from "@/core/queries"
import { initials } from "@/features/mail/format"
import { useWaitingOnYou, waitingMark } from "@/features/mail/waiting-on-you"
import { searchKey } from "@/lib/keys"

import { usePersonName } from "./person"
import { placeIsGroupItem } from "./places"
import { SectionGroups } from "./section-groups"
import { useSyncLine } from "./sync-line"
import { useUi } from "./ui-store"
import { useUpdateMark } from "./update-mark"
import type { Vertical, VerticalId } from "./verticals"

interface SidebarProps {
  /** The sections this person has: all four, or Mail alone for a team member. */
  sections: Vertical[]
  /** The open section. Its create action stays on the button on Search and Settings. */
  active: Vertical
  /** Where you are: a section, Search, or Settings. Which item says so is worked out here: one per nav list (brief 3.3). */
  current: VerticalId | "search" | "settings"
  onNavigate: (id: VerticalId) => void
  onSettings: () => void
  onSearch: () => void
  onCreate: () => void
  /** Quick create is open: the create button shows close. */
  quickOpen: boolean
  onQuickCreate: () => void
}

/**
 * The desktop's navigation column (ADR-0122): Unicron 2's flush sidebar, 240 wide on the sunken
 * ground. The lockup with the open section's create button, Search, the four areas, a hairline,
 * then the open area's own list, which scrolls. The foot says when mail was last checked, then
 * who you are and Settings. At medium width, or collapsed by choice (⌘\), the frame draws it as
 * its rail.
 */
export function Sidebar({ sections, active, current, onNavigate, onSettings, onSearch, onCreate, quickOpen, onQuickCreate }: SidebarProps) {
  // By choice (ADR-0073, kept per device); the store holds it, since the page head becomes the switcher beside a rail.
  const collapsed = useUi((s) => s.sidebarCollapsed)
  const setCollapsed = useUi((s) => s.setSidebarCollapsed)
  const frame = useAppFrame()
  // The groups are not in the rail (medium width, by choice, or when the frame asks for it): the page head opens them.
  const groups = !collapsed && frame.layout === "expanded" && !frame.sidebarRail
  const calendarPlace = useUi((s) => s.calendarPlace)
  // One current item: the place's own row in the area's list when it has one and the list shows;
  // otherwise the area. Settings marks itself alone, and so does Search.
  const inGroup = current !== "settings" && current !== "search" && groups && placeIsGroupItem(current, calendarPlace)
  const update = useUpdateMark()
  // What waits on you in Mail and can wait: a count in the needs-you tone on the way in (cross-app settlement).
  const mailMark = waitingMark(useWaitingOnYou().length)
  const { data: keys } = useKeyBindings()
  const sync = useSyncLine()
  const name = usePersonName()
  return (
    <AppFrameSidebar
      flush
      label="Vale"
      lockup={<AppLockup name="Vale" />}
      action={{
        label: quickOpen ? "Close" : active.create.label,
        icon: quickOpen ? "close" : "edit",
        onClick: quickOpen ? undefined : onCreate,
        onLongPress: onQuickCreate,
        longPressLabel: "Quick create",
      }}
      footer={
        <SidebarFoot
          status={sync ?? undefined}
          account={{ name, initials: initials({ name, email: name }) }}
          settings={{ onClick: onSettings, current: current === "settings", shortcut: "⌘,", indicator: update ? { kind: "unread", said: update.label } : undefined }}
        />
      }
      collapsed={collapsed}
      onCollapsedChange={setCollapsed}
    >
      {/* Search and the areas are one list, with no heading: the names say what they are. */}
      <div className="flex flex-col gap-0.5">
        <NavItem label="Search" icon="search" current={current === "search"} mark={searchKey(keys) ? { keys: searchKey(keys) } : undefined} onClick={onSearch} />
        {/* A team member has Mail only, so there is nothing to list (brief X10). */}
        {sections.length > 1 &&
          sections.map((v) => (
            <NavItem
              key={v.id}
              label={v.label}
              icon={v.icon}
              current={current === v.id && !inGroup}
              // The open area reads heavier, with no fill: the one fill marks its row in the list below (shell.css).
              data-open-area={current === v.id && inGroup ? "" : undefined}
              mark={v.id === "mail" ? mailMark : undefined}
              onClick={() => onNavigate(v.id)}
            />
          ))}
      </div>
      {/* Settings is a place of the whole app: the area's own list steps aside while it is open. */}
      {groups && current !== "settings" && (
        <>
          <Separator />
          <SectionGroups section={active.id} />
        </>
      )}
    </AppFrameSidebar>
  )
}
