// Steps every lane's scenes share. A helper that knows one area's screens
// lives in that area's file, so the lane that changes the screen fixes it.

/** Clicks, then waits for what it opened to finish arriving, so the next step acts on a still screen. */
export const press = async (app, locator) => {
  await locator.click()
  await app.settle()
}

export const button = (page, name) => page.getByRole("button", { name, exact: true })

/** The way back from a pushed screen: a phone's says where it goes ("Back to Settings"). */
export const backButton = (page) => page.getByRole("button", { name: /^Back( to |$)/ })

/** The desktop's navigation column: the sidebar, or its rail at medium width. Not there in the phone's shells. */
export const sidebar = (page) => page.getByRole("navigation", { name: "Vale" })
/** The phone's tab bar of sections, in the bottom row (the trailing column on a short screen). Not there on a pushed screen. */
export const tabBar = (page) => page.getByRole("tablist", { name: "Sections" })

/**
 * Opens an area (Mail, Calendar, Contacts, Notes) from the app's navigation: the sidebar or its rail,
 * or the phone's tab bar. A phone's pushed screen (Settings, an open item) has no tab bar, so it goes
 * back to a section's first screen first.
 */
export const area = async (app, name) => {
  const { page } = app
  // A desktop's Settings takes the sidebar's place (ADR-0128), so there too Back is the way to the areas.
  for (let i = 0; i < 4 && !(await sidebar(page).count()) && !(await tabBar(page).count()); i++) await press(app, backButton(page).first())
  // A section's name, or its name and then its mark's words ("Mail, 1 reminder with no reply yet").
  const named = new RegExp(`^${name}(, |$)`)
  await press(app, (await sidebar(page).count()) ? sidebar(page).getByRole("button", { name: named }) : tabBar(page).getByRole("tab", { name: named }))
}

/** The page head as the switcher: the way to a section's groups wherever the sidebar does not list them (a phone, medium width, beside the rail). */
export const switcher = (page) => page.locator('[data-slot="page-head-switcher"]:visible')
/** The layer the page head opens: a sheet on a phone, a popover at medium width. */
export const switcherLayer = (page) => page.getByRole("dialog", { name: /^(Mail|Calendars?|Contacts|Notes|Folders|Groups)$/ })

/**
 * A section's second level (ADR-0084): its nav list. The sidebar where it shows the groups; otherwise
 * the page head is pressed and its sheet or popover is the list. Returns the list to look in.
 */
export const groups = async (app) => {
  const { page } = app
  if (await switcherLayer(page).count()) return switcherLayer(page)
  if (!(await switcher(page).count())) {
    // Nothing to open: the pointer leaves the row it last pressed, so no hover is in the picture by chance.
    await page.mouse.move(0, 0)
    return sidebar(page)
  }
  await press(app, switcher(page).first())
  return switcherLayer(page)
}
/** Closes the page head's layer without picking: Escape, as a sheet and a popover both take it. */
export const leaveLayer = async (app) => {
  await app.page.keyboard.press("Escape")
  await app.settle()
  // Focus returns to the page head, with the ring a key leaves: not part of the picture.
  await app.page.evaluate(() => document.activeElement?.blur())
}
/** Goes to a place of the open section (a mail folder, Tasks, a contact group, a note folder), or presses any other row of its nav list. */
export const pick = async (app, name) => {
  const list = await groups(app)
  await press(app, list.locator(`[aria-label="${name}"], [aria-label^="${name}, "]`).first())
}

/** The way into Settings: the sidebar's or the rail's item, or the phone's top-right button. An update mark adds its words to the name. */
export const settingsButton = (page) => page.getByRole("button", { name: /^Settings(, |$)/ })

/** A toast that a step raised on its way: wait for it to come and go, so it isn't in the picture by chance. */
export const toastGone = async ({ page }) => {
  const toast = page.locator("[data-sonner-toast]").first()
  await toast.waitFor()
  // On a phone a toast stands at the foot, where the control just pressed may be: a pointer resting on it would hold it there.
  await page.mouse.move(0, 0)
  await toast.waitFor({ state: "detached", timeout: 15_000 })
}

/** One item per nav list says it is the current place (brief 3.3): fails the picture otherwise. Returns that item's name. */
export const oneCurrent = async (list, where) => {
  const current = list.locator('[aria-current="page"]')
  const n = await current.count()
  if (n !== 1) throw new Error(`${where}: ${n} items say they are current, not one`)
  return current.getAttribute("aria-label")
}
/** The head over the section's first column on a desktop: a list's, or Calendar's one page (ADR-0123, ADR-0125). */
const FIRST_HEAD = ["list", "page"].map((at) => `[data-slot="column-head"][data-at="${at}"]:visible`).join(", ")
/** The page head's title, as the open list column shows it. */
export const headTitle = async (page) => {
  const column = page.locator(FIRST_HEAD).first()
  const title = (await column.count()) ? column.locator('[data-slot="column-head-title"]') : page.locator('[data-slot="page-head-title"]:visible').first()
  return (await title.innerText()).trim()
}
/** What the list's head says, as "Inbox · All accounts": the page head's title and overline on a phone, the column's own header on a desktop (ADR-0123). */
export const headSays = async (page) => {
  const column = page.locator(FIRST_HEAD).first()
  const sub = (await column.count()) ? column.locator('[data-slot="column-head-sub"]') : page.locator('[data-slot="page-head-overline"]:visible, [data-slot="page-head-meta"]:visible').first()
  return [await headTitle(page), (await sub.count()) ? (await sub.innerText()).trim() : null].filter(Boolean).join(" · ")
}
/** Where a desktop says what is live: the end of the title row, or of a column's own header where the screen has no title row (ADR-0123). */
export const liveEnd = (page) => page.locator('[data-slot="title-row-end"], [data-slot="column-head-status"]:visible')
/** The browser's Back, as a phone's back gesture or a mouse's back button makes it (ADR-0084). */
export const goBack = async (app) => {
  await app.page.goBack()
  await app.settle()
}

/** For a scene's `assert`: fails the picture with `message` unless `ok`. */
export const ensure = (ok, message) => {
  if (!ok) throw new Error(message)
}

/** "Discard changes?" (ADR-0087): what a form asks before it drops writing. A dialog on a desktop, a sheet on a phone. */
export const discardQuestion = (page) => page.getByRole("dialog", { name: "Discard changes?" })
/** Closes a form the scene wrote in: Escape, then DISCARD if it asks. */
export const closeForm = async (app) => {
  await app.page.keyboard.press("Escape")
  await app.settle()
  if (await discardQuestion(app.page).count()) await press(app, discardQuestion(app.page).getByRole("button", { name: "Discard", exact: true }))
}
/**
 * A form's main button stays on (ADR-0131). Pressing it with something missing marks the field: `words`
 * under it, and focus in `field`. `form` stays open.
 */
export const ensureMarks = async (app, form, primary, field, words) => {
  ensure((await primary.isEnabled()) && (await primary.getAttribute("aria-disabled")) !== "true", `the main button is off, instead of saying “${words}”`)
  await press(app, primary)
  ensure(await form.getByText(words, { exact: true }).isVisible(), `pressing the main button does not say “${words}”`)
  ensure((await field.getAttribute("aria-invalid")) === "true", `the field of “${words}” is not marked`)
  await field.evaluate((el) => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(el)))))
  ensure(await field.evaluate((el) => el === document.activeElement), `focus is not in the field of “${words}”`)
}
/** The primary of a form in the form layer: its footer's last button on a desktop, the top row's float button on a phone. */
export const formPrimary = (form, name) => form.getByRole("button", { name, exact: true })

/** Unicron's dialog sizes (ADR-0132): the share of the window each takes, its floor and its cap. */
const DIALOG_SIZES = { question: [0.36, 400, 560], review: [0.36, 480, 720], form: [0.44, 560, 960], compose: [0.52, 640, 1120], viewer: [0.68, 800, Infinity] }
/** How wide a dialog of this size is in this window: edge to edge where its floor no longer fits beside the margins (a question keeps them). */
export const dialogWidth = (app, size) => {
  const { width, height } = app.viewport
  const [share, floor, cap] = DIALOG_SIZES[size]
  const margin = Math.min(64, Math.max(24, Math.round((Math.min(width, height) * 0.04) / 4) * 4))
  if (floor > width - 2 * margin && size !== "question") return width
  return Math.min(cap, width - 2 * margin, Math.max(floor, Math.round((width * share) / 8) * 8))
}

/**
 * A form in the form layer (ADR-0087; brief 3.2), checked the same way in every section:
 * its parts at this size, Esc closes it untouched, it asks once it holds writing, and
 * Ctrl+Enter runs its primary. `open` opens it and returns its dialog; `write` fills in
 * enough to save; `primary` is the primary's word; `cancel: false` for a form whose close
 * button is its only way out (the composer). Leaves the form closed and saved.
 */
export const formLayer = async (app, { open, write, primary, size = "form", cancel = true }) => {
  const { page } = app
  let form = await open(app)
  const box = await form.boundingBox()
  if (app.phone) {
    ensure(Math.round(box.width) === app.viewport.width && Math.round(box.y + box.height) === app.viewport.height, `on a phone the form is ${Math.round(box.width)} wide and ends at ${Math.round(box.y + box.height)}, not the whole screen`)
    const row = form.locator('[data-slot="top-bar"]')
    ensure(await row.getByRole("button", { name: "Close", exact: true }).isVisible(), "the form's top row has no close button")
    ensure(await row.locator('[data-slot="top-bar-title"]').isVisible(), "the form's top row has no title")
    ensure(await row.locator('[data-slot="top-bar-actions"]').getByRole("button", { name: primary, exact: true }).isVisible(), `the form's top row has no ${primary} button`)
    ensure(!(await form.getByRole("button", { name: "Cancel", exact: true }).count()), "the phone's form has a Cancel besides its close button")
  } else {
    const width = dialogWidth(app, size)
    ensure(Math.round(box.width) === width, `the form is ${Math.round(box.width)} wide, not ${width}`)
    // The small line over the title shows only where it adds something (ADR-0133).
    const over = form.locator('[data-slot="dialog-overline"]:visible')
    ensure(!(await over.count()) || (await over.innerText()).trim() !== (await form.locator('[data-slot="dialog-title"]').innerText()).trim(), "the form's header says its title twice")
    ensure(await form.locator('[data-slot="dialog-title"]').isVisible(), "the form's header has no title")
    ensure(await form.getByRole("button", { name: "Close", exact: true }).isVisible(), "the form's header has no close button")
    const footer = form.locator('[data-slot="dialog-footer"]').getByRole("button")
    const words = (await footer.allInnerTexts()).map((w) => w.trim().toLowerCase()).filter(Boolean)
    const cancelAt = words.indexOf("cancel")
    // The composer has no Cancel: its close button asks (brief M6).
    if (cancel) ensure(cancelAt >= 0 && words[cancelAt + 1] === primary.toLowerCase(), `the form's footer reads ${words.join(", ")}: not Cancel, then ${primary}`)
    else ensure(cancelAt < 0 && words.includes(primary.toLowerCase()), `the form's footer reads ${words.join(", ")}: not ${primary} without Cancel`)
  }
  // Untouched, Esc closes it at once.
  await page.keyboard.press("Escape")
  await app.settle()
  ensure(!(await discardQuestion(page).count()), "an untouched form asked before closing")
  ensure(!(await form.count()), "Esc did not close the form")
  // Holding writing, it asks first; KEEP EDITING is the no.
  form = await open(app)
  await write(form)
  await page.keyboard.press("Escape")
  await app.settle()
  ensure(await discardQuestion(page).isVisible(), "a form with writing closed without asking")
  await press(app, discardQuestion(page).getByRole("button", { name: "Keep editing", exact: true }))
  ensure(await form.isVisible(), "Keep editing closed the form")
  // Ctrl+Enter runs the primary from inside a field.
  await page.keyboard.press("Control+Enter")
  await form.waitFor({ state: "detached" })
  await app.settle()
  ensure(!(await discardQuestion(page).count()), "saving asked about discarding")
}

/**
 * The format bar (ADR-0089), checked the same way wherever it stands: its buttons in order, one Tab
 * stop with the arrow keys along it, and Bold going on and off over the selected text. Leaves the
 * text as it was. Returns the toolbar.
 */
export const formatBar = async (app, within, names) => {
  const { page } = app
  const bar = within.getByRole("toolbar", { name: "Formatting" })
  const items = bar.locator('[data-slot="toolbar-button"], [data-slot="toolbar-toggle"]')
  const have = await items.evaluateAll((list) => list.map((el) => el.getAttribute("aria-label")))
  ensure(JSON.stringify(have) === JSON.stringify(names), `the format bar reads ${have.join(", ")}, not ${names.join(", ")}`)
  // One Tab stop; the arrows, Home and End move along it.
  const stops = () => items.evaluateAll((list) => list.filter((el) => el.tabIndex === 0).length)
  ensure((await stops()) === 1, `the format bar has ${await stops()} Tab stops, not one`)
  const focused = () => page.evaluate(() => document.activeElement?.getAttribute("aria-label"))
  await items.first().focus()
  await page.keyboard.press("ArrowRight")
  ensure((await focused()) === names[1], `ArrowRight from ${names[0]} went to ${await focused()}, not ${names[1]}`)
  await page.keyboard.press("End")
  ensure((await focused()) === names.at(-1), `End went to ${await focused()}, not ${names.at(-1)}`)
  await page.keyboard.press("Home")
  ensure((await focused()) === names[0], `Home went to ${await focused()}, not ${names[0]}`)
  ensure((await stops()) === 1, "moving along the format bar left more than one Tab stop")
  // Bold goes on over the selected words and off again, and a press on it leaves focus in the text.
  const text = within.locator(".ProseMirror").first()
  await text.selectText()
  // The editor hears of a new selection a moment after the browser makes it.
  await app.settle()
  const bold = bar.getByRole("button", { name: "Bold", exact: true })
  ensure((await bold.getAttribute("aria-pressed")) === "false", "Bold is on before it is pressed")
  await press(app, bold)
  ensure((await bold.getAttribute("aria-pressed")) === "true" && (await text.locator("strong").count()) > 0, "Bold did not go on")
  ensure(await text.evaluate((el) => el === document.activeElement), "a press on the format bar took focus from the text")
  await press(app, bold)
  ensure((await bold.getAttribute("aria-pressed")) === "false" && !(await text.locator("strong").count()), "Bold did not go off")
  return bar
}
