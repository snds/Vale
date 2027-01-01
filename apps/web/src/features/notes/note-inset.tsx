import type { ReactNode } from "react"

import { AppFrameInset, cn, useAppFrame } from "@unicron/ui"

/** The note's column (ADR-0126): 680 wide and centered under its header from medium width up, a phone's own margins below that. */
export function NoteInset({ children, className }: { children: ReactNode; className?: string }) {
  if (useAppFrame().phone) return <AppFrameInset>{children}</AppFrameInset>
  return <div data-note-column="" className={cn("mx-auto w-full max-w-170 px-8", className)}>{children}</div>
}
