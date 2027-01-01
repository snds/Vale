import { useMailAction, useScreener } from "@/core/queries"

import { useSettingSave } from "./save"

/** The Screener's switch: what it says, how it is set, and the server's words when that failed. */
export function useScreenerSwitch() {
  const { data: status } = useScreener()
  const toggle = useMailAction<boolean>((c, on) => c.setScreener(on))
  const save = useSettingSave()
  return { status, set: (on: boolean) => save.run("screener", toggle.mutateAsync(on)), failed: save.failed("screener") }
}
