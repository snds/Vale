import { useContext, type ReactNode } from "react"

import { Banner, Button, Icon } from "@unicron/ui"
import { AccountScreenHead } from "@/features/settings/account-screen-head"

import { AddContext, useAddPlace, type AddContextValue } from "./add-place"
import { FocusHead } from "./focus-head"

/**
 * The parts an account's form is drawn with (ADR-0107, ADR-0135), in first
 * run's focus frame or Settings › Accounts' column (`add-place.ts`).
 */

export function AddPlaceProvider({ where, onBack, children }: AddContextValue & { children: ReactNode }) {
  return <AddContext.Provider value={{ where, onBack }}>{children}</AddContext.Provider>
}

/**
 * The form's head: in the focus frame, a way back and the title; in Settings,
 * the pushed screen's head (ADR-0104). `onBack` replaces the place's own way
 * back (a sign-in waiting in the browser is cancelled first).
 */
export function AccountFormTop({ title, sub, onBack }: { title: string; sub?: string; onBack?: () => void }) {
  const place = useContext(AddContext)
  const back = onBack ?? place.onBack
  if (place.where === "settings")
    return (
      <div className="flex flex-col gap-2">
        <AccountScreenHead title={title} onBack={back} />
        {sub && <p className="type-body text-text-secondary">{sub}</p>}
      </div>
    )
  return (
    <div className="flex flex-col items-start gap-4">
      <span className="-ms-2.5 flex">
        <Button variant="ghost-muted" size="sm" onClick={back}>
          <Icon name="chevron--left" data-icon="inline-start" />
          Back
        </Button>
      </span>
      <FocusHead title={title} sub={sub} />
    </div>
  )
}

/** The form's end: its one main button, then what belongs under it. */
export function AccountFormEnd({ primary, children }: { primary: ReactNode; children?: ReactNode }) {
  const { block } = useAddPlace()
  return (
    <div className={block ? "flex flex-col gap-3" : "flex flex-col items-end gap-2"}>
      {primary}
      {children && <div className={block ? "flex flex-col items-center gap-2 text-center" : "flex flex-col items-end gap-2"}>{children}</div>}
    </div>
  )
}

/** A form that could not save: what went wrong, in a compact critical Banner (brief 4.0, X8). */
export function FormFailed({ message }: { message: string | null }) {
  if (!message) return null
  return <Banner tone="critical" size="compact" body={message} />
}
