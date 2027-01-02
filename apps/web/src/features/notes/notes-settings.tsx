import { useState } from "react"

import { toast } from "@unicron/ui"
import { FormLayer } from "@/components/editor-frame"
import { getCoreClient } from "@/core/client"
import { useNoteAction, useNotesPrefs, useNotesRelay } from "@/core/queries"
import type { NotesPrefs } from "@/core/types"
import { useSettingSave } from "@/features/settings/save"
import { RowAction, SettingCard, SettingCards, SettingRow, SettingSwitch } from "@/features/settings/setting-card"
import { useConfirm } from "@/lib/confirm"

import { ImportForm } from "./import-dialog"
import { openNotesForm, useNotesSetupForm } from "./open-sync-setup"
import { EncryptionConsequences, RelayKeyRow, SyncSetupForm } from "./relay-dialog"
import { useTurnOnEncryption } from "./relay-setup"
import { type SyncStatus, useSyncStatus } from "./sync"

/** The relay's state, as the SYNC BETWEEN DEVICES row says it. An error says its own words under the row. */
const SYNC_VALUE: Record<SyncStatus, string> = { off: "Off", connecting: "Connecting…", synced: "Up to date", error: "Not syncing" }

/**
 * Settings › Notes (brief T5; ADR-0111): what was the Notes More menu's
 * set-up, as rows. Sync: where notes sync, encryption (it asks first) and
 * its key. Reading: two preferences, saved at once. Move notes: import and
 * export (a toast names where it went).
 */
export function NotesSettings() {
  const { data: relay, isPending } = useNotesRelay()
  const { data: prefs } = useNotesPrefs()
  const sync = useSyncStatus()
  const form = useNotesSetupForm((s) => s.form)
  const confirm = useConfirm()
  const turnOn = useTurnOnEncryption(confirm)
  const save = useSettingSave()
  const setPrefs = useNoteAction((c, p: NotesPrefs) => c.setNotesPrefs(p))
  const [exporting, setExporting] = useState(false)

  const change = (row: keyof NotesPrefs, value: boolean) => prefs && save.run(row, setPrefs.mutateAsync({ ...prefs, [row]: value }))
  const exportAll = async () => {
    setExporting(true)
    try {
      // Every note as a Markdown file with front matter, as Obsidian reads them (ADR-0034).
      toast(`Saved notes to ${await (await getCoreClient()).exportNotes()}`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    } finally {
      setExporting(false)
    }
  }
  const sealed = !!relay?.key
  // The relay's error shows even when this device has no relay saved: it is what the banner over Notes sends you here for.
  const syncing = relay || sync.status === "error" ? sync.status : "off"

  const off = relay || sealed ? undefined : "Needs sync between devices."
  return (
    <SettingCards>
      <SettingCard title="Sync">
        <SettingRow label="Sync between devices" hint={syncing === "off" ? "Through a small server you run." : SYNC_VALUE[syncing]} failed={syncing === "error" ? sync.error : null}>
          <RowAction disabled={isPending} onClick={() => openNotesForm("sync")}>
            {relay ? "Change" : "Set up"}
          </RowAction>
        </SettingRow>
        {/* Once notes are sealed they stay sealed (ADR-0062), so the switch turns on and never off. */}
        <SettingSwitch label="End-to-end encryption" hint="Only your devices can read your notes." off={off} checked={sealed} onChange={(on) => on && relay && void turnOn(relay)} />
        {relay?.key && <RelayKeyRow relayKey={relay.key} />}
      </SettingCard>

      <SettingCard title="Reading">
        <SettingSwitch label="Find text in images" hint="Read on this device." checked={prefs?.readImageText ?? true} disabled={!prefs} onChange={(on) => change("readImageText", on)} failed={save.failed("readImageText")} />
        <SettingSwitch label="Move checked items down" checked={prefs?.sortChecked ?? true} disabled={!prefs} onChange={(on) => change("sortChecked", on)} failed={save.failed("sortChecked")} />
      </SettingCard>

      <SettingCard title="Move notes">
        <SettingRow label="Import" hint="Apple Notes, Google Keep, or Markdown">
          <RowAction onClick={() => openNotesForm("import")}>Import</RowAction>
        </SettingRow>
        <SettingRow label="Export" hint="Every note as Markdown">
          <RowAction loading={exporting} onClick={() => void exportAll()}>
            Export
          </RowAction>
        </SettingRow>
      </SettingCard>

      <FormLayer open={form === "sync"} onClose={() => openNotesForm(null)}>
        {form === "sync" && <SyncSetupForm onDone={() => openNotesForm(null)} />}
      </FormLayer>
      <FormLayer open={form === "import"} onClose={() => openNotesForm(null)}>
        {form === "import" && <ImportForm onDone={() => openNotesForm(null)} />}
      </FormLayer>
      {confirm.question(<EncryptionConsequences />)}
    </SettingCards>
  )
}
