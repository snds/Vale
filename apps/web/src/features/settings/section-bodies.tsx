import { Button, useAppFrame } from "@unicron/ui"
import { useCore, useMeetingPrefs, useMenuBarPrefs, usePimAction } from "@/core/queries"
import type { MenuBarPrefs } from "@/core/types"
import { ZonePicker } from "@/components/zone-picker"
import { firstDayOfWeek, setWeekStarts, useWeekStarts } from "@/features/calendar/dates"
import { setSecondZone, useSecondZone, zoneLabel } from "@/features/calendar/zones"

import { useSettingSave } from "./save"
import { SettingCard, SettingCards, PickedValue, SettingRow, SettingOneOf, SettingSwitch } from "./setting-card"

/** A day's name in the device's language: any Sunday, moved on by `day`. */
const dayName = (day: number) => new Date(2026, 10, 15 + day).toLocaleDateString(undefined, { weekday: "long" })

/**
 * Settings › Calendar (ADR-0133): Time, which is this device's own; Calls; and on a desktop Menu bar. No
 * week numbers and no default alert: the core has neither (W4). The menu bar is the desktop app's (the
 * demo stands in for it); a gateway and a phone have none.
 */
export function CalendarBody() {
  const remote = !!useCore().data?.remote
  const phone = useAppFrame().phone
  return (
    <SettingCards>
      <TimeCard />
      <CallsCard />
      {!remote && !phone && <MenuBarCard />}
    </SettingCards>
  )
}

/** Sunday or Monday (until it is changed, Sunday; ADR-0129), and a second column of hours (ADR-0088). */
function TimeCard() {
  useWeekStarts((s) => s.day)
  const day = firstDayOfWeek()
  const zone = useSecondZone()
  return (
    <SettingCard title="Time">
      <SettingOneOf label="Weeks start on" value={day === 1 ? "1" : "0"} options={[0, 1].map((d) => ({ value: String(d), label: dayName(d) }))} onChange={(v) => setWeekStarts(v === "1" ? 1 : 0)} />
      <SettingRow label="Second time zone" hint="A second column of hours in Day and Week.">
        {/* Every zone there is, so the list has a search of its own. */}
        <span className="setting-pick">
          <ZonePicker
            title="Second time zone" value={zone} onPick={setSecondZone} none 
            trigger={
              <Button variant="ghost" size="sm" aria-label={`Second time zone, ${zone ? zoneLabel(zone) : "None"}`}>
                <PickedValue>{zone ? zoneLabel(zone) : "None"}</PickedValue>
              </Button>
            }
          />
        </span>
      </SettingRow>
    </SettingCard>
  )
}

/** How Join opens a call (ADR-0030). */
function CallsCard() {
  const { data: prefs } = useMeetingPrefs()
  const set = usePimAction((c, openInApps: boolean) => c.setMeetingPrefs({ openInApps }))
  const save = useSettingSave()
  if (!prefs) return null
  return (
    <SettingCard title="Calls">
      <SettingSwitch label="Open calls in their own apps" hint="Zoom and Teams. Off opens them in the browser." checked={prefs.openInApps} onChange={(on) => save.run("calls", set.mutateAsync(on))} failed={save.failed("calls")} />
    </SettingCard>
  )
}

/** The menu-bar calendar's two switches (ADR-0054). */
function MenuBarCard() {
  const { data: prefs } = useMenuBarPrefs()
  const set = usePimAction((c, p: MenuBarPrefs) => c.setMenuBarPrefs(p))
  const save = useSettingSave()
  if (!prefs) return null
  return (
    <SettingCard title="Menu bar">
      <SettingSwitch
        label="Calendar in the menu bar"
        hint="Vale keeps running there when you close the window."
        checked={prefs.enabled}
        onChange={(enabled) => save.run("enabled", set.mutateAsync({ ...prefs, enabled }))}
        failed={save.failed("enabled")}
      />
      <SettingSwitch
        label="Show what's next"
        hint="Beside the icon, like “Design review in 25 min”."
        off={prefs.enabled ? undefined : "Needs Calendar in the menu bar."}
        checked={prefs.enabled && prefs.showNext}
        onChange={(showNext) => save.run("showNext", set.mutateAsync({ ...prefs, showNext }))}
        failed={save.failed("showNext")}
      />
    </SettingCard>
  )
}
