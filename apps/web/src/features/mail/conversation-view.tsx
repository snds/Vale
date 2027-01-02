import { useEffect, useMemo, useState, type ReactNode } from "react"

import { usePushedChrome } from "@/app/screen"
import { useUi } from "@/app/ui-store"
import {
  AdaptiveMenu,
  AdaptiveMenuGroup,
  AdaptiveMenuItem,
  AdaptiveMenuRadioGroup,
  AdaptiveMenuRadioItem,
  AdaptiveMenuSeparator,
  AppFrameInset,
  Badge,
  Button,
  Composer,
  DropdownMenuItem,
  EmptyState,
  FieldRow,
  FieldRowAction,
  FieldRowValue,
  FloatButton,
  Icon,
  IconButton,
  InitialTile,
  ListRow,
  NeedsYou,
  SectionHeader,
  Skeleton,
  Toolbar,
  ToolbarButton,
  ToolbarSeparator,
  ToolbarToggle,
  formatListCount,
  toast,
  useAppFrame,
} from "@unicron/ui"
import { ActionPill } from "@/components/action-pill"
import { ColumnHead } from "@/components/column-head"
import { getCoreClient, isMember } from "@/core/client"
import { useAiReady, useContactPhotos, useMailAction, useMailPrefs, useSharedInbox, useSignatures, useThread, useThreadShare } from "@/core/queries"
import type { Account, Address, Category, Draft, Invite, MessageDetail, MessageSummary } from "@/core/types"
import { ReportProblem } from "@/features/updates/report-problem"
import { useOnline } from "@/hooks/use-online"
import { useConfirm } from "@/lib/confirm"
import { useLeaveGuard } from "@/lib/leave-guard"
import { longTime } from "@/lib/time"
import { useNowSecs } from "@/hooks/use-now"

import type { useTriage } from "./actions"
import { SuggestedRepliesRow, SummaryCard } from "./ai-assist"
import { AttachmentFile } from "./attachment-preview"
import { useMailChoices } from "./choices"
import { displayName, forwardDraft, initials, replyDraft, replyTarget } from "./format"
import { HtmlBody } from "./html-body"
import { InviteCard } from "./invite-card"
import { ANSWERS, folio, inviteLine, inviteTime, useInviteAnswer, useRowSize, waitsForAnswer } from "./invite-words"
import { CATEGORIES } from "./lanes"
import { htmlToText, textToHtml } from "./rich-text"
import { rowTime } from "./row-time"
import { useSenderActions } from "./sender-actions"
import { setSenderPanel, showSenderPanel, showSide, useSenderPanel } from "./sender-panel"
import { signatureBlock } from "./signature"
import { SignatureSuggestion } from "./signature-suggestion"
import { LaterMenu } from "./snooze-menu"
import { UnsubscribeAction } from "./unsubscribe"
import { useAiAssist } from "./use-ai-assist"
import { LinkedNotes } from "../notes/linked-notes"
import { shareLinksIn, type ShareLink } from "../notes/share-link"
import { useAddShared } from "../notes/use-add-shared"
import { useOpenTeamLink } from "../team/use-open-team-link"
import { useQuickContext } from "../notes/use-quick-context"
import { ShareThreadLayer } from "../team/share-thread-dialog"
import { useConversationTeam, useTeamPresence } from "../team/use-conversation-team"

/** Mailbox providers' domains: a split for one of them would catch everyone who uses it, so it is for the sender alone. */
const SHARED_DOMAINS = /^(gmail|googlemail|outlook|hotmail|live|icloud|me|yahoo|proton|protonmail|fastmail)\./

/** A first name, as "Reply to Mira" says it. */
const firstName = (a: Address) => displayName(a).split(/[\s@]/)[0] || displayName(a)

const isMine = (m: MessageDetail, account?: Account) => m.mailbox === "Sent" || (!!account && m.from.email === account.address)

/**
 * The conversation (ADR-0092; brief M4, M5's AI part; Mobile / 02, Desktop / 01's detail column).
 * The message is the focal point. Top to bottom: the column's header with the actions' Toolbar on a
 * desktop (ADR-0123), the title and its one line of facts, the notice slot, the summary, the
 * messages oldest first with no cards, what comes after them (suggested replies, the team block,
 * notes), and the reply field pinned at the foot: the screen's only Composer. On a phone the top bar
 * holds Back and the sender, and the foot holds the actions in one pill beside Reply (ADR-0124).
 */
export function ConversationView({
  row,
  thread,
  account,
  showAccount,
  triage,
  screening = false,
  onLeave,
  onOpenThread,
  backTo,
}: {
  /** The list Back goes to, as a phone's top bar names it. */
  backTo: string
  /** The list row for this conversation (thread-level state). */
  row: MessageSummary | undefined
  thread: MessageDetail[] | undefined
  account: Account | undefined
  showAccount: boolean
  triage: ReturnType<typeof useTriage>
  /** Opened from the Screener: the notice slot asks whether to let the sender in. */
  screening?: boolean
  /** Close the reader: its conversation is leaving the list (screened out, blocked). */
  onLeave?: () => void
  /** Open another conversation in this reader (from the sender panel). */
  onOpenThread?: (row: MessageSummary) => void
}) {
  // The thread's own read, for whether it failed: a conversation deleted elsewhere is gone.
  const read = useThread(row?.threadId ?? null)
  if (!thread || !row) {
    if (read.isError) return <DidNotOpen error={read.error} retrying={read.isRefetching} onRetry={() => void read.refetch()} />
    return <Loading />
  }
  return <Conversation row={row} thread={thread} account={account} showAccount={showAccount} triage={triage} screening={screening} onLeave={onLeave} onOpenThread={onOpenThread} backTo={backTo} />
}

/** Loading (brief 4.0): a title bar and three lines. Generic loading, never the agent's motion. */
function Loading() {
  return (
    <AppFrameInset>
      <div role="status" aria-busy="true" aria-label="Opening the conversation" className="flex flex-col gap-5 [&_[data-slot=skeleton]]:size-full">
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

/** A conversation that isn't there any more, or one whose read failed: then it can be tried again, and reported (ADR-0138). */
function DidNotOpen({ error, retrying, onRetry }: { error: unknown; retrying: boolean; onRetry: () => void }) {
  const online = useOnline()
  const [reporting, setReporting] = useState(false)
  const words = error instanceof Error ? error.message : String(error)
  const gone = /no longer here/.test(words)
  return (
    <>
      <ColumnHead at="detail" />
      <AppFrameInset>
        {gone ? (
          <EmptyState title="This conversation is gone" body="It was deleted or moved on another device." />
        ) : (
          <EmptyState
            title="This message didn’t open"
            body={online ? words : "It opens once you’re online."}
            action={
              <>
                <Button loading={retrying} onClick={onRetry}>
                  Try again
                </Button>
                <Button variant="secondary" onClick={() => setReporting(true)}>
                  Report a problem
                </Button>
              </>
            }
          />
        )}
      </AppFrameInset>
      <ReportProblem open={reporting} onClose={() => setReporting(false)} />
    </>
  )
}

function Conversation({
  row,
  thread,
  account,
  showAccount,
  triage,
  screening,
  onLeave,
  onOpenThread,
  backTo,
}: {
  backTo: string
  row: MessageSummary
  thread: MessageDetail[]
  account: Account | undefined
  showAccount: boolean
  triage: ReturnType<typeof useTriage>
  screening: boolean
  onLeave?: () => void
  onOpenThread?: (row: MessageSummary) => void
}) {
  const phone = useAppFrame().phone
  const panelOpen = useSenderPanel((s) => s.open)
  const openComposer = useUi((s) => s.openComposer)
  const { data: mailPrefs } = useMailPrefs()
  const { data: signatures } = useSignatures()
  const now = useNowSecs()
  const senderActions = useSenderActions()
  const member = isMember()
  const confirm = useConfirm()
  const setFollowUp = useMailAction<{ threadId: string; at: number }>((c, a) => c.setFollowUp(a.threadId, a.at))
  const cancelFollowUp = useMailAction<string>((c, threadId) => c.cancelFollowUp(threadId))
  // Quick Note links to the conversation that's open (ADR-0037).
  useQuickContext({ kind: "thread", id: row.threadId, label: row.subject || "(no subject)" })
  // Shared with teammates (ADR-0060), and a shared inbox on the gateway (ADR-0063): the team block's slot.
  const { data: teamShare } = useThreadShare(row.threadId)
  const sharedInbox = useSharedInbox()
  useTeamPresence(row.threadId, sharedInbox, teamShare?.id ?? null)
  const team = useConversationTeam(row.threadId)
  // Opt-in AI (ADR-0059): asked for here, per conversation, and forgotten on leaving it.
  const aiReady = useAiReady()
  const { summary, replies } = useAiAssist(row.threadId)

  // Gmail and Apple Mail's convention: the newest message and anything unread start open.
  const [expanded, setExpanded] = useState<Set<string> | null>(null)
  const open = expanded ?? new Set(thread.filter((m, i) => i === thread.length - 1 || !m.seen).map((m) => m.id))
  const toggle = (id: string) => {
    const next = new Set(open)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setExpanded(next)
  }

  // Layers this screen opens.
  const [sharing, setSharing] = useState(false)
  const [unsubscribing, setUnsubscribing] = useState(false)
  const [snoozing, setSnoozing] = useState(false)
  const [reminding, setReminding] = useState(false)

  const target = replyTarget(thread)!
  const latest = thread.at(-1)!
  const subject = target.subject || latest.subject || "(no subject)"
  // The core clears snoozedUntil when a snooze wakes, so set means still snoozed.
  const snoozed = row.snoozedUntil !== null
  // Follow-up reminders hang off mail you sent.
  const sentAny = thread.some((m) => m.mailbox === "Sent")
  const reminder = thread.map((m) => m.followUpAt).find((t) => t != null) ?? null
  const due = reminder !== null && reminder <= now
  // The person on the other side (ADR-0036): the newest message you didn't send.
  const other = thread.findLast((m) => !isMine(m, account))?.from
  // The sender panel beside the columns (brief M5, DC5) follows the open conversation; FROM and More › About show it.
  useEffect(() => {
    setSenderPanel(other ?? null, row.threadId, subject, onOpenThread)
    // `other` is a new object each read; its address says who it is.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [other?.email, other?.name, row.threadId, subject, onOpenThread])
  useEffect(() => () => setSenderPanel(null, null), [])
  const files = thread.flatMap((m) => m.attachments.filter((a) => !a.inline))
  // A reply goes to whoever Reply answers; in a conversation of your own mail only, to whom you wrote.
  const replyTo = target.mailbox === "Sent" ? target.to : [target.from]
  const replyStyle = { quote: mailPrefs?.quote ?? true, replyBelow: mailPrefs?.replyBelow ?? false }
  const fullReply = (opening?: string) => openComposer({ ...replyDraft(target, { ...replyStyle, opening }), to: replyTo })

  // The reply field (brief M4): plain text, sent in place as Reply would send it, quoted and signed by the
  // same rules, through the outbox, so the undo window and the sending strip work as for any send.
  const [reply, setReply] = useState("")
  const [replyError, setReplyError] = useState<string | null>(null)
  const [sendingReply, setSendingReply] = useState(false)
  useLeaveGuard(() => reply.trim() !== "", () => setReply(""))
  const sendReply = async (text: string) => {
    const said = text.trim()
    if (!said) return
    setReplyError(null)
    setSendingReply(true)
    const d = replyDraft(target, { ...replyStyle, opening: said })
    const saidHtml = textToHtml(said)
    const block = signatureBlock(signatures?.find((s) => s.accountId === target.accountId)?.html)
    const html = block ? d.bodyHtml!.replace(saidHtml, `${saidHtml}${block}`) : d.bodyHtml!
    const draft: Draft = {
      accountId: target.accountId,
      to: replyTo,
      cc: [],
      subject: d.subject ?? subject,
      body: htmlToText(html),
      bodyHtml: html,
      inReplyTo: d.inReplyTo ?? null,
      references: d.references ?? [],
      attachments: [],
      followUpAfter: null,
      requestReceipt: mailPrefs?.requestReceipts ?? false,
    }
    try {
      await (await getCoreClient()).queueSend(draft, useMailChoices.getState().undoSeconds, null)
      setReply("")
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      // A failed action says so beside its control (cross-app decisions §9).
      setReplyError(message)
    } finally {
      setSendingReply(false)
    }
  }
  const expand = () => {
    fullReply(reply.trim() || undefined)
    setReply("")
  }

  const remind = (at: number, label: string) =>
    setFollowUp.mutate({ threadId: row.threadId, at }, { onSuccess: () => toast(`Comes back ${label} if nobody replies`), onError: (e) => toast.error(e.message) })
  const snooze = (until: number, label: string) => triage.snooze(row, until, label)

  // Decisions about the sender close the reader when the conversation leaves the list (screened out, blocked).
  const decide = (from: Address, decision: "allowed" | "screened_out" | "blocked") => senderActions.decide(from, decision, decision === "allowed" ? undefined : onLeave)
  const block = async (from: Address) => {
    const name = displayName(from)
    if (await confirm.ask({ title: `Block ${name}?`, description: "Their mail goes straight to the archive.", confirmLabel: "Block" })) decide(from, "blocked")
  }
  const newSplit = (from: Address) => {
    const domain = from.email.split("@")[1]?.toLowerCase() ?? ""
    const shared = !domain || SHARED_DOMAINS.test(domain)
    const name = shared ? displayName(from) : (domain.split(".").at(-2)?.replace(/^./, (c) => c.toUpperCase()) ?? domain)
    useUi.getState().openSplitEditor({ initial: { name, senders: [shared ? from.email.toLowerCase() : `@${domain}`], exclusive: true } })
  }
  const senderDomain = (from: Address) => {
    const domain = from.email.split("@")[1]?.toLowerCase() ?? ""
    return domain && !SHARED_DOMAINS.test(domain) ? domain : "this sender"
  }
  const fromOther = target.mailbox !== "Sent" ? target.from : null
  const unsubscribable = fromOther && target.unsubscribe ? target : null

  /** More (brief M4): the conversation's other actions, then what to do about the sender, under their name. */
  const moreItems = (
    <>
      <AdaptiveMenuItem icon="reply" onSelect={() => fullReply()}>
        Reply in full
      </AdaptiveMenuItem>
      <AdaptiveMenuItem icon="vale--forward" onSelect={() => openComposer(forwardDraft(target))}>
        Forward
      </AdaptiveMenuItem>
      {reminder !== null ? (
        <AdaptiveMenuItem icon="notification--off" onSelect={() => cancelFollowUp.mutate(row.threadId, { onSuccess: () => toast(`Cancelled the reminder for ${subject}`) })}>
          Cancel reminder
        </AdaptiveMenuItem>
      ) : (
        sentAny && (
          <AdaptiveMenuItem icon="notification" onSelect={() => setReminding(true)}>
            Remind me if no reply…
          </AdaptiveMenuItem>
        )
      )}
      {aiReady && (
        <AdaptiveMenuItem icon="text--short-paragraph" onSelect={() => summary.mutate()}>
          Summarize
        </AdaptiveMenuItem>
      )}
      {!member && (
        <AdaptiveMenuItem icon={teamShare ? "user--multiple" : "user--follow"} onSelect={() => setSharing(true)}>
          {teamShare ? "Shared with teammates…" : "Share with teammates…"}
        </AdaptiveMenuItem>
      )}
      {/* A phone has the sender in the top bar. */}
      {other && !phone && !panelOpen && (
        <AdaptiveMenuItem icon="user--avatar" onSelect={() => showSide("sender")}>
          About {displayName(other)}
        </AdaptiveMenuItem>
      )}
      {unsubscribable && (
        <AdaptiveMenuItem icon="email" onSelect={() => setUnsubscribing(true)}>
          Unsubscribe…
        </AdaptiveMenuItem>
      )}
      {!member && (
        <AdaptiveMenuItem icon="edit" onSelect={() => useUi.getState().openQuickNote({ kind: "thread", id: row.threadId, label: subject })}>
          Quick note about this
        </AdaptiveMenuItem>
      )}
      {fromOther && (
        <>
          <AdaptiveMenuSeparator />
          <AdaptiveMenuGroup label={displayName(fromOther)}>
            <AdaptiveMenuRadioGroup value={row.category ?? "people"} onValueChange={(v) => senderActions.move(fromOther, v as Category)}>
              {CATEGORIES.map((c) => (
                <AdaptiveMenuRadioItem key={c.id} value={c.id}>
                  Always in {c.label}
                </AdaptiveMenuRadioItem>
              ))}
            </AdaptiveMenuRadioGroup>
            <AdaptiveMenuItem icon="new-tab" onSelect={() => newSplit(fromOther)}>
              New split for {senderDomain(fromOther)}
            </AdaptiveMenuItem>
            <AdaptiveMenuItem icon="user--minus" onSelect={() => decide(fromOther, "screened_out")}>
              Keep out sender
            </AdaptiveMenuItem>
            <AdaptiveMenuItem icon="error" variant="destructive" onSelect={() => void block(fromOther)}>
              Block sender
            </AdaptiveMenuItem>
          </AdaptiveMenuGroup>
        </>
      )}
    </>
  )

  const replyField = (
    <Composer
      label={`Reply to ${displayName(replyTo[0] ?? target.from)}`}
      placeholder={`Reply to ${firstName(replyTo[0] ?? target.from)}`}
      value={reply}
      onValueChange={(v) => {
        setReply(v)
        setReplyError(null)
      }}
      onSend={(t) => void sendReply(t)}
      sending={sendingReply}
      // A letter is not a chat line: Return makes a new line, ⌘ or Ctrl + Return sends (brief 4.0), the button always.
      sendKey="mod-enter"
      leadingAction={<IconButton icon="maximize" label="Expand" tooltip="Write it in full" onClick={expand} />}
    />
  )

  // A phone (ADR-0124): Back and the sender in the top bar; the actions in a pill at the foot, beside Reply.
  const archiveLabel = row.archived ? "Move to Inbox" : "Archive"
  const chrome = useMemo(
    () =>
      phone
        ? {
            back: backTo,
            actions: (
              <>
                {team.shown && <IconButton icon="chat" label={team.count > 0 ? `Team, ${team.count} ${team.count === 1 ? "comment" : "comments"}` : "Team"} size="icon-lg" onClick={() => showSide("team")} />}
                {other && <IconButton icon="user--avatar" label={`About ${displayName(other)}`} size="icon-lg" onClick={() => showSide("sender")} />}
              </>
            ),
            fill: (
              <ActionPill label="Conversation">
                <IconButton icon={row.archived ? "reset" : "archive"} label={archiveLabel} size="icon-lg" onClick={() => triage.toggleArchive(row)} />
                <IconButton icon="time" label={snoozed ? "Unsnooze" : "Snooze"} size="icon-lg" aria-pressed={snoozed || undefined} onClick={() => (snoozed ? triage.unsnooze(row) : setSnoozing(true))} />
                <AdaptiveMenu title="More" trigger={<IconButton icon="overflow-menu--horizontal" label="More" size="icon-lg" />}>
                  <AdaptiveMenuItem icon={row.flagged ? "star--filled" : "star"} onSelect={() => triage.toggleFlag(row)}>
                    {row.flagged ? "Unstar" : "Star"}
                  </AdaptiveMenuItem>
                  <AdaptiveMenuItem icon="email--new" onSelect={() => triage.markSeen(row, false)}>
                    Mark unread
                  </AdaptiveMenuItem>
                  <AdaptiveMenuSeparator />
                  {moreItems}
                </AdaptiveMenu>
              </ActionPill>
            ),
            end: <FloatButton label="Reply" icon="reply" size="l" kind="primary" onClick={() => fullReply()} />,
          }
        : null,
    // The chrome is drawn again whenever what it shows changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [phone, row, archiveLabel, snoozed, aiReady, member, teamShare, reminder, sentAny, other, panelOpen, unsubscribable, fromOther, team.shown, team.count, signatures, mailPrefs, subject, backTo],
  )
  usePushedChrome(chrome)

  // A new conversation in the same reader starts with nothing asked of the model.
  useEffect(() => {
    summary.reset()
    replies.reset()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row.threadId])

  const oneMessage = thread.length === 1
  // The newest invitation still waiting for your answer earns a block (brief M5).
  const invitation = thread.findLast((m) => waitsForAnswer(m.invite)) ?? null
  // The facts under the title, in one line (the canvas): how many messages, which account, a reminder set.
  const facts = [
    `${formatListCount(thread.length)} ${oneMessage ? "message" : "messages"}`,
    showAccount && account ? account.displayName : null,
    files.length > 0 ? `${formatListCount(files.length)} ${files.length === 1 ? "file" : "files"}` : null,
    reminder !== null && !due ? `Reminder ${rowTime(reminder, new Date(now * 1000))} if no reply` : null,
  ].filter(Boolean)

  return (
    // The column's height, so the reply field can stand at its foot (the phone keeps the frame's 16 at each side).
    <div className="flex flex-1 flex-col">
      <ColumnHead
        at="detail"
        actions={
          <Toolbar aria-label="Conversation">
            <ToolbarButton icon={row.archived ? "reset" : "archive"} label={archiveLabel} shortcut="E" onClick={() => triage.toggleArchive(row)} />
            {snoozed ? (
              <ToolbarToggle icon="time" label="Unsnooze" pressed onPressedChange={() => triage.unsnooze(row)} />
            ) : (
              <LaterMenu kind="snooze" open={snoozing} onOpenChange={setSnoozing} trigger={<ToolbarButton icon="time" label="Snooze" />} onPick={snooze} />
            )}
            <ToolbarSeparator />
            <ToolbarButton icon="reply" label="Reply" shortcut="R" onClick={() => fullReply()} />
            <ToolbarButton icon="vale--forward" label="Forward" shortcut="F" onClick={() => openComposer(forwardDraft(target))} />
            <AdaptiveMenu title="More" align="end" trigger={<ToolbarButton icon="overflow-menu--horizontal" label="More" />}>
              <AdaptiveMenuItem icon={row.flagged ? "star--filled" : "star"} onSelect={() => triage.toggleFlag(row)}>
                {row.flagged ? "Unstar" : "Star"}
              </AdaptiveMenuItem>
              <AdaptiveMenuItem icon="email--new" onSelect={() => triage.markSeen(row, false)}>
                Mark unread
              </AdaptiveMenuItem>
              <AdaptiveMenuSeparator />
              {moreItems}
            </AdaptiveMenu>
            {(other || team.shown) && (
              <>
                <ToolbarSeparator />
                <ToolbarButton icon="open-panel--right" label={team.shown ? "Side panel" : "Sender panel"} shortcut="⌘." aria-pressed={panelOpen} onClick={() => showSenderPanel(!panelOpen)} />
              </>
            )}
          </Toolbar>
        }
      />
      <article aria-label={subject} className={phone ? "flex flex-1 flex-col gap-6 px-4" : "flex w-full max-w-190 flex-1 flex-col gap-4 px-8 pt-1 pb-5"}>
        <div className="relative flex flex-col gap-1">
          <h2 className="type-title break-words text-foreground">{subject}</h2>
          <div className="flex min-h-6 flex-wrap items-center gap-x-3 gap-y-1">
            <p data-slot="conversation-facts" className="type-caption text-muted-foreground">{facts.join(" · ")}</p>
          </div>
          {/* Menus opened from another menu stand here: snoozing from a phone's More, a reminder from More or the block. */}
          {phone && !snoozed && <LaterMenu kind="snooze" open={snoozing} onOpenChange={setSnoozing} onPick={snooze} />}
          <LaterMenu kind="remind" open={reminding} onOpenChange={setReminding} onPick={remind} />
        </div>

        {/* The notice slot (brief M4, M5): one place under the title. The first thing that applies stands there (the
            Screener's question, then a reminder that came due, then an invitation to answer); a second waiting thing is
            a row under WAITING ON YOU, and the block's title ends // +1. */}
        <NoticeSlot
          screener={screening && fromOther ? <ScreenerNotice name={displayName(fromOther)} onLetIn={() => decide(fromOther, "allowed")} onKeepOut={() => decide(fromOther, "screened_out")} /> : null}
          followUp={due ? { when: longTime(reminder!), done: () => triage.toggleArchive(row), again: () => setReminding(true) } : null}
          invitation={invitation}
        />

        <SummaryCard summary={summary} onClose={summary.reset} />

        {/* No cards: rows and rules. A thread's open messages each start at a rule, as its rows do. */}
        <div className={oneMessage ? "flex flex-col" : "flex flex-col rule-b"}>
          {thread.map((m) => (
            <ThreadMessage
              key={m.id}
              message={m}
              mine={isMine(m, account)}
              alone={oneMessage}
              open={oneMessage || open.has(m.id)}
              onToggle={() => toggle(m.id)}
              now={now}
              // The question is the newest offer's: the message Reply answers.
              onUnsubscribe={m.id === unsubscribable?.id ? () => setUnsubscribing(true) : undefined}
            />
          ))}
        </div>

        {aiReady && replies.isIdle && (
          <div>
            <Button variant="ghost" onClick={() => replies.mutate()}>
              Suggest replies
            </Button>
          </div>
        )}
        <SuggestedRepliesRow replies={replies} onPick={(text) => (phone ? fullReply(text) : setReply(text))} />

        {/* Notes are the gateway owner's; a team member sees nothing about them (brief 4.0). */}
        {!member && <LinkedNotes target={{ kind: "thread", id: row.threadId }} title={subject} />}

        {/* Pinned at the foot of the column (Desktop / 01): the reply field. A phone's Reply opens the full message. */}
        {!phone && (
          <div className="sticky bottom-0 mt-auto flex flex-col gap-2 bg-background pt-2">
            {replyError && (
              <p role="alert" className="type-caption text-destructive">
                {replyError}
              </p>
            )}
            {replyField}
          </div>
        )}
      </article>

      <ShareThreadLayer threadId={row.threadId} subject={subject} open={sharing} onOpenChange={setSharing} />
      {unsubscribable && <UnsubscribeAction message={unsubscribable} button={false} open={unsubscribing} onOpenChange={setUnsubscribing} onArchive={() => !row.archived && triage.toggleArchive(row)} />}
      {confirm.question()}
    </div>
  )
}

/** A reminder that came due: when it was set for, and its two ways out. */
interface FollowUpNotice {
  when: string
  /** DONE: archives the conversation, with UNDO. */
  done: () => void
  /** REMIND AGAIN: the reminder's times. */
  again: () => void
}

/**
 * The notice slot (brief M4, M5; cross-app decisions §2): at most one block. The Screener's question (a calm
 * notice) comes first, then a reminder that came due, then an invitation to answer, each a needs-you block
 * with one solid action. What else waits is a row under WAITING ON YOU, and the block's title ends · +1.
 */
function NoticeSlot({ screener, followUp, invitation }: { screener: ReactNode; followUp: FollowUpNotice | null; invitation: MessageDetail | null }) {
  const waiting = [followUp && ("follow-up" as const), invitation?.invite && ("invite" as const)].filter((w) => !!w)
  const [lead, ...rows] = screener ? [null, ...waiting] : waiting
  if (!screener && !lead) return null
  return (
    <div className="flex flex-col gap-6">
      {screener ??
        (lead === "follow-up" ? (
          <FollowUpBlock notice={followUp!} more={rows.length} />
        ) : (
          <InvitationBlock message={invitation!} invite={invitation!.invite!} more={rows.length} />
        ))}
      {rows.length > 0 && (
        <section aria-label="Waiting on you" className="flex flex-col">
          <SectionHeader title="Waiting on you" count={rows.length} level={3} />
          <ul aria-label="Waiting on you">
            {rows.map((w) => (w === "follow-up" ? <FollowUpRow key={w} notice={followUp!} /> : <InvitationRow key={w} message={invitation!} invite={invitation!.invite!} />))}
          </ul>
        </section>
      )}
    </div>
  )
}

/** NO REPLY YET: a reminder you set has passed with no reply. DONE archives (with UNDO); REMIND AGAIN sets another. */
function FollowUpBlock({ notice, more }: { notice: FollowUpNotice; more: number }) {
  return (
    <NeedsYou
      look="card"
      title="No reply yet"
      more={more || undefined}
      body={`You asked to be reminded ${notice.when}.`}
      announce={false}
      action={
        <Button onClick={notice.done}>
          Done
        </Button>
      }
      secondaryAction={
        <Button variant="secondary" onClick={notice.again}>
          Remind again
        </Button>
      }
    />
  )
}

/** An invitation not answered yet: INVITATION · WED 11.18, what and when, a solid ACCEPT and text MAYBE and DECLINE (Q9: two text actions). */
function InvitationBlock({ message, invite, more }: { message: MessageDetail; invite: Invite; more: number }) {
  const { answer, pending, error } = useInviteAnswer(invite, message.id, message.accountId)
  return (
    <div className="flex flex-col gap-2">
      <NeedsYou
        look="card"
        title={invite.start != null ? `Invitation · ${folio(invite.start)}` : "Invitation"}
        more={more || undefined}
        body={inviteLine(invite)}
        announce={false}
        action={
          <Button loading={pending} onClick={() => void answer("accepted")}>
            Accept
          </Button>
        }
        secondaryActions={[
          <Button key="maybe" variant="secondary" disabled={pending} onClick={() => void answer("tentative")}>
            Maybe
          </Button>,
          <Button key="decline" variant="secondary" disabled={pending} onClick={() => void answer("declined")}>
            Decline
          </Button>,
        ]}
      />
      {error && (
        <p role="alert" className="type-caption text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

/** The reminder as a second waiting thing: "No reply yet", DONE, and REMIND AGAIN in its menu. */
function FollowUpRow({ notice }: { notice: FollowUpNotice }) {
  return (
    <ListRow
      render={<li />}
      size="compact"
      title="No reply yet"
      meta={`Reminder ${notice.when}`}
      metaStyle="plain"
      action={
        <Button variant="secondary" size="sm" onClick={notice.done}>
          Done
        </Button>
      }
      menu={<DropdownMenuItem onClick={notice.again}>Remind again</DropdownMenuItem>}
    />
  )
}

/** The invitation as a second waiting thing: its title and time, and RESPOND, a menu of the three answers. */
function InvitationRow({ message, invite }: { message: MessageDetail; invite: Invite }) {
  const { answer, pending, error } = useInviteAnswer(invite, message.id, message.accountId)
  return (
    <ListRow
      render={<li />}
      size="compact"
      title={invite.title || "(no title)"}
      meta={[invite.start != null && invite.end != null ? inviteTime(invite.start, invite.end, invite.allDay) : null, invite.location].filter(Boolean).join(" · ")}
      metaStyle="plain"
      disabledReason={error ?? undefined}
      action={
        <AdaptiveMenu
          title={`Respond to ${invite.title || "the invitation"}`}
          align="end"
          trigger={
            <Button variant="secondary" size="sm" loading={pending}>
              Respond
            </Button>
          }
        >
          {ANSWERS.map((a) => (
            <AdaptiveMenuItem key={a.value} onSelect={() => void answer(a.value)}>
              {a.verb}
            </AdaptiveMenuItem>
          ))}
        </AdaptiveMenu>
      }
    />
  )
}

/**
 * A Vale share link in the body (brief M5): a Field Row SHARED WITH YOU with its title, and OPEN IN NOTES
 * (a note, ADR-0056) or OPEN IN TEAM (a conversation shared with teammates, ADR-0060). Notes are the gateway
 * owner's, so a team member sees only conversation links (brief 4.0).
 */
function SharedLinks({ text }: { text: string }) {
  const size = useRowSize()
  const member = isMember()
  const add = useAddShared()
  const openTeam = useOpenTeamLink()
  const [busy, setBusy] = useState<string | null>(null)
  const links = shareLinksIn(text).filter((l) => l.kind === "thread" || !member)
  if (!links.length) return null
  const open = (l: ShareLink) => {
    setBusy(l.id)
    void (l.kind === "note" ? add(l) : openTeam(l)).finally(() => setBusy(null))
  }
  return (
    <div className="flex flex-col" role="group" aria-label="Shared with you">
      {links.map((l, i) => (
        <FieldRow
          key={l.id}
          size={size}
          label="Shared with you"
          rule={i === 0 ? "none" : "top"}
          description={l.from ? `From ${l.from}` : undefined}
          action={
            <FieldRowAction loading={busy === l.id} onClick={() => open(l)}>
              {l.kind === "note" ? "Open in Notes" : "Open in Team"}
            </FieldRowAction>
          }
        >
          <FieldRowValue truncate="end">{l.title || (l.kind === "note" ? "A shared note" : "A shared conversation")}</FieldRowValue>
        </FieldRow>
      ))}
    </div>
  )
}

/** The Screener's question in the notice slot (brief M3): a calm notice, not a needs-you. */
function ScreenerNotice({ name, onLetIn, onKeepOut }: { name: string; onLetIn: () => void; onKeepOut: () => void }) {
  return (
    <section aria-label="New sender" className="flex flex-col gap-4">
      <SectionHeader title="New sender" level={3} />
      <p className="type-body text-foreground">Let {name}’s mail into your inbox?</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={onKeepOut}>
          Keep out
        </Button>
        <Button onClick={onLetIn}>Let in</Button>
      </div>
    </section>
  )
}

/** One message's body and what it carries: an invitation, a shared note, the text or HTML, a signature to keep, its files. */
function MessageBody({ message, mine }: { message: MessageDetail; mine: boolean }) {
  const files = message.attachments.filter((a) => !a.inline)
  return (
    <div className="flex flex-col gap-6">
      {message.invite && <InviteCard invite={message.invite} messageId={message.id} accountId={message.accountId} />}
      <SharedLinks text={`${message.bodyText ?? ""}\n${message.bodyHtml ?? ""}`} />
      <div className="max-w-(--c-app-frame-reading)">
        {message.bodyHtml ? <HtmlBody html={message.bodyHtml} from={message.from.email} /> : <div className="type-body break-words whitespace-pre-line text-foreground">{message.bodyText}</div>}
      </div>
      {!mine && <SignatureSuggestion messageId={message.id} />}
      {files.length > 0 && (
        <div role="group" aria-label="Attachments" className="flex flex-wrap gap-2">
          {files.map((f) => (
            <AttachmentFile key={f.id} file={f} />
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * A message in a thread (brief M4). Collapsed, a compact row that opens it (sender, a line of the
 * text, an attachment mark, the time). Open, a head line (the face, the sender, "to …", the date
 * and time, SENT on your own, UNSUBSCRIBE when offered) and the body. Each is a region named for
 * its sender; Enter or Space on the row or the head opens and closes it.
 */
function ThreadMessage({ message, mine, alone, open, onToggle, now, onUnsubscribe }: { message: MessageDetail; mine: boolean; /** The thread's only message: it has no row to close to. */ alone: boolean; open: boolean; onToggle: () => void; now: number; onUnsubscribe?: () => void }) {
  const { data: photos } = useContactPhotos()
  const name = mine ? "Me" : displayName(message.from)
  const hasFiles = message.attachments.some((a) => !a.inline)
  const photo = mine ? undefined : photos?.[message.from.email.trim().toLowerCase()]
  if (!open)
    return (
      // Its face stands under the title's first letter: the row's own inset goes into the margin.
      <div className="-mx-3">
        <ListRow
          render={<section aria-label={`Message from ${name}`} />}
          layout="message"
          size="compact"
          mainRender={<span aria-expanded="false" />}
          onClick={onToggle}
          unread={!message.seen}
          leading={<InitialTile size="s" initials={mine ? "Me" : initials(message.from)} src={photo} />}
          sender={name}
          marks={hasFiles ? <Icon name="attachment" size="sm" label="Has attachments" /> : undefined}
          preview={message.preview}
          time={rowTime(message.date, new Date(now * 1000))}
        />
      </div>
    )
  const head = (
    <>
      <span className="size-8 shrink-0">
        <InitialTile size="fill" initials={mine ? "Me" : initials(message.from)} src={photo} />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="fade-truncate type-ui-emphasis text-foreground">{name}</span>
        <span className="fade-truncate type-caption text-muted-foreground">
          to {message.to.map(displayName).join(", ") || "you"} · {longTime(message.date)}
        </span>
      </span>
    </>
  )
  return (
    <section aria-label={`Message from ${name}`} className={alone ? "flex flex-col gap-4 pb-6" : "flex flex-col gap-4 rule-t pt-4 pb-6"}>
      <div className="flex min-h-8 items-center gap-3">
        {alone ? (
          <div className="flex min-w-0 flex-1 items-center gap-3">{head}</div>
        ) : (
          <button type="button" aria-expanded="true" onClick={onToggle} className="flex min-w-0 flex-1 items-center gap-3 text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
            {head}
          </button>
        )}
        {mine && <Badge>Sent</Badge>}
        {onUnsubscribe && (
          <Button variant="ghost" size="sm" onClick={onUnsubscribe}>
            Unsubscribe
          </Button>
        )}
      </div>
      <MessageBody message={message} mine={mine} />
    </section>
  )
}

