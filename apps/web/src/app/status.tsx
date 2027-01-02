import { Accessory, AppFrameAccessory, StatusItem, useAppFrame, type AccessoryAction } from "@unicron/ui"

import { useLiveStatus, type LiveStatus } from "./live-status"
import { useScreen } from "./screen"
import { useSyncLine } from "./sync-line"
import { useUi } from "./ui-store"

/** The bar under a countdown: one cell a second of the undo window. */
const bar = (live: LiveStatus) => (live.countdown !== undefined ? { value: live.countdown, max: live.total, segments: live.total } : undefined)
/** The strip's one action: UNDO, its own button beside the text area; a glyph once the strip is in the bottom row. */
const undoAction = (live: LiveStatus): AccessoryAction | undefined => (live.undo ? { label: "Undo", icon: "undo", onClick: live.undo } : undefined)

/** Presses the page head, which on a phone is the way into the section's folders (ADR-0084). */
const openFolders = () => [...document.querySelectorAll<HTMLElement>("[data-slot='page-head-switcher']")].find((el) => el.offsetParent !== null)?.click()

/**
 * The phone's status strip (States / 04): the live state above the bottom
 * row, and inside it once the page has scrolled. With no bottom row
 * (Settings) the frame floats it alone at the foot. An account that stopped
 * syncing is the section's banner on a phone, not a strip. With nothing
 * live, the place strip shows once the page has scrolled (States / 02).
 */
export function StatusStrip() {
  const frame = useAppFrame()
  const live = useLiveStatus()
  const place = useScreen((s) => s.strip)
  const inMail = useUi((s) => s.vertical === "mail" && !s.settings && !s.search)
  // In Mail its banner says there is no network (ADR-0138).
  if (live && live.kind !== "not-syncing" && !(live.kind === "offline" && inMail)) {
    // While sending the strip opens the Outbox, where the message waits; while mail is fetched, the Folders sheet.
    const canOpenFolders = !!frame.head?.switcher
    const open =
      live.kind === "sending"
        ? () => useUi.getState().showMailTab("scheduled")
        : live.kind === "checking" || live.kind === "first-sync"
          ? inMail && canOpenFolders
            ? openFolders
            : () => useUi.getState().setVertical("mail")
          : undefined
    const label = live.kind === "sending" ? "Open Outbox" : open ? (inMail ? "Open Folders" : "Open Mail") : undefined
    // Scrolled, the strip stands in the bottom row, where a send shows its seconds and UNDO only.
    const inRow = live.kind === "sending" && frame.minimized && frame.bottom?.variant === "tabs"
    return (
      <AppFrameAccessory
        tone={live.tone}
        meta={inRow ? undefined : live.meta}
        title={inRow ? "" : live.title}
        announce={live.announce}
        countdown={live.countdown}
        progress={inRow ? undefined : bar(live)}
        action={undoAction(live)}
        onOpen={open}
        openLabel={label}
      />
    )
  }
  // Nothing is live: once the page has scrolled, where you are and the newest item's name.
  if (!place || frame.detailOpen) return null
  return <AppFrameAccessory scrolledOnly meta={place.meta} title={place.title} />
}

/**
 * The sending strip inside a full-screen form on a phone (brief X4: every
 * phone screen shows it during the window). The form is a layer over the
 * frame, so the strip is drawn in it, at its foot. Only a send: other states
 * wait behind the form.
 */
export function FormStrip() {
  const frame = useAppFrame()
  const live = useLiveStatus()
  if (!frame.phone || live?.kind !== "sending") return null
  return (
    <div className="shrink-0 px-4 pb-4">
      <Accessory tone={live.tone} meta={live.meta} title={live.title} announce={live.announce} countdown={live.countdown} progress={bar(live)} action={undoAction(live)} />
    </div>
  )
}

/**
 * The end of the desktop's title row: what is live, then the screen's own fact. The sync state is
 * the sidebar's foot's (`useSyncLine`); it stands here only where the foot is not drawn (the rail),
 * and a screen reader hears it from here either way.
 */
export function LineStatus({ fact, foot, rest = true }: { fact: string | null; foot: boolean; /** Say when mail was last checked while nothing is live. */ rest?: boolean }) {
  const live = useLiveStatus()
  const sync = useSyncLine()
  const show = live && (live.kind === "sending" || !foot) ? live : null
  return (
    <>
      {show && (
        <StatusItem
          tone={show.tone}
          mark={show.tone === "live" ? "square" : show.tone === "critical" ? "warning--alt" : undefined}
          text={show.line}
          announce={show.announce}
          countdown={show.countdown}
          progress={bar(show)}
          action={show.undo ? { label: "Undo", onClick: show.undo } : undefined}
        />
      )}
      {live && !show && (
        <span role="status" className="sr-only">
          {live.announce}
        </span>
      )}
      {rest && !foot && !live && !fact && sync && <StatusItem text={sync.text} label={`${sync.text}. Check again`} onClick={sync.onClick} />}
      {fact && <StatusItem text={fact} />}
    </>
  )
}
