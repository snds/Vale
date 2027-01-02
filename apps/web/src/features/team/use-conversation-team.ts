import { useEffect } from "react"

import { sayHere } from "@/core/client"
import { useSharedInbox, useThreadShare, useThreadTeam } from "@/core/queries"

import { useTeamLive } from "./team-sync"
import { useHereIn, useTeamDoc } from "./use-team-doc"

/** Whether a conversation of yours has a team at all, and how many comments they left: the panel's second tab. */
export function useConversationTeam(threadId: string | null) {
  const inbox = useSharedInbox()
  const { data: share } = useThreadShare(threadId)
  const { data: team } = useThreadTeam(inbox ? threadId : null)
  const { data } = useTeamDoc(share?.id ?? null)
  return { shown: !!threadId && (inbox || !!share), count: (team?.comments.length ?? 0) + (data?.comments.length ?? 0) }
}

/** While a conversation is open, the others on it see you there: a shared inbox's team (ADR-0063) and people with its link (ADR-0061). */
export function useTeamPresence(threadId: string, inbox: boolean, shareId: string | null) {
  useHereIn(shareId, useTeamLive((s) => !!(shareId && s[shareId])))
  useEffect(() => {
    if (!inbox) return
    const say = (t: string | null) => void sayHere(t).catch(() => {})
    say(threadId)
    // The gateway forgets after 70 seconds without hearing again.
    const beat = setInterval(() => say(threadId), 30_000)
    return () => {
      clearInterval(beat)
      say(null)
    }
  }, [threadId, inbox])
}
