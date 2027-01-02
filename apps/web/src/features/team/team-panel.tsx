import { useQueryClient } from "@tanstack/react-query"
import { useId, useState, type ReactNode } from "react"
import type * as Y from "yjs"

import { Button, FilterChip, Icon, Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue, Skeleton } from "@unicron/ui"
import { getCoreClient, isMember } from "@/core/client"
import { useMe, useMyName, useSharedInbox, useTeamMembers, useThreadShare, useThreadTeam } from "@/core/queries"
import type { TeamThread, ThreadTeam } from "@/core/types"

import { CommentField, CommentList, type CommentItem } from "./comment"
import { useInboxHereNames, useShareHere } from "./here"
import { HereLine } from "./here-tiles"
import { ShareThreadLayer } from "./share-thread-dialog"
import { type TeamComment, addComment, removeComment } from "./team-doc"
import { OwnerFiles, TeammateFiles } from "./team-files"
import { TogetherReply } from "./together-reply"
import { useAnswerTogether } from "./use-answer-together"
import { useTeamDoc } from "./use-team-doc"

/** The panel: what it holds, then the comment field at its foot, which stays in view. */
function Panel({ foot, children }: { foot?: ReactNode; children: ReactNode }) {
  return (
    <>
      <div data-slot="team-panel-body" className="flex flex-1 flex-col gap-5">
        {children}
      </div>
      {foot && <div data-slot="team-panel-foot">{foot}</div>}
    </>
  )
}

/** The comments on a share, as the list draws them. Names are what each person calls themselves, so only your own can be taken back. */
function useShareComments(comments: TeamComment[] | undefined): CommentItem[] {
  const me = useMyName()
  return (comments ?? []).map((c) => ({ ...c, mine: c.author === me, deletable: c.author === me }))
}

/**
 * A shared conversation's panel in Team (ADR-0136), and its sheet on a phone: who is here, the comments,
 * the files, and the comment field. A stopped one is read-only.
 */
export function SharePanel({ share: t, doc, comments, readOnly }: { share: TeamThread; doc: Y.Doc; comments: TeamComment[]; readOnly: boolean }) {
  const me = useMyName()
  const here = useShareHere(readOnly ? null : t.id)
  const items = useShareComments(comments)
  return (
    <Panel foot={!readOnly && <CommentField onAdd={(text) => addComment(doc, me, text)} />}>
      <HereLine names={here} />
      <CommentList comments={items} onDelete={readOnly ? undefined : (id) => removeComment(doc, id)} />
      {!readOnly && (t.role === "owner" && t.threadId ? <OwnerFiles shareId={t.id} threadId={t.threadId} /> : <TeammateFiles shareId={t.id} />)}
    </Panel>
  )
}

/**
 * The team's side of a conversation in your mail (ADR-0136): who answers and the team's comments on a
 * shared inbox (ADR-0063), and the link, its comments, the reply written together and the files on one
 * shared by link (ADR-0060). One with both keeps the two lists apart, because different people read them,
 * and the field says whom it goes to.
 */
export function ConversationTeamPanel({ threadId, subject }: { threadId: string; subject: string }) {
  const inbox = useSharedInbox()
  const { data: share, isLoading } = useThreadShare(threadId)
  const { doc, data } = useTeamDoc(share?.id ?? null)
  const inboxHere = useInboxHereNames(inbox ? threadId : null)
  const shareHere = useShareHere(share?.id ?? null)
  const here = [...new Set([...inboxHere, ...shareHere])]
  const name = useMyName()
  const shareComments = useShareComments(data?.comments)
  const answer = useAnswerTogether(threadId)
  const team = useInboxTeam(threadId, inbox)
  const [to, setTo] = useState<"inbox" | "link">("inbox")
  if (isLoading || (share && !doc))
    return (
      <div role="status" aria-busy="true" aria-label="Opening the team's side" className="h-40 w-full [&>*]:size-full">
        <Skeleton />
      </div>
    )
  const both = inbox && !!share
  const byLink = !!share && !!doc && (!inbox || to === "link")
  return (
    <Panel
      foot={
        <div className="flex flex-col gap-2">
          {both && (
            <div role="group" aria-label="Who reads it" className="flex gap-2">
              <FilterChip active={to === "inbox"} onActiveChange={() => setTo("inbox")}>
                Your team
              </FilterChip>
              <FilterChip active={to === "link"} onActiveChange={() => setTo("link")}>
                People with the link
              </FilterChip>
            </div>
          )}
          <CommentField onAdd={(text) => (byLink ? addComment(doc, name, text) : team.add(text))} />
        </div>
      }
    >
      {inbox && <WhoAnswers team={team} />}
      {share && <LinkLine threadId={threadId} subject={subject} />}
      <HereLine names={here} />
      {inbox && (
        <>
          {both && <h3 className="type-overline text-muted-foreground">Your team</h3>}
          <CommentList comments={team.comments} label={both ? "Your team's comments" : undefined} onDelete={team.remove} />
          {team.error && (
            <p role="alert" className="type-caption text-destructive">
              {team.error}
            </p>
          )}
        </>
      )}
      {share && doc && (
        <>
          {both && <h3 className="type-overline text-muted-foreground">People with the link</h3>}
          <CommentList comments={shareComments} label={both ? "Comments from people with the link" : undefined} onDelete={(id) => removeComment(doc, id)} />
          <TogetherReply doc={doc} from={share.from} onUseReply={(html) => void answer(html)} />
          <OwnerFiles shareId={share.id} threadId={threadId} />
        </>
      )}
    </Panel>
  )
}

/** "Anyone with the link can join", with the way to its link and to stopping it. */
function LinkLine({ threadId, subject }: { threadId: string; subject: string }) {
  const [open, setOpen] = useState(false)
  return (
    <div data-slot="team-link" role="group" aria-label="Shared by link">
      <Icon name="link" size="sm" />
      <span className="min-w-0 flex-1 type-ui text-foreground">Anyone with the link can join</span>
      <Button variant="link" size="sm" onClick={() => setOpen(true)}>
        Sharing
      </Button>
      <ShareThreadLayer threadId={threadId} subject={subject} open={open} onOpenChange={setOpen} />
    </div>
  )
}

/** "Me" and "Nobody" have values of their own; a member is chosen by id. */
const ME = "me"
const NOBODY = "nobody"

/** The shared inbox's side of a conversation: who answers, and the comments. A failed change says so in the server's words. */
function useInboxTeam(threadId: string, on: boolean) {
  const { data: team } = useThreadTeam(on ? threadId : null)
  const me = useMe()
  const qc = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const [assignError, setAssignError] = useState<string | null>(null)
  const key = ["inbox-team", "thread", threadId]
  const act = async (work: () => Promise<ThreadTeam | void>, fail: (message: string | null) => void) => {
    fail(null)
    try {
      const t = await work()
      if (t) qc.setQueryData(key, t)
      else void qc.invalidateQueries({ queryKey: key })
    } catch (e) {
      fail(e instanceof Error ? e.message : String(e))
    }
  }
  return {
    me,
    assignee: team?.assignee ?? null,
    error,
    assignError,
    // The gateway's owner can tidy anyone's; everyone else, their own.
    comments: (team?.comments ?? []).map((c) => ({ ...c, mine: c.authorId === me.id, deletable: c.authorId === me.id || !isMember() })),
    add: (text: string) => act(async () => (await getCoreClient()).addThreadComment(threadId, text, me), setError),
    remove: (id: string) => void act(async () => (await getCoreClient()).removeThreadComment(id, me, !isMember()), setError),
    assign: (to: { id: string; name: string } | null) => void act(async () => (await getCoreClient()).assignThread(threadId, to && { id: to.id, name: to.name }, me), setAssignError),
  }
}

/** Who answers this conversation: you, someone on the team, or nobody yet. */
function WhoAnswers({ team }: { team: ReturnType<typeof useInboxTeam> }) {
  const { data: members = [] } = useTeamMembers()
  const id = useId()
  const { me, assignee } = team
  const others = members.filter((m) => !m.pending && m.id !== me.id)
  const value = !assignee ? NOBODY : assignee.id === me.id ? ME : assignee.id
  const who = !assignee ? "Nobody" : assignee.id === me.id ? `${assignee.name} (you)` : assignee.name
  const names: Record<string, string> = { [ME]: "Me", [NOBODY]: "Nobody", ...Object.fromEntries(others.map((m) => [m.id, m.name])) }
  return (
    <div data-slot="who-answers" className="flex flex-col gap-2">
      <h3 id={id} className="type-overline text-muted-foreground">
        Who answers
      </h3>
      <Select items={names} value={value} onValueChange={(v) => team.assign(v === ME ? me : (others.find((m) => m.id === v) ?? null))}>
        <SelectTrigger aria-labelledby={id}>
          <SelectValue>{() => who}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ME}>Me</SelectItem>
          {others.map((m) => (
            <SelectItem key={m.id} value={m.id}>
              {m.name}
            </SelectItem>
          ))}
          <SelectSeparator />
          <SelectItem value={NOBODY}>Nobody</SelectItem>
        </SelectContent>
      </Select>
      {assignee && assignee.by !== assignee.name && <p className="type-caption text-muted-foreground">{assignee.by} chose {assignee.id === me.id ? "you" : assignee.name.split(" ")[0]}.</p>}
      {team.assignError && (
        <p role="alert" className="type-caption text-destructive">
          {team.assignError}
        </p>
      )}
    </div>
  )
}
