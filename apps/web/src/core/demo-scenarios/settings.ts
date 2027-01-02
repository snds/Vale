import type { GatewayUpdates, Invitation } from "@/core/client"
import type { GatewayMember } from "@/core/types"
import { useSyncStatus } from "@/features/notes/sync"
import { NOT_NOW_KEY } from "@/features/onboarding/first-run"
import { standInForGateway, type GatewayClient } from "@/features/updates/gateway-client"
import { standInForUpdater, type UpdateClient, type UpdateStatus } from "@/features/updates/update-client"

import type { DemoScenarios } from "../demo-scenarios"

/** Settings (ADR-0081, ADR-0104): states of the settings the sample data doesn't reach by itself. */
export const settings: DemoScenarios = {
  /**
   * The server turns down a change to the mail settings: the control stays
   * where it was, with the server's words under its row (brief T0).
   */
  "settings-save-fails": ({ wrap }) => {
    const refuse = (what: string) => async () => {
      throw new Error(`Couldn't save ${what}: the settings file is read-only on this computer.`)
    }
    wrap("setMailPrefs", () => refuse("mail settings"))
    wrap("setScreener", () => refuse("the Screener"))
    wrap("setMeetingPrefs", () => refuse("calendar settings"))
    wrap("setMenuBarPrefs", () => refuse("calendar settings"))
    wrap("setPushSettings", () => refuse("notification settings"))
  },
  /**
   * The settings outlive a reload, as the core keeps them on disk (brief
   * T2, T4, T5, T6, T7, T8): what Mail, the Screener, Calendar,
   * Notifications, Notes, the swipes and keys, and AI saved is kept in this
   * tab and put back when the demo starts again. (The notes relay is kept by
   * the demo itself.)
   */
  "settings-kept": ({ client, wrap }) => {
    const KEY = "vale.demo.settings-kept"
    const read = (): Record<string, unknown> => {
      try {
        return JSON.parse(sessionStorage.getItem(KEY) ?? "{}") as Record<string, unknown>
      } catch {
        return {}
      }
    }
    const keep = (name: string, value: unknown) => {
      try {
        sessionStorage.setItem(KEY, JSON.stringify({ ...read(), [name]: value }))
      } catch {
        // No storage: nothing outlives the reload.
      }
    }
    const kept = read()
    // Put back before the app's first read; each setter changes the demo's value at once.
    if (kept.mail) void client.setMailPrefs(kept.mail as Parameters<typeof client.setMailPrefs>[0])
    if (typeof kept.screener === "boolean") void client.setScreener(kept.screener)
    if (kept.meeting) void client.setMeetingPrefs(kept.meeting as Parameters<typeof client.setMeetingPrefs>[0])
    if (kept.menuBar) void client.setMenuBarPrefs(kept.menuBar as Parameters<typeof client.setMenuBarPrefs>[0])
    if (kept.push) void client.setPushSettings(kept.push as Parameters<typeof client.setPushSettings>[0])
    if (kept.notes) void client.setNotesPrefs(kept.notes as Parameters<typeof client.setNotesPrefs>[0])
    if (kept.swipes) void client.setSwipeActions(kept.swipes as Parameters<typeof client.setSwipeActions>[0])
    if (kept.keys) void client.setKeyBindings(kept.keys as Parameters<typeof client.setKeyBindings>[0])
    if (kept.ai) void client.setAiPrefs(kept.ai as Parameters<typeof client.setAiPrefs>[0])
    // Only whether a key is saved: the demo never holds a real key, and Vale never reads one back.
    for (const [provider, saved] of Object.entries((kept.aiKeys ?? {}) as Record<string, boolean>)) if (saved) void client.setAiKey(provider as Parameters<typeof client.setAiKey>[0], "kept-by-the-demo")
    const keeping = <A, R>(name: string, original: (a: A) => Promise<R>) => async (a: A) => {
      const r = await original(a)
      keep(name, a)
      return r
    }
    wrap("setMailPrefs", (o) => keeping("mail", o))
    wrap("setScreener", (o) => keeping("screener", o))
    wrap("setMeetingPrefs", (o) => keeping("meeting", o))
    wrap("setMenuBarPrefs", (o) => keeping("menuBar", o))
    wrap("setNotesPrefs", (o) => keeping("notes", o))
    wrap("setSwipeActions", (o) => keeping("swipes", o))
    wrap("setKeyBindings", (o) => keeping("keys", o))
    wrap("setAiPrefs", (o) => keeping("ai", o))
    wrap("setAiKey", (o) => async (provider, key) => {
      const r = await o(provider, key)
      keep("aiKeys", { ...((read().aiKeys ?? {}) as Record<string, boolean>), [provider]: !!key?.trim() })
      return r
    })
    // The relay's token is kept by the demo once saved; a reload asks for it no more.
    wrap("setPushSettings", (o) => async (input) => {
      const r = await o(input)
      keep("push", { ...input, relayToken: input.relayToken ?? (read().push as { relayToken?: string } | undefined)?.relayToken ?? null })
      return r
    })
  },
  /**
   * Senders you decided about (brief T2): one screened out, one blocked, one
   * always in People, and one screened out and moved to Updates, so its
   * row's second decision is in its menu.
   */
  "senders-decided": ({ client }) => {
    void client.decideSender("hi@growth.example", "screened_out")
    void client.decideSender("noreply@service.example", "blocked")
    void client.setSenderCategory("news@clayclub.example", "people")
    void client.decideSender("digest@dsweekly.example", "screened_out").then(() => client.setSenderCategory("digest@dsweekly.example", "updates"))
  },
  /**
   * This phone gets new mail through a relay (brief T8): connected, with
   * its UnifiedPush address, each account on the relay.
   */
  "relay-connected": ({ client }) => {
    void client.setPushSettings({ mode: "relay", relayUrl: "https://push.ash-home.example", relayToken: "relay-token-from-the-demo-0042", unifiedPushEndpoint: "https://ntfy.sh/vale-ash-7f3k" })
  },
  /**
   * The work account signs in with Google, and Google has asked for a new
   * sign-in: its row reads "Gmail · sign-in needed" with SIGN IN (Desktop /
   * 12, Mobile / 16).
   */
  "sign-in-needed": ({ state }) => {
    const work = state.accounts.find((a) => a.id === "work")
    if (!work) return
    Object.assign(work, {
      provider: "google",
      oauth: { issuer: "google", clientId: "built-in" },
      imap: { host: "imap.gmail.com", port: 993, security: "tls" },
      smtp: { host: "smtp.gmail.com", port: 465, security: "tls" },
      lastError: "Google asked for a new sign-in (invalid_grant).",
    })
  },
  /**
   * The demo plays the desktop app for adding an account (brief X8): every
   * provider can be picked, and a password provider's form adds the account
   * as the core would, waiting for its first sync. With `no-account`, that is
   * first run from start to the Inbox.
   */
  "accounts-addable": ({ flags, state, wrap }) => {
    flags.desktopApp = true
    wrap("addAccount", () => async (config) => {
      const account = { ...config, id: `added-${state.accounts.length + 1}`, lastSync: null, lastError: null, davLastSync: null, davError: null }
      state.accounts.push(account)
      return account
    })
  },
  /** The server turns the password down when the account is checked, in its own words (brief X8). */
  "wrong-password": ({ wrap }) => {
    wrap("addAccount", () => async (config) => {
      throw new Error(`${config.imap.host || config.jmap?.sessionUrl || "the server"} refused the sign-in: [AUTHENTICATIONFAILED] Invalid credentials (Failure)`)
    })
  },
  /**
   * This build signs in to Google and Microsoft with its own client, and the
   * browser never comes back: CONTINUE IN BROWSER waits until CANCEL, which
   * ends it as the core does (brief X8).
   */
  "oauth-waits": ({ wrap }) => {
    let stop: (() => void) | null = null
    wrap("getOAuthClient", () => async () => ({ clientId: "built-in", hasSecret: true, builtIn: true }))
    wrap("addOAuthAccount", () => () => new Promise((_, reject) => (stop = () => reject(new Error("sign-in was cancelled")))))
    wrap("cancelOAuthSignIn", () => async () => {
      stop?.()
      stop = null
    })
  },
  /**
   * "Not now" was chosen on this device before (brief X8): with `no-account`,
   * the app opens on Mail's own "Add your first account." instead of first run.
   */
  "first-run-skipped": () => {
    try {
      localStorage.setItem(NOT_NOW_KEY, "1")
    } catch {
      // No storage: first run shows.
    }
  },
  /**
   * Notes sync through a relay on this device (brief T5), and it is up to
   * date. Nothing listens there in the demo (the socket is refused on this
   * machine and never leaves it), so the demo says what a relay that
   * answered would: up to date.
   */
  "notes-synced": ({ client }) => {
    // Once, as the demo keeps the relay itself: a reload keeps what was set since (a key turned on).
    if (!keptRelay()) void client.setNotesRelay({ url: "ws://localhost:1", token: "relay-token-from-the-demo-0042", key: null })
    upToDate()
  },
  /** The same relay, end-to-end encrypted (brief T5): ON, and the KEY row. */
  "notes-encrypted": ({ client }) => {
    if (!keptRelay()) void client.setNotesRelay({ url: "ws://localhost:1", token: "relay-token-from-the-demo-0042", key: "Vq3hR8n2LkTz0WbX5cYdA7uE9sJfG1pM4oNiK6eHwQr" })
    upToDate()
  },
  /** AI on a model server on this computer (brief T7), which lists two models. */
  "ai-local": ({ client }) => {
    void client.aiSettings().then((s) => client.setAiPrefs({ ...s.prefs, provider: "local", local: { url: "http://localhost:11434/v1", model: "llama3.2" } }))
  },
  /**
   * The gateway's owner (ADR-0063): Team and the gateway's sign-out
   * show; Notifications don't. The demo plays the gateway's team (three
   * people, one not joined yet) and its update check, with the host helper
   * set up and a newer image out (briefs T10, T12).
   */
  "gateway-owner": ({ flags }) => {
    flags.gatewayOwner = true
    standInForGateway(demoGateway({ helper: true }))
  },
  /** The same owner's gateway without the host helper: About › Server shows the command to run by hand (brief T12). */
  "gateway-no-helper": ({ flags }) => {
    flags.gatewayOwner = true
    standInForGateway(demoGateway({ helper: false }))
  },
  /**
   * The gateway asks for its password before anything else (brief X9). The
   * demo's gateway takes "demo-gateway-password" from its owner, and
   * "demo-member-password" from a team member with their email; any other
   * password is wrong, in the gateway's own words. Signed in, it stays so
   * for this tab.
   */
  "gateway-signin": () => {
    standInForGateway(demoGateway({ helper: true, signedIn: false }))
  },
  /** An invitation opened at /join#<code> (brief X9): a password of 12 characters or more joins. */
  "gateway-join": () => {
    standInForGateway(demoGateway({ helper: true, signedIn: false }))
  },
  /** The invitation was used already, or its days ran out (brief X9): the gateway turns it down, in its words. */
  "invitation-ended": () => {
    standInForGateway({
      ...demoGateway({ helper: true, signedIn: false }),
      invitation: async () => {
        await pause()
        throw new Error("this invitation doesn't work any more. Ask for a new one.")
      },
    })
  },
  /**
   * The demo plays the desktop app with a newer version downloaded and
   * waiting for a restart (brief T12): About › This app shows RESTART TO
   * UPDATE, and the mark shows on the way into Settings, with no toast.
   */
  "desktop-update-ready": ({ flags }) => {
    flags.desktopApp = true
    standInForUpdater(demoUpdater())
  },
}

/** A moment, as a gateway takes to answer over the network. */
const pause = (ms = 300) => new Promise((done) => setTimeout(done, ms))

/** Where the demo keeps whether this tab is signed in to its gateway: "in", "out", or nothing yet. */
const SIGNED_IN_KEY = "vale.demo.gateway.session"
const session = (state: "in" | "out") => {
  try {
    sessionStorage.setItem(SIGNED_IN_KEY, state)
  } catch {
    // No storage: the door goes back to how the scenario starts after a reload.
  }
}
const signedIn = (start: boolean) => {
  try {
    const kept = sessionStorage.getItem(SIGNED_IN_KEY)
    return kept ? kept === "in" : start
  } catch {
    return start
  }
}

/** The running build and the newer one on offer, in the gateway's own version format. */
const RUNNING = "0.1.0-main.20261104171200"
const OFFERED = "0.1.0-main.20261111090500"
const IMAGE = "ghcr.io/snds/vale-gateway"

/**
 * A gateway for the demo to play (briefs X9, T10, T12): its door, its team
 * and its update check, answering as `apps/gateway` does, with its words.
 */
function demoGateway({ helper, signedIn: start = true }: { helper: boolean; signedIn?: boolean }): Partial<GatewayClient> {
  const now = () => Math.floor(Date.now() / 1000)
  const day = 86_400
  const members: GatewayMember[] = [
    { id: "owner", name: "Me", role: "owner" },
    { id: "member-sam", name: "Sam Okafor", role: "member", email: "sam@studio.example", created: now() - 40 * day },
    { id: "member-noor", name: "Noor Haddad", role: "member", email: "noor@studio.example", created: now() - 12 * day },
    { id: "member-priya", name: "Priya Raman", role: "member", email: "priya@studio.example", pending: true, created: now() - 2 * day },
  ]
  let codes = 0
  const invite = (member: GatewayMember): Invitation => ({ member, code: `demo-invitation-${++codes}-k3v9x2`, days: 7 })
  let updates: GatewayUpdates = {
    version: RUNNING,
    channel: "main",
    enabled: true,
    off: null,
    autoCheck: true,
    state: "available",
    offered: OFFERED,
    error: null,
    checkedAt: now() - 3 * 3600,
    line: `Version ${OFFERED} is out.`,
    image: IMAGE,
    page: "https://github.com/snds/vale/releases",
    command: helper ? undefined : `docker compose pull && docker compose up -d`,
    helper: { ready: helper, problem: null, install: "https://github.com/snds/vale/blob/main/apps/gateway/README.md#host-helper" },
    canUpdate: helper,
    canReload: helper,
    action: null,
  }
  // After an Update or Reload: the gateway is away for two looks, then back asking everyone to sign in.
  let away = 0
  const restart = async (kind: "update" | "reload", tag: string | null) => {
    await pause()
    updates = { ...updates, action: { kind, tag, state: "working", line: "Asking the host helper…", at: now() } }
    away = 2
    return updates
  }
  return {
    session: async () => ({ gateway: true, signedIn: signedIn(start) }),
    signIn: async (password, email) => {
      await pause()
      if (email?.trim()) {
        if (password !== "demo-member-password") throw new Error("that email and password don't match")
      } else if (password !== "demo-gateway-password") throw new Error("that's not the gateway password")
      session("in")
    },
    invitation: async () => {
      await pause(100)
      return { host: "Alex Rivera", email: "noor@studio.example" }
    },
    join: async (_code, password) => {
      await pause()
      if (password.length < 12) throw new Error("choose a password of at least 12 characters")
      session("in")
    },
    members: async () => {
      await pause(100)
      return members.map((m) => ({ ...m }))
    },
    addMember: async (name, email) => {
      await pause()
      if (members.some((m) => m.email === email.trim().toLowerCase())) throw new Error(`${email} is already on the team`)
      const member: GatewayMember = { id: `member-${members.length + 1}`, name, role: "member", email: email.trim().toLowerCase(), pending: true, created: now() }
      members.push(member)
      return invite(member)
    },
    newLink: async (id) => {
      await pause()
      const member = members.find((m) => m.id === id)
      if (!member) throw new Error("no one on the team has that id")
      return invite(member)
    },
    removeMember: async (id) => {
      await pause()
      members.splice(
        members.findIndex((m) => m.id === id),
        1,
      )
    },
    updates: async () => {
      await pause(100)
      return updates
    },
    check: async () => {
      await pause()
      updates = { ...updates, checkedAt: now() }
      return updates
    },
    setAutoCheck: async (on) => {
      await pause()
      updates = { ...updates, autoCheck: on }
      return updates
    },
    update: (tag) => restart("update", tag),
    reload: () => restart("reload", null),
    peek: async () => {
      await pause()
      if (away > 0) {
        away--
        if (away === 0) {
          // Back, on the new build when it was an Update, and every session is gone.
          const updated = updates.action?.kind === "update"
          updates = { ...updates, version: updated ? OFFERED : RUNNING, state: updated ? "up_to_date" : updates.state, offered: updated ? null : updates.offered, line: updated ? "Up to date." : updates.line, canUpdate: updated ? false : updates.canUpdate, action: null }
          session("out")
          return { kind: "signed-out" }
        }
        return { kind: "away" }
      }
      return { kind: "ok", status: updates }
    },
  }
}

/** The desktop's updater, as the demo plays it: a newer version downloaded and ready. */
function demoUpdater(): UpdateClient {
  let status: UpdateStatus = {
    version: RUNNING,
    channel: "main",
    enabled: true,
    off: null,
    auto_check: true,
    state: "ready",
    percent: null,
    offered: OFFERED,
    error: null,
    link: null,
    link_why: null,
    asked: false,
  }
  const listeners = new Set<(s: UpdateStatus) => void>()
  const set = (next: Partial<UpdateStatus>) => {
    status = { ...status, ...next }
    for (const l of listeners) l(status)
    return status
  }
  return {
    status: async () => status,
    check: async () => {
      set({ state: "checking", asked: true })
      await pause(600)
      return set({ state: status.offered ? "ready" : "up_to_date" })
    },
    // The demo can't install anything: it opens again on the version that was ready.
    restart: async () => {
      set({ version: status.offered ?? status.version, offered: null, state: "up_to_date" })
    },
    setAuto: async (on) => set({ auto_check: on }),
    reload: async () => location.reload(),
    openPage: async () => undefined,
    onStatus: (handler) => {
      listeners.add(handler)
      return () => listeners.delete(handler)
    },
  }
}

/** Pins the demo's sync to "up to date" each time it starts connecting: no relay answers in the demo. */
function upToDate() {
  useSyncStatus.subscribe((s) => {
    if (s.status === "connecting") useSyncStatus.setState({ status: "synced", error: null })
  })
}

/** Whether the demo already keeps a notes relay from earlier in this tab (`demo-notes.ts` keeps it in local storage). */
function keptRelay(): boolean {
  try {
    return !!localStorage.getItem("vale.demo.relay")
  } catch {
    return false
  }
}
