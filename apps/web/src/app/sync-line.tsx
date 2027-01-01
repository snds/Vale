import type { ReactNode } from "react"

import { Icon, type IconName } from "@unicron/ui"
import { useAccounts, useCore } from "@/core/queries"
import { relativeAge } from "@/features/mail/row-time"
import { useNowSecs } from "@/hooks/use-now"

import { checkMail, useLiveStatus } from "./live-status"

/** What the sidebar's foot says on every screen (ADR-0122): the state of your mail, in a few words. A press checks again. */
export function useSyncLine(): { icon: IconName; mark?: ReactNode; text: string; onClick?: () => void } | null {
  const live = useLiveStatus()
  const { data: core } = useCore()
  const { data: accounts = [] } = useAccounts()
  const now = useNowSecs(30_000)
  if (!accounts.length) return null
  // A send has its own place, with UNDO, in the title row: the foot keeps to the sync.
  if (live && live.kind !== "sending")
    return live.tone === "critical"
      ? { icon: "warning--alt", mark: <span className="flex shrink-0 text-critical-text"><Icon name="warning--alt" size="sm" /></span>, text: live.line }
      : { icon: live.kind === "offline" ? "cloud--offline" : "renew", text: live.line }
  const times = accounts.map((a) => a.lastSync).filter((t): t is number => t !== null)
  if (!times.length) return null
  // The oldest of them, so the line never claims more than is true.
  const oldest = Math.min(...times)
  const text = now - oldest < 60 ? "Synced just now" : `Synced ${relativeAge(oldest, new Date(now * 1000))}`
  return { icon: "renew", text, onClick: core ? () => void checkMail() : undefined }
}
