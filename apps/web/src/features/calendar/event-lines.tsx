import type { ReactNode } from "react"

import { AdaptiveMenu, Button, Icon, useAppFrame } from "@unicron/ui"

import { PickedValue, SettingRow } from "../settings/setting-card"

// The event form's lines (ADR-0137). On a desktop each is one line of the window: its name at the left, its
// value beside it, a control at the end. On a phone the same choices are rows of a card.

/** A line that holds more than one field. `name` is what it is called; `as` names the group where that is not enough. */
export function EventLine({ name, as, end, children }: { name: string; as?: string; end?: ReactNode; children: ReactNode }) {
  return (
    <div className="event-line" role="group" aria-label={as ?? name}>
      <span className="event-line-name" aria-hidden>
        {name}
      </span>
      <div className="event-line-value">{children}</div>
      {end}
    </div>
  )
}

/** A line with a field of its own, which brings its own name. */
export function TypedLine({ end, kind, children }: { end?: ReactNode; kind?: "title" | "notes"; children: ReactNode }) {
  return (
    <div className="compose-line" data-line={kind}>
      {children}
      {end}
    </div>
  )
}

/** A value picked from a menu: the value and a chevron. `note` is one line more that the value needs. */
export function PickLine({ name, value, mark, note, children }: { name: string; value: string; mark?: ReactNode; note?: ReactNode; /** The menu's rows. */ children: ReactNode }) {
  const phone = useAppFrame().phone
  const menu = (
    <AdaptiveMenu
      title={name}
      align={phone ? "end" : "start"}
      trigger={
        <Button type="button" variant="ghost" size="sm" aria-label={`${name}, ${value}`}>
          {mark}
          {phone ? (
            <PickedValue>{value}</PickedValue>
          ) : (
            <>
              <span className="fade-truncate">{value}</span>
              <Icon name="chevron--down" size="sm" />
            </>
          )}
        </Button>
      }
    >
      {children}
    </AdaptiveMenu>
  )
  return <ValueLine name={name} note={note} value={menu} />
}

/** A line whose value is a control made elsewhere (the time zone's own picker). */
export function ValueLine({ name, note, value }: { name: string; note?: ReactNode; value: ReactNode }) {
  const phone = useAppFrame().phone
  if (phone)
    return (
      <SettingRow label={name} hint={note}>
        <span className="setting-pick">{value}</span>
      </SettingRow>
    )
  return (
    <EventLine name={name}>
      {value}
      {note && <span className="event-line-note type-caption text-text-secondary">{note}</span>}
    </EventLine>
  )
}
