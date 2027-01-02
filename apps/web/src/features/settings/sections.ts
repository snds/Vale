import type { ComponentType } from "react"

import type { IconName } from "@unicron/ui"
import { isMember } from "@/core/client"
import { useAccounts, useCore } from "@/core/queries"

import { AccountsSection } from "@/features/accounts"
import { AiSettingsForm } from "@/features/ai-settings"
import { AppearanceSettings } from "@/features/appearance-settings"
import { ShortcutSettings } from "@/features/grammar"
import { NotesSettings } from "@/features/notes/notes-settings"
import { PushSettingsSection } from "@/features/push-settings"
import { Members } from "@/features/team-members"
import { AboutBody } from "@/features/updates/about-section"
import { WritingSettings } from "@/features/writing-settings"

import { MailPage } from "./mail-page"
import { CalendarBody } from "./section-bodies"

/**
 * The settings sections, in one place (ADR-0085; brief T0). The settings
 * page, the phone's list of sections and the command menu all read this
 * list, so a section added or renamed here shows in all three. The store
 * imports only the id type, so a lane that adds rows to a section, or shows
 * a hidden one, edits this folder and nothing else.
 */

/**
 * A section's id: what `openSettings` takes and the store keeps. `gateway`
 * is no longer a section of its own (ADR-0104): its update rows are About's
 * and its sign-out is Accounts'. The id stays so an old link still lands, on
 * About.
 */
export type SettingsSection = "accounts" | "team" | "mail" | "writing" | "ai" | "notifications" | "calendar" | "notes" | "appearance" | "shortcuts" | "gateway" | "about"

/** The phone's cards of sections (ADR-0133), in order. Accounts is not in one: you are its row, first. */
export const SETTINGS_GROUPS: SettingsSection[][] = [
  ["mail", "writing", "notifications", "ai"],
  ["calendar", "notes"],
  ["appearance", "shortcuts", "team", "about"],
]

/** What decides whether a person has a section. */
export interface SettingsContext {
  /** At least one mail account is set up. */
  hasAccount: boolean
  /** The core is a gateway's (or the demo standing in for one), not this device's own. */
  remote: boolean
  /** A team member on a gateway (ADR-0063): the mail is shared, the rest is the owner's. */
  member: boolean
}

export interface SettingsSectionEntry {
  id: SettingsSection
  /** As the list, the breadcrumb and the command menu name it. "and", never "&". */
  name: string
  icon: IconName
  /** Other words the command menu finds it by. */
  keywords: string[]
  /** Who has it. The conditions are the ones each section had before the list moved here. */
  when: (ctx: SettingsContext) => boolean
  body: ComponentType
}

/** In the canvas's order, which a desktop lists as it is (ADR-0128). A phone groups them. */
export const SETTINGS_SECTIONS: SettingsSectionEntry[] = [
  // A team member has it too: the one block that says whose accounts these are, and Sign out.
  { id: "accounts", name: "Accounts", icon: "user--settings", keywords: ["settings", "add account", "sign in", "sign out", "gateway"], when: () => true, body: AccountsSection },
  { id: "mail", name: "Mail", icon: "email", keywords: ["settings", "privacy", "images", "screener", "mark as read", "quote", "receipts"], when: (c) => c.hasAccount && !c.member, body: MailPage },
  { id: "writing", name: "Signatures and templates", icon: "edit", keywords: ["settings", "signature", "signatures", "template", "templates", "snippet"], when: (c) => c.hasAccount && !c.member, body: WritingSettings },
  { id: "calendar", name: "Calendar", icon: "calendar", keywords: ["settings", "meetings", "menu bar", "time zone", "second zone"], when: (c) => !c.member, body: CalendarBody },
  // The Notes More menu's set-up, as rows (brief T5; ADR-0111). Notes are the owner's: a team member has none (ADR-0063).
  { id: "notes", name: "Notes", icon: "notebook", keywords: ["settings", "sync", "relay", "encryption", "end-to-end", "key", "import", "export", "markdown", "apple notes", "google keep", "obsidian", "text in images", "checked items"], when: (c) => !c.member, body: NotesSettings },
  // "New mail on your phone" until ADR-0085; the id was "phone".
  { id: "notifications", name: "Notifications", icon: "mobile", keywords: ["settings", "push", "phone", "new mail", "alerts"], when: (c) => c.hasAccount && !c.remote && !c.member, body: PushSettingsSection },
  // Everyone has it, a team member too: the theme is this device's, not the gateway's (ADR-0082).
  { id: "appearance", name: "Appearance", icon: "contrast", keywords: ["settings", "theme", "stone", "graphite", "dark mode", "light mode", "system", "text size", "density", "contrast", "motion", "preview", "photos"], when: () => true, body: AppearanceSettings },
  { id: "shortcuts", name: "Shortcuts and gestures", icon: "keyboard", keywords: ["settings", "keyboard", "keys", "swipe", "swipes", "change keys", "change keys and swipes", "reset keys"], when: () => true, body: ShortcutSettings },
  { id: "ai", name: "AI", icon: "bot", keywords: ["settings", "ai", "model", "summary", "summaries", "suggested replies", "assistant", "api key", "claude", "ollama"], when: (c) => c.hasAccount && !c.member, body: AiSettingsForm },
  { id: "team", name: "Team", icon: "user--multiple", keywords: ["settings", "people", "invite", "shared inbox"], when: (c) => c.remote && !c.member, body: Members },
  // The desktop app's own updates (ADR-0076), and a gateway's for its owner (ADR-0077): THIS APP and SERVER (brief T12; ADR-0112).
  { id: "about", name: "About", icon: "information", keywords: ["settings", "version", "updates", "server", "gateway", "image"], when: (c) => !c.member, body: AboutBody },
]

/** The sections this person has, in order: a team member only their own; most need an account. */
export function useSettingsSections(): SettingsSectionEntry[] {
  const { data: accounts = [] } = useAccounts()
  const { data: core } = useCore()
  const ctx: SettingsContext = { hasAccount: accounts.length > 0, remote: !!core?.remote, member: isMember() }
  return SETTINGS_SECTIONS.filter((s) => s.when(ctx))
}
