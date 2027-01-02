import { useEffect, useMemo, useState } from "react"
import { useQueryClient } from "@tanstack/react-query"

import { usePushedChrome } from "@/app/screen"
import { useUi } from "@/app/ui-store"
import {
  AdaptiveDialog,
  AdaptiveMenu,
  AdaptiveMenuItem,
  AppFrameInset,
  AppFrameSidePanel,
  Banner,
  Button,
  EmptyState,
  FloatButton,
  Icon,
  IconButton,
  InitialTile,
  ListRow,
  Skeleton,
  TextField,
  Toolbar,
  ToolbarButton,
  ToolbarSeparator,
  formatListCount,
  toast,
  useAppFrame,
} from "@unicron/ui"
import { ColumnHead } from "@/components/column-head"
import { FormLayer, FormLayerForm } from "@/components/editor-frame"
import { LoadState } from "@/components/load-state"
import { getCoreClient } from "@/core/client"
import { useTeamThreads, useThread } from "@/core/queries"
import type { TeamThread } from "@/core/types"
import { useConfirm } from "@/lib/confirm"
import { useFieldCheck } from "@/lib/field-check"
import { longTime } from "@/lib/time"

import { initials } from "../mail/format"
import { LoadingRows } from "../mail/lane-list"
import { rowTime } from "../mail/row-time"
import { RowTimeTip } from "../mail/row-time-tip"
import { showSenderPanel, useSenderPanel } from "../mail/sender-panel"
import { parseShareUrl } from "../notes/share-link"
import { openTeamLinkForm, useLinkForm } from "./link-form"
import { markTeamSeen, useTeamUnread } from "./seen"
import { ShareThreadLayer } from "./share-thread-dialog"
import type { TeamMessage } from "./team-doc"
import { SharePanel } from "./team-panel"
import { useTeamLive } from "./team-sync"
import { TogetherReply, TogetherReplyLayer } from "./together-reply"
import { useAnswerTogether } from "./use-answer-together"
import { useOpenTeamLink } from "./use-open-team-link"
import { useHereIn, useTeamDoc } from "./use-team-doc"

const who = (t: TeamThread) => [t.role === "owner" ? "You shared it" : `From ${t.from ?? "a teammate"}`, t.revoked && "sharing stopped"].filter(Boolean).join(" · ")

/** The list's head action (ADR-0136). A phone has it in the top row, where the create button stands elsewhere. */
export function TeamHeadAction() {
  if (useAppFrame().phone) return null
  return (
    <Button variant="secondary" size="sm" onClick={openTeamLinkForm}>
      Open a link
    </Button>
  )
}

/**
 * Mail's Team (ADR-0060, ADR-0136): conversations you shared, and ones shared with you. Each row has its
 * title, who shared it, whether sharing stopped, when its newest message came, and a dot when that is new.
 */
export function TeamList() {
  const { data: list = [], isPending, error, refetch, isRefetching } = useTeamThreads()
  const open = useUi((s) => s.teamOpen)
  const setOpen = useUi((s) => s.setTeamOpen)
  const linkForm = useLinkForm((s) => s.open)
  const unread = useTeamUnread()
  return (
    <>
      {isPending ? (
        <LoadingRows count={3} label="Loading Team" />
      ) : (
        <LoadState place="Team" overline="Team" error={error} hasData={list.length > 0} onRetry={() => void refetch()} retrying={isRefetching}>
          {list.length === 0 ? (
            <EmptyState title="Nothing shared yet" body="Share a conversation from its More menu, or open a link someone sent you." actionLabel="Open a link" onAction={openTeamLinkForm} />
          ) : (
            <ul aria-label="Team" className="flex flex-col">
              {list.map((t) => (
                <ListRow
                  key={t.id}
                  render={<li />}
                  layout="message"
                  selected={open === t.id}
                  unread={unread(t)}
                  onClick={() => setOpen(t.id)}
                  sender={t.title || "(no subject)"}
                  preview={who(t)}
                  previewLines={1}
                  // The newest message's time (Vale 43), as shared inboxes show it; when it changed before any message is saved.
                  time={<RowTimeTip at={t.latest ?? t.updated}>{rowTime(t.latest ?? t.updated)}</RowTimeTip>}
                />
              ))}
            </ul>
          )}
        </LoadState>
      )}
      <OpenTeamLinkLayer open={linkForm} onOpenChange={(o) => useLinkForm.setState({ open: o })} />
    </>
  )
}

/** Loading (brief 4.0): a title bar and three lines. */
function Loading() {
  return (
    <AppFrameInset>
      <div role="status" aria-busy="true" aria-label="Opening the shared conversation" className="flex flex-col gap-5 [&_[data-slot=skeleton]]:size-full">
        <div className="h-9 w-2/3">
          <Skeleton />
        </div>
        {["w-full", "w-11/12", "w-3/4"].map((w) => (
          <div key={w} className={`h-4 ${w}`}>
            <Skeleton />
          </div>
        ))}
      </div>
    </AppFrameInset>
  )
}

/**
 * The Team panel beside the columns (ADR-0136): the same place, width, switch and shortcut as the sender
 * panel on your own mail. A phone has the comments in a sheet of their own instead.
 */
export function TeamPanelSlot({ id }: { id: string }) {
  const { data: list } = useTeamThreads()
  const t = list?.find((x) => x.id === id)
  const { doc, data } = useTeamDoc(id)
  const open = useSenderPanel((s) => s.open)
  const phone = useAppFrame().phone
  const gone = useGoneFromMail(t)
  if (!t || !doc || !data || phone) return null
  return (
    <AppFrameSidePanel open={open} onOpenChange={(next) => useSenderPanel.setState({ open: next })} minContent="detail" title="Team">
      <ColumnHead at="side" title="Team" actions={<IconButton icon="close" label="Close panel" shortcut="⌘." size="icon-sm" onClick={() => showSenderPanel(false)} />} />
      <div data-slot="team-panel">
        <SharePanel share={t} doc={doc} comments={data.comments} readOnly={t.revoked || gone} />
      </div>
    </AppFrameSidePanel>
  )
}

/** The owner's conversation is no longer in their own mail: it was deleted or moved away. */
function useGoneFromMail(t: TeamThread | undefined) {
  const own = useThread(t?.role === "owner" && t.threadId ? t.threadId : null)
  return t?.role === "owner" && !!t.threadId && (own.isError || (own.isSuccess && own.data.length === 0))
}

/**
 * A shared conversation, open (ADR-0136): its title, the messages, and the reply written together where
 * the reply field stands on your own mail. Comments and files are in the panel beside it. On a phone it
 * is a pushed screen with Comments and Reply together at its foot.
 */
export function TeamThreadView({ id }: { id: string }) {
  const { data: list, isPending } = useTeamThreads()
  const t = list?.find((x) => x.id === id)
  const { doc, data } = useTeamDoc(id)
  const live = useTeamLive((s) => !!s[id])
  useHereIn(id, live && !t?.revoked)
  const setOpen = useUi((s) => s.setTeamOpen)
  const phone = useAppFrame().phone
  const panelOpen = useSenderPanel((s) => s.open)
  const confirm = useConfirm()
  const qc = useQueryClient()
  const [sharing, setSharing] = useState(false)
  const [commenting, setCommenting] = useState(false)
  const [replying, setReplying] = useState(false)
  const owner = t?.role === "owner"
  const gone = useGoneFromMail(t)
  const answer = useAnswerTogether(t?.threadId ?? null)
  const subject = data?.subject || t?.title || "(no subject)"
  useEffect(() => {
    if (t) markTeamSeen(t)
  }, [t])

  const remove = async () => {
    if (!t) return
    const c = await getCoreClient()
    if (!t.revoked) await c.stopTeamThread(t.id)
    await c.removeTeamThread(t.id)
    await qc.invalidateQueries({ queryKey: ["team"] })
    setOpen(null)
  }
  // Leaving cannot be undone without a new invitation, so it asks first, focus on Cancel (Vale 43).
  const leave = async () => {
    if (await confirm.ask({ title: `Leave ${subject}?`, description: "You'll need a new link to see it again.", confirmLabel: "Leave", run: remove })) toast(`Left ${subject}`)
  }
  const removeIt = async () => {
    // Removing a share that still works stops the link too: asked first, since it cannot be undone (brief X6).
    if (t && !t.revoked) {
      if (await confirm.ask({ title: `Remove ${subject}?`, description: "The link stops working, and the comments and the reply go with it.", confirmLabel: "Remove", run: remove })) toast(`Removed ${subject}`)
      return
    }
    void remove().then(
      () => toast(`Removed ${subject}`),
      (e: Error) => toast.error(e.message),
    )
  }

  const canShare = !!t && owner && !t.revoked && !!t.threadId && !gone
  const leaves = !!t && !owner && !t.revoked
  const readOnly = !t || t.revoked || gone
  const removable = !!t && readOnly
  const comments = data?.comments.length ?? 0
  const chrome = useMemo(
    () =>
      phone && t
        ? {
            back: "Team",
            actions: (
              <AdaptiveMenu title="More" trigger={<FloatButton label="More" icon="overflow-menu--horizontal" size="l" />}>
                {canShare && (
                  <AdaptiveMenuItem icon="link" onSelect={() => setSharing(true)}>
                    Sharing
                  </AdaptiveMenuItem>
                )}
                {leaves && (
                  <AdaptiveMenuItem icon="logout" onSelect={() => void leave()}>
                    Leave
                  </AdaptiveMenuItem>
                )}
                {removable && (
                  <AdaptiveMenuItem icon="trash-can" variant="destructive" onSelect={() => void removeIt()}>
                    Remove
                  </AdaptiveMenuItem>
                )}
              </AdaptiveMenu>
            ),
            fill: (
              <div data-slot="team-foot">
                <Button variant="secondary" size="lg" aria-label={`Comments, ${comments}`} onClick={() => setCommenting(true)}>
                  <Icon name="chat" data-icon="inline-start" />
                  Comments {comments > 0 && formatListCount(comments)}
                </Button>
                {!readOnly && (
                  <Button size="lg" onClick={() => setReplying(true)}>
                    <Icon name="edit" data-icon="inline-start" />
                    Reply together
                  </Button>
                )}
              </div>
            ),
          }
        : null,
    // The chrome is drawn again whenever what it offers changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [phone, t?.id, t?.revoked, canShare, leaves, removable, readOnly, comments, subject],
  )
  usePushedChrome(chrome)

  if (!t) {
    if (isPending) return <Loading />
    return (
      <AppFrameInset>
        <EmptyState size="sm" title="That shared conversation is gone" />
      </AppFrameInset>
    )
  }
  if (!doc || !data) return <Loading />

  const from = data.from || t.from
  const first = (from ?? "The person who shared it").split(" ")[0]
  const reply = { doc, from, onUseReply: owner ? (html: string) => void answer(html) : undefined }
  const facts = [
    `${formatListCount(data.messages.length)} ${data.messages.length === 1 ? "message" : "messages"}`,
    owner ? "you shared it" : `${t.revoked ? "from" : "shared by"} ${from ?? "a teammate"}`,
    // Working is not said; not reaching the server is.
    !readOnly && !live && "connecting",
  ].filter(Boolean)

  return (
    <div className="flex flex-1 flex-col">
      <ColumnHead
        at="detail"
        actions={
          <Toolbar aria-label="Shared conversation">
            {canShare && <ToolbarButton icon="link" label="Sharing" onClick={() => setSharing(true)} />}
            {leaves && <ToolbarButton icon="logout" label="Leave" onClick={() => void leave()} />}
            {removable && !gone && (
              <Button variant="secondary" size="sm" onClick={() => void removeIt()}>
                Remove
              </Button>
            )}
            <ToolbarSeparator />
            <ToolbarButton icon="open-panel--right" label="Team panel" shortcut="⌘." aria-pressed={panelOpen} onClick={() => showSenderPanel(!panelOpen)} />
          </Toolbar>
        }
      />
      <article aria-label={subject} data-slot="team-thread" className={phone ? "flex flex-1 flex-col gap-6 px-4" : "flex w-full max-w-190 flex-1 flex-col gap-4 px-8 pt-1 pb-5"}>
        {/* Stopped for a guest, everything is read-only; the owner's mail may no longer have it. */}
        {t.revoked && !owner && <Banner tone="info" size="compact" body={`${first} stopped sharing this. What you had stays here, and only you can see it.`} />}
        {gone && (
          <Banner
            tone="info"
            size="compact"
            body="That conversation isn't in your mail any more."
            action={
              <Button variant="secondary" size="sm" onClick={() => void removeIt()}>
                Remove
              </Button>
            }
          />
        )}
        <div className="flex flex-col gap-1">
          <h2 className="type-title break-words text-foreground">{subject}</h2>
          <p data-slot="conversation-facts" className="type-caption text-muted-foreground">
            {facts.join(" · ")}
          </p>
        </div>
        <SharedMessages messages={data.messages} live={live} />
        {!phone && !readOnly && (
          <div className="sticky bottom-0 mt-auto bg-background pt-2">
            <TogetherReply {...reply} />
          </div>
        )}
      </article>

      {phone && (
        <AdaptiveDialog open={commenting} onOpenChange={setCommenting} title="Comments" height="full">
          <div data-slot="team-panel">
            <SharePanel share={t} doc={doc} comments={data.comments} readOnly={readOnly} />
          </div>
        </AdaptiveDialog>
      )}
      {phone && !readOnly && <TogetherReplyLayer {...reply} subject={subject} open={replying} onOpenChange={setReplying} />}
      {canShare && t.threadId && <ShareThreadLayer threadId={t.threadId} subject={subject} open={sharing} onOpenChange={setSharing} />}
      {confirm.question()}
    </div>
  )
}

/** The shared copy, oldest first, each message open and read-only. */
function SharedMessages({ messages, live }: { messages: TeamMessage[]; live: boolean }) {
  if (messages.length === 0) return <p className="type-body text-muted-foreground">{live ? "No messages yet." : "The messages arrive once the owner's server can be reached."}</p>
  return (
    <ol aria-label="Messages" className="flex flex-col">
      {messages.map((m) => (
        <li key={m.id} aria-label={`Message from ${m.from}`} className="flex flex-col gap-3 rule-b pt-4 pb-5 first:pt-0" data-role="team-message">
          <div className="flex min-h-8 items-center gap-3">
            <span className="size-8 shrink-0">
              <InitialTile size="fill" initials={initials({ name: m.from, email: m.email })} />
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="fade-truncate type-ui-emphasis text-foreground">{m.from}</span>
              <span className="type-caption text-muted-foreground">{longTime(m.date)}</span>
            </span>
          </div>
          <p className="max-w-(--c-app-frame-reading) type-body break-words whitespace-pre-wrap text-foreground">{m.text || "(no text)"}</p>
        </li>
      ))}
    </ol>
  )
}

/** Open a shared conversation (ADR-0136): one field for the link a teammate sent. */
export function OpenTeamLinkLayer({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <FormLayer open={open} onClose={() => onOpenChange(false)}>
      {open && <OpenTeamLinkForm onDone={() => onOpenChange(false)} />}
    </FormLayer>
  )
}

function OpenTeamLinkForm({ onDone }: { onDone: () => void }) {
  const [text, setText] = useState("")
  const [busy, setBusy] = useState(false)
  const link = parseShareUrl(text)
  const openLink = useOpenTeamLink()
  const fields = useFieldCheck({
    link: !text.trim() ? "Paste the link first." : link?.kind === "note" ? "That's a shared note. Open it in Notes, with Open a shared note." : link?.kind !== "thread" && "That isn't a shared conversation. Check you copied the whole link.",
  })
  return (
    <FormLayerForm
      overline="Open a shared conversation"
      title="Open a shared conversation"
      primary={{ label: "Open", icon: "link", loading: busy }}
      onSubmit={() => {
        if (!fields.check() || !link || link.kind !== "thread") return
        setBusy(true)
        void openLink(link).then((done) => (done ? onDone() : setBusy(false)))
      }}
    >
      <TextField
        label="Link"
        data-form-focus
        autoComplete="off"
        placeholder="https://…/share#…"
        value={text}
        onChange={(e) => setText(e.target.value)}
        error={fields.error("link")}
        helper={link?.kind === "thread" ? `${link.title || "A conversation"}${link.from ? ` from ${link.from}` : ""}` : undefined}
      />
    </FormLayerForm>
  )
}
