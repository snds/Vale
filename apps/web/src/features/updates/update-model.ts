import type { UpdateStatus } from "./update-client"

/** The one line About shows under the version (ADR-0076, ADR-0112): "Up to date.", "Checking…", "{version} is ready." */
export function updateLine(s: UpdateStatus): string {
  if (!s.enabled) return s.off ?? "Updates are off in this build."
  const offered = s.offered ?? "The update"
  switch (s.state) {
    case "idle":
      return s.auto_check ? "Vale checks for updates when it opens and every six hours." : "Automatic checks are off. Check whenever you like."
    case "checking":
      return "Checking…"
    case "up_to_date":
      return "Up to date."
    case "downloading":
      return `Downloading ${offered}…`
    case "ready":
      return `${offered} is ready.`
    case "available":
      return `${offered} is out. ${s.link_why ?? ""}`.trim()
    case "failed":
      return s.error ?? "The update didn't work."
  }
}
