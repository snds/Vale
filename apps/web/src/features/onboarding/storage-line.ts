import { useAppFrame } from "@unicron/ui"
import { isDesktopApp } from "@/core/client"
import { useCore } from "@/core/queries"

/** Where mail and passwords are kept, by build, in one line (brief T1). Kept in full: it is about privacy. */
export function useStorageLine() {
  const { data: core } = useCore()
  const phone = useAppFrame().phone
  return core?.kind === "demo" && !isDesktopApp()
      ? "You're using the web preview with sample mail. Connecting real accounts needs the desktop app for now."
      : core?.remote
        ? "Mail is kept on your server. Passwords are sealed there with its key."
        : phone
          ? "Mail stays on this phone. Passwords are kept in its keychain."
          : "Mail stays on this device. Passwords are kept in your system keychain."
}
