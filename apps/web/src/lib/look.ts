import { create } from "zustand"

/**
 * How Vale looks on this device (ADR-0133): Settings › Appearance's choices beside the theme, kept as
 * the theme is. Each is an attribute or a size on the page's root, so the sheets follow it and nothing
 * has to be drawn again; what changes a row's own content is read by the row.
 */
export interface Look {
  /** A stop of `TEXT_SCALES`. */
  textSize: number
  /** Follow the device's own text size in place of the stop. */
  matchText: boolean
  density: Density
  /** Lines of each message under its subject, 0 to 3. */
  previewLines: number
  /** Who sent it, as a photo or initials, before each message. */
  photos: boolean
  contrast: "system" | "on" | "off"
  motion: "system" | "less"
  underline: boolean
  /** In the dark theme, a message's own colors are darkened too. */
  darkenMessages: boolean
}

export type Density = "roomy" | "standard" | "compact"

/** The stops of the text size. Stops, not a free slide: each is one the layout was checked at. */
export const TEXT_SCALES = [0.875, 0.9375, 1, 1.125, 1.25, 1.375]
export const TEXT_NAMES = ["Smallest", "Small", "Standard", "Large", "Larger", "Largest"]
export const LOOK_KEY = "vale.look"
export const DEFAULT_LOOK: Look = { textSize: 2, matchText: false, density: "standard", previewLines: 1, photos: false, contrast: "system", motion: "system", underline: false, darkenMessages: true }

/** What is stored, one field at a time: a value that is not one of ours falls back to the default. */
export function readLook(stored: string | null): Look {
  let v: Partial<Record<keyof Look, unknown>> | null
  try {
    v = JSON.parse(stored ?? "{}") as typeof v
  } catch {
    return DEFAULT_LOOK
  }
  const one = <K extends keyof Look>(key: K, of: readonly Look[K][]) => (of.includes(v?.[key] as Look[K]) ? (v![key] as Look[K]) : DEFAULT_LOOK[key])
  const either = [true, false]
  return {
    textSize: one("textSize", TEXT_SCALES.map((_, i) => i)),
    matchText: one("matchText", either),
    density: one("density", ["roomy", "standard", "compact"]),
    previewLines: one("previewLines", [0, 1, 2, 3]),
    photos: one("photos", either),
    contrast: one("contrast", ["system", "on", "off"]),
    motion: one("motion", ["system", "less"]),
    underline: one("underline", either),
    darkenMessages: one("darkenMessages", either),
  }
}

function stored(): string | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage.getItem(LOOK_KEY)
  } catch {
    return null
  }
}

export const useLook = create<Look>(() => readLook(stored()))

export function setLook(change: Partial<Look>) {
  useLook.setState(change)
  try {
    localStorage.setItem(LOOK_KEY, JSON.stringify(useLook.getState()))
  } catch {
    // A browser that keeps nothing still follows the choice for this visit.
  }
}

/** The root's text size, in percent of the browser's own, which a person may have set larger. */
export function textPercent(look: Pick<Look, "textSize" | "matchText">, device: number): number {
  return Math.round((look.matchText ? Math.min(Math.max(device, 0.8), 1.5) : TEXT_SCALES[look.textSize]!) * 1000) / 10
}

/**
 * How much larger than usual the device's own text is. Apple's WebViews say it through their system
 * font (17 px on a phone, 13 on a Mac when nothing was changed). Everywhere else the browser already
 * starts from the device's size, so it is 1.
 */
function deviceScale(win: Window): number {
  if (!globalThis.CSS?.supports?.("font", "-apple-system-body")) return 1
  const probe = win.document.createElement("span")
  probe.style.font = "-apple-system-body"
  win.document.body.append(probe)
  const size = parseFloat(win.getComputedStyle(probe).fontSize)
  probe.remove()
  return size ? size / (/iPhone|iPad|iPod/.test(win.navigator.userAgent) ? 17 : 13) : 1
}

/** Keeps the page's root in step with the choices, and with the system where a choice follows it. */
export function watchLook(win: Window = window) {
  const root = win.document.documentElement
  const contrast = win.matchMedia("(prefers-contrast: more)")
  const set = (name: string, value: string | null) => (value === null ? root.removeAttribute(name) : root.setAttribute(name, value))
  const apply = () => {
    const look = useLook.getState()
    const percent = textPercent(look, look.matchText ? deviceScale(win) : 1)
    root.style.fontSize = percent === 100 ? "" : `${percent}%`
    set("data-density", look.density === "standard" ? null : look.density)
    set("data-contrast", look.contrast === "on" || (look.contrast === "system" && contrast.matches) ? "more" : null)
    // Unicron's own switch for less motion; the system's setting works without it.
    set("data-motion", look.motion === "less" ? "reduced" : null)
    set("data-underline-links", look.underline ? "" : null)
  }
  apply()
  useLook.subscribe(apply)
  contrast.addEventListener("change", apply)
  // The device's text size may have changed while Vale was in the background.
  win.document.addEventListener("visibilitychange", () => !win.document.hidden && useLook.getState().matchText && apply())
}
