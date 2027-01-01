import { useUi } from "@/app/ui-store"
import { stepBack } from "@/app/places"
import { useAppFrame } from "@unicron/ui"

import { closeAccountStep } from "./account-step"
import { useSettingsSections, type SettingsSection, type SettingsSectionEntry } from "./sections"

/**
 * A desktop shows Settings in the whole window (ADR-0128): the sections take the sidebar's place and the
 * open one is a page. A phone and medium width keep the list that pushes each section.
 */
export const useSettingsInSidebar = () => useAppFrame().layout === "expanded"

/** The sections this person has, the one that is open, and the ways between them. */
export function useSettingsNav() {
  const settings = useUi((s) => s.settings)
  const openSettings = useUi((s) => s.openSettings)
  const all = useSettingsSections()
  // `gateway` was a section until ADR-0104; its update rows are About's now.
  const asked = settings === "gateway" ? "about" : settings === "index" ? null : settings
  const open: SettingsSectionEntry | undefined = all.find((s) => s.id === asked)
  const pick = (id: SettingsSection) => {
    // Accounts again, from its own pushed screen: back to its list.
    if (id === "accounts") closeAccountStep()
    openSettings(id)
  }
  // Back from a section: a screen pushed inside it first (Manage an account), then the list of
  // sections, by the browser's Back when the list is the place behind (ADR-0084).
  const back = () => {
    if (closeAccountStep()) return
    stepBack((behind) => behind.settings === "index", () => useUi.setState({ settings: "index" }))
  }
  return { all, asked, open, pick, back }
}
