import { useState } from "react"

import { Button, ConfirmDialogConsequence, ConfirmDialogConsequences, SecretField, TextField } from "@unicron/ui"
import { FormLayerForm } from "@/components/editor-frame"
import { getCoreClient, isTauri } from "@/core/client"
import { useCore, useNotesRelay } from "@/core/queries"
import type { RelayConfig } from "@/core/types"
import { RowAction, SettingRow } from "@/features/settings/setting-card"
import { useLeaveGuard } from "@/lib/leave-guard"

import { useSaveRelay } from "./relay-setup"
import { isKey } from "./sealed"
import { relayUrlProblem, useSyncStatus } from "./sync"

const GUIDE = "https://github.com/snds/Vale/blob/main/tools/notes-relay/README.md"

const said = (e: unknown) => (e instanceof Error ? e.message : String(e))

/**
 * Set up sync (brief T5; ADR-0111), in the form layer: the server's
 * address, its token and the encryption key, the last only when the notes are sealed
 * (this device has its key, or the server said it needs one). The primary
 * TURN ON SYNC, or SAVE once it is on, with TURN OFF SYNC beside it. A save
 * is silent; one that fails stays in the form with the server's words.
 */
export function SyncSetupForm({ onDone }: { onDone: () => void }) {
  const { data: relay } = useNotesRelay()
  const { data: core } = useCore()
  const status = useSyncStatus()
  const saveRelay = useSaveRelay()
  const [url, setUrl] = useState(relay?.url ?? "")
  const [token, setToken] = useState(relay?.token ?? "")
  const [key, setKey] = useState("")
  const [tried, setTried] = useState(false)
  const [saving, setSaving] = useState<"save" | "off" | null>(null)
  const [error, setError] = useState<string | null>(null)
  useLeaveGuard(() => url !== (relay?.url ?? "") || token !== (relay?.token ?? "") || key !== "")

  const problem = url.trim() ? relayUrlProblem(url.trim()) : "Enter the server’s address."
  const keyProblem = key.trim() && !isKey(key) ? "That isn't a whole key. Copy it again from a device that has it." : null
  // The relay said it's sealed and this device has no key: that's the field to fill.
  const needsKey = !relay?.key && status.status === "error" && !!status.error?.includes("end-to-end")
  const sealed = !!relay?.key || needsKey

  const run = async (kind: "save" | "off", value: RelayConfig | null) => {
    setSaving(kind)
    setError(null)
    try {
      await saveRelay(value)
      onDone()
    } catch (e) {
      setError(said(e))
    } finally {
      setSaving(null)
    }
  }

  return (
    <FormLayerForm
      overline="Sync between devices"
      title="Sync between devices"
      primary={{ label: relay ? "Save" : "Turn on sync", icon: "checkmark", loading: saving === "save" }}
      error={error}
      footerStart={
        relay && (
          <Button type="button" variant="ghost-destructive" loading={saving === "off"} onClick={() => void run("off", null)}>
            Turn off sync
          </Button>
        )
      }
      onSubmit={() => {
        setTried(true)
        // An empty key field keeps the key this device has: emptying it never turns encryption off.
        if (!problem && !keyProblem) void run("save", { url: url.trim(), token: token.trim(), key: key.trim() || relay?.key || null })
      }}
    >
      <p className="type-body text-text-secondary">
        Notes sync through a small server you run.{" "}
        <a href={GUIDE} target="_blank" rel="noopener noreferrer" className="text-primary-text underline underline-offset-2">
          Show me how
        </a>
      </p>
      <TextField
        label="Server address"
        inputMode="url"
        autoComplete="off"
        spellCheck={false}
        placeholder="wss://notes.example.com"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        error={tried && problem ? problem : undefined}
        data-form-focus=""
      />
      <TextField label="Token" type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} helper={core?.remote ? "Kept sealed on your server." : "Kept in your system keychain."} />
      {sealed && (
        <SecretField
          mode="edit"
          id="relay-key"
          label="Encryption key"
          value={key}
          onChange={setKey}
          error={keyProblem ?? (needsKey ? "These notes are end-to-end encrypted. Paste the key from a device that syncs with it." : undefined)}
          description={relay?.key ? "Paste it from a device that already syncs. Left empty, this device keeps its key." : "Paste it from a device that already syncs."}
        />
      )}
    </FormLayerForm>
  )
}

/** How long a copied key stays on the clipboard: long enough to paste it on another device. */
const KEY_SECONDS = 90

/**
 * Puts the key on the clipboard and takes it off again when the time is up. On the desktop and phone the
 * core does both (ADR-0070), and leaves anything copied since. A browser's page can't read the clipboard
 * back without asking, so there the clear always runs.
 */
async function copyKey(key: string) {
  if (!isTauri()) {
    await navigator.clipboard.writeText(key)
    setTimeout(() => void navigator.clipboard.writeText("").catch(() => {}), KEY_SECONDS * 1000)
    return
  }
  const core = await getCoreClient()
  const { hash } = await core.copyRelayKey()
  setTimeout(() => void core.clipboardHolds(hash).then((ours) => (ours ? core.clearClipboard() : undefined)).catch(() => {}), KEY_SECONDS * 1000)
}

/** The key, once notes are end-to-end encrypted: it is copied, never shown (ADR-0133). */
export function RelayKeyRow({ relayKey }: { relayKey: string }) {
  const [copied, setCopied] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  const copy = async () => {
    setFailed(null)
    try {
      await copyKey(relayKey)
      setCopied(true)
      setTimeout(() => setCopied(false), KEY_SECONDS * 1000)
    } catch {
      setFailed("Couldn't reach the clipboard. Allow it for Vale, then copy again.")
    }
  }
  return (
    <SettingRow label="Encryption key" hint={copied ? `Copied. It leaves the clipboard after ${KEY_SECONDS} seconds.` : "Each new device asks for it once."} failed={failed}>
      <RowAction onClick={() => void copy()}>{copied ? "Copied" : "Copy key"}</RowAction>
    </SettingRow>
  )
}

/** The question's three lines (brief T5), passed to `confirm.question()`. */
export function EncryptionConsequences() {
  return (
  <ConfirmDialogConsequences>
    {/* The brief names `key` and `link--off`; unicron's set has neither, so `password` and `unlink` stand in. */}
    <ConfirmDialogConsequence icon="password">You'll get a key. Each of your other devices needs it to keep syncing, so copy it there.</ConfirmDialogConsequence>
    <ConfirmDialogConsequence icon="unlink">Notes and conversations you've shared stop working. Share them again for a link that's encrypted too.</ConfirmDialogConsequence>
    <ConfirmDialogConsequence icon="trash-can">The server deletes the readable copies it has. It can't go back to readable sync.</ConfirmDialogConsequence>
  </ConfirmDialogConsequences>
  )
}
