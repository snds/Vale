import { InitialTile } from "@unicron/ui"

import { initials } from "../mail/format"

/** "Priya is here now", "Priya and Noor are here now": who else has the conversation open. */
function words(names: string[]) {
  const short = names.map((n) => n.split(" ")[0]!)
  if (short.length === 1) return `${short[0]} is here now`
  return `${short.slice(0, -1).join(", ")} and ${short.at(-1)} are here now`
}

/** Who else has it open, at the head of the Team panel (ADR-0136). A polite status: an arrival is said when the reader is free. */
export function HereLine({ names }: { names: string[] }) {
  return (
    <p role="status" className="flex min-w-0 items-center gap-3" data-role="people-here">
      {names.length > 0 && (
        <>
          <span className="flex shrink-0 gap-1" aria-hidden>
            {names.map((n) => (
              <InitialTile key={n} size="s" initials={initials({ name: n, email: n })} />
            ))}
          </span>
          <span className="type-ui text-muted-foreground">{words(names)}</span>
        </>
      )}
    </p>
  )
}
