import { useId, type ReactNode } from "react"

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Switch } from "@unicron/ui"

/**
 * A group of settings as the canvas draws it (ADR-0128): a small heading over one bordered card, a row
 * for each setting with its control at the end. Each row says what it is, and one line more only where
 * the name is not enough. The group is a region named by its heading, as `SettingBlock` is.
 */
export function SettingCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} data-slot="setting-card" className="flex flex-col gap-2">
      <h2 className="type-overline text-muted-foreground">{title}</h2>
      <div className="setting-card">{children}</div>
    </section>
  )
}

interface RowProps {
  label: string
  /** One short line under the name. */
  hint?: string
  /** Why the setting cannot be changed now. It takes the hint's place, and the control points at it. */
  off?: string
  /** The server's words when the last save failed. */
  failed?: string | null
}

function Row({ label, hint, off, failed, labelId, hintId, htmlFor, children }: RowProps & { labelId: string; hintId: string; htmlFor?: string; children: ReactNode }) {
  const line = off ?? hint
  return (
    <div data-slot="setting-row" className="flex min-h-13 items-center gap-4 px-4 py-2">
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <label id={labelId} htmlFor={htmlFor} className="type-ui text-foreground">
          {label}
        </label>
        {line && (
          <span id={hintId} className="type-meta text-muted-foreground">
            {line}
          </span>
        )}
        {failed && (
          <span role="alert" data-slot="save-failed" className="type-meta text-critical-text">
            {failed}
          </span>
        )}
      </span>
      {children}
    </div>
  )
}

/** A setting that is on or off. */
export function SettingSwitch({ checked, onChange, ...row }: RowProps & { checked: boolean; onChange: (on: boolean) => void }) {
  const id = useId()
  const hinted = row.off ?? row.hint
  return (
    <Row {...row} labelId={`${id}-label`} hintId={`${id}-hint`} htmlFor={id}>
      <span className={row.off ? "flex opacity-50" : "flex"}>
        <Switch id={id} aria-describedby={hinted ? `${id}-hint` : undefined} checked={checked} readOnly={!!row.off} aria-disabled={row.off ? true : undefined} onCheckedChange={onChange} />
      </span>
    </Row>
  )
}

/** A setting with one of a few values, which the button shows. */
export function SettingSelect<T extends string>({ value, options, onChange, ...row }: RowProps & { value: T; options: { value: T; label: string }[]; onChange: (value: T) => void }) {
  const id = useId()
  return (
    <Row {...row} labelId={`${id}-label`} hintId={`${id}-hint`}>
      <Select items={options} value={value} onValueChange={(v) => v !== null && onChange(v as T)}>
        <SelectTrigger size="sm" aria-labelledby={`${id}-label`} aria-describedby={row.hint ? `${id}-hint` : undefined}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent align="end">
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Row>
  )
}
