import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"

import { Banner, Button, TextField, toast } from "@unicron/ui"
import { getCoreClient } from "@/core/client"
import type { PushAccount, PushMode, PushSettings, PushSettingsInput } from "@/core/types"
import { useSettingSave } from "@/features/settings/save"
import { SaveFailed } from "@/features/settings/save-failed"
import { SettingCard, SettingCards, SettingChoices, SettingPad, SettingRow, SettingState, SettingValue, type SettingOption } from "@/features/settings/setting-card"
import { NOT_WEB_ADDRESS, focusFirstProblem, isWebAddress, useFieldCheck } from "@/lib/field-check"

const GUIDE = "https://github.com/snds/Vale/blob/main/tools/push-relay/README.md"

const CHOICES: SettingOption<PushMode>[] = [
  { value: "periodic", label: "When the phone checks", hint: "Every 15 minutes to a few hours. Needs nothing else." },
  { value: "relay", label: "Right away", hint: "Through a small server you run. It holds your mail passwords." },
]

const said = (e: unknown) => (e instanceof Error ? e.message : String(e))
const KEY = ["push-settings"]

/**
 * Settings › Notifications (brief T8; ADR-0015, ADR-0110): how new mail
 * reaches this device while Vale is closed. Two choices: the phone's own
 * checks, which save at once, or your own small server, which saves with
 * Connect (then Save) and can send a test. With it: the accounts it watches.
 */
export function PushSettingsSection() {
  const qc = useQueryClient()
  const { data } = useQuery({ queryKey: KEY, queryFn: async () => (await getCoreClient()).getPushSettings() })
  // The relay chosen and not yet connected: its form shows; nothing is saved until Connect.
  const [picked, setPicked] = useState<PushMode | null>(null)
  const save = useSettingSave()
  const store = async (input: PushSettingsInput) => {
    const s = await (await getCoreClient()).setPushSettings(input)
    qc.setQueryData(KEY, s)
    return s
  }
  const test = useMutation({
    mutationFn: async () => (await getCoreClient()).sendTestPush(),
    onSuccess: () => toast.success("Test sent", { description: "It should arrive in a few seconds" }),
    onError: (e) => toast.error(said(e)),
  })

  if (!data) return null
  const chosen = picked ?? data.mode
  const connected = data.mode === "relay"
  const choose = (mode: PushMode) => {
    if (mode === "relay") return setPicked(connected ? null : "relay")
    setPicked(null)
    // The phone's own schedule needs no server: it saves at once.
    if (connected) save.run("mode", store({ mode: "periodic" }))
  }

  return (
    <SettingCards>
      <SettingCard title="New mail on your phone">
        <SettingChoices label="New mail on your phone" value={chosen} options={CHOICES} onChange={choose} />
        {save.failed("mode") && (
          <SettingPad>
            <SaveFailed message={save.failed("mode")} />
          </SettingPad>
        )}
      </SettingCard>

      {chosen === "relay" && <RelayForm data={data} test={connected ? test : undefined} onSave={(input) => store({ mode: "relay", ...input }).then(() => setPicked(null))} />}

      {connected && chosen === "relay" && (
        <SettingCard title="Accounts">
          {data.error && (
            <SettingPad>
              <Banner size="compact" tone="critical" body={`Your server didn't answer: ${data.error}`} />
            </SettingPad>
          )}
          {data.accounts.map((a) => (
            <RelayAccount key={a.accountId} account={a} />
          ))}
        </SettingCard>
      )}
    </SettingCards>
  )
}

/** The relay's address, token and, where the phone has no push service, its UnifiedPush address. */
function RelayForm({ data, test, onSave }: { data: PushSettings; /** Sends a test, once the server is connected. */ test?: { isPending: boolean; mutate: () => void }; onSave: (v: { relayUrl: string; relayToken: string | null; unifiedPushEndpoint: string | null }) => Promise<unknown> }) {
  const [url, setUrl] = useState(data.relayUrl ?? "")
  const [token, setToken] = useState("")
  const [endpoint, setEndpoint] = useState(data.unifiedPushEndpoint ?? "")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const saved = data.mode === "relay"
  const fields = useFieldCheck({
    url: !url.trim() ? "Enter the server's address." : !isWebAddress(url) && NOT_WEB_ADDRESS,
    token: !saved && !token.trim() && "Enter the token.",
    endpoint: !!endpoint.trim() && !isWebAddress(endpoint) && NOT_WEB_ADDRESS,
  })
  return (
    <SettingCard title="Your server">
      <form
        aria-label="Your server"
        noValidate
        className="flex flex-col gap-4 p-4"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!fields.check()) return focusFirstProblem(e.currentTarget)
          setSaving(true)
          setError(null)
          try {
            await onSave({ relayUrl: url.trim(), relayToken: token.trim() || null, unifiedPushEndpoint: endpoint.trim() || null })
            setToken("")
          } catch (err) {
            setError(said(err))
          } finally {
            setSaving(false)
          }
        }}
      >
        <p className="setting-hint text-muted-foreground">
          You set this up once.{" "}
          <a href={GUIDE} target="_blank" rel="noopener noreferrer" className="text-primary-text underline underline-offset-2">
            Show me how
          </a>
        </p>
        <TextField
          label="Address"
          type="url"
          inputMode="url"
          autoCapitalize="none"
          error={fields.error("url")}
          placeholder="https://push.example.com"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <TextField
          label="Token"
          type="password"
          autoComplete="off"
          error={fields.error("token")}
          value={token}
          onChange={(e) => setToken(e.target.value)}
          helper={saved ? "Saved. Leave empty to keep it." : "The one you gave the server. Kept in this device's keychain."}
        />
        {!data.platformPush && (
          <TextField
            label="UnifiedPush address"
            type="url"
            inputMode="url"
            autoCapitalize="none"
            error={fields.error("endpoint")}
            placeholder="https://ntfy.sh/your-private-topic"
            value={endpoint}
            onChange={(e) => setEndpoint(e.target.value)}
            helper="This device has no push service of its own. Android without Google can use ntfy or another UnifiedPush app."
          />
        )}
        {error && <Banner size="compact" tone="critical" body={error} />}
        <div className="flex justify-end gap-2">
          {test && (
            <Button type="button" variant="secondary" loading={test.isPending} onClick={() => test.mutate()}>
              Send a test
            </Button>
          )}
          <Button type="submit" loading={saving}>
            {saved ? "Save" : "Connect"}
          </Button>
        </div>
      </form>
    </SettingCard>
  )
}

/** One watched account and how its mail arrives; the phone's own schedule where the server can't watch it. */
function RelayAccount({ account: a }: { account: PushAccount }) {
  const s = a.status
  return (
    <SettingRow label={a.address} hint={a.note ?? undefined} failed={s?.error}>
      {a.via === "periodic" ? (
        <SettingValue>When the phone checks</SettingValue>
      ) : s?.error ? (
        <SettingState state="needs-you">Needs attention</SettingState>
      ) : s ? (
        <SettingState state="done">Right away</SettingState>
      ) : (
        <SettingState state="queued">Waiting</SettingState>
      )}
    </SettingRow>
  )
}
