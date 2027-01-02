import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"

import { AdaptiveMenu, AdaptiveMenuItem, Button, EmptyState, Icon, InitialTile, Skeleton, TextField, useAppFrame } from "@unicron/ui"
import { FormLayer, FormLayerForm } from "@/components/editor-frame"
import { type Invitation, invitationUrl } from "@/core/client"
import type { GatewayMember } from "@/core/types"
import { useConfirm } from "@/lib/confirm"
import { useCopy } from "@/lib/copy"
import { useLeaveGuard } from "@/lib/leave-guard"
import { NOT_EMAIL, isEmail, useFieldCheck } from "@/lib/field-check"
import { initials } from "@/features/mail/format"
import { SettingAction, SettingCard, SettingCards, SettingRow, SettingState, SettingValue } from "@/features/settings/setting-card"
import { gateway } from "@/features/updates/gateway-client"

/** The name people call someone by. */
const first = (name: string) => name.trim().split(/\s+/)[0] || name

const said = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** The team as Settings reads it. Under `inbox-team`, so whatever changes the team reads it again everywhere. */
const ROSTER = ["inbox-team", "roster"]

/** The layer over the rows: inviting someone, or the link a new one made. */
type Layer = { kind: "add" } | { kind: "link"; invite: Invitation } | null

/**
 * Settings › Team (brief T10; ADR-0063, ADR-0133), for the server's owner.
 * A row per person: initials, the name, the email; then Owner, or a menu
 * with a new link and Remove, which asks. Invited while an invitation is
 * out. Invite someone opens one form that makes the link and shows it, once.
 */
export function Members() {
  const qc = useQueryClient()
  const { data: members, error, refetch, isRefetching } = useQuery({ queryKey: ROSTER, queryFn: () => gateway().members(), staleTime: 60_000 })
  const [layer, setLayer] = useState<Layer>(null)
  const [failed, setFailed] = useState<{ id: string; message: string } | null>(null)
  const confirm = useConfirm()
  const phone = useAppFrame().phone
  const refresh = () => void qc.invalidateQueries({ queryKey: ["inbox-team"] })

  const newLink = useMutation({
    mutationFn: (m: GatewayMember) => gateway().newLink(m.id),
    onMutate: () => setFailed(null),
    onSuccess: (invite) => {
      refresh()
      setLayer({ kind: "link", invite })
    },
    onError: (e, m) => setFailed({ id: m.id, message: said(e) }),
  })

  const remove = (m: GatewayMember) =>
    void confirm
      .ask({
        title: `Remove ${m.name}?`,
        description: `${first(m.name)} is signed out right away. Mail assigned to ${first(m.name)} goes back to nobody.`,
        confirmLabel: "Remove",
        cancelLabel: `Keep ${first(m.name)}`,
        run: () => gateway().removeMember(m.id),
      })
      .then((yes) => yes && refresh())

  if (error && !members) {
    return (
      <EmptyState
        tone="critical"
        size="sm"
        overline="Team"
        title="Can't load the team."
        body={said(error)}
        action={
          <Button variant="secondary" loading={isRefetching} onClick={() => void refetch()}>
            Try again
          </Button>
        }
      />
    )
  }
  if (!members) {
    return (
      <div className="flex flex-col gap-5" aria-busy="true" aria-label="Loading the team">
        <Skeleton variant="row" />
        <Skeleton variant="row" />
        <Skeleton variant="row" />
      </div>
    )
  }

  return (
    <SettingCards>
      <SettingCard title="People" action={<SettingAction onClick={() => setLayer({ kind: "add" })}>Invite someone</SettingAction>} foot="They read and answer the mail on this server. Your calendar, contacts, and notes stay yours.">
        {members.map((m) => (
          <SettingRow
            key={m.id}
            lead={<InitialTile size={phone ? "m" : "s"} initials={initials({ name: m.name, email: m.email ?? m.name })} />}
            label={m.name}
            hint={m.email ?? undefined}
            failed={failed?.id === m.id ? failed.message : null}
          >
            {m.role === "owner" ? (
              <SettingValue>Owner</SettingValue>
            ) : (
              <>
                {m.pending && <SettingState state="idle">Invited</SettingState>}
                <AdaptiveMenu
                  title={m.name}
                  trigger={
                    <Button variant="ghost" size={phone ? "icon" : "icon-sm"} loading={newLink.isPending && newLink.variables?.id === m.id} aria-label={`More actions for ${m.name}`}>
                      <Icon name="overflow-menu--horizontal" />
                    </Button>
                  }
                >
                  <AdaptiveMenuItem icon="link" onSelect={() => newLink.mutate(m)}>
                    New link
                  </AdaptiveMenuItem>
                  <AdaptiveMenuItem icon="user--minus" variant="destructive" onSelect={() => remove(m)}>
                    Remove
                  </AdaptiveMenuItem>
                </AdaptiveMenu>
              </>
            )}
          </SettingRow>
        ))}
      </SettingCard>

      <FormLayer open={layer !== null} onClose={() => setLayer(null)}>
        {layer?.kind === "add" && <InviteForm onCreated={refresh} onDone={() => setLayer(null)} />}
        {layer?.kind === "link" && (
          <FormLayerForm overline="New link" title={layer.invite.member.name} primary={{ label: "Done", icon: "checkmark" }} cancel={false} onSubmit={() => setLayer(null)}>
            <InviteLink invite={layer.invite} />
          </FormLayerForm>
        )}
      </FormLayer>
      {confirm.question()}
    </SettingCards>
  )
}

/** Who it is, then the link to send them, in the same form. A refusal stays in it, in the server's words. */
function InviteForm({ onCreated, onDone }: { onCreated: () => void; onDone: () => void }) {
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const add = useMutation({ mutationFn: () => gateway().addMember(name.trim(), email.trim()), onSuccess: onCreated })
  const made = add.data
  useLeaveGuard(() => !made && (!!name.trim() || !!email.trim()))
  const fields = useFieldCheck({
    name: !name.trim() && "Enter their name.",
    email: !email.trim() ? "Enter their email." : !isEmail(email) && NOT_EMAIL,
  })
  return (
    <FormLayerForm
      overline="Invite someone"
      title="Invite someone"
      primary={made ? { label: "Done", icon: "checkmark" } : { label: "Make a link", icon: "checkmark", loading: add.isPending }}
      cancel={!made}
      error={add.error ? said(add.error) : null}
      onSubmit={() => {
        if (made) onDone()
        else if (fields.check()) add.mutate()
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label="Name" autoComplete="off" readOnly={!!made} value={name} onChange={(e) => setName(e.target.value)} error={fields.error("name")} data-form-focus="" />
        <TextField label="Email" type="email" autoComplete="off" autoCapitalize="none" spellCheck={false} readOnly={!!made} value={email} onChange={(e) => setEmail(e.target.value)} error={fields.error("email")} />
      </div>
      {made && <InviteLink invite={made} />}
    </FormLayerForm>
  )
}

/** The one time an invitation's link shows, with what it is good for. */
function InviteLink({ invite }: { invite: Invitation }) {
  const url = invitationUrl(invite.code)
  const { copied, copy } = useCopy({ what: "link", label: "Invitation link" })
  return (
    <div role="group" aria-label="Invitation link" className="flex flex-col gap-2">
      <div className="link-box">
        <span className="type-ui min-w-0 flex-1 truncate select-text">{url.replace(/^https?:\/\//, "")}</span>
        <Button type="button" size="sm" onClick={() => void copy(url)}>
          <Icon name="copy" data-icon="inline-start" />
          {copied ? "Copied" : "Copy link"}
        </Button>
      </div>
      <p className="type-caption text-text-secondary">
        Send this to {first(invite.member.name)}. It works once, for {invite.days} days, and won't show again.
      </p>
    </div>
  )
}
