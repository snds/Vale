import { useState } from "react"

import { Kbd, useAppFrame } from "@unicron/ui"
import { useUi } from "@/app/ui-store"
import { isDesktopApp, isMember } from "@/core/client"
import { useCore } from "@/core/queries"
import { GatewayUpdatesSection } from "@/features/gateway-updates"
import { RowAction, SettingCard, SettingCards, SettingRow, SettingSwitch } from "@/features/settings/setting-card"

import { ReportProblem } from "./report-problem"
import { withUpdates } from "./update-client"
import { updateLine } from "./update-model"
import { useUpdates } from "./use-updates"

const said = (e: unknown) => (e instanceof Error ? e.message : String(e))
const LICENSES = "https://github.com/snds/Vale/blob/main/docs/oss-stack.md"

/**
 * Settings › About (brief T12; ADR-0112, ADR-0133): This app for the desktop
 * app, which updates itself; Server for a server's owner; Help. An update
 * that is ready raises no toast: the mark on the way into Settings says so
 * (ADR-0083).
 */
export function AboutBody() {
  const owner = !!useCore().data?.remote && !isMember()
  return (
    <SettingCards>
      {isDesktopApp() && <ThisApp />}
      {owner && <GatewayUpdatesSection />}
      <Help />
    </SettingCards>
  )
}

/** The app's version with where its update stands, what is new, and whether it looks by itself. */
function ThisApp() {
  const status = useUpdates()
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [autoFailed, setAutoFailed] = useState<string | null>(null)
  if (!status) return null

  const run = (work: Promise<unknown>) => {
    setError(null)
    work.catch((e: unknown) => setError(said(e)))
  }
  const ready = status.state === "ready"
  const out = status.state === "available"
  const busy = status.state === "checking" || status.state === "downloading"
  const failed = status.state === "failed"

  return (
    <SettingCard title="This app">
      <SettingRow
        label={`Vale ${status.version}`}
        hint={
          failed ? undefined : (
            <span role="status" className="inline-flex items-center gap-1.5">
              {(ready || out) && <span aria-hidden className="size-2 shrink-0 rounded-full bg-secondary-live" />}
              {updateLine(status)}
            </span>
          )
        }
        failed={error ?? (failed ? updateLine(status) : null)}
      >
        {ready ? (
          <RowAction variant="default" onClick={() => run(withUpdates((c) => c.restart()))}>
            Restart to update
          </RowAction>
        ) : out && status.link ? (
          <RowAction onClick={() => run(withUpdates((c) => c.openPage()))}>Get it</RowAction>
        ) : (
          <RowAction disabled={!status.enabled} loading={busy} onClick={() => run(withUpdates((c) => c.check()))}>
            Check now
          </RowAction>
        )}
      </SettingRow>
      {status.link && (ready || out) && <SettingRow label={status.offered ? `What's new in ${status.offered}` : "What's new"} onOpen={() => run(withUpdates((c) => c.openPage()))} />}
      <SettingSwitch
        label="Update by itself"
        hint={status.channel === "local" ? "Checks when Vale opens and every five minutes." : "Checks when Vale opens and every six hours."}
        off={status.enabled ? undefined : "Updates are off in this build."}
        checked={status.enabled && status.auto_check}
        disabled={saving}
        onChange={(on) => {
          setSaving(true)
          setAutoFailed(null)
          withUpdates((c) => c.setAuto(on))
            .catch((e: unknown) => setAutoFailed(said(e)))
            .finally(() => setSaving(false))
        }}
        failed={autoFailed}
      />
    </SettingCard>
  )
}

/** Reporting a problem, every key, and whose work Vale is built on. */
function Help() {
  const phone = useAppFrame().phone
  const [reporting, setReporting] = useState(false)
  return (
    <SettingCard title="Help">
      <SettingRow label="Report a problem" hint="You see what's sent before it goes." onOpen={() => setReporting(true)} />
      {!phone && (
        <SettingRow label="Keyboard shortcuts" onOpen={() => useUi.getState().setShortcutsOpen(true)}>
          <Kbd>?</Kbd>
        </SettingRow>
      )}
      <SettingRow label="Licenses" href={LICENSES} />
      <ReportProblem open={reporting} onClose={() => setReporting(false)} />
    </SettingCard>
  )
}
