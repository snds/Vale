import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"

import { type IconName, Button, Field, FieldLabel, Icon, NativeSelect, NativeSelectOption, SegmentedToggle, SegmentedToggleItem, Skeleton, StatusOrb, TextField, toast, useAppFrame } from "@unicron/ui"
import { usePushedScreen } from "@/app/places"
import { gatewayMe, getCoreClient, isDesktopApp, isMember, signOutOfGateway } from "@/core/client"
import { useAccounts, useCore } from "@/core/queries"
import type { Account, AccountConfig, DavConfig, JmapConfig, OAuthIssuer, Provider, Security, ServerConfig } from "@/core/types"
import { ACCOUNT_SWATCHES } from "@/features/mail/account-swatches"
import { useConfirm } from "@/lib/confirm"
import { NOT_EMAIL, NOT_WEB_ADDRESS, focusFirstProblem, isEmail, isWebAddress, useFieldCheck } from "@/lib/field-check"
import { fullTime } from "@/lib/when"

import { OAuthSignIn } from "./oauth-sign-in"
import { AccountFormEnd, AccountFormTop, AddPlaceProvider, FormFailed } from "./onboarding/add-form"
import { useAddPlace, type AddPlace } from "./onboarding/add-place"
import { useStorageLine } from "./onboarding/storage-line"
import { AccountScreenHead } from "./settings/account-screen-head"
import { setAccountStep, useAccountStep } from "./settings/account-step"
import { RowAction, SettingCard, SettingCards, SettingRow, SettingValue } from "./settings/setting-card"

/** What a secret is and where to make one, above its field. */
interface HelpLine {
  text: string
  link: string
  href: string
}

interface Preset {
  id: string
  label: string
  /** One line under it in Settings. */
  hint?: string
  /** What step 2's title adds: "Add Gmail", "Add IMAP account". */
  name: string
  icon: IconName
  provider: Provider
  /** Why it can't be added yet. Shown instead of hiding the option. */
  unavailable?: string
  /** Signs in on the provider's page in the browser instead of a form. */
  oauth?: OAuthIssuer
  imap?: ServerConfig
  smtp?: ServerConfig
  /** JMAP accounts sync and send over HTTPS; no IMAP/SMTP needed. */
  jmap?: JmapConfig
  /** Which server fields the form asks for. */
  custom?: "imap" | "jmap"
  passwordLabel: string
  passwordHelp?: HelpLine
  /** One line under the form's title. */
  sub?: string
  /** What to say when the provider turns the password down. */
  refused?: string
  /** Calendars and contacts. `ask` lets people enter their own servers. */
  dav?: DavConfig | "ask"
  /** Help for a separate calendar app password (`dav.separateSecret`). */
  davPasswordHelp?: HelpLine
}

// In the order first run lists them (brief X8).
const PRESETS: Preset[] = [
  { id: "google", label: "Gmail", name: "Gmail", icon: "email", provider: "google", passwordLabel: "", oauth: "google" },
  { id: "microsoft", label: "Outlook or Microsoft 365", name: "Outlook", icon: "email", provider: "microsoft", passwordLabel: "", oauth: "microsoft" },
  {
    id: "icloud", label: "iCloud", name: "iCloud", icon: "cloud", provider: "i_cloud",
    imap: { host: "imap.mail.me.com", port: 993, security: "tls" },
    smtp: { host: "smtp.mail.me.com", port: 587, security: "start_tls" },
    sub: "Calendars and contacts come with it.",
    passwordLabel: "App password",
    passwordHelp: { text: "Apple needs a password made just for Vale.", link: "Make one on Apple's site", href: "https://support.apple.com/102654" },
    refused: "Apple didn't accept that password. Use one made for apps, not your Apple password.",
    // The same app-specific password covers iCloud Calendar and Contacts.
    dav: { calendarUrl: "https://caldav.icloud.com/", contactsUrl: "https://contacts.icloud.com/" },
  },
  {
    id: "fastmail", label: "Fastmail", name: "Fastmail", icon: "flash", provider: "jmap",
    // Fastmail is the JMAP reference server: faster sync, no IMAP/SMTP.
    jmap: { sessionUrl: "https://api.fastmail.com/jmap/session", bearer: true },
    passwordLabel: "API token",
    passwordHelp: { text: "In Fastmail's settings, under Privacy & Security, make an API token for JMAP with Email and Email submission. Basic plans don't have them.", link: "Show me how", href: "https://www.fastmail.help/hc/en-us/articles/5254602856719" },
    // API tokens can't do CalDAV, so calendars need a separate app password.
    dav: { calendarUrl: "https://caldav.fastmail.com/", contactsUrl: "https://carddav.fastmail.com/", separateSecret: true },
    refused: "Fastmail didn't accept that token. Check that it allows Email and Email submission.",
    davPasswordHelp: { text: "Calendars and contacts need an app password of their own, made on the same page.", link: "Show me how", href: "https://www.fastmail.help/hc/en-us/articles/1500000278342" },
  },
  {
    id: "other", label: "Another provider", hint: "IMAP or JMAP", name: "another provider", icon: "bare-metal-server", provider: "generic", custom: "imap",
    imap: { host: "", port: 993, security: "tls" },
    smtp: { host: "", port: 465, security: "tls" },
    passwordLabel: "Password",
    dav: "ask",
  },
  {
    id: "jmap", label: "Another provider", name: "another provider", icon: "api", provider: "jmap", custom: "jmap",
    jmap: { sessionUrl: "", bearer: false },
    passwordLabel: "Password",
    dav: "ask",
  },
]

/** The provider's name on an account's row (brief T1). */
function providerName(a: Account): string {
  switch (a.provider) {
    case "google":
      return "Gmail"
    case "microsoft":
      return "Outlook"
    case "i_cloud":
      return "iCloud"
    case "jmap":
      return isFastmail(a.jmap?.sessionUrl) ? "Fastmail" : "JMAP"
    case "local":
      return "This device"
    default:
      return "IMAP"
  }
}

function isFastmail(url: string | undefined) {
  try {
    const host = new URL(url ?? "").hostname
    return host === "fastmail.com" || host.endsWith(".fastmail.com")
  } catch {
    return false
  }
}

/** An OAuth account whose sync failed signs in again in the browser (ADR-0046): its row offers SIGN IN. */
const needsSignIn = (a: Account) => !!a.oauth && !!a.lastError

/** "Synced Thu 9:16 AM" without its first word: "A minute ago" while it is fresh, then the day and the clock; the date once it is a week old. */
function syncedAt(secs: number, now = new Date()) {
  const at = new Date(secs * 1000)
  const minutes = Math.floor((now.getTime() - at.getTime()) / 60_000)
  if (minutes < 1) return "Just now"
  if (minutes === 1) return "A minute ago"
  if (minutes < 60) return `${minutes} minutes ago`
  if (minutes > 6 * 1440) return at.toLocaleDateString(undefined, { month: "short", day: "numeric" })
  return `${at.toLocaleDateString(undefined, { weekday: "short" })} ${fullTime(at)}`
}

/** Signs an OAuth account in again, in the browser; SIGN IN shows its loading state meanwhile. */
function useSignInAgain() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => (await getCoreClient()).reauthOAuthAccount(id),
    onSuccess: (a) => {
      void qc.invalidateQueries()
      toast.success(`Signed in to ${a.address}`)
    },
  })
}

/**
 * Settings → Accounts (brief T1; ADR-0104). The accounts, one Field Row
 * each, as Mobile / 16 and Desktop / 12 draw them; the providers to add one
 * with; and, on a gateway, signing out of it. Managing an account, adding
 * one and connecting its calendars are screens pushed in this column. A team
 * member sees whose accounts these are, and Sign out.
 */
export function AccountsSection() {
  const step = useAccountStep((s) => s.step)
  const { data: accounts = [], isPending } = useAccounts()
  // A pushed screen is a history entry where the section is pushed itself (ADR-0084): Back closes it first.
  usePushedScreen(step.kind !== "list", () => setAccountStep({ kind: "list" }))
  if (isMember()) return <MemberBlock />
  if (isPending) return <SkeletonRows />
  const back = () => setAccountStep({ kind: "list" })
  // First run's step 2, in this column (brief T1, X8; ADR-0107).
  if (step.kind === "add" && PRESETS.some((p) => p.id === step.preset)) return <AddAccountStep preset={step.preset} where="settings" onBack={back} onAdded={(a) => (toast.success(`Added ${a.address}`), back())} />
  const account = step.kind === "manage" || step.kind === "connect" ? accounts.find((a) => a.id === step.id) : undefined
  if (step.kind === "connect" && account) return <ConnectDavForm account={account} onBack={() => setAccountStep({ kind: "manage", id: account.id })} />
  if (step.kind === "manage" && account) return <ManageAccount account={account} onBack={back} />
  return <AccountList />
}

/** Loading a section: three skeleton rows (brief T0). */
function SkeletonRows() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label="Loading accounts">
      <Skeleton variant="row" />
      <Skeleton variant="row" />
      <Skeleton variant="row" />
    </div>
  )
}

/** An account's color, the same dot the sidebar gives it. */
const dot = (i: number) => <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: `var(--swatch-${String(ACCOUNT_SWATCHES[i % ACCOUNT_SWATCHES.length]).padStart(2, "0")})` }} />

/** What is wrong with an account, in words that end with what it means for the mail. */
const wrong = (a: Account) => (needsSignIn(a) ? `Signed out by ${a.provider === "microsoft" ? "Microsoft" : a.provider === "google" ? "Google" : providerName(a)}. New mail has stopped.` : a.lastError)

function AccountList() {
  const { data: core } = useCore()
  const { data: accounts = [] } = useAccounts()
  const signIn = useSignInAgain()
  const storage = useStorageLine()
  const owner = !!core?.remote && !isMember()
  const focusAdd = useAccountStep((s) => s.focusAdd)
  const add = useRef<HTMLElement>(null)
  // "Add an account…" from elsewhere (startAddAccount): the providers, with the first one focused.
  useEffect(() => {
    if (!focusAdd) return
    useAccountStep.setState({ focusAdd: false })
    add.current?.scrollIntoView({ block: "start" })
    add.current?.querySelector<HTMLElement>("a, button")?.focus({ preventScroll: true })
  }, [focusAdd])

  return (
    <SettingCards>
      {accounts.length > 0 && (
        <SettingCard title="Your accounts">
          {accounts.map((a, i) => {
            const manage = () => setAccountStep({ kind: "manage", id: a.id })
            const hint = `${a.address} · ${providerName(a)}${a.lastSync === null && !a.lastError ? " · first sync" : ""}`
            const failed = (signIn.isError && signIn.variables === a.id ? signIn.error.message : null) ?? wrong(a)
            if (!needsSignIn(a)) return <SettingRow key={a.id} lead={dot(i)} label={a.displayName} hint={hint} failed={failed} onOpen={manage} />
            return (
              <SettingRow key={a.id} lead={dot(i)} label={a.displayName} hint={hint} failed={failed}>
                <RowAction variant="default" loading={signIn.isPending && signIn.variables === a.id} onClick={() => signIn.mutate(a.id)}>
                  Sign in
                </RowAction>
                <Button variant="ghost" size="icon-sm" aria-label={`Open ${a.displayName}`} onClick={manage}>
                  <Icon name="chevron--right" />
                </Button>
              </SettingRow>
            )
          })}
        </SettingCard>
      )}

      <SettingCard ref={add} title="Add an account" foot={storage}>
        <ProviderRows onPick={(preset) => setAccountStep({ kind: "add", preset })} />
      </SettingCard>

      {/* Signing out of the gateway, for its owner, last (brief T1). */}
      {owner && (
        <SettingCard title="Server">
          <SettingRow label="Signed in" hint="This server">
            <RowAction onClick={() => void signOutOfGateway().then(() => location.reload())}>Sign out</RowAction>
          </SettingRow>
        </SettingCard>
      )}
    </SettingCards>
  )
}

/** The providers as Settings lists them: a row each. One this build cannot add is off and says why. */
function ProviderRows({ onPick }: { onPick: (preset: string) => void }) {
  const unavailable = useUnavailable()
  return LISTED.map((preset) => (
    <SettingRow key={preset.id} lead={<Icon name={preset.icon} tone="muted" />} label={preset.label} hint={preset.hint} off={unavailable(preset)} onOpen={() => onPick(preset.id)} />
  ))
}

/** One account, pushed over the list (ADR-0133): its facts, whether each half of it is in sync, and removing it. */
function ManageAccount({ account: a, onBack }: { account: Account; onBack: () => void }) {
  const phone = useAppFrame().phone
  const qc = useQueryClient()
  const signIn = useSignInAgain()
  const confirm = useConfirm()
  const { data: core } = useCore()
  const webDemo = core?.kind === "demo" && !isDesktopApp()
  const remove = async () => {
    const yes = await confirm.ask({
      overline: `${a.displayName} · Account`,
      title: `Remove ${a.address}?`,
      description: "Mail on the server is not affected.",
      confirmLabel: "Remove",
      run: async () => (await getCoreClient()).removeAccount(a.id),
    })
    if (!yes) return
    onBack()
    void qc.invalidateQueries()
    toast.success(`Removed ${a.address}`)
  }
  return (
    <SettingCards>
      <AccountScreenHead title={a.displayName} onBack={onBack} />
      <SettingCard label="Account">
        <SettingRow label="Name" hint="Shown in lists and on the sidebar.">
          <SettingValue>{a.displayName}</SettingValue>
        </SettingRow>
        <SettingRow label="Address">
          <SettingValue>{a.address}</SettingValue>
        </SettingRow>
        <SettingRow label="Provider">
          <SettingValue>{providerName(a)}</SettingValue>
        </SettingRow>
      </SettingCard>
      <SettingCard title="Sync">
        <SettingRow label="Mail" hint={a.lastSync !== null ? syncedAt(a.lastSync) : "First sync"} failed={(signIn.isError ? signIn.error.message : null) ?? wrong(a)}>
          {needsSignIn(a) ? (
            <RowAction variant="default" loading={signIn.isPending} onClick={() => signIn.mutate(a.id)}>
              Sign in
            </RowAction>
          ) : (
            <StatusOrb state={a.lastError ? "failed" : a.lastSync === null ? "working" : "done"} label={a.lastError ? "Not syncing" : a.lastSync === null ? "Syncing" : "In sync"} />
          )}
        </SettingRow>
        <SettingRow label="Calendars and contacts" hint={a.dav ? (a.davLastSync !== null ? syncedAt(a.davLastSync) : "First sync") : "Not connected"} failed={a.dav ? a.davError : null}>
          {a.dav ? (
            <StatusOrb state={a.davError ? "failed" : a.davLastSync === null ? "working" : "done"} label={a.davError ? "Not syncing" : a.davLastSync === null ? "Syncing" : "In sync"} />
          ) : (
            <RowAction onClick={() => setAccountStep({ kind: "connect", id: a.id })}>Connect</RowAction>
          )}
        </SettingRow>
      </SettingCard>
      <div className="flex flex-col items-start gap-2">
        {/* The web demo cannot remove an account: the button says why rather than letting it fail (Vale 60, cross-app §14). */}
        <Button variant="ghost-destructive" block={phone} disabled={webDemo} disabledReason={webDemo ? "Not in the demo" : undefined} onClick={() => void remove()}>
          Remove account
        </Button>
        <p className="type-meta text-muted-foreground">Takes it off {core?.remote ? "this server" : "this device"}. Nothing changes at {["IMAP", "JMAP"].includes(providerName(a)) ? "your mail provider" : providerName(a)}.</p>
      </div>
      {confirm.question()}
    </SettingCards>
  )
}

/** A team member's Accounts (ADR-0063; brief T1): the accounts are the owner's. */
function MemberBlock() {
  const me = gatewayMe()
  return (
    <SettingCard title="Shared inbox" foot="Its accounts belong to the owner.">
      <SettingRow label={me?.name ?? "Signed in"} hint="You're signed in to this server.">
        <RowAction onClick={() => void signOutOfGateway().then(() => location.reload())}>Sign out</RowAction>
      </SettingRow>
    </SettingCard>
  )
}

/** What the lists show: another provider is one row, and its form asks which way it connects. */
const LISTED = PRESETS.filter((p) => p.id !== "jmap")

/** Why this build cannot add a provider, if it can't. */
function useUnavailable() {
  const { data: core } = useCore()
  return (preset: Preset) => (core?.remote && preset.oauth && !SAME_COMPUTER ? OAUTH_REMOTE : core?.kind === "demo" && !isDesktopApp() && !preset.oauth ? DEMO_ONLY : preset.unavailable)
}

/** The providers as first run lists them: the same rows Settings has. */
export function ProviderCard({ onPick }: { onPick: (preset: string) => void }) {
  return (
    <SettingCard label="Providers">
      <ProviderRows onPick={onPick} />
    </SettingCard>
  )
}

/**
 * Step 2 of adding an account (brief X8): the provider's form, in first
 * run's focus frame or in Settings › Accounts' column. `onAdded` gets the
 * new account; the place says it was added (a toast, or the Inbox's).
 */
export function AddAccountStep({ preset: id, where, onBack, onAdded }: { preset: string; where: AddPlace; onBack: () => void; onAdded: (a: Account) => void }) {
  const [way, setWay] = useState(id)
  const preset = PRESETS.find((p) => p.id === (id === "other" ? way : id))
  if (!preset) return null
  return (
    <AddPlaceProvider where={where} onBack={onBack}>
      {preset.oauth ? <OAuthSignIn issuer={preset.oauth} title={`Add ${preset.name}`} onAdded={onAdded} /> : <AddAccountForm key={preset.id} preset={preset} onWay={preset.custom && setWay} onAdded={onAdded} />}
    </AddPlaceProvider>
  )
}

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))

const DEMO_ONLY = "Needs the desktop app"

/**
 * Provider sign-in returns to a page on the computer running the app. Behind
 * a gateway that's the server, so it only works when the browser is there too.
 */
const SAME_COMPUTER = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)
const OAUTH_REMOTE = "Sign in from the desktop app, or open this page on the server itself"

/** JMAP accounts carry no IMAP/SMTP settings. */
const UNUSED: ServerConfig = { host: "", port: 0, security: "tls" }

const SECURITY: { value: Security; label: string }[] = [
  { value: "tls", label: "SSL/TLS" },
  { value: "start_tls", label: "STARTTLS" },
  { value: "plain", label: "None (this computer only)" },
]

/** A server's three fields, under its name. */
function ServerFields({ label, value, onChange, idPrefix, hostError, portError }: { label: string; value: ServerConfig; onChange: (v: ServerConfig) => void; idPrefix: string; hostError?: string; portError?: string }) {
  return (
    <section aria-label={label} className="flex flex-col gap-2.5">
      <h2 className="type-meta text-text-secondary">{label}</h2>
      <div className="server-fields">
        <TextField label="Server" placeholder="mail.example.com" value={value.host} onChange={(e) => onChange({ ...value, host: e.target.value.trim() })} id={`${idPrefix}-host`} error={hostError} autoCapitalize="none" autoComplete="off" />
        <TextField label="Port" inputMode="numeric" value={value.port} onChange={(e) => onChange({ ...value, port: Number(e.target.value.replace(/\D/g, "")) || 0 })} id={`${idPrefix}-port`} error={portError} />
        <Field>
          <FieldLabel htmlFor={`${idPrefix}-security`}>Security</FieldLabel>
          <NativeSelect id={`${idPrefix}-security`} value={value.security} onChange={(e) => onChange({ ...value, security: e.target.value as Security })}>
            {SECURITY.map((s) => (
              <NativeSelectOption key={s.value} value={s.value}>
                {s.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      </div>
    </section>
  )
}

/** A secret's field, with what it is and where to make one above it, read before it is typed. */
function PasswordWithHelp({ id, label, help, value, onChange, error, autoComplete }: { id: string; label: string; help?: HelpLine; value: string; onChange: (v: string) => void; error?: string; autoComplete: string }) {
  return (
    <div className="flex flex-col gap-2">
      {help && (
        <p className="type-ui text-text-secondary">
          {help.text}{" "}
          <a href={help.href} target="_blank" rel="noreferrer" className="text-primary-text underline underline-offset-2">
            {help.link}
          </a>
        </p>
      )}
      <TextField id={id} label={label} type="password" error={error} autoComplete={autoComplete} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
}

/** A server that turned the sign-in down, in any of the ways they say it. */
const REFUSED = /AUTHENTICATIONFAILED|authentication fail|invalid (credentials|login)|\b401\b|\b535\b/i

/**
 * The form for a provider that takes a password (ADR-0135): your address,
 * your name and the secret; another provider adds its servers, and its
 * calendar and contacts servers if it has them. Add account checks with the
 * server before it saves. When that fails, what to do stands under the title.
 */
function AddAccountForm({ preset, onWay, onAdded }: { preset: Preset; /** Another provider: changes between IMAP and JMAP. */ onWay?: (id: string) => void; onAdded: (a: Account) => void }) {
  const { block, size } = useAddPlace()
  const [address, setAddress] = useState("")
  const [displayName, setDisplayName] = useState("")
  const [password, setPassword] = useState("")
  const [username, setUsername] = useState("")
  const [imap, setImap] = useState(preset.imap ?? UNUSED)
  const [smtp, setSmtp] = useState(preset.smtp ?? UNUSED)
  const [sessionUrl, setSessionUrl] = useState(preset.jmap?.sessionUrl ?? "")
  const [davPassword, setDavPassword] = useState("")
  const [calendarUrl, setCalendarUrl] = useState("")
  const [contactsUrl, setContactsUrl] = useState("")
  const custom = preset.custom
  const qc = useQueryClient()
  const title = `Add ${preset.name}`

  const add = useMutation({
    mutationFn: async () => {
      const config: AccountConfig = {
        displayName: displayName.trim() || address.split("@")[0]!,
        address: address.trim(),
        username: (username || address).trim(),
        provider: preset.provider,
        imap,
        smtp,
        jmap: preset.jmap ? { sessionUrl: sessionUrl.trim(), bearer: preset.jmap.bearer } : null,
        dav: davFor(preset, calendarUrl, contactsUrl, davPassword),
      }
      return (await getCoreClient()).addAccount(config, password, davPassword || null)
    },
    onSuccess: (a) => {
      void qc.invalidateQueries()
      onAdded(a)
    },
  })
  const separateDav = typeof preset.dav === "object" && preset.dav.separateSecret
  const servers = custom === "imap"
  const fields = useFieldCheck({
    address: !address.trim() ? "Enter your email address." : !isEmail(address) && NOT_EMAIL,
    session: custom === "jmap" && (!sessionUrl.trim() ? "Enter the session URL." : !isWebAddress(sessionUrl) && NOT_WEB_ADDRESS),
    password: !password && `Enter the ${preset.passwordLabel.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}.`,
    imapHost: servers && !imap.host && "Enter the server.",
    imapPort: servers && !imap.port && "Enter it.",
    smtpHost: servers && !smtp.host && "Enter the server.",
    smtpPort: servers && !smtp.port && "Enter it.",
    ...davProblems(calendarUrl, contactsUrl),
  })
  const said = add.error ? errorText(add.error) : null
  const failed = said && REFUSED.test(said) ? (preset.refused ?? "The server didn't accept that email and password.") : said
  const email = <TextField id="acct-address" label="Email" type="email" error={fields.error("address")} autoComplete="email" autoCapitalize="none" value={address} onChange={(e) => setAddress(e.target.value)} />
  const name = <TextField id="acct-name" label="Name on mail you send" autoComplete="name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
  const secret = <PasswordWithHelp id="acct-password" label={preset.passwordLabel} help={preset.passwordHelp} error={fields.error("password")} autoComplete="current-password" value={password} onChange={setPassword} />

  return (
    <form
      aria-label={title}
      data-wide-form={custom ? "" : undefined}
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        if (fields.check()) add.mutate()
        else focusFirstProblem(e.currentTarget)
      }}
      className="flex flex-col gap-5"
    >
      <AccountFormTop title={title} sub={preset.sub} />
      <FormFailed message={failed} />
      {onWay && (
        <SegmentedToggle aria-label="How it connects" value={preset.id} onValueChange={(v) => onWay(String(v))}>
          <SegmentedToggleItem value="other">IMAP</SegmentedToggleItem>
          <SegmentedToggleItem value="jmap">JMAP</SegmentedToggleItem>
        </SegmentedToggle>
      )}
      {custom ? (
        <div className="field-pair">
          {email}
          {secret}
          {name}
          <TextField id="acct-user" label="Username (optional)" placeholder="If it isn't your email" autoCapitalize="none" value={username} onChange={(e) => setUsername(e.target.value)} />
        </div>
      ) : (
        <>
          {email}
          {name}
          {secret}
        </>
      )}
      {custom === "jmap" && (
        <TextField id="acct-session" label="Session address" type="url" error={fields.error("session")} placeholder="https://mail.example.com/jmap/session" helper="Often https://your-server/.well-known/jmap" autoCapitalize="none" value={sessionUrl} onChange={(e) => setSessionUrl(e.target.value)} />
      )}
      {custom === "imap" && (
        <>
          <ServerFields label="Incoming" value={imap} onChange={setImap} idPrefix="imap" hostError={fields.error("imapHost")} portError={fields.error("imapPort")} />
          <ServerFields label="Outgoing" value={smtp} onChange={setSmtp} idPrefix="smtp" hostError={fields.error("smtpHost")} portError={fields.error("smtpPort")} />
        </>
      )}
      {separateDav && <PasswordWithHelp id="acct-dav-password" label="App password (optional)" help={preset.davPasswordHelp} autoComplete="off" value={davPassword} onChange={setDavPassword} />}
      {preset.dav === "ask" && <DavUrlFields optional calendarUrl={calendarUrl} setCalendarUrl={setCalendarUrl} contactsUrl={contactsUrl} setContactsUrl={setContactsUrl} calendarError={fields.error("calendarUrl")} contactsError={fields.error("contactsUrl")} />}
      <AccountFormEnd
        primary={
          <Button type="submit" size={size} block={block} loading={add.isPending}>
            Add account
          </Button>
        }
      />
    </form>
  )
}

/** The DAV part of a new account: preset servers, typed ones, or none. */
function davFor(preset: Preset, calendarUrl: string, contactsUrl: string, davPassword: string): DavConfig | null {
  if (preset.dav === "ask") {
    const cal = calendarUrl.trim() || null
    const card = contactsUrl.trim() || null
    return cal || card ? { calendarUrl: cal, contactsUrl: card } : null
  }
  if (!preset.dav) return null
  // A separate-secret preset only connects when that password was given.
  return preset.dav.separateSecret && !davPassword ? null : preset.dav
}

/** A typed calendar or contacts server that is not a web address. Empty is fine: both are optional here. */
const davProblems = (calendarUrl: string, contactsUrl: string) => ({
  calendarUrl: !!calendarUrl.trim() && !isWebAddress(calendarUrl) && NOT_WEB_ADDRESS,
  contactsUrl: !!contactsUrl.trim() && !isWebAddress(contactsUrl) && NOT_WEB_ADDRESS,
})

function DavUrlFields({
  optional = false,
  calendarUrl,
  setCalendarUrl,
  contactsUrl,
  setContactsUrl,
  calendarError,
  contactsError,
}: {
  /** They may both stay empty. */
  optional?: boolean
  calendarUrl: string
  setCalendarUrl: (v: string) => void
  contactsUrl: string
  setContactsUrl: (v: string) => void
  calendarError?: string
  contactsError?: string
}) {
  return (
    <>
      <TextField
        id="acct-caldav"
        label={optional ? "Calendar server (optional)" : "Calendar server"}
        type="url"
        placeholder="https://dav.example.com/"
        error={calendarError}
        autoCapitalize="none"
        value={calendarUrl}
        onChange={(e) => setCalendarUrl(e.target.value)}
      />
      <TextField id="acct-carddav" error={contactsError} label={optional ? "Contacts server (optional)" : "Contacts server"} type="url" placeholder="https://dav.example.com/" autoCapitalize="none" value={contactsUrl} onChange={(e) => setContactsUrl(e.target.value)} />
    </>
  )
}

/** Adds calendars and contacts to an account that only has mail (brief T1: CONNECT on Manage). */
function ConnectDavForm({ account, onBack }: { account: Account; onBack: () => void }) {
  const preset = PRESETS.find((p) => p.provider === account.provider && typeof p.dav === "object" && (p.jmap ? !!account.jmap : !account.jmap))
  const fixed = preset && typeof preset.dav === "object" ? preset.dav : null
  const [calendarUrl, setCalendarUrl] = useState(fixed?.calendarUrl ?? "")
  const [contactsUrl, setContactsUrl] = useState(fixed?.contactsUrl ?? "")
  // Without a preset, JMAP accounts (API tokens) need their own DAV password.
  const separate = fixed?.separateSecret ?? !!account.jmap
  const [password, setPassword] = useState("")
  const urls = davProblems(calendarUrl, contactsUrl)
  const fields = useFieldCheck({
    ...urls,
    calendarUrl: !calendarUrl.trim() && !contactsUrl.trim() ? "Enter a calendar or contacts server." : urls.calendarUrl,
    password: separate && !password && "Enter the app password.",
  })
  const phone = useAppFrame().phone
  const qc = useQueryClient()
  const connect = useMutation({
    mutationFn: async () => {
      const dav: DavConfig = { calendarUrl: calendarUrl.trim() || null, contactsUrl: contactsUrl.trim() || null, separateSecret: separate }
      return (await getCoreClient()).setAccountDav(account.id, dav, password || null)
    },
    onSuccess: () => {
      void qc.invalidateQueries()
      toast.success(`Connected calendars and contacts for ${account.address}`)
      onBack()
    },
  })
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        if (fields.check()) connect.mutate()
        else focusFirstProblem(e.currentTarget)
      }}
      className="flex flex-col gap-5"
    >
      <AccountScreenHead title={`Calendars and contacts · ${account.displayName}`} onBack={onBack} />
      <div className="flex flex-col gap-4">
        {!fixed && <DavUrlFields calendarUrl={calendarUrl} setCalendarUrl={setCalendarUrl} contactsUrl={contactsUrl} setContactsUrl={setContactsUrl} calendarError={fields.error("calendarUrl")} contactsError={fields.error("contactsUrl")} />}
        <TextField
          id="dav-password"
          label={separate ? "App password for calendars and contacts" : "Password"}
          type="password"
          error={fields.error("password")}
          autoComplete="off"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          helper={separate ? (preset?.davPasswordHelp?.text ?? "This server needs its own password for calendars.") : "Leave blank to use the account's saved password."}
        />
      </div>
      <FormFailed message={connect.error ? errorText(connect.error) : null} />
      <AccountFormEnd
        primary={
          <Button type="submit" block={phone} loading={connect.isPending}>
            Connect
          </Button>
        }
      />
    </form>
  )
}
