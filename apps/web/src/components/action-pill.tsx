import type { ReactNode } from "react"

/**
 * A phone's actions on what is open, in one pill at the foot of the screen (ADR-0124), beside the one
 * primary button. It fills the bottom row as the tab bar does on a section's first screen. Each child
 * is an icon button and takes an equal share.
 */
export function ActionPill({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} data-slot="action-pill" className="rule-box flex h-control min-w-0 flex-1 items-center rounded-full bg-surface-raised p-1 [&>*]:flex-1">
      {children}
    </div>
  )
}
