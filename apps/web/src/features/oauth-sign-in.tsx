import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useRef, useState } from "react"

import { Icon, type IconName, Banner, Button, Skeleton, StatusOrb, TextField } from "@unicron/ui"
import { getCoreClient } from "@/core/client"
import type { Account, OAuthClientInfo, OAuthIssuer } from "@/core/types"
import { focusFirstProblem, useFieldCheck } from "@/lib/field-check"

import { AccountFormEnd, AccountFormTop, FormFailed } from "./onboarding/add-form"
import { useAddPlace } from "./onboarding/add-place"

interface ProviderCopy {
  company: string
  grants: { icon: IconName; text: string }[]
  /** What the person meets on the provider's page before it lets them through: with Vale's own registration, and with theirs. */
  builtInWarning: string
  ownWarning: string
  /** What the provider calls an app's registration. */
  client: string
  clientIdLabel: string
  clientIdPlaceholder: string
  clientHelp: string
  /** Google gives Desktop clients a secret; Microsoft public clients have none. */
  secret: boolean
  docs: string
}

const DOCS = "https://github.com/snds/Vale/blob/main/docs"

const COPY: Record<OAuthIssuer, ProviderCopy> = {
  google: {
    company: "Google",
    grants: [
      { icon: "email", text: "Read, organize, and send your Gmail" },
      { icon: "calendar", text: "See and edit your Google Calendar" },
      { icon: "user--multiple", text: "See and edit your Google contacts" },
    ],
    builtInWarning: "Google shows a warning first, because it hasn't checked Vale yet. Choose Advanced, then Continue.",
    ownWarning: "Google shows a warning first, and lets in only the test users you added to your client.",
    client: "Google client",
    clientIdLabel: "Client ID",
    clientIdPlaceholder: "000000-xxxx.apps.googleusercontent.com",
    clientHelp: "Make a Desktop client, then paste both values here.",
    secret: true,
    docs: `${DOCS}/google-verification.md#use-your-own-oauth-client`,
  },
  microsoft: {
    company: "Microsoft",
    grants: [
      { icon: "email", text: "Read, organize, and send your Outlook mail" },
      { icon: "calendar", text: "See and edit your Outlook calendars" },
      { icon: "user--multiple", text: "See and edit your Outlook contacts" },
    ],
    builtInWarning: "Microsoft calls Vale unverified, because it hasn't checked it yet.",
    ownWarning: "Microsoft asks you to approve your own registration the first time. A work or school account may need its administrator.",
    client: "Microsoft registration",
    clientIdLabel: "Application (client) ID",
    clientIdPlaceholder: "00000000-0000-0000-0000-000000000000",
    clientHelp: "Register an app for a phone or desktop, then paste its ID here.",
    secret: false,
    docs: `${DOCS}/microsoft-setup.md`,
  },
}

/**
 * Google and Microsoft (ADR-0107, ADR-0135): the person signs in on the
 * provider's own page, in the system browser. The app never sees the
 * password; it gets tokens it can refresh. While it waits, the wait stands in
 * the button's place, with a way to stop and to open the page again. The
 * client the build signs in with can be replaced by the person's own, and a
 * build with none set up opens on that form.
 */
export function OAuthSignIn({ issuer, title, onAdded }: { issuer: OAuthIssuer; title: string; onAdded: (a: Account) => void }) {
  const copy = COPY[issuer]
  const { block, size, onBack } = useAddPlace()
  const qc = useQueryClient()
  const { data: client, isPending } = useQuery({ queryKey: ["oauth-client", issuer], queryFn: async () => (await getCoreClient()).getOAuthClient(issuer) })
  const [editing, setEditing] = useState(false)
  // Cancel ends the wait on purpose: the core's "sign-in was cancelled" is then no news.
  const [cancelled, setCancelled] = useState(false)
  const waiting = useRef<Promise<unknown> | null>(null)

  const signIn = useMutation({
    mutationFn: async () => (await getCoreClient()).addOAuthAccount(issuer, null),
    onSuccess: (a) => {
      void qc.invalidateQueries()
      onAdded(a)
    },
  })
  const start = () => {
    setCancelled(false)
    waiting.current = signIn.mutateAsync().catch(() => {})
  }
  const cancel = async () => {
    setCancelled(true)
    await (await getCoreClient()).cancelOAuthSignIn()
  }
  // The core waits for one page at a time: the first wait ends before the next begins.
  const again = async () => {
    await cancel()
    await waiting.current
    start()
  }
  const failed = signIn.error && !cancelled ? (signIn.error instanceof Error ? signIn.error.message : String(signIn.error)) : null

  if (!isPending && (!client || editing)) return <ClientForm issuer={issuer} copy={copy} current={client ?? null} onClose={() => (client ? setEditing(false) : onBack())} onSaved={() => setEditing(false)} />
  return (
    <div className="flex flex-col gap-5">
      <AccountFormTop title={title} sub={`You sign in on ${copy.company}'s page, in your own browser. Vale never sees your password.`} onBack={() => (signIn.isPending && void cancel(), onBack())} />
      <section aria-label={`What ${copy.company} will ask`} className="flex flex-col gap-2.5">
        <p className="type-ui-emphasis text-text-secondary">{copy.company} will ask to let Vale</p>
        <ul className="flex flex-col gap-2">
          {copy.grants.map((g) => (
            <li key={g.text} className="type-body flex items-center gap-3 text-text-body">
              <Icon name={g.icon} tone="muted" /> {g.text}
            </li>
          ))}
        </ul>
      </section>
      {client ? <Banner tone="info" size="compact" body={client.builtIn ? copy.builtInWarning : copy.ownWarning} /> : <Skeleton variant="row" />}
      <FormFailed message={failed} />
      {signIn.isPending ? (
        <div className="flex flex-col items-start gap-3">
          <div className="browser-wait w-full">
            <StatusOrb state="working" tooltip={false} />
            <p role="status" className="type-body flex-1">
              Waiting for your browser
            </p>
            <Button variant="ghost" onClick={() => void cancel()}>
              Cancel
            </Button>
          </div>
          <Button variant="link" size="inline" onClick={() => void again()}>
            Open the page again
          </Button>
        </div>
      ) : (
        <AccountFormEnd
          primary={
            <Button size={size} block={block} disabled={!client} onClick={start}>
              <Icon name="launch" data-icon="inline-start" /> Continue in browser
            </Button>
          }
        >
          <Button variant="link" size="inline" onClick={() => setEditing(true)}>
            {client && !client.builtIn ? `Change your ${copy.client}` : `Use your own ${copy.client}`}
          </Button>
        </AccountFormEnd>
      )}
    </div>
  )
}

/** The person's own registration with the provider: its ID and, for Google, its secret. Removing a saved one goes back to Vale's. */
function ClientForm({ issuer, copy, current, onClose, onSaved }: { issuer: OAuthIssuer; copy: ProviderCopy; current: OAuthClientInfo | null; onClose: () => void; onSaved: () => void }) {
  const { block, size } = useAddPlace()
  const [clientId, setClientId] = useState("")
  const [secret, setSecret] = useState("")
  const fields = useFieldCheck({ clientId: !clientId.trim() && (copy.secret ? "Paste the client ID." : "Paste the ID.") })
  const qc = useQueryClient()
  const save = useMutation({
    mutationFn: async (value: { clientId: string; clientSecret: string | null } | null) => (await getCoreClient()).setOAuthClient(issuer, value),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["oauth-client", issuer] })
      onSaved()
    },
  })
  return (
    <form
      aria-label={`Your own ${copy.client}`}
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault()
        if (fields.check()) save.mutate({ clientId: clientId.trim(), clientSecret: secret.trim() || null })
        else focusFirstProblem(e.currentTarget)
      }}
    >
      <AccountFormTop
        title={`Use your own ${copy.client}`}
        sub={current ? `For when you'd rather not go through Vale's. You make it once, with ${copy.company}.` : `This copy of Vale isn't registered with ${copy.company}, so it needs a registration of yours. You make it once.`}
        onBack={onClose}
      />
      <div className="flex flex-col gap-2">
        <p className="type-ui text-text-secondary">
          {copy.clientHelp}{" "}
          <a href={copy.docs} target="_blank" rel="noreferrer" className="text-primary-text underline underline-offset-2">
            Show me how
          </a>
        </p>
        <TextField id="oauth-client-id" label={copy.clientIdLabel} error={fields.error("clientId")} autoComplete="off" placeholder={copy.clientIdPlaceholder} value={clientId} onChange={(e) => setClientId(e.target.value)} />
      </div>
      {copy.secret && <TextField id="oauth-client-secret" label="Client secret" type="password" autoComplete="off" value={secret} onChange={(e) => setSecret(e.target.value)} />}
      <FormFailed message={save.error ? (save.error instanceof Error ? save.error.message : String(save.error)) : null} />
      <AccountFormEnd
        primary={
          <Button type="submit" size={size} block={block} loading={save.isPending && save.variables !== null}>
            Save and continue
          </Button>
        }
      >
        {current && !current.builtIn && (
          <Button variant="link" size="inline" type="button" loading={save.isPending && save.variables === null} onClick={() => save.mutate(null)}>
            Stop using this one
          </Button>
        )}
      </AccountFormEnd>
    </form>
  )
}
