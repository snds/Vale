import { useEffect } from "react"

import { AppFrameColumn, AppFrameDetail, AppFrameInset, AppFrameList, Icon, InitialTile, useAppFrame } from "@unicron/ui"
import { DemoBar } from "@/app/demo-bar"
import { usePersonName } from "@/app/person"
import { useScreenFact, useScreenPlace } from "@/app/screen"
import { useUpdateMark } from "@/app/update-mark"
import { ColumnHead } from "@/components/column-head"
import { ScreenHead } from "@/components/page"
import { isMember } from "@/core/client"
import { useAccounts } from "@/core/queries"
import { initials } from "@/features/mail/format"
import { useUpdates } from "@/features/updates/use-updates"

import { closeAccountStep, useAccountStep } from "./account-step"
import { useSettingsInSidebar, useSettingsNav } from "./place"
import { SETTINGS_GROUPS } from "./sections"
import { SettingCard, SettingRow, SettingState } from "./setting-card"

/**
 * Settings (brief T0; ADR-0128, ADR-0133), driven by `sections.ts`. A
 * desktop: the sections in the sidebar's place and the open one as a page. A
 * phone and medium width: you and the sections in cards; each one pushes.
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

/** A phone's and medium width's Settings (ADR-0133): you first, then the sections in cards. Each one pushes. */
function SettingsList() {
  const frame = useAppFrame()
  const { all, asked, pick, back } = useSettingsNav()
  const member = isMember()
  const mark = useUpdateMark()
  const version = useUpdates()?.version
  const current = all.find((s) => s.id === asked) ?? null
  const step = useAccountStep((s) => s.step.kind)

  useScreenPlace(current?.name ?? null)
  useScreenFact(version ? `Vale ${version}` : null)
  useAccountStepEnds(current?.id)
  // A pushed screen's own title stands under the section's place, so the section's is not said twice.
  const inner = current?.id === "accounts" && step !== "list"

  return (
    <>
      <AppFrameList size="narrow" aria-label="Settings sections">
        <DemoBar in="column" />
        <ScreenHead title="Settings" />
        <AppFrameInset>
          <nav aria-label="Settings sections" className="mx-auto flex w-full max-w-170 flex-col gap-4 pb-6">
            {all.some((s) => s.id === "accounts") && <YouCard member={member} onOpen={() => pick("accounts")} />}
            {SETTINGS_GROUPS.map((ids) => all.filter((s) => ids.includes(s.id)).sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)))
              .filter((group) => group.length)
              .map((group) => (
                <SettingCard key={group[0]!.id} label={group.map((s) => s.name).join(", ")}>
                  {group.map((s) => (
                    <SettingRow key={s.id} lead={<Icon name={s.icon} tone="muted" />} label={s.id === "about" && mark?.label ? `${s.name}, ${mark.label}` : s.name} shown={s.name} onOpen={() => pick(s.id)}>
                      {s.id === "about" && mark && <span aria-hidden className="size-2 shrink-0 rounded-full bg-secondary-live" />}
                    </SettingRow>
                  ))}
                </SettingCard>
              ))}
          </nav>
        </AppFrameInset>
      </AppFrameList>
      <AppFrameDetail open={current !== null} onBack={back} aria-label={current?.name}>
        {current && (
          <>
            <DemoBar in="column" />
            <AppFrameInset key={current.id}>
              <div data-slot="settings-page" className="mx-auto flex w-full max-w-170 flex-col gap-5 pb-8">
                <h1 className={inner ? "sr-only" : frame.phone ? "type-large-title text-text-body" : "type-title text-text-body"}>{current.name}</h1>
                <current.body />
              </div>
            </AppFrameInset>
          </>
        )}
      </AppFrameDetail>
    </>
  )
}

/** You, how many accounts there are, and whether one needs you: the way into Accounts. */
function YouCard({ member, onOpen }: { member: boolean; onOpen: () => void }) {
  const name = usePersonName()
  const { data: accounts = [] } = useAccounts()
  const out = accounts.filter((a) => a.oauth && a.lastError).length
  const failing = accounts.filter((a) => a.lastError).length - out
  const says = member ? "Shared inbox" : accounts.length === 1 ? "1 account" : accounts.length ? `${accounts.length} accounts` : "Add an account"
  return (
    <SettingCard label="Accounts">
      <SettingRow lead={<InitialTile size="m" initials={initials({ name, email: name })} />} label={`Accounts, ${name}`} shown={name} hint={says} onOpen={onOpen}>
        {!member && out > 0 && <SettingState state="needs-you">{`${out} needs sign-in`}</SettingState>}
        {!member && !out && failing > 0 && <SettingState state="failed">{`${failing} not syncing`}</SettingState>}
      </SettingRow>
    </SettingCard>
  )
}
