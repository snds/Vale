import { Button, EmptyState, InitialTile, Skeleton, toast, useAppFrame } from "@unicron/ui"
import { useUi } from "@/app/ui-store"
import { useCollections, useDeletedContacts, usePimAction } from "@/core/queries"
import { useNowSecs } from "@/hooks/use-now"

import { contactInitials } from "./contact-format"

const DAY = 86_400
const KEPT_DAYS = 30

/** "yesterday", "today", or the day. */
function when(secs: number, now: number) {
  const day = (s: number) => new Date(s * 1000).setHours(0, 0, 0, 0)
  const ago = Math.round((day(now) - day(secs)) / (DAY * 1000))
  if (ago <= 0) return "today"
  if (ago === 1) return "yesterday"
  return new Date(secs * 1000).toLocaleDateString(undefined, { month: "short", day: "numeric" })
}

/**
 * Recently deleted (ADR-0139): contacts deleted, and cards merged into
 * another, in the last 30 days, as one card of rows. Restoring one keeps you
 * here; its message opens it.
 */
export function RecentlyDeletedPane() {
  const phone = useAppFrame().phone
  const now = useNowSecs(60_000)
  const { data: gone = [], isPending } = useDeletedContacts()
  const { data: books = [] } = useCollections("contacts")
  const restore = usePimAction((c, id: string) => c.restoreContact(id))
  const run = async (id: string) => {
    try {
      const back = await restore.mutateAsync(id)
      toast.success(`${back.fullName || "The contact"} is back`, { action: { label: "Open", onClick: () => useUi.getState().jumpTo({ kind: "contact", id: back.id }) } })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    }
  }
  if (isPending)
    return (
      <div className="contact-page" aria-hidden data-slot="deleted-loading">
        <Skeleton variant="row" />
        <Skeleton variant="row" />
        <Skeleton variant="row" />
      </div>
    )
  if (gone.length === 0)
    return (
      <section aria-label="Recently deleted">
        <EmptyState title="Nothing deleted" body="Deleted contacts stay here for 30 days." />
      </section>
    )
  return (
    <section className="contact-page" aria-label="Recently deleted">
      <ul className="contact-card">
        {gone.map((g) => {
          const left = Math.max(1, KEPT_DAYS - Math.floor((now - g.deletedAt) / DAY))
          return (
            <li key={g.id} className="contact-row">
              <InitialTile initials={contactInitials(g.fullName)} />
              <span className="contact-row-words">
                <span className="contact-row-name">{g.fullName || "No name"}</span>
                <span className="contact-row-hint">{`Deleted ${when(g.deletedAt, now)} · ${left} ${left === 1 ? "day" : "days"} left`}</span>
                {!books.some((b) => b.id === g.bookId) && <span className="contact-row-hint">Its address book is gone, so it comes back on this device.</span>}
              </span>
              <Button variant={phone ? "ghost" : "secondary"} size={phone ? "default" : "sm"} loading={restore.isPending && restore.variables === g.id} onClick={() => void run(g.id)} aria-label={`Restore ${g.fullName}`}>
                Restore
              </Button>
            </li>
          )
        })}
      </ul>
      <p className="px-1 type-caption text-muted-foreground">Each one is gone for good after 30 days.</p>
    </section>
  )
}
