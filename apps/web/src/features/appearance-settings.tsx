import { useId, useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from "react"
import { useTheme } from "next-themes"

import { RadioGroup, RadioGroupItem, useAppFrame } from "@unicron/ui"
import { MessageRow } from "@/features/mail/message-row"
import { SettingCard, SettingCards, SettingPad, SettingOneOf, SettingSwitch } from "@/features/settings/setting-card"
import { TEXT_NAMES, TEXT_SCALES, setLook, useLook, type Density, type Look } from "@/lib/look"
import type { MessageSummary } from "@/core/types"

/**
 * The three choices, in the order shown (ADR-0082, ADR-0129). The values are
 * the ones next-themes stores, and `system` follows the device.
 */
const THEMES = ["system", "light", "dark"] as const
const THEME_NAMES = { system: "System", light: "Light", dark: "Dark" }
const DENSITIES: Density[] = ["roomy", "standard", "compact"]
const DENSITY_NAMES = { roomy: "Roomy", standard: "Standard", compact: "Compact" }

/**
 * Settings › Appearance (ADR-0133), as the canvas draws it: the theme, two
 * messages that show every choice as it is made, then text size, density, the
 * mail list and what makes it easier to see. All of it is this device's, and
 * applies at once; nothing here has a Save.
 */
export function AppearanceSettings() {
  const { theme = "system", setTheme } = useTheme()
  const look = useLook()
  const phone = useAppFrame().phone
  return (
    <SettingCards>
      <SettingCard title="Theme">
        <PictureChoices label="Theme" value={theme} onChange={setTheme} options={THEMES.map((t) => ({ value: t, label: THEME_NAMES[t], picture: <ThemePicture theme={t} /> }))} />
        <SettingSwitch label="Darken messages too" hint="In the dark theme. Off shows each message in its own colors." checked={look.darkenMessages} onChange={(darkenMessages) => setLook({ darkenMessages })} />
      </SettingCard>

      <SettingCard title="Preview">
        {/* A picture of the list, made of its real rows. Nothing in it can be pressed or read out. */}
        <div aria-hidden inert data-slot="setting-row" className="flex flex-col p-1">
          {SAMPLE.map((m) => (
            <MessageRow key={m.id} message={m} onOpen={() => {}} />
          ))}
        </div>
      </SettingCard>

      <SettingCard title="Text size">
        <SettingPad>
          <TextSize value={look.textSize} off={look.matchText} onChange={(textSize) => setLook({ textSize, matchText: false })} />
        </SettingPad>
        <SettingSwitch label={phone ? "Match this phone" : "Match this computer"} hint="Uses the text size from its settings." checked={look.matchText} onChange={(matchText) => setLook({ matchText })} />
      </SettingCard>

      <SettingCard title="Density">
        <PictureChoices label="Density" value={look.density} onChange={(density) => setLook({ density })} options={DENSITIES.map((d) => ({ value: d, label: DENSITY_NAMES[d], picture: <DensityPicture density={d} /> }))} />
      </SettingCard>

      <SettingCard title="Lists">
        <SettingOneOf
          label="Preview lines"
          hint="How much of each message shows."
          value={String(look.previewLines)}
          options={["None", "1 line", "2 lines", "3 lines"].map((label, i) => ({ value: String(i), label }))}
          onChange={(v) => setLook({ previewLines: Number(v) })}
        />
        <SettingSwitch label="Sender photos" checked={look.photos} onChange={(photos) => setLook({ photos })} />
      </SettingCard>

      <SettingCard title="Easier to see" foot="Kept on this device only.">
        <SettingOneOf<Look["contrast"]>
          label="More contrast"
          value={look.contrast}
          options={[
            { value: "system", label: "Same as system" },
            { value: "on", label: "On" },
            { value: "off", label: "Off" },
          ]}
          onChange={(contrast) => setLook({ contrast })}
        />
        {/* No Off: less motion asked of the system always holds. */}
        <SettingOneOf<Look["motion"]>
          label="Less motion"
          value={look.motion}
          options={[
            { value: "system", label: "Same as system" },
            { value: "less", label: "On" },
          ]}
          onChange={(motion) => setLook({ motion })}
        />
        <SettingSwitch label="Underline links" checked={look.underline} onChange={(underline) => setLook({ underline })} />
      </SettingCard>
    </SettingCards>
  )
}

/** One of three, each a picture over its radio and its name. */
function PictureChoices<T extends string>({ label, value, options, onChange }: { label: string; value: string; options: { value: T; label: string; picture: ReactNode }[]; onChange: (value: T) => void }) {
  const id = useId()
  return (
    <div data-slot="setting-row" className="picture-choices">
      <RadioGroup aria-label={label} value={value} onValueChange={(v) => onChange(v as T)}>
        {options.map((o) => (
          <label key={o.value} className="picture-choice" data-picked={o.value === value || undefined}>
            {o.picture}
            <span className="flex items-center gap-2">
              <RadioGroupItem value={o.value} aria-labelledby={`${id}-${o.value}`} />
              <span id={`${id}-${o.value}`} className="setting-name">
                {o.label}
              </span>
            </span>
          </label>
        ))}
      </RadioGroup>
    </div>
  )
}

/** A window in a theme: its sidebar and a few lines. System is half of each. */
function ThemePicture({ theme }: { theme: (typeof THEMES)[number] }) {
  return (
    <span aria-hidden className="choice-picture">
      {(theme === "system" ? (["light", "dark"] as const) : [theme]).map((t) => (
        <span key={t} className="theme-picture" data-look={t}>
          <span>
            <i />
            <i />
            <i />
          </span>
          <span>
            <b />
            <i />
            <i />
          </span>
        </span>
      ))}
    </span>
  )
}

const ROWS: Record<Density, number> = { roomy: 2, standard: 3, compact: 4 }

/** As many messages as fit at each density. */
function DensityPicture({ density }: { density: Density }) {
  return (
    <span aria-hidden className="choice-picture density-picture" data-look={density}>
      {Array.from({ length: ROWS[density] }, (_, i) => (
        <span key={i}>
          <u />
          <span>
            <b />
            <i />
          </span>
        </span>
      ))}
    </span>
  )
}

const LAST = TEXT_SCALES.length - 1

/**
 * The text size, as stops between a small and a large A (ADR-0133; Unicron has no slider). One stop to an
 * arrow key; a press or a drag goes to the nearest. While the device's own size is followed it is dimmed,
 * and moving it takes over again.
 */
function TextSize({ value, off, onChange }: { value: number; off: boolean; onChange: (stop: number) => void }) {
  const track = useRef<HTMLDivElement>(null)
  const to = (stop: number) => {
    const next = Math.min(LAST, Math.max(0, stop))
    if (next !== value || off) onChange(next)
  }
  const at = (e: PointerEvent) => {
    const box = track.current!.getBoundingClientRect()
    to(Math.round(((e.clientX - box.left) / box.width) * LAST))
  }
  const onKeyDown = (e: KeyboardEvent) => {
    const stop = { ArrowRight: value + 1, ArrowUp: value + 1, ArrowLeft: value - 1, ArrowDown: value - 1, Home: 0, End: LAST, PageUp: value + 1, PageDown: value - 1 }[e.key]
    if (stop === undefined) return
    e.preventDefault()
    to(stop)
  }
  return (
    <div className="text-size" data-off={off || undefined}>
      <span aria-hidden>A</span>
      <div
        ref={track}
        role="slider"
        tabIndex={0}
        aria-label="Text size"
        aria-valuemin={1}
        aria-valuemax={LAST + 1}
        aria-valuenow={value + 1}
        aria-valuetext={off ? "Matches this device" : TEXT_NAMES[value]}
        style={{ "--at": value / LAST } as React.CSSProperties}
        onKeyDown={onKeyDown}
        // The size changes the page under the pointer, so a drag moves one stop at a time and only on release of the last.
        onPointerDown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), at(e))}
        onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && at(e)}
      >
        {TEXT_SCALES.map((_, i) => (
          <i key={i} data-past={i <= value || undefined} style={{ insetInlineStart: `${(i / LAST) * 100}%` }} />
        ))}
        <b />
      </div>
      <span aria-hidden>A</span>
    </div>
  )
}

/** Two messages nobody sent. Times are today's, so they read as a clock. */
const today = (hour: number, minute: number) => Math.floor(new Date().setHours(hour, minute, 0, 0) / 1000)
const sample = (id: string, name: string, subject: string, preview: string, at: number, seen: boolean): MessageSummary =>
  ({ id, accountId: "", from: { name, email: `${id}@example.com` }, subject, preview, sortAt: at, seen, flagged: false, hasAttachments: false, threadCount: 1, mailbox: "INBOX" }) as unknown as MessageSummary
const SAMPLE = [
  sample("mira", "Mira Okafor", "Kitchen tile, final pick", "I went with the matte sage. Can you confirm the grout by Friday? The shop holds our order until the weekend, and after that the price goes up.", today(9, 41), false),
  sample("dad", "Dad", "Thanksgiving plan", "We land Wednesday at 4. Can someone grab us?", today(8, 30), true),
]
