import { use, type ReactNode } from "react"

import { Button, Icon, IconButton, useAppFrame, type PageHeadSwitcher } from "@unicron/ui"
import { useScreen } from "@/app/screen"
import { LineStatus } from "@/app/status"
import { useUi } from "@/app/ui-store"

import { DetailBack } from "./detail-back"

interface ColumnHeadProps {
  at: "list" | "detail" | "side" | "page"
  /** What the column lists. A detail names itself in its own heading, so it leaves this out. */
  title?: string
  /** A mark before the title or what follows it: an event's calendar swatch. */
  lead?: ReactNode
  /** The filter in force, after the title ("All accounts"). */
  sub?: ReactNode
  /** Makes the title the button that opens the section's second level, where the sidebar does not list it (`useSectionSwitcher`). */
  switcher?: PageHeadSwitcher
  /** A list with no detail beside it, so what is live reads here. */
  alone?: boolean
  /** The column's controls, at the end. */
  actions?: ReactNode
}

/**
 * The 48 px header of a column on a desktop (ADR-0123), as the canvas draws Mail: each column says what
 * it is and holds its own controls, so the screen has no title row over both. It stays at the top while
 * the column scrolls under it. Where the detail is pushed over the list (medium width), its Back leads.
 */
export function ColumnHead({ at, title, lead, sub, switcher, alone = false, actions }: ColumnHeadProps) {
  const frame = useAppFrame()
  const fact = useScreen((s) => s.fact)
  const collapsed = useUi((s) => s.sidebarCollapsed)
  const settings = useUi((s) => s.settings !== null)
  const close = use(DetailBack)
  if (frame.phone) return null
  // The full sidebar's foot already says what is live at rest. In Settings its place holds the sections, with no foot.
  const full = !settings && frame.layout === "expanded" && !collapsed && !frame.sidebarRail
  // A page's header is full of its own controls, so at rest it says nothing there.
  // What is live reads once: over the detail where both columns show, else over the one that does.
  const says = at === "detail" || at === "page" || (at === "list" && (alone || !frame.split))
  const Heading = at === "side" ? "h2" : "h1"
  return (
    <header data-slot="column-head" data-at={at} className="sticky top-0 z-10 flex h-12 shrink-0 items-center gap-2 ps-5 pe-3">
      {at === "detail" && frame.back && <IconButton icon="arrow--left" label={frame.back.label} size="icon-sm" onClick={frame.back.onBack} />}
      {at === "detail" && !frame.back && close && <IconButton icon="arrow--left" label="Back" size="icon-sm" onClick={close} />}
      {lead}
      {title && (
        <Heading data-slot="column-head-title" className={at === "side" ? "min-w-0 fade-truncate type-ui-emphasis text-foreground" : "min-w-0 fade-truncate type-subtitle text-foreground"}>
          {switcher ? (
            <Button variant="ghost" size="sm" data-slot="page-head-switcher" aria-label={`${title}, ${switcher.label}`} aria-haspopup={switcher["aria-haspopup"]} aria-expanded={switcher["aria-expanded"]} onClick={switcher.onClick}>
              <span className={at === "side" ? undefined : "fade-truncate type-subtitle"}>{title}</span>
              <Icon name="chevron--down" size="sm" />
            </Button>
          ) : (
            title
          )}
        </Heading>
      )}
      {sub && <span data-slot="column-head-sub" className="min-w-0 fade-truncate type-meta text-muted-foreground">{sub}</span>}
      <span className="ms-auto flex shrink-0 items-center gap-1">
        {says && <span data-slot="column-head-status"><LineStatus fact={fact} foot={full} rest={at !== "page"} /></span>}
        {actions}
      </span>
    </header>
  )
}
