import { AdaptiveMenu, AdaptiveMenuItem, Button, Icon } from "@unicron/ui"
import { useMailAction, useSenders } from "@/core/queries"
import type { Category, Sender } from "@/core/types"
import { CATEGORIES } from "@/features/mail/lanes"
import { useSettingSave } from "@/features/settings/save"
import { RowAction, SettingCard, SettingRow } from "@/features/settings/setting-card"

type Undo = "decision" | "category"

/** A decision and the words that take it back (brief T2). */
interface Decided {
  undo: Undo
  /** What the row says was decided. */
  says: string
  /** The trailing action, or its item in the row's menu. */
  action: string
}

const categoryName = (c: Category) => CATEGORIES.find((x) => x.id === c)?.label ?? c

/** What was decided about a sender, the decision first: a sender with two has the second in the row's menu. */
function decided(s: Sender): Decided[] {
  const out: Decided[] = []
  if (s.decision === "blocked") out.push({ undo: "decision", says: "Blocked", action: "Unblock" })
  if (s.decision === "screened_out") out.push({ undo: "decision", says: "Kept out", action: "Let in" })
  if (s.category) out.push({ undo: "category", says: `Always in ${categoryName(s.category)}`, action: "Reset category" })
  return out
}

/** The senders you decided about, each with the way back. Nothing while there are none. */
export function DecidedSenders() {
  const { data: senders = [] } = useSenders()
  const forget = useMailAction<{ email: string; what: Undo }>((c, a) => (a.what === "decision" ? c.decideSender(a.email, null) : c.setSenderCategory(a.email, null)))
  const save = useSettingSave()
  const listed = senders.filter((s) => decided(s).length)
  if (!listed.length) return null
  return (
    <SettingCard title="Senders you decided">
      {listed.map((s) => {
        const [first, second] = decided(s)
        const name = s.name || s.email
        const undo = (what: Undo) => save.run(`sender:${s.email}`, forget.mutateAsync({ email: s.email, what }))
        return (
          <SettingRow key={s.email} label={name} hint={[s.name && s.email, first?.says, second?.says].filter(Boolean).join(" · ")} failed={save.failed(`sender:${s.email}`)}>
            {first && (
              <RowAction aria-label={`${first.action}, ${name}`} onClick={() => undo(first.undo)}>
                {first.action}
              </RowAction>
            )}
            {second && (
              <AdaptiveMenu
                title={`More actions for ${name}`}
                trigger={
                  <Button variant="ghost" size="icon-sm" aria-label={`More actions for ${name}`}>
                    <Icon name="overflow-menu--horizontal" />
                  </Button>
                }
              >
                <AdaptiveMenuItem onSelect={() => undo(second.undo)}>{second.action}</AdaptiveMenuItem>
              </AdaptiveMenu>
            )}
          </SettingRow>
        )
      })}
    </SettingCard>
  )
}
