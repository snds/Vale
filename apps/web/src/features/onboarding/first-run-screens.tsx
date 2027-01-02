import { AppFrame, AppFrameFocus, Button, useAppFrame } from "@unicron/ui"
import { AddAccountStep, ProviderCard } from "@/features/accounts"

import { firstRunDone, notNow, pickProvider, useFirstRun } from "./first-run"
import { FocusHead } from "./focus-head"
import { useStorageLine } from "./storage-line"

/**
 * First run (ADR-0107, ADR-0135), in the focus frame. Pick a provider, then
 * its form, the same one Settings › Accounts opens in its column. There is no
 * third screen: adding the account opens the Inbox.
 */
export function FirstRun() {
  const provider = useFirstRun((s) => s.provider)
  return (
    <AppFrame>
      <AppFrameFocus aria-label="First run">
        {provider ? <AddAccountStep key={provider} preset={provider} where="focus" onBack={() => pickProvider(null)} onAdded={(a) => firstRunDone(a.address)} /> : <Welcome />}
      </AppFrameFocus>
    </AppFrame>
  )
}

/** Where mail and passwords are kept, the providers (each row is the action), what works without an account, and Not now. */
function Welcome() {
  const phone = useAppFrame().phone
  const storage = useStorageLine()
  return (
    <div className="flex flex-col gap-6">
      <FocusHead mark title="Add your first account" sub={storage} />
      <ProviderCard onPick={pickProvider} />
      <div className={phone ? "flex flex-col gap-6" : "flex items-center justify-between gap-4"}>
        <p className="type-ui text-text-secondary">Calendar and Notes work without an account.</p>
        <Button variant={phone ? "secondary" : "ghost"} size={phone ? "lg" : "default"} block={phone} onClick={notNow}>
          Not now
        </Button>
      </div>
    </div>
  )
}
