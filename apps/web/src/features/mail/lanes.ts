import type { Category, Lane } from "@/core/types"

/**
 * A lane of conversations, the Outbox, or conversations shared with teammates. The Outbox keeps the id
 * "scheduled" it had as the Scheduled lane (ADR-0095: renamed, Q3 and DC9), so a place kept anywhere still opens it.
 */
export type MailTab = Lane | "scheduled" | "team" | "mine"

export const LANES: { id: MailTab; label: string }[] = [
  { id: "inbox", label: "Inbox" },
  // A shared inbox (ADR-0063): only with a team on the gateway.
  { id: "mine", label: "Assigned to me" },
  { id: "screener", label: "Screener" },
  { id: "unread", label: "Unread" },
  { id: "starred", label: "Starred" },
  { id: "waiting", label: "Waiting" },
  { id: "snoozed", label: "Snoozed" },
  { id: "scheduled", label: "Outbox" },
  { id: "sent", label: "Sent" },
  { id: "archive", label: "Archive" },
  { id: "team", label: "Team" },
]

/**
 * Lanes that narrow mail rather than file it (ADR-0123): on a desktop the list header's Filter opens them,
 * so the sidebar lists one only while it is open.
 */
export const FILTERS: MailTab[] = ["unread", "starred", "waiting"]

/** The inbox's filter chips (Spark's smart inbox). */
export const CATEGORIES: { id: Category; label: string; empty: string }[] = [
  { id: "people", label: "People", empty: "No mail from people" },
  { id: "updates", label: "Updates", empty: "No receipts or alerts" },
  { id: "newsletters", label: "Newsletters", empty: "No newsletters" },
]
