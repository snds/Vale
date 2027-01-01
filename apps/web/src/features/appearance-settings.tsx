import { useTheme } from "next-themes"

import { FieldRow, FilterChip, FilterChipGroup, useViewport } from "@unicron/ui"

/**
 * The three choices, in the order shown (ADR-0082). The values are the ones
 * next-themes stores: `light` is the Stone ground, `dark` is Graphite, and
 * `system` follows the device. The names are every app's (ADR-0129).
 */
const THEMES = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
]

/**
 * Settings → Appearance: one row, Theme. The change applies to the whole app
 * at once and is kept on this device, in next-themes' own store, so the
 * command menu's "Theme: …" items and this row always agree.
 */
export function AppearanceSettings() {
  const { theme = "system", setTheme } = useTheme()
  const phone = useViewport().widthClass === "compact"
  return (
    <FieldRow size={phone ? "stacked" : "default"} label="Theme" rule="both">
      <FilterChipGroup label="Theme" value={theme} onValueChange={setTheme}>
        {THEMES.map((t) => (
          <FilterChip key={t.value} value={t.value}>
            {t.label}
          </FilterChip>
        ))}
      </FilterChipGroup>
    </FieldRow>
  )
}
