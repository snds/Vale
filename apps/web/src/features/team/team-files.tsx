import { useState, type ReactNode } from "react"

import { Icon, IconButton, Spinner, Switch } from "@unicron/ui"
import { getCoreClient } from "@/core/client"
import { useThread } from "@/core/queries"
import { toBase64 } from "@/lib/base64"

import { displayName, formatSize } from "../mail/format"
import { MAX_SHARED_FILE, type SharedAttachment, attachmentBlob } from "../notes/shared-files"
import { teamSync, useTeamVersions } from "./team-sync"

/** What a shared conversation's files are: the attachments its owner chose to share. */
function useSharedFiles(id: string): SharedAttachment[] {
  useTeamVersions((s) => s[id] ?? 0)
  const files = teamSync()?.files(id)
  return files ? [...files.attachments.values()].sort((a, b) => a.at - b.at) : []
}

/** The conversation's own attachments, for the owner to choose from (inline images stay behind). */
function useOwnFiles(threadId: string | null) {
  const { data: thread = [] } = useThread(threadId)
  return thread.flatMap((m) => m.attachments.filter((a) => !a.inline).map((a) => ({ a, m })))
}

/** One file: its name over its size, and what you can do with it at the end. */
function FileLine({ name, sub, children }: { name: string; sub: string; children?: ReactNode }) {
  return (
    <li data-role="team-file" className="flex min-h-10 items-center gap-3">
      <span className="flex w-6 shrink-0 justify-center text-muted-foreground">
        <Icon name="document" size="sm" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="fade-truncate type-ui text-foreground">{name}</span>
        <span className="type-caption text-muted-foreground">{sub}</span>
      </span>
      {children}
    </li>
  )
}

function Files({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <h3 className="type-overline text-muted-foreground">{title}</h3>
      {children}
    </section>
  )
}

/**
 * The owner's files (ADR-0061, ADR-0136): each of the conversation's attachments with a switch. Nothing
 * goes until it is turned on. One over 10 MB has no switch, and says why.
 */
export function OwnerFiles({ shareId, threadId }: { shareId: string; threadId: string }) {
  const all = useOwnFiles(threadId)
  const shared = useSharedFiles(shareId)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  if (all.length === 0) return null
  const share = async ({ a, m }: (typeof all)[number]) => {
    const files = teamSync()?.files(shareId)
    if (!files) return setError("Your server can't be reached, so files can't be shared now.")
    setError(null)
    setBusy(a.id)
    try {
      const bytes = new Uint8Array((await getCoreClient().then((c) => c.attachmentData(a.id))) as ArrayBuffer)
      files.attachments.set(a.id, { id: a.id, name: a.filename, mime: a.mimeType, size: bytes.length, from: displayName(m.from), at: m.date, data: toBase64(bytes) })
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(null)
    }
  }
  return (
    <Files title="Files the team can open">
      <ul aria-label="Files" className="flex flex-col gap-2">
        {all.map(({ a, m }) => {
          const big = a.size > MAX_SHARED_FILE
          return (
            <FileLine key={a.id} name={a.filename} sub={big ? `${formatSize(a.size)}, over the 10 MB limit` : formatSize(a.size)}>
              {busy === a.id ? (
                <Spinner />
              ) : (
                !big && (
                  <Switch
                    aria-label={`Share ${a.filename}`}
                    checked={shared.some((s) => s.id === a.id)}
                    onCheckedChange={(on) => (on ? void share({ a, m }) : void teamSync()?.files(shareId)?.attachments.delete(a.id))}
                  />
                )
              )}
            </FileLine>
          )
        })}
      </ul>
      {error && (
        <p role="alert" className="type-caption text-destructive">
          {error}
        </p>
      )}
    </Files>
  )
}

/** A teammate's files: what the owner shared, each with Download. None shared says nothing. */
export function TeammateFiles({ shareId }: { shareId: string }) {
  const shared = useSharedFiles(shareId)
  if (shared.length === 0) return null
  const save = (a: SharedAttachment) => {
    const url = URL.createObjectURL(attachmentBlob(a))
    const link = document.createElement("a")
    link.href = url
    link.download = a.name
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }
  return (
    <Files title="Files">
      <ul aria-label="Files" className="flex flex-col gap-2">
        {shared.map((a) => (
          <FileLine key={a.id} name={a.name} sub={formatSize(a.size)}>
            <IconButton icon="download" label={`Download ${a.name}`} size="icon-sm" onClick={() => save(a)} />
          </FileLine>
        ))}
      </ul>
    </Files>
  )
}
