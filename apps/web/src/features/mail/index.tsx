import { useCallback, useEffect, useMemo, useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"

import { factTime, usePlaceStrip, useRefresh, useScreenPlace } from "@/app/screen"
import { checkMail, useStatus } from "@/app/live-status"
import { useSectionSwitcher } from "@/app/places"
import { useSectionBanner, type SectionBanner } from "@/app/section-banner"
import { SectionSwitcher } from "@/app/section-switcher"
import { pendingJump, useUi } from "@/app/ui-store"
import { vertical } from "@/app/verticals"
import {
  AdaptiveMenu,
  AdaptiveMenuItem,
  AdaptiveMenuRadioGroup,
  AdaptiveMenuRadioItem,
  AdaptiveMenuSeparator,
  Button,
  EmptyState,
  Icon,
  IconButton,
  NeedsYou,
  SectionHeader,
  formatListCount,
  useAppFrame,
  type PageHeadSwipe,
} from "@unicron/ui"
import { LoadState } from "@/components/load-state"
import { useConfirm } from "@/lib/confirm"
import { leaveThen } from "@/lib/leave-guard"
import { ColumnHead } from "@/components/column-head"
import { MasterDetail } from "@/components/master-detail"
import { ScreenHead } from "@/components/page"
import { VirtualList } from "@/components/virtual-list"
import { getCoreClient } from "@/core/client"
import { useCore, useInboxOverview, useMe, useMessagePages, useSplits, useSwipeActions, useThread } from "@/core/queries"
import type { Category, Lane, MessageSummary } from "@/core/types"

import { useTriage } from "./actions"
import { useMarkRead } from "./use-mark-read"
import { useNowSecs } from "@/hooks/use-now"
import { useOnline } from "@/hooks/use-online"
import { startFirstRun } from "@/features/onboarding/start-add-account"

import { ConversationView } from "./conversation-view"
import { CATEGORIES, FILTERS, LANES, type MailTab } from "./lanes"
import { MailNav } from "./mail-nav"
import { useSenderActions } from "./sender-actions"
import { editFailed, markFailedSeen, useFailedSends } from "./outbox"
import { OutboxList, OutboxMessage } from "./scheduled-list"
import { SenderPanelSlot } from "./sender-profile"
import { TeamHeadAction, TeamList, TeamPanelSlot, TeamThreadView } from "../team/team-view"
import { InboxChips, NewsletterBundle, ScreenerPointer } from "./splits"
import { useMailChoices } from "./choices"
import { useWaitingOnYou } from "./waiting-on-you"
import { LaneConversation, LoadingRows, SnoozedBeside } from "./lane-list"
import { useSnoozed } from "./use-snoozed"
import { ScreenerCards, ScreenerEmpty } from "./screener"
import { useMailVerbs } from "./vocabulary"
import { useMailPlace } from "./use-mail-place"
import { useMailShortcuts } from "./use-shortcuts"

export function MailView() {
  // Mail's place (ADR-0084): the lane and the account, in the UI store, so the sidebar, the page head's
  // sheet and the command menu all switch them. A lane or an account that is gone falls back to the first.
  const { tab, account, accounts, waiting } = useMailPlace()
  const accountId = account?.id ?? null
  const phone = useAppFrame().phone
  const lane: Lane = tab === "scheduled" || tab === "team" || tab === "mine" ? "inbox" : tab
  // A shared inbox (ADR-0063): "Assigned to me" lists what is yours.
  const me = useMe()
  // Mail → Team (ADR-0060): shared conversations open in their own view.
  const teamOpen = useUi((s) => s.teamOpen)
  const setTeamOpen = useUi((s) => s.setTeamOpen)
  // People / Updates / Newsletters chips filter the inbox.
  const category = useUi((s) => s.mailCategory)
  const setCategory = useUi((s) => s.setMailCategory)
  const split = useUi((s) => s.mailSplit)
  const senderActions = useSenderActions()
  const { data: splits = [] } = useSplits()
  const now = useNowSecs()
  // Selection is a conversation. The row is remembered so the reader stays
  // open when the row leaves the current lane (e.g. read mail in "Unread").
  const [selected, setSelected] = useState<MessageSummary | null>(() => pendingJump("thread")?.row ?? null)
  useEffect(() => void useUi.getState().takeJump("thread"), [])
  // Another lane or account, picked in the nav: what was open belongs to the place left behind.
  const placeKey = `${tab}/${accountId ?? ""}`
  const [placeSeen, setPlaceSeen] = useState(placeKey)
  if (placeSeen !== placeKey) {
    setPlaceSeen(placeKey)
    setSelected(null)
  }
  // A jump while Mail is already open (a result from the search dialog) opens that conversation, in whatever place the jump left.
  useEffect(
    () =>
      useUi.subscribe((s) => {
        if (s.jump?.kind !== "thread") return
        const row = s.jump.row
        setPlaceSeen(`${s.mailTab}/${s.mailAccount ?? ""}`)
        if (row) setSelected(row)
        s.takeJump("thread")
      }),
    [],
  )
  const selectedId = selected?.threadId ?? null
  // The Outbox's open message (ADR-0095): an outbox item, not a conversation.
  const [outboxOpen, setOutboxOpen] = useState<string | null>(null)
  if (placeSeen !== placeKey && outboxOpen) setOutboxOpen(null)
  const { failed, unseen } = useFailedSends()
  // Opening the Outbox counts as seeing what failed: the banner, its toast and the critical tone go (brief M7).
  const failedIds = failed.map((i) => i.id).join(" ")
  useEffect(() => {
    if (tab === "scheduled" && failedIds) markFailedSeen(failedIds.split(" "))
  }, [tab, failedIds])

  const { data: core } = useCore()
  // All of the inbox (no chip) folds newsletters into the bundle row. Searching a lane is Search's (ADR-0085).
  const choices = useMailChoices()
  const bundling = choices.bundle && tab === "inbox" && !category && !split
  const { data: pages, isPending, error: readError, refetch, isRefetching, hasNextPage, isFetchingNextPage, fetchNextPage } = useMessagePages({
    lane,
    accountId,
    search: null,
    category: tab === "inbox" ? category : null,
    split: tab === "inbox" ? split : null,
    bundle: bundling,
    assignedTo: tab === "mine" ? me.id : null,
  })
  const { data: thread } = useThread(selectedId)
  const { data: overview } = useInboxOverview(accountId)
  const openComposer = useUi((s) => s.openComposer)
  // A check the person asks for is live status while it runs (ADR-0086).
  const checking = useStatus((s) => s.checking > 0)
  const triage = useTriage(() => setSelected(null))
  const waitingOnYou = useWaitingOnYou()
  const verb = useMailVerbs(triage, senderActions)
  const { data: swipes = { right: "read", rightLong: "none", left: "archive", leftLong: "none" } } = useSwipeActions()
  const markSeen = triage.markSeen

  const list = useMemo(() => pages?.pages.flat() ?? [], [pages])
  const loadMore = () => hasNextPage && !isFetchingNextPage && void fetchNextPage()
  const row = list.find((m) => m.threadId === selectedId) ?? selected ?? undefined
  // A reply typed in the open conversation asks before another row or Back drops it (ADR-0092).
  const select = (id: string | null) => leaveThen(() => setSelected(id ? (list.find((m) => m.threadId === id) ?? null) : null))

  // Opening a conversation reads it, once (ADR-0055).
  useMarkRead(row, thread, markSeen)

  const multiAccount = accounts.length > 1
  const laneInfo = LANES.find((l) => l.id === tab)!
  // An empty Inbox says when snoozed mail comes back (Mobile / 06), and a desktop lists it beside (Desktop / 04).
  const snoozed = useSnoozed(accountId)
  const inboxZero = tab === "inbox" && !category && !split

  // What the shell says about this screen (ADR-0083): the place, the newest
  // conversation for the phone's scrolled strip, and when mail last arrived.
  // The Screener says how many senders wait, a real count (brief M3): `SCREENER · 03 WAITING`.
  const facts = [
    tab === "screener" && waiting > 0 && !phone ? `${formatListCount(waiting)} waiting` : null,
    // Team is not per account: what is shared is listed whichever account it came to.
    tab === "team" ? null : account ? account.displayName : multiAccount && tab !== "screener" ? "All accounts" : null,
  ].filter((part): part is string => !!part)
  const subline = facts.join(" · ") || null
  const where = [laneInfo.label, ...facts].join(" · ")
  // A long list by day: Today, then Earlier (the canvas). Snoozed and Waiting run by when they come back, so they have none.
  const dayHeads = useMemo(() => {
    const heads = new Map<string, string>()
    if (tab === "snoozed" || tab === "waiting" || !list.length) return heads
    const day = new Date(now * 1000).toDateString()
    // A reminder that came due leads the Inbox whenever its mail came: it is today's.
    const today = (m: MessageSummary) => (m.followUpAt != null && m.followUpAt <= now) || new Date(m.sortAt * 1000).toDateString() === day
    const earlier = list.findIndex((m) => !today(m))
    if (earlier !== 0) heads.set(list[0]!.threadId, "Today")
    if (earlier >= 0) heads.set(list[earlier]!.threadId, "Earlier")
    return heads
  }, [list, now, tab])
  useScreenPlace(laneInfo.label)
  usePlaceStrip(where, tab === "scheduled" || tab === "team" ? null : (list[0]?.subject ?? null))
  // Pull to refresh, and a second tap on Mail's tab: the core checks the servers, and the lists are read again (app/status.tsx).
  useRefresh(checkMail)

  // The page head is the way to the folders and accounts wherever the sidebar does not list them (brief X1).
  // A sideways swipe on it steps the account: All, then each (brief 3.6).
  const stepAccount = useCallback(
    (direction: PageHeadSwipe) => {
      const ids = [null, ...accounts.map((a) => a.id)]
      const at = ids.indexOf(accountId)
      useUi.getState().setMailAccount(ids[(at + (direction === "next" ? 1 : -1) + ids.length) % ids.length] ?? null)
    },
    [accounts, accountId],
  )
  const accountName = account ? account.displayName : multiAccount ? "All accounts" : null
  // After the title, which the head says first: "Today, Personal. Change folder or account." on the page head,
  // and "Inbox, Personal. Change folder or account." on the small title it collapses to.
  const switching = useSectionSwitcher(`${accountName ? `${accountName}. ` : ""}${multiAccount ? "Change folder or account." : "Change folder."}`, multiAccount ? stepAccount : undefined)

  // An account that stopped syncing is Mail's banner (ADR-0086, ADR-0113; Mobile / 07, Desktop / 05): the first one,
  // in the server's words, with when its mail stops. An account signed in with the provider signs in again from the
  // banner, through the core's reauth; any other opens Accounts, where its password is.
  const failing = accounts.find((a) => a.lastError)
  const stops = failing?.lastSync ? factTime(failing.lastSync) : null
  const qc = useQueryClient()
  const reauth = useMutation({
    mutationFn: async (id: string) => (await getCoreClient()).reauthOAuthAccount(id),
    onSuccess: () => void qc.invalidateQueries(),
  })
  const reauthError = reauth.error ? reauth.error.message : null
  const syncBanner = useMemo<SectionBanner | null>(() => {
    if (!failing?.lastError) return null
    const signIn = !!failing.oauth
    return {
      title: `${failing.displayName} account stopped syncing`,
      // A failed sign-in says so in the server's words, beside the button (cross-app decisions §9).
      body: reauthError ?? [failing.lastError, stops && `${failing.displayName} mail stops at ${stops}.`].filter(Boolean).join(" "),
      action: signIn
        ? { label: "Sign in", loading: reauth.isPending, onClick: () => reauth.mutate(failing.id) }
        : { label: "Open accounts", onClick: () => useUi.getState().openSettings("accounts") },
    }
    // reauth.mutate is stable; the banner changes only with what it says.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [failing?.id, failing?.displayName, failing?.lastError, failing?.oauth, stops, reauthError, reauth.isPending])
  // A send that failed and has not been seen (brief M7, X4): the first in its own words with EDIT, or how many with OPEN OUTBOX.
  const notSent = unseen[0]
  const notSentCount = unseen.length
  const failBanner = useMemo<SectionBanner | null>(() => {
    if (!notSent) return null
    if (notSentCount > 1) return { title: `${formatListCount(notSentCount)} messages not sent`, action: { label: "Open Outbox", onClick: () => useUi.getState().showMailTab("scheduled") } }
    return { title: `Not sent: ${notSent.draft.subject.trim() || "message"}`, body: notSent.error ?? undefined, action: { label: "Edit", onClick: () => editFailed(notSent) } }
  }, [notSent, notSentCount])
  // One banner per section.
  // No network comes before both: it may be why, and it passes by itself (ADR-0138).
  const online = useOnline()
  const offBanner = useMemo<SectionBanner | null>(
    () => (online ? null : { tone: "warning", body: phone ? "You’re offline. Mail you write waits in the Outbox." : "You’re offline. Mail you write waits in the Outbox and goes when you’re back." }),
    [online, phone],
  )
  useSectionBanner("mail", offBanner ?? syncBanner ?? failBanner)
  const confirm = useConfirm()
  const keepAllOut = () =>
    void confirm.ask({
      title: account ? `Keep out everyone waiting in ${account.displayName}?` : waiting === 1 ? "Keep this sender out?" : `Keep all ${waiting} senders out?`,
      description: "Their mail goes to Archive, and so does anything they send later.",
      confirmLabel: "Keep all out",
      tone: "default",
      run: () => senderActions.keepAllOut(accountId),
    })

  useMailShortcuts({
    list,
    selectedId,
    select,
    compose: () => openComposer({ accountId: accountId ?? accounts[0]?.id }),
    triage,
    selected: row,
    verb,
  })

  const switcherLayer = (
    <SectionSwitcher state={switching} title="Mail">
      <MailNav more={switching.sheet} />
    </SectionSwitcher>
  )
  // The Inbox's filters (brief M2): All, the categories and the splits, one choice at a time.
  const chips = tab === "inbox" && accounts.length > 0 && <InboxChips accountId={accountId} onPick={() => setSelected(null)} />
  // The Screener and the Outbox are pages of cards, over the whole width until one opens (ADR-0138).
  const page = tab === "screener" || tab === "scheduled"
  const empty = list.length === 0
  return (
    <>
      <MasterDetail
        section="Mail"
        listFills={page}
        onBack={() => (tab === "team" ? setTeamOpen(null) : tab === "scheduled" ? setOutboxOpen(null) : leaveThen(() => setSelected(null)))}
        onRoot={() => {
          useUi.getState().showMailTab("inbox")
          setTeamOpen(null)
          setSelected(null)
        }}
        header={
          <ScreenHead
            // All accounts is the rule, so only what narrows the list is said (the canvas draws none).
            overline={subline === "All accounts" ? undefined : (subline ?? undefined)}
            title={laneInfo.label}
            switcher={switching.switcher}
            actions={
              tab === "team" ? (
                <TeamHeadAction />
              ) : core?.kind === "native" && (
                <Button variant="ghost" size="icon" aria-label="Check for new mail" onClick={() => void checkMail()} disabled={checking}>
                  <Icon name="renew" className={checking ? "animate-spin" : undefined} />
                </Button>
              )
            }
            below={
              <div className="flex flex-col gap-3">
                {switcherLayer}
                {chips}
              </div>
            }
          />
        }
        listHead={
          <>
            <ColumnHead at="list" title={laneInfo.label} sub={subline} switcher={switching.switcher} alone={tab === "screener"} actions={
              tab === "team" ? (
                <TeamHeadAction />
              ) : tab === "screener" ? (
                waiting > 0 && (
                  <Button variant="ghost" size="sm" onClick={keepAllOut}>
                    Keep all out
                  </Button>
                )
              ) : tab === "scheduled" ? null : (
                <ListActions tab={tab} />
              )
            } />
            {switcherLayer}
            {chips && <div className="px-4 pb-2.5">{chips}</div>}
          </>
        }
        list={
          tab === "scheduled" ? (
            <OutboxList accountId={accountId} selectedId={outboxOpen} onOpen={setOutboxOpen} />
          ) : tab === "team" ? (
            <TeamList />
          ) : accounts.length === 0 && !isPending ? (
            <EmptyState
              icon="email"
              title="No account yet"
              body="Add one to read and send mail here."
              actionLabel="Add account"
              onAction={startFirstRun}
            />
          ) : isPending ? (
            <LoadingRows count={8} label={`Loading ${laneInfo.label}`} />
          ) : (
            <LoadState place={laneInfo.label} overline={laneInfo.label} error={readError} hasData={list.length > 0} onRetry={() => void refetch()} retrying={isRefetching}>
              {/* What waits on you and can wait, as the block on Mail's home screen (cross-app settlement): conversations a
                  reminder brought back with no reply yet. Hidden while one is open beside the list, which has its own block. */}
              {choices.noReply && tab === "inbox" && !category && !split && !selected && waitingOnYou.length > 0 && (
                <div className={phone ? "px-4 pt-1 pb-2.5" : "px-2 pb-2.5"} data-role="waiting-on-you">
                  <NeedsYou
                    look="card"
                    title="No reply yet"
                    more={waitingOnYou.length > 1 ? waitingOnYou.length - 1 : undefined}
                    body={broughtBack(waitingOnYou)}
                    announce={false}
                    action={
                      <Button onClick={() => leaveThen(() => setSelected(waitingOnYou[0]!))}>
                        Open
                      </Button>
                    }
                  />
                </div>
              )}
              {/* Above the first conversation, at most two compact rows (brief M1): the Screener where the sidebar can't say it, and the newsletters. */}
              {tab === "inbox" && !category && !split && waiting > 0 && switching.switcher && (
                <ScreenerPointer waiting={waiting} onOpen={() => useUi.getState().setMailTab("screener")} />
              )}
              {bundling && <NewsletterBundle accountId={accountId} now={now} onOpen={() => (setCategory("newsletters"), setSelected(null))} />}
              {list.length === 0 && !(bundling && overview?.bundle) ? (
                tab === "screener" ? (
                  <ScreenerEmpty />
                ) : inboxZero ? (
                  <EmptyState title="All done" body={snoozed[0]?.snoozedUntil ? `Snoozed mail comes back ${comesBack(snoozed[0].snoozedUntil, now)}.` : "New mail shows up here."} />
                ) : (
                  <EmptyState {...emptyCopy(tab === "inbox" ? category : null, tab, tab === "inbox" ? splits.find((s) => s.id === split)?.name : undefined)} />
                )
              ) : tab === "screener" ? (
                <ScreenerCards
                  rows={list}
                  now={now}
                  selectedId={selectedId}
                  onOpen={(m) => leaveThen(() => setSelected(m))}
                  senders={senderActions}
                  onMore={hasNextPage && !isFetchingNextPage ? () => void fetchNextPage() : undefined}
                  onKeepAllOut={keepAllOut}
                />
              ) : (
                <VirtualList
                  items={list}
                  itemKey={(m) => m.threadId}
                  // The rows' own heights (brief M1): 120 with a two-line preview, 100 with one or none.
                  estimate={(m) => (m.preview.length > 48 ? 120 : 100)}
                  onEnd={loadMore}
                  label={laneInfo.label}
                  render={(m) => (
                    <>
                      {dayHeads.has(m.threadId) && (
                        <div className="px-3">
                          <SectionHeader title={dayHeads.get(m.threadId)} />
                        </div>
                      )}
                      <LaneConversation
                        message={m}
                        lane={lane}
                        now={now}
                        selected={m.threadId === selectedId}
                        onOpen={() => leaveThen(() => setSelected(m))}
                        swipes={swipes}
                        triage={triage}
                        verb={verb}
                      />
                    </>
                  )}
                />
              )}
              {isFetchingNextPage && <LoadingRows count={3} label={`Loading more of ${laneInfo.label}`} />}
            </LoadState>
          )
        }
        pick={
          failing && stops
            ? `${failing.displayName} mail stops at ${stops}. Pick a conversation to see it here.`
            : tab === "scheduled"
              ? "Pick a message to see it here."
              : vertical("mail").pick
        }
        idle={
          inboxZero && list.length === 0 && !isPending && accounts.length > 0 ? (
            snoozed.length > 0 ? <SnoozedBeside accountId={accountId} now={now} selectedId={selectedId} onOpen={setSelected} /> : <></>
          ) : tab !== "team" && empty ? (
            // Nothing to pick from: the column says nothing.
            <></>
          ) : undefined
        }
        side={tab === "team" ? teamOpen && <TeamPanelSlot key={teamOpen} id={teamOpen} /> : <SenderPanelSlot />}
        detail={
          tab === "team" ? (
            teamOpen && <TeamThreadView key={teamOpen} id={teamOpen} />
          ) : tab === "scheduled" ? (
            outboxOpen && <OutboxMessage key={outboxOpen} id={outboxOpen} onGone={() => setOutboxOpen(null)} />
          ) : selectedId && (
            <ConversationView
              key={selectedId}
              row={row}
              thread={thread}
              account={accounts.find((a) => a.id === row?.accountId)}
              showAccount={multiAccount}
              triage={triage}
              screening={tab === "screener"}
              onLeave={() => setSelected(null)}
              onOpenThread={setSelected}
              backTo={laneInfo.label}
            />
          )
        }
      />
      {confirm.question()}
    </>
  )
}

/** "Reminders brought back Contractor quote and Passport renewal.": what the block on the Inbox says (the canvas). */
function broughtBack(waiting: MessageSummary[]) {
  const names = waiting.slice(0, 2).map((m) => m.subject || "(no subject)")
  const rest = waiting.length - names.length
  return `${waiting.length === 1 ? "A reminder" : "Reminders"} brought back ${rest > 0 ? `${names.join(", ")}, and ${rest} more` : names.join(" and ")}.`
}

/** "at 8:00 AM tomorrow": when snoozed mail comes back, as a sentence says it, in the device's format. */
function comesBack(at: number, now: number) {
  const d = new Date(at * 1000)
  const today = new Date(now * 1000)
  const days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) / 86_400_000)
  const time = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
  if (days <= 0) return `at ${time}`
  if (days === 1) return `at ${time} tomorrow`
  return `at ${time} on ${d.toLocaleDateString(undefined, days < 7 ? { weekday: "long" } : { weekday: "long", month: "long", day: "numeric" })}`
}

/** A lane's empty state: what there is none of, and a line on how mail gets here where that isn't plain. */
function emptyCopy(category: Category | null, tab: string, split?: string): { title: string; body?: string } {
  if (split) return { title: `Nothing in ${split}`, body: "Mail that matches it shows up here." }
  if (category) return { title: CATEGORIES.find((x) => x.id === category)!.empty }
  const copy: Record<string, { title: string; body?: string }> = {
    unread: { title: "Nothing unread" },
    starred: { title: "Nothing starred", body: "Star mail to keep it close." },
    snoozed: { title: "Nothing snoozed", body: "Snoozed mail waits here until it’s time." },
    waiting: { title: "Not waiting on anyone", body: "Set a reminder when you send." },
    sent: { title: "Nothing sent yet", body: "Mail you send shows up here." },
    archive: { title: "Nothing archived" },
    mine: { title: "Nothing is yours", body: "Conversations you take show up here." },
  }
  return copy[tab] ?? { title: "Nothing here" }
}

/** The list header's two controls (ADR-0123): Filter, and More with what the whole list can do. */
function ListActions({ tab }: { tab: MailTab }) {
  const { data: core } = useCore()
  const checking = useStatus((s) => s.checking > 0)
  const show = (id: string) => useUi.getState().setMailTab(id as MailTab)
  const filtered = FILTERS.includes(tab)
  const frame = useAppFrame()
  const collapsed = useUi((s) => s.sidebarCollapsed)
  const openSplitEditor = useUi((s) => s.openSplitEditor)
  const split = useUi((s) => s.mailSplit)
  const { data: splits } = useSplits()
  const open = tab === "inbox" && split ? splits?.find((s) => s.id === split) : undefined
  return (
    <>
      <AdaptiveMenu title="Filter" align="end" trigger={<IconButton icon="filter" label="Filter" size="icon-sm" aria-pressed={filtered} />}>
        <AdaptiveMenuRadioGroup value={filtered ? tab : "inbox"} onValueChange={show}>
          <AdaptiveMenuRadioItem value="inbox">All of the Inbox</AdaptiveMenuRadioItem>
          {FILTERS.map((id) => (
            <AdaptiveMenuRadioItem key={id} value={id}>
              {LANES.find((l) => l.id === id)!.label}
            </AdaptiveMenuRadioItem>
          ))}
        </AdaptiveMenuRadioGroup>
      </AdaptiveMenu>
      <AdaptiveMenu title="More" align="end" trigger={<IconButton icon="overflow-menu--horizontal" label="List options" size="icon-sm" />}>
        {core?.kind === "native" && (
          <AdaptiveMenuItem icon="renew" disabled={checking} onSelect={() => void checkMail()}>
            Check for new mail
          </AdaptiveMenuItem>
        )}
        <AdaptiveMenuItem icon="add" onSelect={() => openSplitEditor({ initial: {} })}>
          New split…
        </AdaptiveMenuItem>
        {open && (
          <AdaptiveMenuItem icon="edit" onSelect={() => openSplitEditor({ id: open.id, initial: open })}>
            Edit split…
          </AdaptiveMenuItem>
        )}
        {frame.layout === "expanded" && !collapsed && !frame.sidebarRail && (
          <>
            <AdaptiveMenuSeparator />
            <AdaptiveMenuItem icon="open-panel--left" onSelect={() => useUi.getState().setSidebarCollapsed(true)}>
              Hide sidebar
            </AdaptiveMenuItem>
          </>
        )}
      </AdaptiveMenu>
    </>
  )
}
