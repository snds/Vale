import { useState, type KeyboardEvent, type ReactNode } from "react"

import { Button, Kbd, SwipeAction, useAppFrame, type IconName, type SwipeActionTone, toast } from "@unicron/ui"
import { isMember } from "@/core/client"
import { useKeyBindings, useSetKeyBindings, useSetSwipeActions, useSwipeActions } from "@/core/queries"
import type { SwipeActionId, SwipeActions } from "@/core/types"
import { useSettingSave } from "@/features/settings/save"
import { SaveFailed } from "@/features/settings/save-failed"
import { SettingAction, SettingCard, SettingCards, SettingRow, SettingOneOf } from "@/features/settings/setting-card"
import { DEFAULT_KEYS, KEY_COMMANDS, type KeyArea, keyLabel, keyProblem, rebind } from "@/lib/keys"

import { SWIPE_CHOICES } from "./mail/vocabulary"

/**
 * The four tiles of brief M1, from the content outwards, and the stored slot
 * each one shows (ADR-0025's four slots keep their names; DC2, Q4).
 */
const SLOTS: { key: keyof SwipeActions; label: string; hint?: string }[] = [
  { key: "right", label: "Swipe right" },
  { key: "left", label: "Swipe left", hint: "All the way runs it." },
  { key: "leftLong", label: "Swipe left, second button" },
  { key: "rightLong", label: "Swipe left, third button" },
]

/** What a tile shows for each choice, as a resting row's swipe shows it (`useMailVerbs`). "Nothing" shows no tile. */
const TILE: Record<Exclude<SwipeActionId, "none">, { icon: IconName; label: string }> = {
  read: { icon: "view", label: "Read" },
  archive: { icon: "archive", label: "Archive" },
  star: { icon: "star", label: "Star" },
  "snooze-tomorrow": { icon: "time", label: "Snooze" },
  "snooze-next-week": { icon: "time", label: "Snooze" },
  remind: { icon: "notification", label: "Remind" },
  newsletters: { icon: "blog", label: "Newsletters" },
}

const AREAS: { area: KeyArea; heading: string }[] = [
  { area: "mail", heading: "Keys in Mail" },
  { area: "calendar", heading: "Keys in Calendar" },
]

const MOD = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl+"

/** Keys that never change (brief T6, X7), as facts. Quick note is the owner's: a team member has no notes. */
const FIXED: { keys: string; does: string; notes?: boolean }[] = [
  { keys: `${MOD}K`, does: "Search and commands" },
  { keys: "⌥N", does: "Quick note", notes: true },
  { keys: `${MOD},`, does: "Settings" },
  { keys: `${MOD}\\`, does: "Hide or show the sidebar" },
  { keys: `${MOD}Z`, does: "Take back a message" },
  { keys: "?", does: "All the keys" },
  { keys: "esc", does: "Close what's on top" },
]

/** Keys that only modify another key; capture waits past them. */
const MODIFIERS = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock", "Fn", "OS"])

/**
 * Settings › Shortcuts and gestures (brief T6; ADR-0025, ADR-0032,
 * ADR-0133): one vocabulary, every way in. Swipes: a picture of the tiles as
 * set, then a select for each. Keys in Mail and in Calendar: a row per
 * command whose key is a button that captures the next key. Then the keys
 * that stay the same. A phone has the swipes alone. Swipes and
 * keys are the core's, so they follow you to every device; every change
 * saves at once and silently.
 */
export function ShortcutSettings() {
  const { data: swipes } = useSwipeActions()
  const saveSwipes = useSetSwipeActions()
  const { data: keys } = useKeyBindings()
  const saveKeys = useSetKeyBindings()
  const save = useSettingSave()
  const phone = useAppFrame().phone
  const [capturing, setCapturing] = useState<string | null>(null)

  const setSwipe = (key: keyof SwipeActions, id: SwipeActionId) => swipes && swipes[key] !== id && save.run(`swipe.${key}`, saveSwipes.mutateAsync({ ...swipes, [key]: id }))
  const assign = (id: string, key: string) => {
    if (!keys) return
    const { next, swapped } = rebind(keys, id, key)
    save.run(
      id,
      saveKeys.mutateAsync(next).then(() => {
        // Silent, as every setting is, unless another command lost its key to this one.
        if (swapped) toast(`Swapped with ${swapped.does}`)
      }),
    )
  }
  const changed = !!keys && KEY_COMMANDS.some((c) => keys[c.id] !== DEFAULT_KEYS[c.id])
  const reset = () => {
    if (!keys) return
    const before = keys
    save.run(
      "reset",
      saveKeys.mutateAsync({}).then(() => toast("Keys reset to the defaults", { action: { label: "Undo", onClick: () => save.run("reset", saveKeys.mutateAsync(before)) } })),
    )
  }
  const member = isMember()

  return (
    <SettingCards>
      <SettingCard title="Swipes in the mail list" foot="In the Screener, right lets a sender in and left keeps them out.">
        {swipes && <SwipePicture swipes={swipes} />}
        {SLOTS.map((slot) => (
          <SettingOneOf
            key={slot.key}
            label={slot.label}
            hint={slot.hint}
            value={swipes?.[slot.key] ?? "none"}
            disabled={!swipes}
            options={SWIPE_CHOICES.map((c) => ({ value: c.id, label: c.label }))}
            onChange={(v) => setSwipe(slot.key, v)}
            failed={save.failed(`swipe.${slot.key}`)}
          />
        ))}
      </SettingCard>

      {/* A phone has no keys. */}
      {!phone &&
        AREAS.map(({ area, heading }) => (
          <SettingCard
            key={area}
            title={heading}
            action={
              area === "mail" && changed ? (
                <SettingAction onClick={reset}>Reset keys</SettingAction>
              ) : undefined
            }
            foot={area === "mail" ? save.failed("reset") && <SaveFailed message={save.failed("reset")} /> : undefined}
          >
            {KEY_COMMANDS.filter((c) => c.area === area).map((c) => (
              <CommandKey
                key={c.id}
                does={c.does}
                description={c.everywhere ? "Works everywhere." : undefined}
                failed={save.failed(c.id)}
                current={keys?.[c.id] ?? ""}
                disabled={!keys}
                capturing={capturing === c.id}
                onCapture={(on) => setCapturing(on ? c.id : null)}
                onKey={(k) => assign(c.id, k)}
              />
            ))}
          </SettingCard>
        ))}

      {!phone && (
        <SettingCard title="These stay the same">
          {FIXED.filter((f) => !(f.notes && member)).map((f) => (
            <SettingRow key={f.does} label={f.does}>
              <Kbd>{f.keys}</Kbd>
            </SettingRow>
          ))}
        </SettingCard>
      )}
    </SettingCards>
  )
}

/**
 * The four tiles as they are set (brief T6): a row of bars swiped
 * right to its leading tile, and one swiped left to its trailing tiles, as
 * States / 01 draws them. A picture only: hidden from screen readers and out
 * of reach, since the rows below are where each tile is chosen.
 */
function SwipePicture({ swipes }: { swipes: SwipeActions }) {
  const tile = (id: SwipeActionId, tone: SwipeActionTone) => (id === "none" ? null : <SwipeAction tabIndex={-1} tone={tone} icon={TILE[id].icon} label={TILE[id].label} />)
  const trailing = [swipes.rightLong, swipes.leftLong, swipes.left].filter((id) => id !== "none")
  // Two bars where a row's words would be. Plain shapes, not unicron's Skeleton: nothing here is loading.
  const bars = (
    <div className="flex min-w-0 flex-1 flex-col justify-center gap-3 px-4">
      <span className="block h-1.5 w-2/5 rounded-full bg-line-strong" />
      <span className="block h-1.5 w-4/5 rounded-full bg-line-rule" />
    </div>
  )
  return (
    <div aria-hidden="true" inert data-slot="setting-row" className="flex flex-col">
      <div className="flex h-16 overflow-hidden">
        {tile(swipes.right, "primary")}
        {bars}
      </div>
      <div className="flex h-16 overflow-hidden rule-t">
        {bars}
        {trailing.map((id, i) => (
          <span key={`${id}-${i}`} className="flex">
            {tile(id, i === trailing.length - 1 ? "primary" : "neutral")}
          </span>
        ))}
      </div>
    </div>
  )
}

/**
 * One command and its key (brief T6; key capture is Vale's own). The key is the button: press it,
 * then press the new key; Esc cancels and Tab leaves it as it was. A key in
 * use by another command swaps with it. While it waits, Use no key takes the
 * key away.
 */
function CommandKey(props: {
  does: string
  failed: string | null
  description?: ReactNode
  current: string
  disabled: boolean
  capturing: boolean
  onCapture: (on: boolean) => void
  onKey: (key: string) => void
}) {
  const { does, failed, description, current, disabled, capturing, onCapture, onKey } = props
  const [problem, setProblem] = useState<string | null>(null)

  const onKeyDown = (e: KeyboardEvent) => {
    if (!capturing || MODIFIERS.has(e.key)) return
    if (e.key === "Tab") return onCapture(false)
    e.preventDefault()
    e.stopPropagation()
    if (e.key === "Escape") return onCapture(false)
    if (e.metaKey || e.ctrlKey || e.altKey) return setProblem("Single keys only. Shift is fine.")
    const why = keyProblem(e.key)
    if (why) return setProblem(why)
    onCapture(false)
    if (e.key !== current) onKey(e.key)
  }

  return (
    <SettingRow label={does} hint={capturing ? <span role="status">{problem ?? "Esc cancels."}</span> : description} failed={failed}>
      {capturing && current && (
        // Before the field it would empty: a press here must not blur the capture first.
        <Button size="sm" variant="ghost" onMouseDown={(e) => e.preventDefault()} onClick={() => (onCapture(false), onKey(""))}>
          Use no key
        </Button>
      )}
      {/* One button for every state, so focus stays put after a key is chosen. */}
      <span className="key-box" data-capturing={capturing || undefined}>
        <Button
          variant="ghost"
          size="sm"
          aria-label={capturing ? `Press a key for ${does}` : current ? `Change the key for ${does}, ${keyLabel(current)}` : `Add a key for ${does}`}
          disabled={disabled}
          onKeyDown={onKeyDown}
          onBlur={() => capturing && onCapture(false)}
          onClick={() => (setProblem(null), onCapture(!capturing))}
        >
          {capturing ? "Press a key" : current ? keyLabel(current) : "Add"}
        </Button>
      </span>
    </SettingRow>
  )
}
