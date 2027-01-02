import { useState } from "react"

import { Button, TextField, toast } from "@unicron/ui"
import { FormLayer, FormLayerForm } from "@/components/editor-frame"
import { FormatBar } from "@/components/format-bar"
import { RichEditor } from "@/components/rich-editor"
import { useRichEditor } from "@/components/use-rich-editor"
import { getCoreClient } from "@/core/client"
import { useAccounts, useSignatures, useTemplates } from "@/core/queries"
import type { Account, Template } from "@/core/types"
import { htmlToText } from "@/features/mail/rich-text"
import { SettingAction, SettingCard, SettingCards, SettingPad, SettingRow } from "@/features/settings/setting-card"
import { useLeaveGuard } from "@/lib/leave-guard"
import { useFieldCheck } from "@/lib/field-check"

const said = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** What a row shows of a signature: its first line, or that there is none. */
const firstLine = (html: string) => htmlToText(html).split("\n").find((l) => l.trim())?.trim() ?? ""

/**
 * Settings › Signatures and templates (brief T3; ADR-0017, ADR-0110).
 * Signatures: a row per account with its first line, which opens the form
 * with the shared rich-text field and format bar (ADR-0089). Templates: a
 * row per template, which opens its form; Delete is in the form, with Undo
 * after (ADR-0133).
 */
export function WritingSettings() {
  const { data: accounts = [] } = useAccounts()
  const { data: signatures = [] } = useSignatures()
  const { data: templates = [] } = useTemplates()
  const [signing, setSigning] = useState<Account | null>(null)
  const [editing, setEditing] = useState<Template | "new" | null>(null)

  if (!accounts.length) return <p className="type-caption text-text-secondary">Add an account first.</p>
  const html = (a: Account) => signatures.find((s) => s.accountId === a.id)?.html ?? ""

  const remove = async (t: Template) => {
    const client = await getCoreClient()
    try {
      await client.deleteTemplate(t.id)
    } catch (e) {
      toast.error(said(e))
      return
    }
    toast(`Deleted ${t.name}`, { action: { label: "Undo", onClick: () => void client.saveTemplate({ id: null, name: t.name, subject: t.subject, html: t.html }).catch((e) => toast.error(said(e))) } })
  }

  return (
    <SettingCards>
      <SettingCard title="Signatures">
        {accounts.map((a) => (
          <SettingRow key={a.id} label={a.displayName} hint={firstLine(html(a)) || "No signature"} onOpen={() => setSigning(a)} />
        ))}
      </SettingCard>

      <SettingCard title="Templates" action={<SettingAction onClick={() => setEditing("new")}>New template</SettingAction>}>
        {templates.length ? (
          templates.map((t) => <SettingRow key={t.id} label={t.name} hint={t.subject || "No subject"} onOpen={() => setEditing(t)} />)
        ) : (
          <SettingPad>
            <p className="setting-hint text-muted-foreground">No templates yet.</p>
          </SettingPad>
        )}
      </SettingCard>

      <FormLayer open={signing !== null} onClose={() => setSigning(null)}>
        {signing && <SignatureForm key={signing.id} account={signing} html={html(signing)} onDone={() => setSigning(null)} />}
      </FormLayer>
      <FormLayer open={editing !== null} onClose={() => setEditing(null)}>
        {editing !== null && <TemplateForm key={editing === "new" ? "new" : editing.id} template={editing === "new" ? null : editing} onDelete={editing === "new" ? undefined : () => (setEditing(null), void remove(editing))} onDone={() => setEditing(null)} />}
      </FormLayer>
    </SettingCards>
  )
}

/** A signature, in the form layer: the rich-text field and its format bar; SAVE. Saved empty, the account has none. */
function SignatureForm({ account, html, onDone }: { account: Account; html: string; onDone: () => void }) {
  const editor = useRichEditor({ html, placeholder: "No signature", focusFirst: true, label: `Signature for ${account.address}`, compact: true })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const now = () => (editor.isEmpty ? "" : editor.getHTML())
  // The editor's own form of what it opened with, so an untouched signature never asks.
  const [opened] = useState(now)
  useLeaveGuard(() => now() !== opened)
  return (
    <FormLayerForm
      overline={`Signature for ${account.displayName}`}
      title={`Signature for ${account.displayName}`}
      primary={{ label: "Save", loading: saving }}
      error={error}
      onSubmit={async () => {
        setSaving(true)
        setError(null)
        try {
          await (await getCoreClient()).setSignature(account.id, now())
          onDone()
        } catch (e) {
          setError(said(e))
        } finally {
          setSaving(false)
        }
      }}
    >
      <RichEditor editor={editor} bar={<FormatBar editor={editor} />} />
    </FormLayerForm>
  )
}

/** A template, in the form layer: NAME, SUBJECT and the text; SAVE TEMPLATE. */
function TemplateForm({ template, onDelete, onDone }: { template: Template | null; onDelete?: () => void; onDone: () => void }) {
  const [name, setName] = useState(template?.name ?? "")
  const [subject, setSubject] = useState(template?.subject ?? "")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const editor = useRichEditor({ html: template?.html ?? "", placeholder: "Write the template", focusFirst: false, label: "Template text", compact: true })
  const fields = useFieldCheck({ name: !name.trim() && "Add a name so you can find it." })
  const text = () => (editor.isEmpty ? "" : editor.getHTML())
  const [opened] = useState(text)
  useLeaveGuard(() => name !== (template?.name ?? "") || subject !== (template?.subject ?? "") || text() !== opened)
  return (
    <FormLayerForm
      overline={template ? "Edit template" : "New template"}
      title={name.trim() || (template ? "Edit template" : "New template")}
      phoneKind
      primary={{ label: "Save", loading: saving }}
      footerStart={
        onDelete && (
          <Button type="button" variant="ghost-destructive" onClick={onDelete}>
            Delete
          </Button>
        )
      }
      error={error}
      onSubmit={async () => {
        if (!fields.check()) return
        setSaving(true)
        setError(null)
        try {
          await (await getCoreClient()).saveTemplate({ id: template?.id ?? null, name, subject, html: editor.getHTML() })
          onDone()
        } catch (e) {
          setError(said(e))
        } finally {
          setSaving(false)
        }
      }}
    >
      <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} data-form-focus="" error={fields.error("name")} />
      <TextField label="Subject (optional)" helper="Fills in when the message has none." value={subject} onChange={(e) => setSubject(e.target.value)} />
      <RichEditor editor={editor} label="Message" bar={<FormatBar editor={editor} />} />
    </FormLayerForm>
  )
}
