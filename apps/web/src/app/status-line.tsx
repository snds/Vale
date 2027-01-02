import { IconButton, TitleRow, useAppFrame } from "@unicron/ui"

import { useScreen } from "./screen"
import { LineStatus } from "./status"
import { useUi } from "./ui-store"

/**
 * The desktop's title row (ADR-0122): the sidebar's toggle, where you are, and at the end whatever
 * is live, then the screen's own fact. The section is a way back to its first screen; Settings is a
 * place and not a way back, so there it is a plain word before a rule. The view sets the place and
 * the fact (`useScreenPlace`, `useScreenFact`). At medium width a pushed detail's Back leads the row.
 */
/** The screens whose columns have their own headers (`ColumnHead`, ADR-0123), so no row stands over both. */
const ownHead = (section: string, calendarPlace: string, expanded: boolean, split: boolean) => (section === "Settings" && expanded) || ["Mail", "Contacts", "Notes"].includes(section) || (section === "Calendar" && (calendarPlace !== "tasks" || split))

export function StatusLine({ section, onSection }: { section: string; onSection: () => void }) {
  const place = useScreen((s) => s.place)
  const fact = useScreen((s) => s.fact)
  const collapsed = useUi((s) => s.sidebarCollapsed)
  const setCollapsed = useUi((s) => s.setSidebarCollapsed)
  const frame = useAppFrame()
  // The rail has its own expand control, so the row's toggle only hides the full sidebar.
  const full = frame.layout === "expanded" && !collapsed && !frame.sidebarRail
  const calendarPlace = useUi((s) => s.calendarPlace)
  if (ownHead(section, calendarPlace, frame.layout === "expanded", frame.split)) return null
  const named = place && place !== section ? place : null
  return (
    <TitleRow
      kind={section === "Settings" ? "settings" : "breadcrumb"}
      parent={named ? { label: section, onClick: onSection } : undefined}
      current={named ?? section}
      sidebarToggle={full ? { label: "Hide sidebar", pressed: true, onClick: () => setCollapsed(true) } : undefined}
      sidebarActions={frame.back ? <IconButton icon="arrow--left" label={frame.back.label} size="icon-sm" onClick={frame.back.onBack} /> : undefined}
      actions={<LineStatus fact={fact} foot={full} />}
    />
  )
}
