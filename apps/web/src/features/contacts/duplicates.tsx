import { useState } from "react"

import { useUi } from "@/app/ui-store"
import { Button, EmptyState, RadioGroup, RadioGroupItem, Skeleton, toast, useAppFrame } from "@unicron/ui"
import { useAccounts, useCollections, useDuplicates, usePimAction } from "@/core/queries"
import type { Account, Collection, ContactSummary } from "@/core/types"
import { useConfirm } from "@/lib/confirm"

import { afterMerge, keeps } from "./merge-words"

/**
 * The card to keep at first: the fullest name ("Ana Duarte", not "Ana D."), since the kept card keeps its
 * name; then the one with most emails and phones, then a company. The others' details join it either way.
 */
const fullest = (g: ContactSummary[]) =>
  [...g].sort(
    (a, b) =>
      b.fullName.trim().length - a.fullName.trim().length ||
      b.emails.length + b.phones.length - (a.emails.length + a.phones.length) ||
      Number(!!b.org) - Number(!!a.org),
  )[0]!

/** The address book a card lives in, as the list's rows name it. */
function bookOf(books: Collection[], accounts: Account[], id: string) {
  const b = books.find((x) => x.id === id)
  return accounts.find((a) => a.id === b?.accountId)?.displayName ?? (b?.accountId ? b.name : "On this device")
}

/**
 * One set (ADR-0139): the person's name over a card. Each row is a card with its real addresses and
 * numbers and its address book, and the radio says which to keep; under them what the kept card will
 * hold, "Not the same", and Merge, which asks.
 */
function DuplicateSet({ group }: { group: ContactSummary[] }) {
  const phone = useAppFrame().phone
  const { data: books = [] } = useCollections("contacts")
  const { data: accounts = [] } = useAccounts()
  const [keep, setKeep] = useState(() => fullest(group).id)
  const merge = usePimAction((c, args: { primary: string; others: string[] }) => c.mergeContacts(args.primary, args.others))
  const tell = usePimAction((c, apart: boolean) =>
    c.setContactsApart(
      group.map((g) => g.id),
      apart,
    ),
  )
  const confirm = useConfirm()
  const kept = group.find((g) => g.id === keep) ?? group[0]!
  const others = group.filter((g) => g.id !== kept.id)
  // The set is named by its fullest name, whichever card is kept.
  const [name] = useState(() => fullest(group).fullName)
  const run = async () => {
    let merged: ContactSummary | null = null
    const yes = await confirm.ask({
      title: `Merge into ${kept.fullName}?`,
      description: afterMerge(kept, others),
      confirmLabel: "Merge",
      tone: "default",
      run: async () => {
        merged = await merge.mutateAsync({ primary: kept.id, others: others.map((g) => g.id) })
      },
    })
    const done = merged as ContactSummary | null
    if (!yes || !done) return
    toast.success(`Merged into ${done.fullName}`, { action: { label: "Open", onClick: () => useUi.getState().jumpTo({ kind: "contact", id: done.id }) } })
  }
  const notTheSame = async () => {
    try {
      await tell.mutateAsync(true)
      toast("Kept apart", { action: { label: "Undo", onClick: () => void tell.mutateAsync(false).catch((e) => toast.error(String(e))) } })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    }
  }
  return (
    <section className="flex flex-col gap-2" aria-label={name}>
      <h2 className="px-1 type-overline text-text-secondary">{name}</h2>
      <div className="contact-card">
        <RadioGroup aria-label="Keep which?" value={keep} onValueChange={(v) => setKeep(String(v))}>
          {group.map((c) => {
            const reach = [...c.emails.map((e) => e.value), ...c.phones.map((p) => p.value)].join(", ") || c.org || "No email or phone"
            return (
              // The whole row is the radio's label, so a press on the name picks it too.
              <label key={c.id} className="contact-row">
                <RadioGroupItem value={c.id} />
                <span className="contact-row-words">
                  <span className="contact-row-name">{c.fullName}</span>
                  <span className="contact-row-hint">{`${reach} · ${bookOf(books, accounts, c.bookId)}`}</span>
                </span>
              </label>
            )
          })}
        </RadioGroup>
        <div className="contact-row contact-row-foot">
          <p className="contact-row-hint">{keeps(group)}</p>
          <Button variant="ghost" size={phone ? "default" : "sm"} loading={tell.isPending} onClick={() => void notTheSame()}>
            Not the same
          </Button>
          <Button size={phone ? "default" : "sm"} onClick={() => void run()} loading={merge.isPending}>
            Merge
          </Button>
        </div>
      </div>
      {confirm.question()}
    </section>
  )
}

/** Possible duplicates: cards that share an email, a phone number or a full name, a set after another. */
export function DuplicatesPane() {
  const { data: groups = [], isPending } = useDuplicates()
  if (isPending)
    return (
      <div className="contact-page" aria-hidden data-slot="duplicates-loading">
        <Skeleton variant="row" />
        <Skeleton variant="row" />
        <Skeleton variant="row" />
      </div>
    )
  if (groups.length === 0) return <EmptyState title="No duplicates" body="Every card is someone else." />
  return (
    <div className="contact-page" data-slot="duplicates">
      <p className="px-1 type-caption text-muted-foreground">Pick the one to keep. The rest is added to it.</p>
      {groups.map((g) => (
        <DuplicateSet key={g.map((c) => c.id).join()} group={g} />
      ))}
    </div>
  )
}
