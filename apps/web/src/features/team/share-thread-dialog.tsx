import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"

import { useUi } from "@/app/ui-store"
import { AdaptiveDialog, Button, Icon, Skeleton, toast, useAppFrame } from "@unicron/ui"
import { getCoreClient } from "@/core/client"
import { useNotesRelay, useThreadShare } from "@/core/queries"
import { useConfirm } from "@/lib/confirm"
import { useCopy } from "@/lib/copy"

import { openSyncSetup } from "../notes/open-sync-setup"
import { shareToken, shareUrl } from "../notes/share-link"

/**
 * Share with teammates (ADR-0060, ADR-0136): a link through your notes server. People with it see a copy
 * of the conversation in their Vale, comment beside it, and write the reply with you. Only you send it.
 * Three states: no server yet, not shared (Create link), and shared (the link, Copy link, Email the link,
 * Stop sharing). A dialog on a desktop, a sheet on a phone.
 */
export function ShareThreadLayer({ threadId, subject, open, onOpenChange }: { threadId: string; subject: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const confirm = useConfirm()
  const qc = useQueryClient()
  const phone = useAppFrame().phone
  const { data: relay, isPending } = useNotesRelay()
  const { data: share, isPending: loading } = useThreadShare(threadId)
  const openComposer = useUi((s) => s.openComposer)
  const { copied, copy } = useCopy({ what: "link", label: "Link" })
  const [error, setError] = useState<string | null>(null)
  const refresh = () => qc.invalidateQueries({ queryKey: ["team"] })
  const create = useMutation({ mutationFn: () => getCoreClient().then((c) => c.shareThread(threadId)), onMutate: () => setError(null), onSettled: refresh, onError: (e) => setError(e.message) })
  const { data: link } = useQuery({
    queryKey: ["team", "link", share?.id, relay?.url],
    enabled: open && !!share && !!relay,
    queryFn: async () => shareUrl({ relay: relay!.url, id: share!.id, mode: "edit", token: await shareToken(relay!.token, share!.id), title: subject, from: share!.from, kind: "thread", ...(share!.key ? { k: share!.key } : {}) }),
  })
  const done = () => onOpenChange(false)

  // A new message to a teammate, not a reply on the conversation itself.
  const emailIt = () => {
    if (!link) return
    done()
    openComposer({ subject: `Can you help with “${subject}”?`, body: `I shared a conversation with you, so we can write the reply together: “${subject}”.\n\nOpen it in Vale: ${link}\n` })
  }
  const stopSharing = async () => {
    const yes = await confirm.ask({
      title: "Stop sharing?",
      description: "The link stops working.",
      confirmLabel: "Stop sharing",
      run: async () => {
        await (await getCoreClient()).stopTeamThread(share!.id)
        await refresh()
      },
    })
    if (!yes) return
    toast(`Stopped sharing ${subject}`)
    done()
  }

  const size = phone ? "lg" : "default"
  const pending = isPending || loading
  const footer = pending ? undefined : !relay ? (
    <Button
      size={size}
      onClick={() => {
        done()
        openSyncSetup()
      }}
    >
      Open Settings
    </Button>
  ) : !share ? (
    <Button size={size} loading={create.isPending} onClick={() => create.mutate()}>
      Create link
    </Button>
  ) : (
    <div data-slot="share-foot">
      <Button variant="secondary" size={size} disabled={!link} onClick={emailIt}>
        <Icon name="email" data-icon="inline-start" />
        Email the link
      </Button>
      <Button variant="ghost-destructive" size={size} onClick={() => void stopSharing()}>
        Stop sharing
      </Button>
    </div>
  )

  return (
    <>
      <AdaptiveDialog open={open} onOpenChange={onOpenChange} title="Share with teammates" footer={footer}>
        <div className="flex flex-col gap-4">
          {pending ? (
            <div role="status" aria-busy="true" aria-label="Looking for your link" className="h-5 w-2/3 [&>*]:size-full">
              <Skeleton />
            </div>
          ) : !relay ? (
            <p className="type-body text-foreground">Sharing goes through the server that syncs your notes. Set it up once, then share.</p>
          ) : (
            <>
              <p className="type-body text-muted-foreground">
                Anyone with {share ? "this" : "the"} link can read <span className="text-foreground">{subject}</span>, comment, and help write the reply. Only you send it.
              </p>
              {share && (
                <div role="group" aria-label="Link" data-slot="share-link">
                  <span className="min-w-0 flex-1 fade-truncate type-ui text-foreground">{link?.replace(/^https?:\/\//, "") ?? "…"}</span>
                  <Button size={phone ? "default" : "sm"} disabled={!link} onClick={() => link && void copy(link)}>
                    {copied ? "Copied" : "Copy link"}
                  </Button>
                </div>
              )}
              <div data-slot="share-note" className="type-ui text-muted-foreground">
                <Icon name="information" size="sm" />
                {/* Without a key, the server holds the conversation as it holds your notes: said in full, as privacy lines are. */}
                <span>
                  They get the text. You choose which files to share from the Team panel.
                  {!(share ? share.key : relay.key) && " Your server can read it, as it can read your notes."}
                </span>
              </div>
              {error && (
                <p role="alert" className="type-caption text-destructive">
                  {error}
                </p>
              )}
            </>
          )}
        </div>
      </AdaptiveDialog>
      {confirm.question()}
    </>
  )
}
