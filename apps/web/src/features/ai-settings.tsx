import { useState } from "react"

import { Button, TextField } from "@unicron/ui"
import { useAiModels, useAiSettings, useCore, useSetAiKey, useSetAiPrefs } from "@/core/queries"
import type { AiEndpoint, AiPrefs, AiProvider, AiSettings } from "@/core/types"
import { useSettingSave } from "@/features/settings/save"
import { SaveFailed } from "@/features/settings/save-failed"
import { RowAction, SettingCard, SettingCards, SettingChoices, SettingPad, SettingRow, SettingOneOf, SettingState, type SettingOption } from "@/features/settings/setting-card"
import { useConfirm } from "@/lib/confirm"
import { focusFirstProblem, useFieldCheck } from "@/lib/field-check"

/** What each choice means (brief T7). `remote`: on a gateway, where "this computer" is the server. */
function choices(remote: boolean): SettingOption<AiProvider>[] {
  return [
    { value: "off", label: "Nobody", hint: "AI is off." },
    { value: "local", label: remote ? "Your own server" : "This computer", hint: "Ollama, LM Studio, or similar. Mail stays with you." },
    { value: "anthropic", label: "Claude", hint: "With your own key. What you ask about goes to Anthropic." },
    { value: "compatible", label: "Another service", hint: "With your own key. What you ask about goes there." },
  ]
}

type Hosted = "anthropic" | "compatible"

/**
 * Settings › AI (brief T7; ADR-0059, ADR-0133). Who answers, as four
 * choices; then, by the choice, the
 * server's address, the model (a menu of what the server lists, or a field
 * when it lists none), the API key (write-only), and the connection's state.
 * Every change saves at once and silently.
 */
export function AiSettingsForm() {
  const { data: settings } = useAiSettings()
  const { data: core } = useCore()
  const set = useSetAiPrefs()
  const save = useSettingSave()
  if (!settings) return null
  const prefs = settings.prefs
  const remote = !!core?.remote
  const change = (row: string, p: Partial<AiPrefs>) => save.run(row, set.mutateAsync({ ...prefs, ...p }))
  const provider = prefs.provider

  return (
    <SettingCards>
      <SettingCard title="Who answers">
        <SettingChoices label="Who answers" value={provider} options={choices(remote)} onChange={(v) => change("provider", { provider: v })} />
        {save.failed("provider") && (
          <SettingPad>
            <SaveFailed message={save.failed("provider")} />
          </SettingPad>
        )}
      </SettingCard>

      {provider !== "off" && <ModelBlock key={provider} provider={provider} settings={settings} remote={remote} change={change} failed={save.failed} />}
    </SettingCards>
  )
}

/** The rows under the choice: the address, the model, the key and the connection. */
function ModelBlock({ provider, settings, remote, change, failed }: { provider: Exclude<AiProvider, "off">; settings: AiSettings; remote: boolean; change: (row: string, p: Partial<AiPrefs>) => void; failed: (row: string) => string | null }) {
  const p = settings.prefs
  const hosted = provider !== "local"
  const endpoint: AiEndpoint | null = provider === "local" ? p.local : provider === "compatible" ? p.compatible : null
  const setEndpoint = (e: Partial<AiEndpoint>) => change(provider === "local" ? "local" : "compatible", provider === "local" ? { local: { ...p.local, ...e } } : { compatible: { ...p.compatible, ...e } })
  const model = provider === "anthropic" ? p.anthropicModel : endpoint!.model
  const pick = (m: string) => (provider === "anthropic" ? change("model", { anthropicModel: m }) : setEndpoint({ model: m }))
  // The server's list of models is also the connection check: an answer means the address (and key) are right.
  const models = useAiModels(provider, true, endpoint?.url)
  const listed = models.isSuccess && models.data.length > 0

  return (
    <SettingCard
      title={provider === "local" ? (remote ? "Your own server" : "This computer") : provider === "anthropic" ? "Claude" : "Another service"}
      foot="When you ask for a summary or a reply, Vale sends the text of that one conversation. It never sends files, images, or anything else."
    >
      {(endpoint || !listed) && (
        <SettingPad>
          {endpoint && (
            <AddressField
              key={endpoint.url}
              label={provider === "local" ? "Server address" : "Service address"}
              value={endpoint.url}
              helper={
                provider === "local"
                  ? `Ollama is at http://localhost:11434/v1 and LM Studio at http://localhost:1234/v1${remote ? ", as the server sees them" : ""}. Plain http works only on your own network.`
                  : "Its OpenAI-style address, ending in /v1 for most services."
              }
              failed={failed(provider === "local" ? "local" : "compatible")}
              onSave={(url) => setEndpoint({ url })}
            />
          )}
          {!listed && (
            <ModelField
              key={model}
              value={model}
              helper={models.isSuccess ? (provider === "local" ? "No models on this server yet. With Ollama, run “ollama pull llama3.2”." : "This service lists no models that can chat. Its name exactly as the service knows it.") : "Its name exactly as the server knows it."}
              onSave={pick}
            />
          )}
        </SettingPad>
      )}
      {listed && (
        <SettingOneOf
          label="Model"
          value={model}
          // A saved model the server no longer lists still shows, so nothing changes behind your back.
          options={(model && models.data.includes(model) ? models.data : [model, ...models.data]).map((m) => ({ value: m, label: m || "None chosen" }))}
          onChange={pick}
          failed={failed("model")}
        />
      )}
      {hosted && <KeyRow provider={provider} saved={settings.keys[provider]} remote={remote} />}
      <SettingRow label="Connection" failed={models.isError ? models.error.message : null}>
        {models.isPending || models.isRefetching ? (
          <SettingState state="working">Checking</SettingState>
        ) : models.isError ? (
          <RowAction onClick={() => void models.refetch()}>Try again</RowAction>
        ) : (
          <SettingState state="done">Connected</SettingState>
        )}
      </SettingRow>
    </SettingCard>
  )
}

/** An address that saves when you leave it; a refused one goes back to the saved address, with the reason under it. */
function AddressField({ label, value, helper, failed, onSave }: { label: string; value: string; helper: string; failed: string | null; onSave: (url: string) => void }) {
  const [text, setText] = useState(value)
  return (
    <TextField
      label={label}
      inputMode="url"
      autoComplete="off"
      spellCheck={false}
      value={text}
      helper={helper}
      error={failed ?? undefined}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => (text.trim() && text.trim() !== value ? onSave(text.trim()) : setText(value))}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
    />
  )
}

/** The model as typed, for a server that lists none (or can't be asked yet). Saves when you leave it. */
function ModelField({ value, helper, onSave }: { value: string; helper: string; onSave: (m: string) => void }) {
  const [text, setText] = useState(value)
  return (
    <TextField
      label="Model"
      autoComplete="off"
      spellCheck={false}
      value={text}
      helper={helper}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => text.trim() !== value && onSave(text.trim())}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
    />
  )
}

/**
 * API KEY (brief T7): a key goes in once and stays in the keychain (or the
 * gateway's sealed store). Vale never reads it back: with one saved, the row
 * says where it is, with REPLACE and REMOVE; REMOVE asks, since the key can't
 * come back.
 */
function KeyRow({ provider, saved, remote }: { provider: Hosted; saved: boolean; remote: boolean }) {
  const setKey = useSetAiKey()
  const confirm = useConfirm()
  const [replacing, setReplacing] = useState(false)
  const [text, setText] = useState("")
  const [error, setError] = useState<string | null>(null)
  const fields = useFieldCheck({ key: !text.trim() && "Paste the key first." })
  const where = remote ? "the server's sealed store" : "your system keychain"
  const submit = () => {
    setError(null)
    setKey.mutate(
      { provider, key: text.trim() },
      {
        onSuccess: () => {
          setText("")
          fields.reset()
          setReplacing(false)
        },
        onError: (e) => setError(e.message),
      },
    )
  }
  const remove = () =>
    void confirm.ask({
      title: "Remove the key?",
      description: `Vale can't ask ${provider === "anthropic" ? "Claude" : "the service"} until you add a key again.`,
      confirmLabel: "Remove",
      run: () => setKey.mutateAsync({ provider, key: null }),
    })

  if (saved && !replacing) {
    return (
      <>
        <SettingRow label="Key" hint={`In ${where}.`}>
          <RowAction onClick={() => setReplacing(true)}>Replace</RowAction>
          <RowAction variant="ghost-destructive" onClick={remove}>
            Remove
          </RowAction>
        </SettingRow>
        {confirm.question()}
      </>
    )
  }
  return (
    <form
      aria-label="Key"
      data-slot="setting-row"
      className="flex flex-col gap-4 p-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (fields.check()) submit()
        else focusFirstProblem(e.currentTarget)
      }}
    >
      <TextField
        label="Key"
        type="password"
        autoComplete="off"
        spellCheck={false}
        placeholder={provider === "anthropic" ? "sk-ant-…" : "sk-…"}
        value={text}
        onChange={(e) => setText(e.target.value)}
        autoFocus={replacing}
        error={fields.error("key") ?? error ?? undefined}
        helper={`${provider === "anthropic" ? "Make one in the Claude Console, under API keys. " : ""}Kept in ${where}, never in Vale's database, and never shown again.`}
      />
      <div className="flex flex-row-reverse flex-wrap gap-2">
        <Button type="submit" loading={setKey.isPending}>
          Save
        </Button>
        {replacing && (
          <Button type="button" variant="ghost" onClick={() => setReplacing(false)}>
            Keep the saved key
          </Button>
        )}
      </div>
    </form>
  )
}
