import { useAccounts, useMailPrefs, useSetMailPrefs } from "@/core/queries"
import type { MailPrefs } from "@/core/types"
import { setMailChoice, UNDO_CHOICES, useMailChoices } from "@/features/mail/choices"
import { DecidedSenders } from "@/features/screener-settings"

import { CHECK_MINUTES, everyMinutes } from "./check-minutes"
import { useSettingSave } from "./save"
import { useScreenerSwitch } from "./screener-switch"
import { SettingCard, SettingCards, SettingOneOf, SettingSwitch, type SettingOption } from "./setting-card"

const IMAGES: SettingOption<MailPrefs["images"]>[] = [
  { value: "ask", label: "Ask each time", hint: "Nothing loads until you say so." },
  { value: "contacts", label: "From contacts", hint: "People you know load. Others ask." },
  { value: "always", label: "Always", hint: "Senders can see when you open mail." },
]

const MARK_READ: SettingOption<MailPrefs["markRead"]>[] = [
  { value: "open", label: "When opened" },
  { value: "delay", label: "After 3 seconds", hint: "A glance doesn't count." },
  { value: "manual", label: "Manually", hint: "Only Mark read, its swipe, or its key." },
]

/**
 * Settings › Mail (ADR-0128, ADR-0133), as the canvas draws it at every size: Reading, Inbox and
 * Sending, then what Vale has and the canvas does not name, in the same rows. Every row saves at once; a
 * save that fails leaves the control on its stored value and says why (ADR-0104).
 */
export function MailPage() {
  const { data: prefs } = useMailPrefs()
  const { data: accounts = [] } = useAccounts()
  const set = useSetMailPrefs()
  const save = useSettingSave()
  const choices = useMailChoices()
  const screener = useScreenerSwitch()
  if (!prefs) return null
  const change = (p: Partial<MailPrefs>) => save.run(Object.keys(p)[0]!, set.mutateAsync({ ...prefs, ...p }))
  const from = accounts.find((a) => a.id === choices.accountId) ?? accounts[0]

  return (
    <SettingCards>
      <SettingCard title="Reading">
        <SettingOneOf label="Mark as read" value={prefs.markRead} options={MARK_READ} onChange={(markRead) => change({ markRead })} failed={save.failed("markRead")} />
        <SettingOneOf label="Load remote images" hint="Senders can track when images load." value={prefs.images} options={IMAGES} onChange={(images) => change({ images })} failed={save.failed("images")} />
      </SettingCard>

      <SettingCard title="Inbox">
        {screener.status && (
          <SettingSwitch label="Screener" hint="First-time senders wait in the Screener until you let them in." checked={screener.status.enabled} onChange={screener.set} failed={screener.failed} />
        )}
        <SettingSwitch label="Bundle newsletters" hint="One row in the Inbox." checked={choices.bundle} onChange={(bundle) => setMailChoice({ bundle })} />
        <SettingSwitch label="No reply yet" hint="Show what a reminder brought back above the Inbox." checked={choices.noReply} onChange={(noReply) => setMailChoice({ noReply })} />
      </SettingCard>

      <SettingCard title="Sending">
        <SettingOneOf
          label="Undo send"
          hint="Time to take a message back."
          value={String(choices.undoSeconds)}
          options={UNDO_CHOICES.map((n) => ({ value: String(n), label: `${n} seconds` }))}
          onChange={(v) => setMailChoice({ undoSeconds: Number(v) })}
        />
        {from && accounts.length > 1 && (
          <SettingOneOf label="Default account" value={from.id} options={accounts.map((a) => ({ value: a.id, label: a.displayName, hint: a.address }))} onChange={(accountId) => setMailChoice({ accountId })} />
        )}
        <SettingSwitch label="Ask for read receipts" hint="You can change it for each message." checked={prefs.requestReceipts} onChange={(requestReceipts) => change({ requestReceipts })} failed={save.failed("requestReceipts")} />
      </SettingCard>

      <SettingCard title="Replying">
        <SettingSwitch label="Quote the message" hint="Under an “On … wrote:” line." checked={prefs.quote} onChange={(quote) => change({ quote })} failed={save.failed("quote")} />
        <SettingSwitch
          label="Write below the quote"
          hint="The way mailing lists prefer."
          off={prefs.quote ? undefined : "Needs Quote the message."}
          checked={prefs.quote && prefs.replyBelow}
          onChange={(replyBelow) => change({ replyBelow })}
          failed={save.failed("replyBelow")}
        />
      </SettingCard>

      <SettingCard title="Checking">
        <SettingOneOf
          label="Check for new mail"
          hint="For accounts that can't push it."
          value={String(prefs.checkMinutes)}
          options={CHECK_MINUTES.map((m) => ({ value: String(m), label: everyMinutes(m) }))}
          onChange={(v) => change({ checkMinutes: Number(v) })}
          failed={save.failed("checkMinutes")}
        />
      </SettingCard>

      <DecidedSenders />
    </SettingCards>
  )
}
