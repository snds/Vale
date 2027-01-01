import { useEffect, useState } from "react"

import { AppFrameColumn, AppFrameInset, SearchField, SectionHeader, SettingsFrame, useAppFrame, type SettingsSection as FrameSection } from "@unicron/ui"
import { DemoBar } from "@/app/demo-bar"
import { useScreenFact, useScreenPlace } from "@/app/screen"
import { useUpdateMark } from "@/app/update-mark"
import { ColumnHead } from "@/components/column-head"
import { ScreenHead } from "@/components/page"
import { isMember } from "@/core/client"
import { useAccounts } from "@/core/queries"
import { AccountRows } from "@/features/accounts"
import { useUpdates } from "@/features/updates/use-updates"

import { closeAccountStep, setAccountStep } from "./account-step"
import { useSettingsInSidebar, useSettingsNav } from "./place"
import { FIND_FROM, findSections, type SettingsSection } from "./sections"

/**
 * Settings (brief T0; ADR-0104, which replaces ADR-0075's page) on
 * unicron's SettingsFrame, driven by `sections.ts`. Expanded: the page head
 * and the section list (204) beside the open section, in one column up to
 * 720, headed by its title and one line. Phone and medium: the drawn
 * ACCOUNTS rows of Mobile / 16, then ALL SETTINGS and every section; each
 * section pushes. "Find a setting" from ten sections up.
 */
export function SettingsView() {
  return useSettingsInSidebar() ? <SettingsPage /> : <SettingsList />
}

/** A screen pushed inside Accounts closes when another section opens, and when Settings does. */
function useAccountStepEnds(open: string | undefined) {
  useEffect(() => {
    if (open !== "accounts") closeAccountStep()
  }, [open])
  useEffect(() => () => void closeAccountStep(), [])
}

/** The open section as a page of its own, 680 wide, beside the sections in the sidebar's place (ADR-0128). */
function SettingsPage() {
  const { all, open } = useSettingsNav()
  const current = open ?? all[0]
  useScreenPlace(current?.name ?? null)
  const version = useUpdates()?.version
  useScreenFact(version ? `Vale ${version}` : null)
  useAccountStepEnds(current?.id)
  if (!current) return null
  return (
    <AppFrameColumn key={current.id} aria-label={current.name} data-scroll-root="" bleed>
      {/* Where you are, then the page: two labels with a rule between, never a way back (the sidebar's Back is). */}
      <ColumnHead
        at="page"
        lead={
          <span data-slot="settings-label" className="flex shrink-0 items-center gap-3 pe-1 type-subtitle font-medium text-muted-foreground">
            Settings
            <span aria-hidden className="h-4 w-px bg-border" />
          </span>
        }
        title={current.name}
      />
      <div data-slot="settings-page" className="mx-auto flex w-full max-w-170 flex-col gap-6 px-8 py-6">
        <current.body />
      </div>
    </AppFrameColumn>
  )
}

/** A phone's and medium width's Settings: the list of sections, which pushes each one. */
function SettingsList() {
  const frame = useAppFrame()
  const { all, asked, pick: open, back } = useSettingsNav()
  const member = isMember()
  const { data: accounts = [] } = useAccounts()
  const mark = useUpdateMark()
  const version = useUpdates()?.version

  // "Find a setting" counts every section this person has, not the ones a search leaves, so it
  // never goes away while someone types in it.
  const findable = all.length >= FIND_FROM
  const [query, setQuery] = useState("")
  const sections = findable ? findSections(all, query) : all

  // A search that leaves out the open section shows its first match beside the list, without making it the place.
  const value = asked && (sections.some((s) => s.id === asked) || !frame.split) ? asked : frame.split ? (sections[0]?.id ?? null) : null
  const current = all.find((s) => s.id === (value ?? (frame.split ? sections[0]?.id : null))) ?? null

  // The breadcrumb's last part (ADR-0083): SETTINGS · MAIL. The status is the app's version where the build knows it.
  useScreenPlace(current?.name ?? null)
  useScreenFact(version ? `Vale ${version}` : null)

  useAccountStepEnds(current?.id)

  const names = member ? [] : accounts.map((a) => a.displayName)
  const frameSections: FrameSection[] = sections.map((s) => ({ value: s.id, label: s.name, icon: s.icon, group: s.group, description: s.description, mark: s.id === "about" ? mark : undefined }))

  return (
    <SettingsFrame
      sections={frameSections}
      value={value}
      onValueChange={(id) => (id === null ? back() : open(id as SettingsSection))}
      head={
        <>
          <DemoBar in="column" />
          {/* A phone names Settings in its top row (Mobile / 16); the large head is the desktop's and medium's. */}
          {!frame.phone && <ScreenHead overline={names.length ? `Settings · ${names.join(" + ")}` : "Settings"} title="Settings" />}
          {findable && (
            <AppFrameInset>
              <div className="flex flex-col gap-2 pb-6">
                <SearchField aria-label="Find a setting" placeholder="Find a setting" value={query} onValueChange={setQuery} />
                {!sections.length && <p className="type-caption text-text-secondary">No setting matches “{query.trim()}”.</p>}
              </div>
            </AppFrameInset>
          )}
        </>
      }
      overview={
        // Mobile / 16's drawn rows that have a real setting behind them: the accounts. Then every section.
        query.trim() ? undefined : (
          <AppFrameInset>
            {!member && <AccountRows onManage={(a) => (setAccountStep({ kind: "manage", id: a.id }), open("accounts"))} />}
            <div className={member || !accounts.length ? undefined : "pt-8"}>
              <SectionHeader title="All settings" count={all.length} level={2} />
            </div>
          </AppFrameInset>
        )
      }
    >
      {current && (
        <>
          <DemoBar in="column" />
          <AppFrameInset key={current.id}>
            <current.body />
          </AppFrameInset>
        </>
      )}
    </SettingsFrame>
  )
}
