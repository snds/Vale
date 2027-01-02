import type { ContactSummary } from "@/core/types"

/** As the core compares them when it merges: an address in any case, a number by its digits. */
const email = (v: string) => v.trim().toLowerCase()
const number = (v: string) => v.replace(/\D/g, "").slice(-10)

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** What the merged card holds: every address and number in the set, each once. */
export function keeps(group: ContactSummary[]) {
  const emails = new Set(group.flatMap((c) => c.emails.map((e) => email(e.value)))).size
  const phones = new Set(group.flatMap((c) => c.phones.map((p) => number(p.value)))).size
  const parts = [emails && count(emails, "email"), phones && count(phones, "phone")].filter(Boolean)
  return parts.length ? `Keeps ${parts.join(", ")}` : "Keeps the name and company"
}

const list = (words: string[]) => (words.length < 2 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`)

/** What a merge does, in words: what the kept card gets, from whom, and where the others go. */
export function afterMerge(kept: ContactSummary, others: ContactSummary[]) {
  const have = new Set([...kept.emails.map((e) => email(e.value)), ...kept.phones.map((p) => number(p.value))])
  const fresh = (values: string[]) => new Set(values.filter((v) => !have.has(v))).size
  const emails = fresh(others.flatMap((c) => c.emails.map((e) => email(e.value))))
  const phones = fresh(others.flatMap((c) => c.phones.map((p) => number(p.value))))
  const org = !kept.org && others.some((c) => c.org)
  const gets = [
    emails === 1 ? "the email address" : emails ? count(emails, "email address", "email addresses") : null,
    phones === 1 ? "the phone number" : phones ? count(phones, "phone number") : null,
    org ? "the company" : null,
  ].filter((w): w is string => !!w)
  const from = others.length === 1 ? others[0]!.fullName : "the others"
  const first = gets.length ? `${kept.fullName} gets ${list(gets)} from ${from}${from.endsWith(".") ? "" : "."}` : `${kept.fullName} has everything already.`
  return `${first} ${others.length === 1 ? "The other card goes" : "The other cards go"} to Recently deleted for 30 days.`
}
