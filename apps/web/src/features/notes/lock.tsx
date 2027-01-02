import { useQueryClient } from "@tanstack/react-query"
import { useState, type FormEvent } from "react"

import { Banner, Button, Icon, TextField, useAppFrame } from "@unicron/ui"
import { FormLayer, FormLayerForm } from "@/components/editor-frame"
import { getCoreClient } from "@/core/client"
import { useNotesLock } from "@/core/queries"
import type { NotesLockInfo } from "@/core/types"
import { useLeaveGuard } from "@/lib/leave-guard"
import { focusFirstProblem, useFieldCheck } from "@/lib/field-check"

/** The server's words as a sentence: a capital, and a full stop. */
const sentence = (e: unknown) => {
  const s = (e instanceof Error ? e.message : String(e)).trim()
  if (!s) return s
  const up = s.charAt(0).toUpperCase() + s.slice(1)
  return /[.!?]$/.test(up) ? up : `${up}.`
}
/** The core's word for a wrong passphrase (notes_lock.rs: "that passphrase isn't right"). */
const wrongPassphrase = (e: unknown) => /isn't right/i.test(e instanceof Error ? e.message : String(e))

/** After a lock change, every view of notes reads again (the key lives in the core). */
function useRefreshNotes() {
  const qc = useQueryClient()
  return () => void qc.invalidateQueries({ queryKey: ["notes"] })
}

/**
 * The passphrase step before locking (ADR-0043, brief N5), in the form layer:
 * "Lock notes" sets one the first time; "Unlock notes" asks for it when a lock
 * is set and notes are locked now. `onDone` runs once the key is in memory.
 */
export function AskPassphrase({ open, onOpenChange, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; onDone: () => void }) {
  const { data: info } = useNotesLock()
  return (
    <FormLayer open={open && !!info} onClose={() => onOpenChange(false)}>
      {info && (info.set ? <UnlockForm info={info} onDone={onDone} /> : <SetForm onDone={onDone} />)}
    </FormLayer>
  )
}

/** Lock notes, the first time: the passphrase twice and an optional hint. */
function SetForm({ onDone }: { onDone: () => void }) {
  const [pass, setPass] = useState("")
  const [again, setAgain] = useState("")
  const [hint, setHint] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const refresh = useRefreshNotes()
  useLeaveGuard(!!(pass || again || hint))
  const mismatch = again.length > 0 && pass !== again
  const fields = useFieldCheck({
    pass: !pass ? "Enter a passphrase." : [...pass].length < 6 && "Use at least 6 characters.",
    again: !again && "Type it again.",
  })
  const submit = async () => {
    if (!fields.check() || mismatch) return
    setBusy(true)
    setError(null)
    try {
      await (await getCoreClient()).setNotesPassphrase(pass, hint.trim() || null)
      refresh()
      onDone()
    } catch (e) {
      setError(sentence(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <FormLayerForm
      overline="Locked notes"
      title="Lock notes"
      primary={{ label: "Set passphrase", icon: "locked", loading: busy }}
      error={error}
      onSubmit={() => void submit()}
    >
      <p className="type-body text-muted-foreground">One passphrase opens every locked note, on all your devices.</p>
      <Banner tone="warning" size="compact" body="Nobody can reset it. If you forget it, locked notes stay locked." />
      <TextField
        label="Passphrase"
        type="password"
        autoComplete="new-password"
        data-form-focus
        helper="At least 6 characters."
        error={fields.error("pass")}
        value={pass}
        onChange={(e) => (setPass(e.target.value), setError(null))}
      />
      <TextField
        label="Again"
        type="password"
        autoComplete="new-password"
        value={again}
        error={mismatch ? "These don't match. Type it again." : fields.error("again")}
        onChange={(e) => (setAgain(e.target.value), setError(null))}
      />
      <TextField label="Hint (optional)" autoComplete="off" helper="Anyone who opens a locked note can see it." value={hint} onChange={(e) => setHint(e.target.value)} />
    </FormLayerForm>
  )
}

/** Typing the passphrase, the hint on request, and the identity as a way in: one state for the layer and the note. */
function useUnlock(hint: string | null | undefined, onDone?: () => void) {
  const [pass, setPass] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [hintShown, setHintShown] = useState(false)
  const [busy, setBusy] = useState<"pass" | "identity" | null>(null)
  const refresh = useRefreshNotes()
  const unlock = async () => {
    if (!pass) return setError("Enter the passphrase.")
    setBusy("pass")
    try {
      await (await getCoreClient()).unlockNotes(pass)
      refresh()
      onDone?.()
    } catch (e) {
      setError(wrongPassphrase(e) ? (hint ? `That isn't it. Your hint: ${hint}` : "That isn't it.") : sentence(e))
      setPass("")
    } finally {
      setBusy(null)
    }
  }
  // The shared identity holds the same key (ADR-0051): a way in without typing.
  const withIdentity = async () => {
    setBusy("identity")
    try {
      await (await getCoreClient()).unlockNotesWithIdentity()
      refresh()
      onDone?.()
    } catch (e) {
      setError(sentence(e))
    } finally {
      setBusy(null)
    }
  }
  const type = (v: string) => (setPass(v), setError(null))
  return { pass, type, error, hintShown, showHint: () => setHintShown(true), busy, unlock, withIdentity }
}
type Unlock = ReturnType<typeof useUnlock>

/** PASSPHRASE, with SHOW HINT beside it when there is a hint; the hint then shows as the field's helper. */
function PassphraseField({ u, info, focus }: { u: Unlock; info: NotesLockInfo; focus?: boolean }) {
  return (
    <TextField
      label="Passphrase"
      type="password"
      autoComplete="current-password"
      value={u.pass}
      onChange={(e) => u.type(e.target.value)}
      error={u.error ?? undefined}
      helper={u.hintShown && info.hint ? `Hint: ${info.hint}` : undefined}
      trailing={
        info.hint && !u.hintShown && !u.error?.includes(info.hint) ? (
          <Button type="button" variant="ghost" size="sm" onClick={u.showHint}>
            Show hint
          </Button>
        ) : undefined
      }
      data-form-focus={focus || undefined}
    />
  )
}

/** Unlock notes, in the form layer: before locking another note while notes are locked. */
function UnlockForm({ info, onDone }: { info: NotesLockInfo; onDone: () => void }) {
  const u = useUnlock(info.hint, onDone)
  return (
    <FormLayerForm
      overline="Locked notes"
      title="Unlock notes"
      primary={{ label: "Unlock", icon: "unlocked", loading: u.busy === "pass" }}
      footerStart={
        info.identity ? (
          <Button type="button" variant="secondary" loading={u.busy === "identity"} onClick={() => void u.withIdentity()}>
            Unlock with your identity
          </Button>
        ) : undefined
      }
      onSubmit={() => void u.unlock()}
    >
      <p className="type-body text-muted-foreground">The passphrase that opens every locked note.</p>
      <PassphraseField u={u} info={info} focus />
    </FormLayerForm>
  )
}

/**
 * A locked note while notes are locked (canvas 99, 128), in the middle of the
 * note's own space: a lock, its title, and the way in. On a phone whose
 * identity holds the key, that comes first and the passphrase is one press away.
 */
export function LockedPanel({ title }: { title: string }) {
  const { data: info } = useNotesLock()
  const u = useUnlock(info?.hint)
  const phone = useAppFrame().phone
  const [typing, setTyping] = useState(false)
  const identityFirst = phone && !!info?.identity && !typing
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    void u.unlock()
    focusFirstProblem(e.currentTarget)
  }
  const identity = (
    <Button type="button" variant={identityFirst ? "default" : "ghost"} loading={u.busy === "identity"} onClick={() => void u.withIdentity()}>
      Unlock with your identity
    </Button>
  )
  return (
    <section aria-labelledby="locked-note-title" data-role="locked-note" className="locked-note">
      <Icon name="locked" tone="muted" />
      <div className="flex flex-col gap-2">
        <h2 id="locked-note-title" className="type-lead text-foreground">
          {title || "Locked note"}
        </h2>
        <p className="type-body text-text-secondary">This note is locked.</p>
      </div>
      {info &&
        (identityFirst ? (
          <div className="locked-note-ways">
            {identity}
            {u.error && <p role="alert" className="type-caption text-critical-text">{u.error}</p>}
            <Button type="button" variant="ghost" onClick={() => setTyping(true)}>
              Use the passphrase
            </Button>
          </div>
        ) : (
          <form className="locked-note-ways" onSubmit={submit} aria-label="Unlock">
            <div className="text-left">
              <PassphraseField u={u} info={info} focus={typing} />
            </div>
            <Button type="submit" loading={u.busy === "pass"}>
              Unlock
            </Button>
            {info.identity && identity}
          </form>
        ))}
    </section>
  )
}
