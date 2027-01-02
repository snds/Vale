/** What a report says about this copy of Vale: its version and where it runs, and nothing about its owner. */
export function problemReport(about: { version?: string; core?: string; remote?: boolean; agent: string; width: number; height: number }): string {
  return [
    `Vale ${about.version ?? "(no version)"}`,
    about.remote ? "On a server" : about.core === "demo" ? "The demo" : "On this device",
    about.agent,
    `Window ${about.width} × ${about.height}`,
  ].join("\n")
}

/** A new issue with the report filled in. The first line, cut short, is its title. */
export function reportUrl(what: string, details: string): string {
  const title = what.trim().split("\n")[0]!.slice(0, 80)
  const body = details.trim() ? `${what.trim()}\n\n---\n${details.trim()}` : what.trim()
  // GitHub refuses an address much over 8,000 characters.
  return `https://github.com/snds/Vale/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body.slice(0, 2000))}`
}
