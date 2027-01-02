import { useState } from "react"

/**
 * A form's main button stays on (ADR-0131). Pressing it marks each field that
 * is missing or wrong, in words under that field, and puts focus on the first.
 * Nothing is marked before the button is pressed, and a mark goes once its
 * field is right.
 *
 * `problems` holds what is wrong with each field now, or nothing.
 */
export function useFieldCheck<K extends string>(problems: Record<K, string | false | null | undefined>) {
  const [pressed, setPressed] = useState(false)
  return {
    /** A field's `error`: its problem, once the button was pressed. */
    error: (field: K): string | undefined => (pressed && problems[field]) || undefined,
    /** Run when the button is pressed: marks the fields, and says whether the form can go. */
    check: (): boolean => {
      setPressed(true)
      return Object.values(problems).every((p) => !p)
    },
    /** A form that stays after it is sent (a comment) starts unmarked again. */
    reset: () => setPressed(false),
  }
}

/**
 * Puts focus on the first marked field, once the marks are drawn. What is
 * wrong but is not a text field (no account, too much attached, no time
 * picked) carries `data-problem`: its first control takes focus, or itself.
 * `FormLayerForm` does this for every form in the layer.
 */
export function focusFirstProblem(form: HTMLElement) {
  requestAnimationFrame(() => {
    const first = form.querySelector<HTMLElement>("[aria-invalid=true], [data-problem]")
    if (!first) return
    const control = first.hasAttribute("data-problem") ? first.querySelector<HTMLElement>("button, input, a[href]") : null
    const target = control ?? first
    target.focus()
  })
}

/** What a browser's own email field accepts, near enough. */
export const isEmail = (text: string) => /^[^\s@]+@[^\s@]+$/.test(text.trim())
export const NOT_EMAIL = "That isn't an email address."

/** What is wrong with an address typed for someone else's card, said so it can be put right; nothing when it is fine. */
export const emailProblem = (text: string) => {
  const [, host] = text.trim().split("@")
  if (!isEmail(text)) return text.includes("@") ? NOT_EMAIL : "An email address has an @ in it."
  return host!.includes(".") ? undefined : "This address is missing its ending, like .com."
}

/** A whole web address, as a browser's own address field wants it. */
export const isWebAddress = (text: string) => /^https?:\/\/\S+$/i.test(text.trim()) && URL.canParse(text.trim())
export const NOT_WEB_ADDRESS = "Use a full address, like https://example.com."
