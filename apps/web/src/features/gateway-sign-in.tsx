import { useEffect, useState, type ReactNode } from "react"

import { AppFrame, AppFrameFocus, Button, EmptyState, TextField, Toaster, useAppFrame } from "@unicron/ui"
import { SIGNED_OUT, isTauri } from "@/core/client"
import { FocusHead } from "@/features/onboarding/focus-head"
import { doorSession, gateway } from "@/features/updates/gateway-client"

type Gate = "checking" | "open" | "sign-in"

const said = (e: unknown) => (e instanceof Error ? e.message : String(e))

/**
 * In front of the app when it's served by a web gateway (ADR-0016): the
 * gateway holds your accounts, so it asks for its password first. On the
 * desktop and phone apps, and the demo, this renders the app straight away
 * (a demo scenario can play a gateway's door: `gateway-signin`,
 * `gateway-join`, `invitation-ended`). The door is the focus frame, with one
 * main button (ADR-0135).
 */
export function GatewayGate({ children }: { children: ReactNode }) {
  // The desktop and phone apps never sit behind a gateway.
  const [gate, setGate] = useState<Gate>(() => (isTauri() ? "open" : "checking"))
  useEffect(() => {
    if (isTauri()) return
    void doorSession().then((s) => setGate(s && !s.signedIn ? "sign-in" : "open"))
    const out = () => setGate("sign-in")
    window.addEventListener(SIGNED_OUT, out)
    return () => window.removeEventListener(SIGNED_OUT, out)
  }, [])
  if (gate === "checking") return null
  // An invitation to the team (ADR-0063): /join#<code>.
  if (location.pathname === "/join") return <Door label="Join the team"><Join /></Door>
  if (gate === "sign-in") return <Door label="Sign in"><SignIn /></Door>
  return children
}

/** The focus frame the door stands in, with its own Toaster: the app's frame isn't there yet. */
function Door({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <AppFrame>
        <AppFrameFocus aria-label={label}>{children}</AppFrameFocus>
      </AppFrame>
      <Toaster />
    </>
  )
}

/** A door's form: its head, its fields, and its one main button. */
function DoorForm({ label, title, line, action, busy, onSubmit, children }: { label: string; title: string; line: string; action: string; busy: boolean; onSubmit: () => void; children: ReactNode }) {
  const phone = useAppFrame().phone
  return (
    <form
      aria-label={label}
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit()
      }}
      className="flex flex-col gap-5"
    >
      <FocusHead mark title={title} sub={line} />
      {children}
      <Button type="submit" size={phone ? "lg" : "default"} block loading={busy}>
        {action}
      </Button>
    </form>
  )
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** The server's words for a wrong password (`apps/gateway/src/lib.rs`), said as the field's error. Anything else stays in its own words. */
function wrongPassword(message: string, member: boolean): string | null {
  if (!/not the gateway password|email and password don't match/i.test(message)) return null
  return member ? "That email and password don't match." : "That isn't the password for this server."
}

/**
 * Sign in (ADR-0135): an email only for someone who was invited, and the
 * password. A wrong one is the field's error, and so is anything else the
 * server says, in its words.
 */
function SignIn() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const member = !!email.trim()
  return (
    <DoorForm
      label="Sign in"
      title="Sign in to Vale"
      line="This server keeps your mail, calendar, contacts, and notes."
      action="Sign in"
      busy={busy}
      onSubmit={async () => {
        if (!password) {
          setError("Enter the password.")
          return
        }
        setBusy(true)
        setError(null)
        try {
          await gateway().signIn(password, email)
          // A fresh start, so every query and the event stream use the new session.
          location.reload()
        } catch (err) {
          const message = said(err)
          setError(wrongPassword(message, member) ?? capital(message))
          setBusy(false)
        }
      }}
    >
      <TextField
        label="Email"
        type="email"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        helper="Only if you were invited."
        value={email}
        onChange={(e) => {
          setEmail(e.target.value)
          setError(null)
        }}
      />
      <TextField
        label="Password"
        type="password"
        autoComplete="current-password"
        autoFocus
        error={error ?? undefined}
        value={password}
        onChange={(e) => {
          setPassword(e.target.value)
          setError(null)
        }}
      />
    </DoorForm>
  )
}

/** The server's words for a spent or expired invitation (`apps/gateway/src/lib.rs`). */
const ENDED = /invitation doesn't work any more/i

/**
 * Joining the team (ADR-0063, ADR-0135), at /join#<code>: who invited you, the
 * address you will sign in with, and a password to choose. A spent or expired
 * invitation says so as soon as it opens.
 */
function Join() {
  const code = location.hash.slice(1)
  const [invited, setInvited] = useState<{ host: string; email: string } | null>(null)
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [ended, setEnded] = useState(!code)
  const [ready, setReady] = useState(!code)
  useEffect(() => {
    if (!code) return
    let gone = false
    gateway()
      .invitation(code)
      .then(
        (i) => !gone && setInvited(i),
        // A server that can't answer yet still lets them try: joining says what is wrong.
        (e) => !gone && ENDED.test(said(e)) && setEnded(true),
      )
      .finally(() => !gone && setReady(true))
    return () => {
      gone = true
    }
  }, [code])
  if (ended) return <EmptyState icon="unlink" title="This invitation has ended" body="Each one works once, for a week. Ask for a new link." />
  if (!ready) return null
  return (
    <DoorForm
      label="Join the team"
      title={invited ? `Join ${invited.host} on Vale` : "Join the team"}
      line="You'll read and answer a shared inbox together. Pick a password to start."
      action="Join"
      busy={busy}
      onSubmit={async () => {
        if (password.length < 12) {
          setError("At least 12 characters.")
          return
        }
        setBusy(true)
        setError(null)
        try {
          await gateway().join(code, password)
          // Into the app, and off the invitation's address.
          location.replace("/")
        } catch (err) {
          const message = said(err)
          if (ENDED.test(message)) setEnded(true)
          else setError(capital(message))
          setBusy(false)
        }
      }}
    >
      {/* Read-only and not disabled, so a password manager saves the two together. */}
      {invited && <TextField label="Your email" type="email" autoComplete="username" readOnly value={invited.email} />}
      <TextField
        label="New password"
        type="password"
        autoComplete="new-password"
        autoFocus
        helper="At least 12 characters."
        error={error ?? undefined}
        value={password}
        onChange={(e) => {
          setPassword(e.target.value)
          setError(null)
        }}
      />
    </DoorForm>
  )
}
