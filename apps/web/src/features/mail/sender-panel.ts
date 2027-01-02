import { create } from "zustand"

import type { Address, MessageSummary } from "@/core/types"

/** The panel by choice, kept per device (ADR-0123): it stands open until someone closes it. */
const OPEN_KEY = "vale.mail.sender-panel"
const chosen = () => {
  try {
    return localStorage.getItem(OPEN_KEY) !== "0"
  } catch {
    // Storage can be off: the panel starts open.
    return true
  }
}

/** Who the open conversation's sender panel is about, and whether it shows (brief M5; DC5). */
interface SenderPanelState {
  from: Address | null
  threadId: string | null
  onOpenThread?: (row: MessageSummary) => void
  open: boolean
  /** A conversation with a team has a second side: the one picked last, for as long as the app is open. The team's leads. */
  side: "sender" | "team"
  /** What the open conversation is called, for the link it is shared by. */
  subject: string
}
export const useSenderPanel = create<SenderPanelState>(() => ({ from: null, threadId: null, open: chosen(), side: "team", subject: "" }))

/** The open conversation tells the panel whom it is about; where there is room it stands open beside the message. */
export const setSenderPanel = (from: Address | null, threadId: string | null, subject = "", onOpenThread?: (row: MessageSummary) => void) =>
  useSenderPanel.setState({ from, threadId, subject, onOpenThread })
/** Shows one side of the panel: who sent it, or the team's. */
export const showSide = (side: "sender" | "team") => {
  useSenderPanel.setState({ side })
  showSenderPanel(true)
}
/** Shows or hides the panel, as someone asked: the choice is kept. The frame's own closing for want of room is not one. */
export const showSenderPanel = (open: boolean) => {
  useSenderPanel.setState({ open })
  try {
    localStorage.setItem(OPEN_KEY, open ? "1" : "0")
  } catch {
    // Storage can be off: the choice lasts until the app closes.
  }
}
