import { toast } from "@unicron/ui"

import { getCoreClient } from "@/core/client"
import { useMailAction } from "@/core/queries"
import type { Address, Category, SenderDecision } from "@/core/types"

import { displayName } from "./format"
import { CATEGORIES } from "./lanes"

/** What a decision says once it is made (brief M3): the toast's words and, for keeping out, what it leaves behind. */
const DONE: Record<SenderDecision, (who: string) => { title: string; description?: string }> = {
  allowed: (who) => ({ title: `${who} can reach your inbox` }),
  screened_out: (who) => ({ title: `Kept out ${who}`, description: "Mail already archived stays in Archive" }),
  blocked: (who) => ({ title: `Blocked ${who}` }),
}

const PAGE = 200

/** Decide about a sender, or move them to a category, with an Undo. */
export function useSenderActions() {
  const decide = useMailAction<{ email: string; decision: SenderDecision | null }>((c, a) => c.decideSender(a.email, a.decision))
  const move = useMailAction<{ email: string; category: Category | null }>((c, a) => c.setSenderCategory(a.email, a.category))
  const all = useMailAction<{ emails: string[]; decision: SenderDecision | null }>(async (c, a) => {
    for (const email of a.emails) await c.decideSender(email, a.decision)
  })
  return {
    /** Keeps out everyone who waits in the Screener, past the pages on screen too; Undo forgets them all. */
    async keepAllOut(accountId: string | null) {
      const client = await getCoreClient()
      const emails = new Set<string>()
      for (let offset = 0; ; offset += PAGE) {
        const page = await client.listMessages({ lane: "screener", accountId, search: null, category: null, split: null, limit: PAGE, offset })
        for (const m of page) emails.add(m.from.email)
        if (page.length < PAGE) break
      }
      await all.mutateAsync({ emails: [...emails], decision: "screened_out" })
      toast(`Kept out ${emails.size} ${emails.size === 1 ? "sender" : "senders"}`, {
        description: "Mail already archived stays in Archive",
        action: { label: "Undo", onClick: () => all.mutate({ emails: [...emails], decision: null }, { onError: (e) => toast.error(e.message) }) },
      })
    },
    /** `then` runs after it's done, e.g. to close the reader (closing first would drop the toast). */
    decide(from: Address, decision: SenderDecision, then?: () => void) {
      decide.mutate(
        { email: from.email, decision },
        {
          onSuccess: () => {
            const done = DONE[decision](displayName(from))
            toast(done.title, {
              description: done.description,
              // Undo forgets the decision. Mail already archived stays in Archive.
              action: { label: "Undo", onClick: () => decide.mutate({ email: from.email, decision: null }) },
            })
            then?.()
          },
          onError: (e) => toast.error(e.message),
        },
      )
    },
    move(from: Address, category: Category) {
      move.mutate(
        { email: from.email, category },
        {
          onSuccess: () =>
            toast.success(`Mail from ${displayName(from)} goes to ${CATEGORIES.find((c) => c.id === category)!.label}`, {
              // Back to what the headers say (the row only knows the result, not an earlier override).
              action: { label: "Undo", onClick: () => move.mutate({ email: from.email, category: null }) },
            }),
          onError: (e) => toast.error(e.message),
        },
      )
    },
  }
}
