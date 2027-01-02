import { AppLockup, useAppFrame } from "@unicron/ui"

/** The title of a screen in the focus frame, and one line under it (ADR-0135). Vale's mark stands above it where the screen opens the app. */
export function FocusHead({ title, sub, mark = false }: { title: string; sub?: string; mark?: boolean }) {
  const phone = useAppFrame().phone
  return (
    <div className="flex flex-col items-start gap-2">
      {mark && (
        <span className="focus-mark">
          <AppLockup name="Vale" showName={false} />
        </span>
      )}
      <h1 className={phone ? "type-large-title text-text-body" : "focus-title text-text-body"}>{title}</h1>
      {sub && <p className="type-body text-text-secondary">{sub}</p>}
    </div>
  )
}
