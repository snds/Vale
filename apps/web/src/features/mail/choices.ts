import { create } from "zustand"

/**
 * Settings › Mail's choices that this device keeps (ADR-0128), as it keeps the theme: the core has no
 * place for them, and each only changes what this app draws or what it asks the core for.
 */
export interface MailChoices {
  /** The Inbox folds its newsletters into one row. */
  bundle: boolean
  /** The Inbox shows, above the list, what a reminder brought back with no reply yet. */
  noReply: boolean
  /** How long a sent message can be taken back, in seconds. */
  undoSeconds: number
  /** The account a new message starts from; null, or an account since removed, is the first. */
  accountId: string | null
}

export const MAIL_CHOICES_KEY = "vale.mail.choices"
export const UNDO_CHOICES = [5, 10, 20, 30]
const DEFAULTS: MailChoices = { bundle: true, noReply: true, undoSeconds: 10, accountId: null }

/** What is stored, one field at a time: a value that is not one of ours falls back to the default. */
export function readMailChoices(stored: string | null): MailChoices {
  try {
    const v = JSON.parse(stored ?? "{}") as Partial<Record<keyof MailChoices, unknown>> | null
    return {
      bundle: typeof v?.bundle === "boolean" ? v.bundle : DEFAULTS.bundle,
      noReply: typeof v?.noReply === "boolean" ? v.noReply : DEFAULTS.noReply,
      undoSeconds: UNDO_CHOICES.includes(v?.undoSeconds as number) ? (v!.undoSeconds as number) : DEFAULTS.undoSeconds,
      accountId: typeof v?.accountId === "string" ? v.accountId : null,
    }
  } catch {
    return DEFAULTS
  }
}

function stored(): string | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage.getItem(MAIL_CHOICES_KEY)
  } catch {
    return null
  }
}

export const useMailChoices = create<MailChoices>(() => readMailChoices(stored()))

export function setMailChoice(change: Partial<MailChoices>) {
  useMailChoices.setState(change)
  try {
    localStorage.setItem(MAIL_CHOICES_KEY, JSON.stringify(useMailChoices.getState()))
  } catch {
    // A browser that keeps nothing still follows the choice for this visit.
  }
}
