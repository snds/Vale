import { create } from "zustand"

import type { TeamThread } from "@/core/types"

/**
 * Which shared conversations you have opened since they last changed (ADR-0136), for the list's unread
 * dot. Kept per device: the core does not record what you read in Team.
 */
const KEY = "vale.team.seen"

const read = (): Record<string, number> => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, number>
  } catch {
    // Storage can be off or hold something else: everything reads as not opened yet.
    return {}
  }
}

const useSeen = create<Record<string, number>>(read)

const changed = (t: TeamThread) => t.latest ?? t.updated

/** Marks it read up to its newest message. */
export function markTeamSeen(t: TeamThread) {
  if ((useSeen.getState()[t.id] ?? 0) >= changed(t)) return
  useSeen.setState({ [t.id]: changed(t) })
  try {
    localStorage.setItem(KEY, JSON.stringify(useSeen.getState()))
  } catch {
    // Storage can be off: it stays read until the app closes.
  }
}

/** Something new in it since you last opened it. Your own shares start read, and a stopped one never changes. */
export function useTeamUnread() {
  const seen = useSeen()
  return (t: TeamThread) => !t.revoked && changed(t) > (seen[t.id] ?? (t.role === "owner" ? Infinity : 0))
}
