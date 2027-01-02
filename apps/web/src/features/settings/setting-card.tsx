import { useId, type ComponentProps, type ReactNode } from "react"

import {
  AdaptiveMenu,
  AdaptiveMenuRadioGroup,
  AdaptiveMenuRadioItem,
  Button,
  Icon,
  RadioGroup,
  RadioGroupItem,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatusOrb,
  Switch,
  useAppFrame,
  type StatusOrbState,
} from "@unicron/ui"

/**
 * What every settings page is made of (ADR-0128, ADR-0133), at every size: a small heading over one
 * bordered card, and a row for each setting with its control at the end. A phone's rows are taller, its
 * selects open a sheet, and its small buttons are words in the accent. Each row says what it is, and one
 * line more only where the name is not enough.
 */

/** A page's cards, one under the other. */
export function SettingCards({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-6">{children}</div>
}

/** A group of settings. A region named by its heading; without one, `label` names it. */
export function SettingCard({ title, label, action, foot, children, ref }: { title?: string; label?: string; /** One text button beside the heading ("New template"). */ action?: ReactNode; /** One line under the card. */ foot?: ReactNode; children: ReactNode; ref?: React.Ref<HTMLElement> }) {
  return (
    <section ref={ref} aria-label={title ?? label} data-slot="setting-card" className="flex flex-col gap-2">
      {(title || action) && (
        <div className="flex min-h-5 items-center justify-between gap-4">
          <h2 className="type-overline text-muted-foreground">{title}</h2>
          {action}
        </div>
      )}
      <div className="setting-card">{children}</div>
      {foot && <div className="type-meta text-muted-foreground">{foot}</div>}
    </section>
  )
}

/** The text button beside a card's heading. */
export function SettingAction({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <span className="setting-action">
      <Button variant="link" size="inline" onClick={onClick}>
        {children}
      </Button>
    </span>
  )
}

interface RowProps {
  label: string
  /** The name as drawn, when `label` says more than the eye needs ("About, Update ready"). */
  shown?: string
  /** One short line under the name. */
  hint?: ReactNode
  /** Why the setting cannot be changed now. It takes the hint's place, and the control points at it. */
  off?: string
  /** What is wrong, in the failure's own words: it stands under the hint. */
  failed?: string | null
}

/** A row's name and what stands under it. */
function Words({ label, shown, hint, off, failed, labelId, hintId, htmlFor }: RowProps & { labelId: string; hintId: string; htmlFor?: string }) {
  const line = off ?? hint
  const Name = htmlFor ? "label" : "span"
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
      <Name id={labelId} htmlFor={htmlFor} className="setting-name text-foreground">
        {shown ? (
          <>
            <span className="sr-only">{label}</span>
            <span aria-hidden>{shown}</span>
          </>
        ) : (
          label
        )}
      </Name>
      {line && (
        <span id={hintId} className="setting-hint text-muted-foreground">
          {line}
        </span>
      )}
      {failed && (
        <span role="alert" data-slot="save-failed" className="setting-hint text-critical-text">
          {failed}
        </span>
      )}
    </span>
  )
}

const ROW = "flex min-h-13 w-full items-center gap-4 px-4 py-2 text-left"

/**
 * A row. `onOpen` or `href` makes the whole row the way in, with a chevron at its end; otherwise
 * `children` are its value or its buttons, and the row is a group named by its label.
 */
export function SettingRow({ lead, onOpen, href, children, disabled, ...row }: RowProps & { /** A mark, a tile or an icon before the name. */ lead?: ReactNode; onOpen?: () => void; href?: string; disabled?: boolean; children?: ReactNode }) {
  const id = useId()
  const words = <Words {...row} labelId={`${id}-label`} hintId={`${id}-hint`} />
  const hinted = row.off || row.hint ? `${id}-hint` : undefined
  if (onOpen || href) {
    const Tag = href ? "a" : "button"
    return (
      <Tag
        {...(href ? { href, target: "_blank", rel: "noopener noreferrer" } : { type: "button" as const, onClick: () => !disabled && !row.off && onOpen?.() })}
        aria-labelledby={`${id}-label`}
        aria-describedby={hinted}
        aria-disabled={disabled || row.off ? true : undefined}
        data-slot="setting-row"
        data-open-row=""
        className={ROW}
      >
        {lead}
        {words}
        {children}
        {!row.off && <Icon name="chevron--right" size="sm" tone="muted" />}
      </Tag>
    )
  }
  return (
    <div role="group" aria-labelledby={`${id}-label`} data-slot="setting-row" className={ROW}>
      {lead}
      {words}
      {children && <span className="flex min-w-0 max-w-3/5 shrink-0 items-center justify-end gap-2">{children}</span>}
    </div>
  )
}

/** A fact at a row's end. */
export function SettingValue({ children }: { children: ReactNode }) {
  return <span className="setting-name min-w-0 truncate text-muted-foreground">{children}</span>
}

/** A state at a row's end: its mark, then the same in words. */
export function SettingState({ state, children }: { state: StatusOrbState; children: ReactNode }) {
  return (
    <span role="status" className="setting-name flex items-center gap-2 whitespace-nowrap text-muted-foreground">
      <span aria-hidden className="flex">
        <StatusOrb state={state} tooltip={false} />
      </span>
      {children}
    </span>
  )
}

/** A row's button: outlined on a desktop, words in the accent on a phone. The one primary stays filled at both. */
export function RowAction({ variant = "secondary", disabled, loading, onClick, "aria-label": name, children }: Pick<ComponentProps<typeof Button>, "variant" | "disabled" | "loading" | "onClick" | "aria-label" | "children">) {
  const phone = useAppFrame().phone
  return (
    <Button type="button" size="sm" variant={phone && variant === "secondary" ? "link" : variant} disabled={disabled} loading={loading} onClick={onClick} aria-label={name}>
      {children}
    </Button>
  )
}

/** A setting that is on or off. */
export function SettingSwitch({ checked, onChange, disabled, ...row }: RowProps & { checked: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  const id = useId()
  const off = !!row.off || disabled
  return (
    <div data-slot="setting-row" className={ROW}>
      <Words {...row} labelId={`${id}-label`} hintId={`${id}-hint`} htmlFor={id} />
      <span className={off ? "flex opacity-50" : "flex"}>
        <Switch id={id} aria-describedby={(row.off ?? row.hint) ? `${id}-hint` : undefined} checked={checked} readOnly={off} aria-disabled={off ? true : undefined} onCheckedChange={onChange} />
      </span>
    </div>
  )
}

/** What a row's value shows when it is a button that opens a list: the value, and a chevron. It goes in a Button inside `.setting-pick`. */
export function PickedValue({ children }: { children: ReactNode }) {
  const phone = useAppFrame().phone
  return (
    <>
      <span className="truncate">{children}</span>
      <Icon name={phone ? "chevron--right" : "chevron--down"} size="sm" />
    </>
  )
}

export interface SettingOption<T extends string> {
  value: T
  label: string
  /** One line under it in a phone's sheet, where there is room to say what it does. */
  hint?: string
  /** A color or an icon before the name. */
  mark?: ReactNode
}

/** A choice's name, with its mark before it. */
function OptionName({ option: o }: { option: Pick<SettingOption<string>, "label" | "mark"> }) {
  if (!o.mark) return o.label
  return (
    <span className="flex items-center gap-2">
      {o.mark}
      {o.label}
    </span>
  )
}

/** A setting with one of a few values: a small select, or on a phone the value, which opens a sheet of them. */
export function SettingOneOf<T extends string>({ value, options, onChange, disabled, ...row }: RowProps & { value: T; options: SettingOption<T>[]; disabled?: boolean; onChange: (value: T) => void }) {
  const id = useId()
  const phone = useAppFrame().phone
  const labelId = `${id}-label`
  const hinted = row.hint ? `${id}-hint` : undefined
  const picked = options.find((o) => o.value === value) ?? { label: value }
  const words = <Words {...row} labelId={labelId} hintId={`${id}-hint`} />
  if (phone) {
    return (
      <div role="group" aria-labelledby={labelId} data-slot="setting-row" className={ROW}>
        {words}
        <span className="setting-pick">
          <AdaptiveMenu
            title={row.label}
            trigger={
              <Button variant="ghost" size="sm" id={`${id}-value`} disabled={disabled} aria-labelledby={`${labelId} ${id}-value`} aria-describedby={hinted}>
                <PickedValue>
                  <OptionName option={picked} />
                </PickedValue>
              </Button>
            }
          >
            <AdaptiveMenuRadioGroup value={value} onValueChange={(v) => onChange(v as T)}>
              {options.map((o) => (
                <AdaptiveMenuRadioItem key={o.value} value={o.value}>
                  <span className="flex min-w-0 flex-col gap-0.5 py-1.5">
                    <span className="type-body">
                      <OptionName option={o} />
                    </span>
                    {o.hint && <span className="type-caption text-muted-foreground">{o.hint}</span>}
                  </span>
                </AdaptiveMenuRadioItem>
              ))}
            </AdaptiveMenuRadioGroup>
          </AdaptiveMenu>
        </span>
      </div>
    )
  }
  return (
    <div data-slot="setting-row" className={ROW}>
      {words}
      <Select items={options} value={value} disabled={disabled} onValueChange={(v) => v !== null && onChange(v as T)}>
        <SelectTrigger size="sm" aria-labelledby={labelId} aria-describedby={hinted}>
          <SelectValue>{() => <OptionName option={picked} />}</SelectValue>
        </SelectTrigger>
        <SelectContent align="end">
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              <OptionName option={o} />
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

/** One of a few, each with the line that says what it means, where the difference has to be read to choose. */
export function SettingChoices<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: SettingOption<T>[]; onChange: (value: T) => void }) {
  const id = useId()
  return (
    <RadioGroup aria-label={label} value={value} onValueChange={(v) => onChange(v as T)}>
      {options.map((o) => (
        <label key={o.value} data-slot="setting-row" className={ROW}>
          <RadioGroupItem value={o.value} aria-labelledby={`${id}-${o.value}`} aria-describedby={o.hint ? `${id}-${o.value}-hint` : undefined} />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span id={`${id}-${o.value}`} className="setting-name text-foreground">
              {o.label}
            </span>
            {o.hint && (
              <span id={`${id}-${o.value}-hint`} className="setting-hint text-muted-foreground">
                {o.hint}
              </span>
            )}
          </span>
        </label>
      ))}
    </RadioGroup>
  )
}

/** Room inside a card for what is not a row: fields, a picture, a question's answer. */
export function SettingPad({ children }: { children: ReactNode }) {
  return (
    <div data-slot="setting-row" className="flex flex-col gap-4 p-4">
      {children}
    </div>
  )
}
