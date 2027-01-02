import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useState } from "react"

import { Button, EmptyState, Skeleton } from "@unicron/ui"
import { setServerUpdating } from "@/app/live-status"
import { type GatewayUpdates, SIGNED_OUT } from "@/core/client"
import { useCopy } from "@/lib/copy"
import { fullTime } from "@/lib/when"
import { RowAction, SettingCard, SettingPad, SettingRow, SettingSwitch } from "@/features/settings/setting-card"
import { gateway } from "@/features/updates/gateway-client"

const KEY = ["gateway-updates"]

/** How often About looks while the gateway restarts, and for how long. */
const FOLLOW_EVERY_MS = 2_000
const FOLLOW_TRIES = 450

const said = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** An Update or Reload About is waiting on: the version it started from, and where it stands. */
interface Following {
  from: string
  line: string
  /** Stopped: the last line stays as the row's description. */
  ended: boolean
}

/** "Thu 9:16 AM"; the date once it is a week old. */
function checkedLine(secs: number, now = new Date()) {
  const at = new Date(secs * 1000)
  if (now.getTime() - at.getTime() > 6 * 86_400_000) return at.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
  const day = at.toLocaleDateString(undefined, { weekday: "short" })
  return `${day} ${fullTime(at)}`
}

/**
 * Settings › About › Server (brief T12; ADR-0077, ADR-0078, ADR-0133), for
 * the server's owner: its version with what the last check found, and Update
 * where the helper beside it can do it; the automatic check, which only
 * looks; Restart. With no helper, the command to run by hand. While the
 * server restarts, the shell's live status says so on every screen
 * (ADR-0086), and when it is back and asks for a sign-in, the door shows
 * (brief X9). No toasts: the row says what happened (DC12).
 */
export function GatewayUpdatesSection() {
  const qc = useQueryClient()
  const { data: status, error: loadError, refetch, isRefetching } = useQuery({ queryKey: KEY, queryFn: () => gateway().updates(), staleTime: 60_000 })
  const [busy, setBusy] = useState<"check" | "update" | "reload" | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [autoFailed, setAutoFailed] = useState<string | null>(null)
  const [savingAuto, setSavingAuto] = useState(false)
  const [following, setFollowing] = useState<Following | null>(null)
  const followFrom = following && !following.ended ? following.from : null

  // While the gateway restarts, the shell's live status says so on every screen (ADR-0086).
  useEffect(() => {
    setServerUpdating(followFrom !== null)
    return () => setServerUpdating(false)
  }, [followFrom])

  // While an Update or Reload runs, look every two seconds. The gateway goes away (a failed
  // request), then comes back asking for a sign-in (sign-ins live in its memory), or on a new
  // version, or with the helper's refusal.
  useEffect(() => {
    if (!followFrom) return
    let tries = 0
    let stopped = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const say = (line: string, ended = false) => setFollowing({ from: followFrom, line, ended })
    const tick = async () => {
      if (stopped) return
      if (++tries > FOLLOW_TRIES) {
        say("This is taking longer than it should. Look at the update helper's log on the server (docker compose logs, in its folder).", true)
        return
      }
      const peek = await gateway().peek()
      if (stopped) return
      if (peek.kind === "signed-out") {
        // Back, and every session is gone: the gateway's door (brief X9).
        say("The server restarted.", true)
        window.dispatchEvent(new Event(SIGNED_OUT))
        return
      }
      if (peek.kind === "away") {
        say("Reconnecting… the server is restarting.")
      } else {
        const now = peek.status
        qc.setQueryData(KEY, now)
        if (now.version !== followFrom) {
          say(`${now.version} is running.`, true)
          return
        }
        if (now.action && now.action.state !== "working") {
          say(now.action.line, true)
          return
        }
        if (now.action) say(now.action.line)
      }
      timer = setTimeout(() => void tick(), FOLLOW_EVERY_MS)
    }
    timer = setTimeout(() => void tick(), FOLLOW_EVERY_MS)
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [followFrom, qc])

  if (loadError && !status) {
    return (
      <EmptyState
        tone="critical"
        size="sm"
        overline="Server"
        title="Can't load the server's updates."
        body={said(loadError)}
        action={
          <Button variant="secondary" loading={isRefetching} onClick={() => void refetch()}>
            Try again
          </Button>
        }
      />
    )
  }
  if (!status) {
    return (
      <div className="flex flex-col gap-5" aria-busy="true" aria-label="Loading the server's updates">
        <Skeleton variant="row" />
        <Skeleton variant="row" />
        <Skeleton variant="row" />
      </div>
    )
  }

  const run = async (kind: "check" | "update" | "reload", work: () => Promise<GatewayUpdates>) => {
    setError(null)
    setBusy(kind)
    try {
      qc.setQueryData(KEY, await work())
      return true
    } catch (e) {
      setError(said(e))
      return false
    } finally {
      setBusy(null)
    }
  }

  /** Asks the host helper, then waits for the gateway to come back. */
  const restart = async (kind: "update" | "reload", work: () => Promise<GatewayUpdates>) => {
    const from = status.version
    setFollowing(null)
    if (await run(kind, work)) {
      const now = qc.getQueryData<GatewayUpdates>(KEY)
      setFollowing({ from, line: now?.action?.line ?? "Asking the update helper…", ended: false })
    }
  }

  const waiting = !!following && !following.ended
  const newer = status.state === "available" && status.offered ? status.offered : null
  const lastAction = !following && status.action && status.action.state !== "working" ? status.action : null
  // The row's one line: what is happening now, else what the last restart did, else the check's state.
  const line = following ? (
    following.line
  ) : lastAction?.state === "failed" ? (
    <span className="text-critical-text">{lastAction.line}</span>
  ) : status.state === "failed" ? (
    <span className="text-critical-text">{status.error ?? status.line}</span>
  ) : status.state === "checking" ? (
    "Checking…"
  ) : newer ? (
    `${newer} is ready.`
  ) : (
    (lastAction?.line ?? status.line)
  )
  const canUpdate = status.canUpdate && !!status.offered

  return (
    <SettingCard
      title="Server"
      foot={
        !status.helper.ready ? (
          <>
            {status.helper.problem && <span className="text-critical-text">The update helper's settings don't work: {status.helper.problem} </span>}
            Updating and restarting from here need the update helper beside the server.{" "}
            <Button variant="link" size="inline" render={<a href={status.helper.install} target="_blank" rel="noopener noreferrer" />}>
              Show me how
            </Button>
          </>
        ) : canUpdate && !waiting ? (
          "Your mail and settings stay as they are. Back up the server first."
        ) : undefined
      }
    >
      <SettingRow
        label={`Vale server ${status.version}`}
        hint={
          <span role="status" className="inline-flex items-center gap-1.5">
            {newer && !following && <span aria-hidden className="size-2 shrink-0 rounded-full bg-secondary-live" />}
            <span>
              {line}
              {status.checkedAt && !following && !newer && ` Checked ${checkedLine(status.checkedAt)}.`}
            </span>
          </span>
        }
        failed={error}
      >
        {canUpdate ? (
          <RowAction variant="default" disabled={busy !== null || waiting} loading={busy === "update"} onClick={() => void restart("update", () => gateway().update(status.offered as string))}>
            Update
          </RowAction>
        ) : (
          status.enabled && (
            <RowAction disabled={busy !== null || waiting || status.state === "checking"} loading={busy === "check"} onClick={() => void run("check", () => gateway().check())}>
              Check now
            </RowAction>
          )
        )}
      </SettingRow>
      {!status.helper.ready && newer && status.command && <UpdateCommand command={status.command} page={status.page} />}
      <SettingSwitch
        label="Look for updates"
        hint="It only looks. You decide when to update."
        off={status.enabled ? undefined : "Updates are off in this build."}
        checked={status.enabled && status.autoCheck}
        disabled={savingAuto}
        onChange={(on) => {
          setSavingAuto(true)
          setAutoFailed(null)
          gateway()
            .setAutoCheck(on)
            .then((s) => qc.setQueryData(KEY, s))
            .catch((e: unknown) => setAutoFailed(said(e)))
            .finally(() => setSavingAuto(false))
        }}
        failed={autoFailed}
      />
      {status.canReload && (
        <SettingRow label="Restart the server" hint="Everyone signs in again.">
          <RowAction disabled={busy !== null || waiting} loading={busy === "reload"} onClick={() => void restart("reload", () => gateway().reload())}>
            Restart
          </RowAction>
        </SettingRow>
      )}
    </SettingCard>
  )
}

/** With no update helper (brief T12): the command that takes the newer version, to run beside the server's compose.yaml. */
function UpdateCommand({ command, page }: { command: string; page: string }) {
  const { copied, copy } = useCopy({ what: "command", label: "Update command" })
  return (
    <SettingPad>
      <div role="group" aria-label="Update command" className="flex flex-col gap-2">
        <p className="setting-hint text-muted-foreground">To update, run this on the server, beside its compose.yaml. Back it up first.</p>
        <div className="link-box">
          <span className="type-ui min-w-0 flex-1 wrap-anywhere select-text">{command}</span>
          <Button type="button" variant="secondary" size="sm" onClick={() => void copy(command)}>
            {copied ? "Copied" : "Copy"}
          </Button>
        </div>
        <span>
          <Button variant="link" size="inline" render={<a href={page} target="_blank" rel="noopener noreferrer" />}>
            What's new
          </Button>
        </span>
      </div>
    </SettingPad>
  )
}
