import { useUi } from "@/app/ui-store"
import { toast } from "@unicron/ui"
import { getCoreClient } from "@/core/client"
import { useMailPrefs } from "@/core/queries"

import { replyDraft, replyTarget } from "../mail/format"

/** The owner sends what the team wrote: it opens in the composer, on their real conversation, quoted as their mail settings say. */
export function useAnswerTogether(threadId: string | null) {
  const { data: prefs } = useMailPrefs()
  const openComposer = useUi((s) => s.openComposer)
  return async (html: string) => {
    const thread = threadId ? await getCoreClient().then((c) => c.getThread(threadId)).catch(() => []) : []
    const target = replyTarget(thread)
    if (!target) return void toast.error("That conversation isn't in your mail any more")
    const draft = replyDraft(target, { quote: prefs?.quote ?? true, replyBelow: prefs?.replyBelow ?? false, openingHtml: html })
    // A conversation of your own mail only answers whom you wrote to.
    openComposer(target.mailbox === "Sent" ? { ...draft, to: target.to } : draft)
  }
}
