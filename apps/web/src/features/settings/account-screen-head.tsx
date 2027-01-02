import { Button, Icon, useAppFrame } from "@unicron/ui"

/**
 * The head of a screen pushed over Settings › Accounts (ADR-0104, ADR-0133): managing one account,
 * adding one, connecting its calendars. On a desktop a text button leads back to the accounts; on a phone
 * and at medium width the top bar's or the status line's back does, and a phone's title is the page's own.
 */
export function AccountScreenHead({ title, onBack }: { title: string; onBack: () => void }) {
  const frame = useAppFrame()
  return (
    <div className="flex flex-col items-start gap-2">
      {frame.split && (
        <span className="-ms-2.5 flex">
          <Button variant="ghost-muted" size="sm" onClick={onBack}>
            <Icon name="chevron--left" data-icon="inline-start" />
            Accounts
          </Button>
        </span>
      )}
      <h2 className={frame.phone ? "type-large-title text-text-body" : "type-title text-text-body"}>{title}</h2>
    </div>
  )
}
