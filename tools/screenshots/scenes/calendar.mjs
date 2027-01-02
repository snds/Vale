// Calendar: every view, an event and its editor, the calendars list, booking links, and the menu-bar window.
import { dialogWidth, area, button, closeForm, ensure, ensureMarks, formLayer, formPrimary, goBack, groups, headTitle, leaveLayer, oneCurrent, pick, press, sidebar, switcherLayer, toastGone } from "./helpers.mjs"
import { compose, sendLater, toolRow } from "./mail.mjs"
import { settings } from "./settings.mjs"

/** The ranges (ADR-0125): a radio group named "View" in the header from medium width up, and the first section of the title's sheet on a phone. */
const ranges = (within) => within.getByRole("radiogroup", { name: "View" })
/** Opens Calendar in one range: "Upcoming", "Day", "Week" or "Month". */
export const calendarView = async (app, name) => {
  await area(app, "Calendar")
  if (app.phone) {
    const list = await groups(app)
    const row = list.getByRole("radio", { name, exact: true })
    if ((await row.getAttribute("aria-checked")) === "true") return leaveLayer(app)
    return press(app, row)
  }
  const chip = ranges(app.page).getByRole("radio", { name, exact: true })
  if ((await chip.getAttribute("aria-checked")) !== "true") await press(app, chip)
}
/** Hours on or off (ADR-0125): in the header's View options from medium width up. A phone's Day always has them. */
export const calendarHours = async (app, on = true) => {
  const { page } = app
  if (app.phone) return
  await press(app, page.getByRole("button", { name: "View options", exact: true }))
  const row = page.getByRole("menuitemcheckbox", { name: "Show hours" })
  if ((await row.getAttribute("aria-checked")) !== String(on)) await press(app, row)
  if (await row.count()) await leaveLayer(app)
  await page.mouse.move(0, 0)
}
/** The calendars list: in the sidebar on a desktop, the page head's sheet on a phone (its popover at medium width). Returns it. */
export const calendars = async (app) => {
  await area(app, "Calendar")
  return groups(app)
}
/** Opens a new event; returns its dialog. */
export const newEvent = async (app) => {
  await area(app, "Calendar")
  await press(app, button(app.page, "New event"))
  return app.page.getByRole("dialog", { name: "New event" })
}

/** The toasts on screen. */
const toasts = (page) => page.locator("[data-sonner-toast]")
/** The demo's booking pages (core/demo-scenarios/calendar.ts): the intro call, and Rui Costa's booking of it. */
const INTRO = "/book/4f1c9a7e2b6d4e8a9c3f5b7d1e2a6c48"
const CHANGE = `${INTRO}/b/9b2e7c4a1f6d3e8b5a0c2d4f6e8a1b3c`
/** A Field Row by its label, in a page or a part of one. */
const rowIn = (within, label) => within.locator('[data-slot="field-row"]').filter({ has: (within.page ? within.page() : within).getByText(label, { exact: true }) })
/** Opens Booking links, Calendar's place (brief C7). */
const bookingLinks = async (app) => {
  await area(app, "Calendar")
  await pick(app, "Booking links")
  await app.page.getByRole("region", { name: "Booking links" }).first().waitFor()
  await app.page.mouse.move(0, 0)
}
/** The open link: beside the list, or pushed. */
const linkPane = (page) => page.locator('[data-slot="booking-link"]:visible').first()
/** Opens a link by its title. */
const openLink = async (app, title) => {
  await bookingLinks(app)
  await press(app, app.page.getByRole("list", { name: "Your booking links" }).getByRole("button", { name: title, exact: true }))
  await linkPane(app.page).waitFor()
  await app.page.mouse.move(0, 0)
}
/** The link's form on the form layer. */
const linkForm = (page) => page.getByRole("dialog", { name: /booking link|Office hours/ })
/** The preview layer. */
const previewLayer = (page) => page.locator('[data-slot="booking-preview"]').locator("xpath=ancestor::*[@role='dialog'][1]")
/** PREVIEW from the open link: its button beside the list, or MORE in a phone's top bar. */
const previewIt = async (app) => {
  const { page } = app
  if (app.phone) {
    await press(app, page.locator('[data-slot="top-bar"]:visible').getByRole("button", { name: "More", exact: true }))
    await press(app, page.locator('[data-slot="adaptive-menu-item"], [role="menuitem"]').filter({ hasText: "Preview" }).first())
  } else await press(app, linkPane(page).getByRole("button", { name: "Preview", exact: true }))
  await previewLayer(page).getByRole("radiogroup", { name: "Free times" }).waitFor()
  await page.mouse.move(0, 0)
}
/** Books the first free time on a booking page (or in the preview) as this visitor. */
const book = async (app, within, name, email) => {
  await press(app, within.getByRole("radiogroup", { name: "Free times" }).getByRole("radio").first())
  await within.getByRole("textbox", { name: "Name" }).fill(name)
  await within.getByRole("textbox", { name: "Email" }).fill(email)
  await press(app, within.getByRole("button", { name: /^Book( \(preview\))?$/ }))
}
/** Add calendars (brief C5): the form layer's dialog, or a sheet on a phone. */
const addCalendars = (page) => page.getByRole("dialog", { name: "Add calendars" })
/** Opens Tasks, Calendar's place (brief C6). */
const tasks = async (app) => {
  await area(app, "Calendar")
  await pick(app, "Tasks")
  await app.page.getByRole("region", { name: "Tasks" }).first().waitFor()
}
/** A task's plan: the detail column's form on a desktop, the form layer elsewhere. */
const planForm = (app) => (app.size === "desktop" ? app.page.locator('[data-slot="task-plan"]') : app.page.getByRole("dialog").filter({ hasText: "Block time for it." }))
/** The menu-bar window's parts (brief C8), wherever it is shown. */
const miniParts = async (page) => {
  const mini = page.locator('[data-slot="mini-calendar"]')
  ensure(/^November 12$/.test((await mini.getByRole("heading", { level: 1 }).innerText()).trim()), "the window's top line is not today's date")
  ensure(await mini.getByRole("button", { name: "Open Vale" }).isVisible(), "the window has no Open Vale")
  const next = mini.getByRole("region", { name: "Next up" })
  ensure((await next.locator('[data-slot="calendar-event"]').count()) === 1 || (await next.getByText("Nothing else in the next 12 hours.").count()), "NEXT UP has neither one event nor its empty line")
  if (await next.locator('[data-slot="calendar-event"]').count()) ensure((await next.locator('[data-slot="calendar-event"]').getAttribute("data-tone")) === "primary", "NEXT UP's event is not in the next look")
  const grid = mini.getByRole("grid", { name: "November 2026" })
  ensure((await grid.getByRole("gridcell", { name: /^Thursday, November 12, today, \d+ events?$/ }).getAttribute("aria-selected")) === "true", "today is not the picked day, named with its events")
  ensure((await grid.getByRole("gridcell").count()) === 42, "the month is not six weeks")
  ensure(await mini.getByRole("region", { name: "Today", exact: true }).isVisible(), "the picked day has no section")
  // NEXT UP's event is not listed again under the day (Vale 52).
  if (await next.locator('[data-slot="calendar-event"]').count()) {
    const title = (await next.locator('[data-slot="calendar-event-title"]').innerText()).trim()
    const listed = await mini.getByRole("region", { name: "Today", exact: true }).locator('[data-slot="calendar-event-title"]').allInnerTexts()
    ensure(!listed.map((t) => t.trim()).includes(title), `NEXT UP's ${title} is listed again under the day`)
  }
  ensure(await mini.getByRole("textbox", { name: "Quick add event" }).isVisible(), "the window has no quick add")
}

/** The open event: the panel beside the calendar (a sheet where there is no room), or a phone's pushed screen. */
const eventPane = (page) => page.locator('[data-slot="event-panel-body"]:visible, [data-slot="event-detail"]:visible').first()
/** One of a phone's Field Rows, by its label. */
const rowOf = (within, label) => within.locator('[data-slot="field-row"]').filter({ has: within.page().getByText(label, { exact: true }) })
/** One of the panel's facts, by its name ("When", "Where"). */
const factOf = (within, name) => within.getByRole("listitem", { name, exact: true })
/** The panel's toggle in the header. */
const panelToggle = (page) => page.getByRole("button", { name: "Event panel" })
/** Opens an event by its title from Upcoming: in the panel, or pushed on a phone. */
export const openEvent = async (app, title) => {
  await calendarView(app, "Upcoming")
  const card = app.page.getByRole("button", { name: new RegExp(`^${title}, `) }).first()
  await card.scrollIntoViewIfNeeded()
  await press(app, card)
  await app.page.mouse.move(0, 0)
}
/** EDIT and DELETE: in the pane from medium up, in the top bar on a phone. */
const editButton = (app) => app.page.getByRole("button", { name: "Edit", exact: true }).first()
const deleteButton = (app) => app.page.getByRole("button", { name: "Delete", exact: true }).first()

/** The events on screen: which is selected (`aria-current`), and whether any takes the primary look. */
const looks = (page) =>
  page.locator('[data-slot="calendar-event"]:visible').evaluateAll((els) => els.map((e) => ({ name: e.getAttribute("aria-label"), primary: e.getAttribute("data-tone") === "primary", selected: e.getAttribute("aria-current") === "true" })))
/** Every event is the same neutral chip with its calendar's bar (ADR-0125), and one at most is selected. */
const oneLook = async (page, where) => {
  const all = await looks(page)
  const selected = all.filter((e) => e.selected)
  ensure(!all.some((e) => e.primary), `${where}: an event takes the primary look`)
  ensure(selected.length <= 1, `${where}: ${selected.length} events say they are selected`)
  return { selected, all }
}
/** TODAY: always in the header from medium width up; on a phone only while today is out of view. */
const todayButton = (page) => page.getByRole("button", { name: "Today", exact: true })
/** Previous, next and TODAY step by the range. Ends where it started, on today. */
const steps = async (app, range, expect) => {
  const { page, phone } = app
  // The header's own steps: the sidebar's month pages by month too.
  const paging = phone && range === "week" ? page : page.getByRole("group", { name: "Paging" })
  if (phone) ensure(!(await todayButton(page).count()), `${range}: TODAY shows while today is in view`)
  await press(app, paging.getByRole("button", { name: `Next ${range}`, exact: true }))
  ensure((await headTitle(page)) === expect.next, `${range}: Next went to "${await headTitle(page)}", not "${expect.next}"`)
  ensure(await todayButton(page).first().isVisible(), `${range}: TODAY does not show once today is out of view`)
  await press(app, todayButton(page).first())
  ensure((await headTitle(page)) === expect.today, `${range}: TODAY went to "${await headTitle(page)}"`)
  await press(app, paging.getByRole("button", { name: `Previous ${range}`, exact: true }))
  ensure((await headTitle(page)) === expect.previous, `${range}: Previous went to "${await headTitle(page)}", not "${expect.previous}"`)
  await press(app, todayButton(page).first())
  await page.mouse.move(0, 0)
  await page.evaluate(() => document.activeElement?.blur())
}

export const scenes = [
  {
    // Opens on the week's hours from medium width up, and on a phone on the strip over Upcoming (ADR-0125).
    name: "calendar",
    run: (app) => area(app, "Calendar"),
    assert: async ({ page, phone }) => {
      if (phone) {
        ensure(await page.locator('[data-slot="week-strip"]').isVisible(), "a phone does not open on its week strip")
        ensure(await page.locator('[data-slot="upcoming"]').isVisible(), "a phone does not open on Upcoming")
        ensure(!(await page.locator('[data-slot="time-grid"]').count()), "a phone opens on hours")
      } else ensure((await page.locator('[data-slot="time-grid"] .time-grid-day').count()) === 7, "the calendar does not open on the week's hours")
    },
  },
  {
    // Upcoming: a section for each day that has something, its events as rows. The steps move it a week.
    name: "calendar-agenda",
    sizes: ["desktop", "medium"],
    sean: { kind: "drawn", area: "calendar", screen: "upcoming" },
    run: (app) => calendarView(app, "Upcoming"),
    assert: async ({ page }) => {
      ensure((await headTitle(page)) === "Upcoming", `Upcoming's title is "${await headTitle(page)}"`)
      ensure(await page.getByRole("button", { name: "Next week", exact: true }).isVisible(), "Upcoming has no steps")
      ensure(await page.getByRole("button", { name: "More", exact: true }).isVisible(), "Upcoming has no MORE")
      const list = page.locator('[data-slot="upcoming"]:visible')
      const days = await list.getByRole("heading").allInnerTexts()
      ensure(days[0] === "Today · Thursday" && days[1] === "Tomorrow", `Upcoming's days start ${days.slice(0, 3).join(", ")}`)
      ensure(await page.getByText("Next · in", { exact: false }).count(), "the next event does not say so")
      await oneLook(page, "Upcoming")
    },
  },
  {
    // The Day: its hours, with the week strip over them on a phone.
    name: "calendar-day",
    sean: { kind: "drawn", area: "calendar", screen: "day" },
    run: async (app) => {
      await calendarView(app, "Day")
      await steps(app, "day", app.phone ? { today: "Thursday", next: "Friday", previous: "Wednesday" } : { today: "Thursday, November 12", next: "Friday, November 13", previous: "Wednesday, November 11" })
    },
    assert: async ({ page, phone }) => {
      ensure((await page.locator('[data-slot="time-grid"] .time-grid-day').count()) === 1, "the Day is not one column of hours")
      if (phone) {
        const strip = page.getByRole("radiogroup", { name: /^Week of / })
        ensure((await strip.getByRole("radio").count()) === 7, "the week strip is not seven days")
        ensure(/^Thursday, November 12, today/.test(await strip.locator('[aria-checked="true"]').getAttribute("aria-label")), "today is not the picked day")
      }
      await oneLook(page, "the Day")
    },
  },
  {
    // The Week (the canvas): seven columns of hours, today's date on the accent. A phone: seven sections.
    name: "calendar-week",
    sizes: ["desktop", "phone", "medium"],
    sean: { kind: "drawn", area: "calendar", screen: "week" },
    run: async (app) => {
      const { page } = app
      await calendarView(app, "Week")
      await steps(app, "week", app.phone || app.size === "medium" ? { today: "Nov 8 – 14", next: "Nov 15 – 21", previous: "Nov 1 – 7" } : { today: "November 8 – 14", next: "November 15 – 21", previous: "November 1 – 7" })
      if (app.phone) return
      // The arrow keys between events (brief C1): right goes to the next day that has one, at the nearest time; down within a day.
      const focused = () => page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? "")
      await page.getByRole("button", { name: /^Quarterly planning, / }).focus()
      await page.keyboard.press("ArrowRight")
      ensure(/^Standup, /.test(await focused()), `ArrowRight from Tuesday went to "${await focused()}"`)
      await page.keyboard.press("ArrowDown")
      ensure(/^Token audit review, /.test(await focused()), `ArrowDown went to "${await focused()}"`)
      await page.evaluate(() => document.activeElement?.blur())
    },
    assert: async ({ page, phone }) => {
      if (phone) {
        ensure((await page.locator('[data-slot="week-sections"] > section').count()) === 7, "the phone's week is not seven sections")
        ensure(await page.getByText("Nothing planned").first().isVisible(), "a free day does not say Nothing planned")
      } else {
        ensure((await page.locator('[data-slot="time-grid"] .time-grid-day').count()) === 7, "the week is not seven columns")
        ensure((await page.locator(".week-day-head[data-today]").count()) === 1, "today's head is not marked")
        ensure((await page.locator(".time-grid-now").count()) === 1, "the week has no now line, or more than one")
      }
      await oneLook(page, "the Week")
    },
  },
  {
    // The Week with its hours off: seven columns of events, or sections where seven do not fit.
    name: "calendar-week-cards",
    sizes: ["desktop", "medium"],
    run: async (app) => {
      await calendarView(app, "Week")
      await calendarHours(app, false)
    },
    assert: async ({ page }) => {
      ensure(!(await page.locator('[data-slot="time-grid"]').count()), "the hours did not go")
      const stacked = await page.locator('[data-slot="week-cards"][data-stacked]').count()
      ensure((await page.locator(stacked ? '[data-slot="week-sections"] > section' : ".week-cards-day").count()) === 7, "the week is not seven days")
      ensure(await page.getByText("Nothing planned").first().isVisible(), "a free day does not say Nothing planned")
    },
  },
  {
    // The week on a phone further down: the weekend's sections, all-day first.
    name: "calendar-week-phone",
    sizes: ["phone"],
    run: async (app) => {
      await calendarView(app, "Week")
      await app.page.getByRole("heading", { name: "Saturday", exact: true }).scrollIntoViewIfNeeded()
      await app.settle()
    },
    assert: async ({ page }) => {
      const sat = page.getByRole("region", { name: "Saturday", exact: true })
      const cards = await sat.locator('[data-slot="calendar-event"]').evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")))
      ensure(/^Cabin weekend, all day/.test(cards[0] ?? ""), `Saturday does not start with its all-day event: ${cards.join(" | ")}`)
      ensure(await page.getByRole("heading", { name: "Today · Thursday" }).count(), "today's section is not marked")
    },
  },
  {
    // WEEK STARTS on Monday (Vale 46): the month's first column and the week's first day are Monday.
    name: "calendar-week-starts-monday",
    sizes: ["desktop", "phone"],
    run: async (app) => {
      const { page } = app
      await page.evaluate(() => localStorage.setItem("vale.calendar.weekStarts", "1"))
      await page.reload()
      await page.waitForFunction(() => !!document.getElementById("root")?.innerText.trim())
      await app.settle()
      await calendarView(app, "Month")
    },
    assert: async ({ page, phone }) => {
      const grid = phone ? page.getByRole("grid", { name: "November 2026" }) : page.locator('[data-slot="month-cells"]')
      const first = await grid.getByRole("gridcell").first().getAttribute("aria-label")
      ensure(/^Monday, October 26/.test(first ?? ""), `the month starts on ${first}, not Monday, October 26`)
    },
  },
  {
    // The Month: six weeks of cells on a desktop; on a phone the shared grid with swatch squares and the picked day's list.
    name: "calendar-month",
    sean: { kind: "undrawn", area: "calendar", screen: "month" },
    run: async (app) => {
      await calendarView(app, "Month")
      await steps(app, "month", app.phone ? { today: "November", next: "December", previous: "October" } : { today: "November 2026", next: "December 2026", previous: "October 2026" })
    },
    assert: async ({ page, phone }) => {
      const grid = phone ? page.getByRole("grid", { name: "November 2026" }) : page.locator('[data-slot="month-cells"]')
      ensure((await grid.getByRole("gridcell").count()) === 42, "the month is not six weeks")
      ensure(/^Thursday, November 12, today, \d+ events?$/.test(await grid.locator('[aria-current="date"]').getAttribute("aria-label")), "today's cell is not named with its events")
      await oneLook(page, "the Month")
    },
  },
  {
    // Hours on (brief C1): the Week as seven columns of hours from medium up. A phone keeps its day sections.
    name: "calendar-week-hours",
    sizes: ["desktop", "phone"],
    sean: { kind: "drawn", area: "calendar", screen: "week-hours", sizes: ["desktop"] },
    run: async (app) => {
      const { page } = app
      await calendarView(app, "Week")
      await calendarHours(app, true)
      if (app.phone) return
      // Pressing an empty hour starts a new event at that hour.
      const monday = page.locator('.time-grid-day[data-day^="Mon"]')
      const hour = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize) * 3)
      await monday.click({ position: { x: 24, y: hour * 15 + hour / 2 } })
      await app.settle()
      const form = page.getByRole("dialog", { name: "New event" })
      ensure(await form.isVisible(), "pressing an empty hour opened no new event")
      ensure((await form.getByRole("textbox", { name: "Start time" }).inputValue()) === "15:00", `the new event starts at ${await form.getByRole("textbox", { name: "Start time" }).inputValue()}, not 15:00`)
      ensure(/Monday, November 9/.test(await form.getByRole("button", { name: /^Start date/ }).getAttribute("aria-label")), "the new event is not on the day pressed")
      await page.keyboard.press("Escape")
      await app.settle()
      await page.mouse.move(0, 0)
    },
    assert: async ({ page, phone }) => {
      if (phone) {
        ensure(!(await page.locator('[data-slot="time-grid"]').count()), "a phone's Week drew hours")
        ensure((await page.locator('[data-slot="week-sections"] > section').count()) === 7, "the phone's week is not seven sections")
        return
      }
      const grid = page.locator('[data-slot="time-grid"]')
      ensure((await grid.locator(".time-grid-day").count()) === 7, "the week's hours are not seven columns")
      ensure(await grid.locator(".time-grid-now").count() === 1, "the week has no now rule, or more than one")
      ensure(await grid.locator('[data-slot="travel-band"]').count(), "the ferry's travel time is not drawn")
      ensure(await grid.getByRole("button", { name: "Ferry to the cabin, 8:15 AM to 9:00 AM, 30 min travel before" }).count(), "an event is not named with its travel")
      await oneLook(page, "the Week's hours")
    },
  },
  {
    // Going to a date: the sidebar's month, or the title's popover where the sidebar is a rail. The week in view is a band.
    name: "calendar-go-to-date",
    sizes: ["desktop", "medium"],
    sean: { kind: "drawn", area: "calendar", screen: "go-to-date" },
    run: async (app) => {
      const { page } = app
      await calendarView(app, "Week")
      const month = (await groups(app)).getByRole("region", { name: "Month", exact: true })
      ensure((await month.locator("[data-band]").count()) === 7, "the week in view is not a band of seven days")
      await press(app, month.getByRole("gridcell", { name: /^Friday, November 20/ }))
      ensure((await headTitle(page)) === (app.size === "medium" ? "Nov 15 – 21" : "November 15 – 21"), `picking November 20 went to "${await headTitle(page)}"`)
      await press(app, todayButton(page).first())
      await page.mouse.move(0, 0)
    },
    assert: async ({ page, size }) => ensure((await headTitle(page)) === (size === "medium" ? "Nov 8 – 14" : "November 8 – 14"), "TODAY did not come back to this week"),
  },
  {
    // Every calendar hidden (brief C1, States): the calendar says so, and SHOW CALENDARS opens the list.
    name: "calendar-all-hidden",
    scenario: "all-hidden",
    sean: { kind: "undrawn", area: "calendar", screen: "all-hidden" },
    run: async (app) => {
      const { page } = app
      await area(app, "Calendar")
      await page.getByText("Every calendar is hidden.").waitFor()
    },
    assert: async ({ page }) => {
      ensure(await page.getByText("Every calendar is hidden.").isVisible(), "the calendar does not say every calendar is hidden")
      ensure(await button(page, "Show calendars").isVisible(), "the empty state has no SHOW CALENDARS")
      ensure(!(await page.locator('[data-slot="calendar-event"]:visible').count()), "events show with every calendar hidden")
    },
  },
  {
    // SHOW CALENDARS turns every calendar back on (Vale 50), with "Showing every calendar" and UNDO, which hides them again.
    name: "calendar-show-calendars",
    scenario: "all-hidden",
    sizes: ["desktop", "phone"],
    run: async (app) => {
      const { page } = app
      await area(app, "Calendar")
      await page.getByText("Every calendar is hidden.").waitFor()
      await press(app, button(page, "Show calendars"))
      const shown = page.locator("[data-sonner-toast]").filter({ hasText: "Showing every calendar" })
      await shown.waitFor()
      await page.getByText("Every calendar is hidden.").waitFor({ state: "detached" })
      ensure(await page.locator('[data-slot="calendar-event"]:visible').count(), "SHOW CALENDARS showed no events")
      await press(app, shown.getByRole("button", { name: "Undo", exact: true }))
      await page.getByText("Every calendar is hidden.").waitFor()
      await press(app, button(page, "Show calendars"))
      await page.getByText("Every calendar is hidden.").waitFor({ state: "detached" })
      await page.mouse.move(0, 0)
    },
    assert: async ({ page }) => {
      ensure(await page.locator('[data-slot="calendar-event"]:visible').count(), "the calendars are not shown")
      ensure(!(await switcherLayer(page).count()), "SHOW CALENDARS opened the calendars list instead of showing them")
    },
  },
  {
    // A calendar that did not sync (brief X4, C5): Calendar's banner, and the account's rows say so.
    name: "calendar-dav-error",
    sizes: ["desktop", "phone", "medium"],
    scenario: "dav-error",
    sean: { kind: "undrawn", area: "calendar", screen: "sync-error" },
    run: (app) => area(app, "Calendar"),
    assert: async (app) => {
      const { page } = app
      const banner = page.locator('[data-role="section-banner"]')
      ensure(/Work calendars didn't sync/.test(await banner.innerText()), "Calendar shows no banner for the calendars that did not sync")
      ensure(await banner.getByRole("button", { name: "Open Accounts" }).isVisible(), "the banner has no OPEN ACCOUNTS")
      // The sidebar on a desktop; the page head's popover beside the rail at medium width.
      if (app.size === "desktop") ensure(await sidebar(page).getByRole("checkbox", { name: /didn't sync/ }).count(), "the account's calendars do not say they did not sync")
      else if (app.size === "medium") {
        ensure(await (await groups(app)).getByRole("checkbox", { name: /didn't sync/ }).count(), "the account's calendars do not say they did not sync")
        await leaveLayer(app)
      }
    },
  },
  {
    // Loading (brief C1, States): three skeleton rows in Upcoming; the strip and the head stand.
    name: "calendar-loading",
    scenario: "calendar-loading",
    loading: true,
    run: (app) => calendarView(app, "Upcoming"),
    assert: async ({ page }) => {
      ensure(await page.locator('[aria-busy="true"] [data-slot="skeleton"]').first().isVisible(), "Upcoming shows no skeleton cards while it reads")
    },
  },
  {
    // An event open (the canvas): in a panel beside the calendar, a sheet at medium width, and pushed on a
    // phone with Edit and Delete in the top bar and the place button in the bottom row.
    name: "calendar-event",
    sizes: ["desktop", "phone", "medium"],
    sean: { kind: "drawn", area: "calendar", screen: "event" },
    run: (app) => openEvent(app, "Lunch with Ana"),
    assert: async (app) => {
      const { page, phone } = app
      const pane = eventPane(page)
      // MAP (Vale 48): the system's maps app on Apple devices; on this Linux browser, OpenStreetMap.
      const map = await pane.getByRole("link", { name: /^Map of Café Lisboa/ }).first().getAttribute("href")
      const apple = await page.evaluate(() => /mac|iphone|ipad/i.test(navigator.platform))
      ensure(apple ? map.startsWith("maps://?q=") : map.startsWith("https://www.openstreetmap.org/search?query="), `MAP goes to ${map}`)
      if (phone) {
        ensure((await page.locator('[data-slot="page-head-title"]:visible', { hasText: "Lunch with Ana" }).count()) > 0, "the event's head does not name it")
        for (const row of ["When", "Where", "Calendar"]) ensure(await rowOf(pane, row).count(), `the event has no ${row} row`)
        ensure((await rowOf(pane, "When").evaluate((el) => el.textContent)).includes("12:30 – 1:30 PM"), "WHEN is not 12:30 – 1:30 PM")
        for (const row of ["Repeats", "Travel", "Time zone", "Alert", "Link"]) ensure(!(await rowOf(pane, row).count()), `the event shows an empty ${row} row`)
        const bar = page.locator('[data-slot="top-bar"]:visible').first()
        for (const name of ["Edit", "Delete"]) ensure(await bar.getByRole("button", { name, exact: true }).count(), `the top bar has no ${name}`)
        ensure(await page.getByRole("button", { name: "Map of Café Lisboa" }).count(), "the bottom row has no place button")
        ensure(!(await page.getByRole("button", { name: "Join call" }).count()), "an event with no call shows Join call")
        return
      }
      ensure(await page.getByRole("heading", { name: "Lunch with Ana" }).first().isVisible(), "the panel does not name the event")
      const when = await factOf(pane, "When").innerText()
      ensure(/Thursday, November 12/.test(when) && /12:30 – 1:30 PM · today/.test(when), `When reads "${when}"`)
      for (const name of ["Repeats", "Travel", "Time zone", "Alert", "Link"]) ensure(!(await factOf(pane, name).count()), `the event shows an empty ${name}`)
      for (const name of ["Edit", "Delete"]) ensure(await page.getByRole("button", { name, exact: true }).first().isVisible(), `the event has no ${name}`)
      if (app.size === "medium") return
      const { selected } = await oneLook(page, "Upcoming with an event open")
      ensure(selected.length === 1 && /^Lunch with Ana/.test(selected[0].name), "the open event is not the selected one")
      const open = page.locator('[data-slot="calendar-event"][aria-current="true"]:visible').first()
      ensure(await open.locator('[data-slot="calendar-event-bar"]').isVisible(), "the selected event lost its calendar's bar")
    },
  },
  {
    // An event with every row (brief C2): a call with its ID, passcode and numbers, guests and their
    // answers, travel and another zone. JOIN is the one primary; on a phone, the bottom row's Join call.
    name: "calendar-event-call",
    scenario: "event-call",
    sean: { kind: "undrawn", area: "calendar", screen: "event-call" },
    run: (app) => openEvent(app, "Token audit review"),
    assert: async (app) => {
      const { page, phone } = app
      const pane = eventPane(page)
      const rows = { "Video call": "Zoom", "Meeting ID": "812 3456 7890", Passcode: "271828", "Call in": "+1 669 900 6833", When: "12:00 – 1:00 PM", Where: "Studio, room 4", Travel: "20 min · leave by 11:40 AM", "Time zone": "New York time: 3:00 – 4:00 PM EST", Alert: "10 minutes before", Calendar: "Work" }
      // The panel says the time, the place and the rest as facts, and the calendar in its header.
      const facts = { When: "12:00 – 1:00 PM · today", Where: "20 min away · leave by 11:40 AM", "Time zone": "3:00 – 4:00 PM EST", Alert: "10 minutes before" }
      if (!phone) for (const [name, value] of Object.entries(facts)) ensure((await factOf(pane, name).evaluate((el) => el.textContent)).includes(value), `${name} reads "${await factOf(pane, name).innerText()}", not "${value}"`)
      for (const [label, value] of Object.entries(rows)) {
        if (!phone && !["Video call", "Meeting ID", "Passcode", "Call in"].includes(label)) continue
        ensure(await rowOf(pane, label).count(), `the event has no ${label} row`)
        const text = await rowOf(pane, label).first().evaluate((el) => el.textContent)
        ensure(text.includes(value), `${label} reads "${text}", not "${value}"`)
      }
      for (const label of ["Meeting ID", "Passcode"]) ensure(await rowOf(pane, label).getByRole("button", { name: "Copy" }).count(), `${label} has no COPY`)
      ensure(await rowOf(pane, "Call in").first().getByRole("link", { name: /^Call in on / }).count(), "CALL IN has no CALL")
      const guests = pane.getByRole("region", { name: "Guests" })
      ensure(/\b3\b/.test(await guests.getByRole("heading").first().innerText()), "GUESTS does not count three")
      ensure(await guests.getByText("Organizer", { exact: true }).count(), "the organizer has no badge")
      for (const answer of ["Going", "No reply", "Maybe"]) ensure(await guests.getByText(answer, { exact: true }).count(), `no guest says ${answer}`)
      if (phone) {
        ensure(await page.getByRole("button", { name: "Join call" }).count(), "the bottom row has no Join call")
        ensure(!(await pane.getByRole("link", { name: /^Join / }).count()), "a phone shows JOIN twice")
      } else {
        ensure((await pane.getByRole("link", { name: "Join Zoom" }).count()) === 1, "the event has no JOIN")
        ensure(await pane.getByRole("link", { name: "Open in browser" }).count(), "JOIN that opens the app has no OPEN IN BROWSER")
        // COPY says "Copied" in its own place for 2 s, and raises no toast.
        // The clipboard as it is when the browser allows the copy (a headless page in the background may not).
        await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { value: { writeText: async () => {} }, configurable: true }))
        const copy = rowOf(pane, "Passcode").getByRole("button", { name: "Copy" })
        await copy.click()
        ensure(await rowOf(pane, "Passcode").getByRole("button", { name: "Copied" }).count(), "COPY does not say Copied")
        ensure(!(await page.locator("[data-sonner-toast]").count()), "COPY raised a toast")
        await page.waitForTimeout(2100)
        await page.mouse.move(0, 0)
      }
    },
  },
  {
    // From the Week: the event opens in the same panel. ⌘. hides it and brings it back, and Escape closes it.
    name: "calendar-event-panel",
    sizes: ["desktop"],
    sean: { kind: "drawn", area: "calendar", screen: "event-panel" },
    run: async (app) => {
      const { page } = app
      await calendarView(app, "Week")
      await press(app, page.getByRole("button", { name: /^Design review, / }).first())
      ensure(await eventPane(page).isVisible(), "the event did not open in the panel")
      await page.keyboard.press("Control+.")
      await app.settle()
      ensure(!(await eventPane(page).count()), "⌘. did not hide the panel")
      await press(app, panelToggle(page))
      ensure(await eventPane(page).getByRole("heading", { name: "Design review" }).isVisible(), "the toggle did not bring the event back")
      // The toggle's own tooltip takes the first Escape while the pointer rests on it.
      await page.mouse.move(0, 0)
      await app.settle()
      await page.keyboard.press("Escape")
      await app.settle()
      ensure(!(await eventPane(page).count()), "Escape did not close the panel")
      await press(app, panelToggle(page))
      await page.mouse.move(0, 0)
      await page.evaluate(() => document.activeElement?.blur())
    },
    assert: async ({ page }) => {
      ensure((await panelToggle(page).getAttribute("aria-pressed")) === "true", "the toggle does not say the panel is open")
      const { selected } = await oneLook(page, "the Week with an event open")
      ensure(selected.length === 1 && /^Design review/.test(selected[0].name), "the open event is not selected in the week")
      const panel = await eventPane(page).boundingBox()
      ensure(Math.round(panel.width) <= 320, `the panel is ${Math.round(panel.width)} wide, not 320`)
    },
  },
  {
    // A read-only calendar (brief C2): no EDIT or DELETE, and one line with a lock.
    name: "calendar-event-readonly",
    run: (app) => openEvent(app, "Bank holiday"),
    assert: async ({ page }) => {
      const pane = eventPane(page)
      ensure(await pane.getByText("Holidays is read-only.").isVisible(), "the read-only line is missing")
      for (const name of ["Edit", "Delete"]) ensure(!(await page.getByRole("button", { name, exact: true }).count()), `a read-only event offers ${name}`)
    },
  },
  {
    // Edit one event of a series (brief C3): EDIT is a menu of scopes; "This event" opens the form with one
    // notice and without REPEAT, CALENDAR or INVITE.
    name: "calendar-event-edit-series",
    run: async (app) => {
      const { page } = app
      await openEvent(app, "Standup")
      await press(app, editButton(app))
      // A menu on a desktop, a sheet of rows on a phone.
      await press(app, page.getByText("This event", { exact: true }).last())
    },
    assert: async (app) => {
      const { page } = app
      const form = page.getByRole("dialog", { name: /^Edit event/ })
      ensure(await form.isVisible(), "This event did not open the form")
      ensure((await form.locator('[data-slot="banner"]').innerText()).includes("Changes apply to this event only."), "the form does not say only this event changes")
      for (const label of ["Repeat", "Calendar"]) ensure(!(await rowOf(form, label).count()), `one event of a series shows ${label}`)
      ensure(!(await form.getByRole("combobox", { name: "Invite" }).count()), "one event of a series shows INVITE")
      // A phone's top row names the form (Mobile / 10); the dialog's overline adds the calendar.
      if (app.phone) ensure((await form.locator('[data-slot="top-bar-title"]').first().innerText()).trim() === "Edit event", "the phone's top row does not say Edit event")
      else ensure(/^Edit event · Work/i.test((await form.innerText()).trim()) || (await form.getByText(/^Edit event · Work$/i).count()), "the overline is not EDIT EVENT · WORK")
    },
  },
  {
    // Delete a repeating event (brief X6, DC10): the question names it, with three scopes as RadioRows, and
    // focus starts on Cancel. Then the pane closes with "Deleted Standup".
    name: "calendar-delete-series",
    sean: { kind: "undrawn", area: "calendar", screen: "delete-series" },
    run: async (app) => {
      await openEvent(app, "Standup")
      await press(app, deleteButton(app))
    },
    assert: async ({ page }) => {
      const question = page.getByRole("dialog", { name: "Delete Standup?" })
      ensure(await question.isVisible(), "DELETE did not ask")
      const radios = question.getByRole("radio")
      ensure(JSON.stringify(await radios.evaluateAll((list) => list.map((r) => r.getAttribute("aria-checked")))) === '["true","false","false"]', "the scopes do not start on This event")
      for (const name of ["This event", "This and following", "All events"]) ensure(await question.getByRole("radio", { name }).count(), `no scope ${name}`)
      ensure(await question.getByText("Only Thu, Nov 12.").count(), "This event does not say which day")
      ensure(await page.evaluate(() => document.activeElement?.textContent?.trim() === "Cancel"), "focus does not start on Cancel")
      ensure(await question.getByRole("button", { name: "Delete", exact: true }).count(), "the yes is not DELETE")
    },
  },
  {
    // DELETE runs: the pane closes, with the toast "Deleted Lunch with Ana".
    name: "calendar-delete-one",
    sizes: ["desktop"],
    run: async (app) => {
      const { page } = app
      await openEvent(app, "Lunch with Ana")
      await press(app, deleteButton(app))
      const question = page.getByRole("dialog", { name: "Delete Lunch with Ana?" })
      ensure(!(await question.getByRole("radio").count()), "a one-off event asks for a scope")
      await press(app, question.getByRole("button", { name: "Delete", exact: true }))
    },
    assert: async ({ page }) => {
      ensure(await page.locator("[data-sonner-toast]", { hasText: "Deleted Lunch with Ana" }).count(), "no toast Deleted Lunch with Ana")
      ensure(!(await eventPane(page).count()), "the panel did not close")
      ensure(!(await page.getByRole("button", { name: /^Lunch with Ana, / }).count()), "the event is still listed")
    },
  },
  {
    // The form (Desktop / 08, Mobile / 10; brief C3): what and when first, the rest under MORE.
    name: "calendar-event-new",
    sean: { kind: "drawn", area: "calendar", screen: "new-event" },
    run: async (app) => {
      const dialog = await newEvent(app)
      await dialog.getByRole("textbox", { name: "Title" }).fill("Pick up the rental car")
      await dialog.getByRole("textbox", { name: "Location" }).fill("Airport rental center, level 2")
      await app.page.evaluate(() => document.activeElement?.blur())
    },
    assert: async ({ page, phone }) => {
      const form = page.getByRole("dialog", { name: /^New event/ })
      const labels = await form.locator('[data-slot="event-form"] > *').evaluateAll((list) => list.map((el) => el.getAttribute("data-slot") ?? el.querySelector("label, [role=group]")?.getAttribute("aria-label") ?? el.querySelector("label")?.textContent?.trim() ?? ""))
      ensure(labels.length > 6, `the form holds ${labels.length} parts`)
      for (const name of ["Title", "Location"]) ensure(await form.getByRole("textbox", { name }).count(), `the form has no ${name}`)
      ensure(await form.getByRole("switch", { name: "All day" }).count(), "the form has no All day")
      for (const name of ["Starts", "Ends"]) ensure(await form.getByRole("group", { name }).count(), `the form has no ${name}`)
      ensure(await form.getByRole("button", { name: "Find a time" }).count(), "the form has no FIND A TIME")
      ensure(await form.getByRole("heading", { name: /^More/ }).count(), "the form has no MORE")
      for (const label of ["Repeat", "Alert", "Calendar", "Travel", "Time zone"]) ensure(await rowOf(form, label).count(), `MORE has no ${label}`)
      ensure((await form.locator('[data-slot="invite-note"]').innerText()).trim() === "Invitations go out from Personal when you save.", "INVITE's helper is not the real case")
      if (!phone) {
        // Desktop: STARTS and ENDS side by side, four fields on one line.
        const a = await form.getByRole("group", { name: "Starts" }).boundingBox()
        const b = await form.getByRole("group", { name: "Ends" }).boundingBox()
        ensure(Math.abs(a.y - b.y) < 2 && b.x > a.x + a.width, "STARTS and ENDS are not side by side")
      }
    },
  },
  {
    // An event in the form layer (ADR-0087; brief 3.2): the title as typed in the header, Cancel then Save event.
    name: "form-layer-event",
    sizes: ["desktop", "phone", "medium"],
    run: async (app) => {
      const write = (form) => form.getByRole("textbox", { name: "Title" }).fill("Pick up the rental car")
      await formLayer(app, { open: newEvent, write, primary: "Save event" })
      await toastGone(app)
      const form = await newEvent(app)
      await write(form)
      if (!app.phone) ensure(/Pick up the rental car/.test(await form.locator('[data-slot="dialog-title"]').innerText()), "the header does not show the title as typed")
    },
    assert: async ({ page }) => {
      // Enter in TITLE does not save (brief C4).
      const form = page.getByRole("dialog", { name: /^New event/ })
      await form.getByRole("textbox", { name: "Title" }).press("Enter")
      ensure(await form.isVisible(), "Enter in TITLE saved the event")
      // No title: the field says so, and nothing is saved.
      await form.getByRole("textbox", { name: "Title" }).fill("")
      await page.keyboard.press("Control+Enter")
      ensure(await form.getByText("Give the event a title.").isVisible(), "an event with no title does not say so")
    },
  },
  {
    // FIND A TIME (brief C3): free slots as single-choice chips; picking one sets both times.
    name: "calendar-find-time",
    run: async (app) => {
      const dialog = await newEvent(app)
      await dialog.getByRole("textbox", { name: "Title" }).fill("Planning call")
      await press(app, dialog.getByRole("button", { name: "Find a time" }))
    },
    assert: async ({ page }) => {
      const form = page.getByRole("dialog", { name: /^New event/ })
      const chips = form.getByRole("radiogroup", { name: "Free times" }).getByRole("radio")
      ensure((await chips.count()) > 0, "FIND A TIME found no free times as chips")
      await chips.first().click()
      const picked = (await chips.first().innerText()).trim()
      const start = await form.getByRole("textbox", { name: "Start time" }).inputValue()
      ensure(picked.replace(/ [AP]M$/, "").endsWith(start), `picking ${picked} set the start to ${start}`)
      ensure((await chips.first().getAttribute("aria-checked")) === "true", "the picked chip is not on")
    },
  },
  {
    // Quick add in the form (brief C4, Q5): TITLE reads a sentence and offers USE THIS, which fills the times
    // and the place and trims the title. The picture: the helper, reading.
    name: "calendar-quick-add",
    sean: { kind: "undrawn", area: "calendar", screen: "quick-add" },
    run: async (app) => {
      const { page } = app
      const form = await newEvent(app)
      const title = form.getByRole("textbox", { name: "Title" })
      await title.fill("Lunch with Ana tomorrow 1pm at Bricks Cafe")
      await app.settle()
      const read = form.locator('[data-slot="quick-read"]')
      ensure((await read.innerText()).startsWith("Lunch with Ana · Tomorrow 1:00 PM · Bricks Cafe"), `the helper reads "${await read.innerText()}"`)
      await press(app, read.getByRole("button", { name: "Use this" }))
      ensure((await title.inputValue()) === "Lunch with Ana", `USE THIS left the title "${await title.inputValue()}"`)
      ensure((await form.getByRole("textbox", { name: "Start time" }).inputValue()) === "13:00", "USE THIS did not set the start")
      ensure((await form.getByRole("textbox", { name: "End time" }).inputValue()) === "14:00", "USE THIS did not set the end")
      ensure(/Friday, November 13/.test(await form.getByRole("button", { name: /^Start date/ }).getAttribute("aria-label")), "USE THIS did not set the day")
      ensure((await form.getByRole("textbox", { name: "Location" }).inputValue()) === "Bricks Cafe", "USE THIS did not set the place")
      ensure(!(await read.count()), "the helper stays after USE THIS")
      // Once a time is changed by hand, it reads no more.
      await form.getByRole("textbox", { name: "End time" }).fill("14:30")
      await title.fill("Dinner friday 7pm")
      await app.settle()
      ensure(!(await read.count()), "quick add still reads after a time was changed by hand")
      await closeForm(app)
      // The picture: a fresh form, reading a sentence.
      const again = await newEvent(app)
      await again.getByRole("textbox", { name: "Title" }).fill("Lunch with Ana tomorrow 1pm at Bricks Cafe")
      await page.evaluate(() => document.activeElement?.blur())
    },
  },
  {
    // The calendars to show, sets, and the two tools (ADR-0084; brief X1): the page head's sheet on a
    // phone, its popover at medium width, the sidebar's groups on a desktop.
    name: "calendar-calendars",
    sizes: ["phone", "desktop", "medium"],
    sean: { kind: "undrawn", area: "calendar", screen: "calendars-sheet" },
    run: async (app) => {
      const list = await calendars(app)
      // Toggling a calendar is a filter: the list stays open, and more than one may change.
      const holidays = list.getByRole("checkbox", { name: /^Holidays/ })
      await press(app, holidays)
      ensure(!(await holidays.isChecked()), "the calendar did not hide")
      ensure(await list.isVisible(), "toggling a calendar closed the list")
      await press(app, holidays)
      ensure(await holidays.isChecked(), "the calendar did not show again")
    },
    assert: async (app) => {
      const { page } = app
      const list = await groups(app)
      for (const row of ["Tasks", "Booking links", "Save as set…"]) ensure(await list.getByRole("button", { name: row, exact: true }).count(), `${row} is not in the calendars list`)
      ensure(await list.getByRole("button", { name: "Add calendars", exact: true }).count(), "the first group has no Add calendars action")
      ensure(!(await list.locator('[role="checkbox"][aria-current]').count()), "a calendar says it is the current place: it is a filter")
      // Read-only (Vale 53): a mark on the row's one line, its words in the name, no second line.
      const holidays = list.getByRole("checkbox", { name: /^Holidays/ })
      ensure(await list.getByRole("checkbox", { name: /^Holidays.*Read-only/ }).count(), "the read-only calendar does not say so in its name")
      ensure(!(await holidays.locator('[data-slot="nav-item-description"]').count()), "the read-only calendar still has a second line")
      // One current place: the calendar itself, which the sidebar names under Apps and the layer in its own list.
      ensure((await oneCurrent((await switcherLayer(page).count()) ? list : sidebar(page), "the calendars list")) === "Calendar", "Calendar is not the current place")
      // Quick add left the list for the event form's title (ADR-0099; brief C4, Q5).
      ensure(!(await list.getByRole("textbox", { name: "Quick add event" }).count()), "Quick add is still in the calendars list")
      if (app.phone) ensure((await list.getByRole("radio", { name: /^(Upcoming|Day|Week|Month)$/ }).count()) === 4, "the phone's sheet does not hold the four ranges")
      else ensure(await list.getByRole("region", { name: "Month", exact: true }).count(), "the month is not over the calendars")
    },
  },
  {
    // Add calendars (ADR-0100; brief C5): holidays by country, your own first, a region under a country
    // that is on, and the moon. The form layer's size, no primary; each change saves at once; DONE closes it.
    name: "calendar-add-calendars",
    sean: { kind: "undrawn", area: "calendar", screen: "add-calendars" },
    run: async (app) => {
      const { page } = app
      const list = await calendars(app)
      await press(app, list.getByRole("button", { name: "Add calendars", exact: true }))
      const form = addCalendars(page)
      // Turning a country on saves it at once, and shows its REGION row; picking a region shows it.
      const germany = form.getByRole("switch", { name: "Holidays in Germany" })
      await germany.scrollIntoViewIfNeeded()
      await press(app, germany)
      ensure(await germany.isChecked(), "Germany did not turn on")
      await press(app, form.getByRole("button", { name: "Change region for Holidays in Germany" }))
      await press(app, page.getByRole("menuitemradio", { name: "Bavaria" }).or(page.getByRole("radio", { name: "Bavaria" })).first())
      // The calendar takes the region's name; the country stays under it.
      ensure(await form.getByRole("switch", { name: "Holidays in Bavaria" }).isChecked(), "the region did not rename the calendar")
      const region = (await form.locator('[data-slot="field-row"]').first().innerText()).replace(/\s+/g, " ")
      ensure(/region.*bavaria/i.test(region), `the region row reads "${region}"`)
      // The picture: the top of the list, your own country first.
      await form.getByRole("switch").first().scrollIntoViewIfNeeded()
      await page.mouse.move(0, 0)
    },
    assert: async ({ page }) => {
      const form = addCalendars(page)
      ensure(await form.getByText("Worked out on this device. Nothing is fetched.").isVisible(), "the caption is missing")
      const first = (await form.locator('[data-slot="toggle-row"]').first().innerText()).replace(/\s+/g, " ")
      ensure(/United States.*Your country/.test(first), `the first country reads "${first}", not yours`)
      ensure(await form.getByRole("switch", { name: "Moon phases" }).count(), "SKY has no Moon phases")
      ensure(await form.getByRole("switch", { name: "Holidays in Bavaria" }).isChecked(), "a country turned on did not stay on")
      // No primary: DONE is a secondary, the layer's only action.
      const actions = await form.getByRole("button", { name: "Done", exact: true }).count()
      ensure(actions === 1, "there is no DONE")
      ensure(!(await form.locator('[data-slot="button"][data-variant="default"]').count()), "Add calendars has a primary button")
    },
  },
  {
    // Save as set (ADR-0100; brief C5): SET NAME, then SAVE SET, in the form layer; the set joins SETS,
    // picked, since it is what shows. The picture: the calendars list with the set.
    name: "calendar-set-save",
    sizes: ["phone", "desktop", "medium"],
    sean: { kind: "undrawn", area: "calendar", screen: "sets" },
    run: async (app) => {
      const { page } = app
      await formLayer(app, {
        open: async () => {
          const list = await calendars(app)
          await press(app, list.getByRole("button", { name: "Save as set…", exact: true }))
          return page.getByRole("dialog", { name: /New set/ })
        },
        write: async (form) => form.getByRole("textbox", { name: "Set name" }).fill("Weekdays"),
        primary: "Save set",
      })
      await toasts(page).filter({ hasText: "Saved Weekdays" }).waitFor()
      await toastGone(app)
      await calendars(app)
    },
    assert: async (app) => {
      const list = await groups(app)
      const set = list.getByRole("radio", { name: "Weekdays" })
      ensure(await set.count(), "the saved set is not in SETS")
      ensure((await set.getAttribute("aria-checked")) === "true", "the saved set is not picked, though it is what shows")
    },
  },
  {
    // Sets with UNDO (ADR-0100; brief C5, X6): picking a set says "Showing …"; deleting one says
    // "Deleted …" with UNDO, which saves the kept set again and leaves what shows as it was.
    name: "calendar-set-delete-undo",
    run: async (app) => {
      const { page } = app
      let list = await calendars(app)
      const holidays = () => list.getByRole("checkbox", { name: /^Holidays/ })
      // A set without Holidays.
      await press(app, holidays())
      await press(app, list.getByRole("button", { name: "Save as set…", exact: true }))
      const form = page.getByRole("dialog", { name: /New set/ })
      await ensureMarks(app, form, formPrimary(form, "Save set"), form.getByRole("textbox", { name: "Set name" }), "Give the set a name.")
      await form.getByRole("textbox", { name: "Set name" }).fill("No holidays")
      await press(app, formPrimary(form, "Save set"))
      await toastGone(app)
      list = await calendars(app)
      // Holidays back on: the set is no longer what shows; picking it hides Holidays again.
      await press(app, holidays())
      const set = () => list.getByRole("radio", { name: "No holidays" })
      ensure((await set().getAttribute("aria-checked")) === "false", "the set says it shows while Holidays is on")
      await press(app, set())
      await toasts(page).filter({ hasText: "Showing No holidays" }).waitFor()
      ensure(!(await holidays().isChecked()), "picking the set did not hide Holidays")
      // Holidays on again, then delete the set: it goes, with UNDO.
      await press(app, holidays())
      await press(app, list.getByRole("button", { name: "Delete set No holidays" }))
      ensure(!(await set().count()), "the deleted set is still listed")
      // A phone's sheet stands over the toast's slot: it closes first, as a person would close it.
      if (await switcherLayer(page).count()) await leaveLayer(app)
      const deleted = toasts(page).filter({ hasText: "Deleted No holidays" })
      await deleted.waitFor()
      await press(app, deleted.getByRole("button", { name: "Undo", exact: true }))
      list = await calendars(app)
      await set().waitFor()
      ensure(await holidays().isChecked(), "UNDO changed what shows")
      // The set saved again is the kept one: picking it hides Holidays.
      await press(app, set())
      ensure(!(await holidays().isChecked()), "the set UNDO saved again is not the one deleted")
      await page.mouse.move(0, 0)
    },
  },
  {
    // A reminder comes due (ADR-0100; brief X5): the event's title, "In 30 min · 16:30 · {place}", OPEN.
    // It stays 15 s, past a toast's usual 6.
    name: "calendar-reminder-toast",
    scenario: "reminder-due",
    sean: { kind: "undrawn", area: "calendar", screen: "reminder" },
    run: async (app) => {
      const { page } = app
      await area(app, "Calendar")
      const toast = toasts(page).filter({ has: page.getByRole("button", { name: "Open", exact: true }) })
      await toast.waitFor()
      await page.mouse.move(0, 0)
      await page.waitForTimeout(7_000)
      ensure(await toast.isVisible(), "the reminder left before 15 s")
    },
    assert: async ({ page }) => {
      const toast = toasts(page).first()
      const words = (await toast.innerText()).replace(/\s+/g, " ").trim()
      ensure(/In 30 min · \d+:\d\d [AP]M · /.test(words), `the reminder reads "${words}"`)
      ensure(!/Time to leave|Missed/.test(words), `a due alert reads "${words}"`)
    },
  },
  {
    // Two reminders came due while Vale was closed (brief X5): one toast, "2 reminders came due while
    // Vale was closed", with SEE; SEE opens Missed, the events as their cards. (⌘K reopening it is a7's.)
    name: "calendar-missed",
    scenario: "missed",
    sean: { kind: "undrawn", area: "calendar", screen: "missed" },
    run: async (app) => {
      const { page } = app
      await area(app, "Calendar")
      const notice = toasts(page).filter({ hasText: "2 reminders came due while Vale was closed" })
      await notice.waitFor()
      ensure((await toasts(page).count()) === 1, "two missed reminders raised more than one toast")
      await press(app, notice.getByRole("button", { name: "See", exact: true }))
      await page.mouse.move(0, 0)
    },
    assert: async ({ page }) => {
      const list = page.getByRole("dialog", { name: "Missed", exact: true })
      ensure(await list.isVisible(), "SEE did not open the Missed list")
      const items = list.getByRole("list", { name: "Missed reminders" }).getByRole("listitem")
      ensure((await items.count()) === 2, "the Missed list does not hold both reminders")
      ensure((await list.locator('[data-slot="calendar-event"]').count()) === 2, "the missed events are not their cards")
      ensure(/^(Started|Starts|Starting)/.test((await list.locator('[data-slot="calendar-event"]').first().innerText()).split("\n").pop().trim()), "a missed card does not say when it was due")
    },
  },
  {
    // A task's plan (ADR-0100; brief C6): the detail column on a desktop, the form layer on a phone and
    // at medium width. PLAN // {NOTE}, the words as title, DAY, STARTS, ENDS, CALENDAR, one primary PLAN.
    name: "calendar-plan-task",
    sizes: ["phone", "desktop", "medium"],
    sean: { kind: "undrawn", area: "calendar", screen: "plan" },
    run: async (app) => {
      await tasks(app)
      await press(app, button(app.page, "Plan: Board games"))
      await app.page.mouse.move(0, 0)
    },
    assert: async (app) => {
      const { page } = app
      const form = planForm(app)
      ensure(await form.isVisible(), "the plan did not open")
      if (app.size === "desktop") {
        ensure(!(await page.getByRole("dialog").count()), "a desktop plans in a dialog, not the detail column")
        ensure(/^PLAN · CABIN PACKING LIST$/i.test((await page.locator('[data-slot="page-head-overline"]:visible').last().innerText()).trim()), "the plan's overline is not PLAN · its note")
        ensure((await form.getByRole("button", { name: "Plan", exact: true }).getAttribute("data-variant")) === "default", "PLAN is not the primary")
        ensure(await form.getByRole("button", { name: "Open note", exact: true }).isVisible(), "the plan has no OPEN NOTE")
        // The row being planned is the selected one.
        ensure((await page.getByRole("list", { name: "Open tasks" }).locator('[aria-current="true"]').count()) === 1, "the planned row is not selected")
      }
      for (const field of ["Starts", "Ends"]) ensure(await form.getByLabel(field, { exact: true }).count(), `the plan has no ${field}`)
      ensure(await form.getByText("Block time for it. The task stays in its note.").isVisible(), "the plan's line is missing")
      ensure(await form.locator('[data-slot="field-row"]').filter({ hasText: "Calendar" }).count(), "the plan has no CALENDAR row")
      ensure(await form.getByRole("button", { name: "Find a free time" }).isVisible(), "the plan has no FIND A FREE TIME")
    },
  },
  {
    // Planning a task end to end (brief C6, X6): free times as chips, PLAN, "Planned …" with SHOW; the row
    // then says PLANNED and links to its event; a plan with changes asks before another row's PLAN.
    name: "calendar-plan-form",
    sizes: ["desktop"],
    run: async (app) => {
      const { page } = app
      await tasks(app)
      await press(app, button(page, "Plan: Board games"))
      let form = planForm(app)
      await press(app, form.getByRole("button", { name: "Find a free time" }))
      const chips = form.getByRole("radiogroup", { name: "Free times" }).getByRole("radio")
      ensure((await chips.count()) > 0, "no free times were found")
      await press(app, chips.first())
      // Changed: another row's PLAN asks first, and KEEP EDITING keeps it.
      await press(app, button(page, "Plan: Coffee + grinder"))
      const ask = page.getByRole("dialog", { name: "Discard changes?" })
      ensure(await ask.isVisible(), "moving to another task's plan dropped the changes without asking")
      await press(app, ask.getByRole("button", { name: "Keep editing", exact: true }))
      ensure(await page.locator('[data-slot="task-plan"][aria-label="Plan Board games"]').isVisible(), "KEEP EDITING left the plan")
      form = planForm(app)
      await press(app, form.getByRole("button", { name: "Plan", exact: true }))
      const planned = toasts(page).filter({ hasText: "Planned Board games" })
      await planned.waitFor()
      ensure(await planned.getByRole("button", { name: "Show", exact: true }).count(), "the Planned toast has no SHOW")
      await toastGone(app)
      // The row now links to its event.
      const link = page.getByRole("button", { name: /^Planned .*, open the event$/ }).first()
      await link.waitFor()
      ensure(await button(page, "Plan again: Board games").isVisible(), "a planned task does not say PLAN AGAIN")
      await press(app, link)
      ensure(await page.locator('[data-slot="event-detail"][aria-label="Board games"]:visible').count(), "the planned link did not open its event")
      await page.mouse.move(0, 0)
    },
  },
  {
    // Tasks is a place of its own (ADR-0084, ADR-0100; brief C6): TASKS // NNN, rows with a checkbox,
    // the note's title, PLAN; checking one ticks it in its note, with UNDO.
    name: "places-tasks",
    sizes: ["phone", "desktop", "medium"],
    sean: { kind: "undrawn", area: "calendar", screen: "tasks" },
    run: async (app) => {
      const { page } = app
      await tasks(app)
      const rows = page.getByRole("list", { name: "Open tasks" }).getByRole("listitem")
      const before = await rows.count()
      await press(app, page.getByRole("checkbox", { name: "Done: Coffee + grinder" }))
      const done = toasts(page).filter({ hasText: "Done: Coffee + grinder" })
      await done.waitFor()
      ensure((await rows.count()) === before - 1, "a checked task stayed in the list")
      await press(app, done.getByRole("button", { name: "Undo", exact: true }))
      await page.getByRole("checkbox", { name: "Done: Coffee + grinder" }).waitFor()
      ensure((await rows.count()) === before, "UNDO did not bring the task back")
      await page.mouse.move(0, 0)
    },
    assert: async (app) => {
      const { page } = app
      ensure(await page.getByRole("region", { name: "Tasks" }).first().isVisible(), "the Tasks panel is not showing")
      ensure(await button(page, "Plan: Board games").first().isVisible(), "a task cannot be planned from here")
      const overline = (await page.locator('[data-slot="page-head-overline"]:visible').first().innerText()).trim()
      ensure(/^TASKS · \d+$/i.test(overline), `the head's overline reads "${overline}"`)
      ensure((await headTitle(page)) === "Tasks", "the page head does not name Tasks")
      if (await sidebar(page).locator('[aria-label="Tasks"]').count()) ensure((await oneCurrent(sidebar(page), "the sidebar")) === "Tasks", "Tasks is not the sidebar's current place")
      else ensure((await oneCurrent(await groups(app), "the calendars list")) === "Tasks", "Tasks is not the current place")
      if (await switcherLayer(page).count()) await leaveLayer(app)
      // Back is the calendar again.
      await goBack(app)
      ensure(!(await page.getByRole("region", { name: "Tasks" }).count()), "Back from Tasks did not return to the calendar")
      await page.goForward()
      await app.settle()
    },
  },
  {
    // Booking links, a place too (ADR-0101; brief C7): BOOKING LINKS // 002, NEW LINK, a row per link with
    // its length, days and hours. On the way: the second time zone, which left the calendar's side list
    // for Settings › Calendar.
    name: "places-booking-links",
    sizes: ["phone", "desktop", "medium"],
    scenario: "booking-links",
    sean: { kind: "undrawn", area: "calendar", screen: "booking-links" },
    run: async (app) => {
      await settings(app, "Calendar")
      ensure(await app.page.getByRole("group", { name: "Second time zone" }).isVisible(), "Settings › Calendar has no second time zone")
      await bookingLinks(app)
    },
    assert: async (app) => {
      const { page } = app
      ensure(await page.getByRole("region", { name: "Booking links" }).first().isVisible(), "the Booking links panel is not showing")
      ensure(await button(page, "New link").first().isVisible(), "a booking link cannot be made from here")
      const overline = (await page.locator('[data-slot="page-head-overline"]:visible').first().innerText()).trim()
      ensure(/^BOOKING LINKS · 2$/i.test(overline), `the head's overline reads "${overline}"`)
      ensure((await headTitle(page)) === "Booking links", "the page head does not name Booking links")
      const rows = page.getByRole("list", { name: "Your booking links" }).getByRole("listitem")
      ensure((await rows.count()) === 2, `${await rows.count()} rows, not the demo's two links`)
      ensure(/30 min · weekdays · 9:00 AM – 5:00 PM/i.test(await rows.first().innerText()), "the intro call's row does not say 30 MIN · WEEKDAYS · 9:00 AM – 5:00 PM")
      if (await sidebar(page).locator('[aria-label="Booking links"]').count()) ensure((await oneCurrent(sidebar(page), "the sidebar")) === "Booking links", "Booking links is not the sidebar's current place")
      if (app.size === "desktop") ensure(await page.getByText("Pick a booking link to see it here.").isVisible(), "the empty detail column does not say what to pick")
    },
  },
  {
    // One link (brief C7): LINK cut in the middle with COPY LINK, LENGTH, HOURS, DAYS AHEAD, CALENDAR and
    // NOTE; PREVIEW, EDIT and DELETE beside the list, or EDIT and MORE in a phone's top bar.
    name: "calendar-booking-link",
    sizes: ["phone", "desktop", "medium"],
    scenario: "booking-links",
    sean: { kind: "undrawn", area: "calendar", screen: "booking-link" },
    run: async (app) => {
      await openLink(app, "Intro call")
    },
    assert: async (app) => {
      const { page } = app
      const pane = linkPane(page)
      for (const label of ["Link", "Length", "Hours", "Days ahead", "Calendar", "Note"]) ensure(await rowIn(pane, label).count(), `the link has no ${label} row`)
      ensure(await rowIn(pane, "Link").getByRole("button", { name: "Copy link" }).isEnabled(), "COPY LINK cannot be used on a gateway")
      ensure((await rowIn(pane, "Link").textContent()).includes("/book/4f1c9a7e2b6d4e8a9c3f5b7d1e2a6c48"), "the LINK row does not hold the page's address")
      if (app.phone) {
        const bar = page.locator('[data-slot="top-bar"]:visible')
        ensure(await bar.getByRole("button", { name: "Edit", exact: true }).isVisible(), "the top bar has no Edit")
        ensure(await bar.getByRole("button", { name: "More", exact: true }).isVisible(), "the top bar has no More")
      } else for (const name of ["Preview", "Edit", "Delete"]) ensure(await pane.getByRole("button", { name, exact: true }).isVisible(), `the link has no ${name}`)
    },
  },
  {
    // The form (brief C7) on the form layer, checked as every form is: TITLE, LENGTH, FROM and TO,
    // Weekdays only, DAYS AHEAD as chips, CALENDAR with its helper, NOTE; CREATE LINK. Saved, it opens.
    name: "booking-link-form",
    scenario: "booking-links",
    sean: { kind: "undrawn", area: "calendar", screen: "booking-link-form" },
    run: async (app) => {
      await bookingLinks(app)
      const open = async () => {
        await press(app, button(app.page, "New link"))
        return linkForm(app.page)
      }
      await formLayer(app, { open, write: (form) => form.getByRole("textbox", { name: "Title" }).fill("Office hours"), primary: "Create link" })
      ensure(await linkPane(app.page).getByText("Office hours").count(), "the new link did not open")
      await toastGone(app)
      // A phone and medium width pushed it over the list: back to the list for the next one.
      if (!(await button(app.page, "New link").count())) await goBack(app)
      await press(app, button(app.page, "New link").first())
      const form = linkForm(app.page)
      await ensureMarks(app, form, formPrimary(form, "Create link"), form.getByRole("textbox", { name: "Title" }), "Give the link a title.")
      await form.getByRole("textbox", { name: "Title" }).fill("Office hours")
      await app.page.mouse.move(0, 0)
    },
    assert: async (app) => {
      const form = linkForm(app.page)
      for (const label of ["Length", "Days ahead", "Calendar"]) ensure(await rowIn(form, label).count(), `the form has no ${label} row`)
      ensure(await form.getByRole("switch", { name: "Weekdays only" }).isChecked(), "Weekdays only is not on for a new link")
      ensure((await form.getByRole("radiogroup", { name: "Days ahead" }).getByRole("radio", { checked: true }).innerText()).trim().toLowerCase() === "7 days", "a new link does not offer 7 days ahead")
      ensure(await form.getByText("A calendar on a mail account also emails the booker.").isVisible(), "CALENDAR has no helper line")
    },
  },
  {
    // The preview (brief C7): a viewer, a sheet on a phone, the info banner above the real page, whose
    // button reads BOOK (PREVIEW).
    name: "booking-preview",
    scenario: "booking-links",
    sean: { kind: "undrawn", area: "calendar", screen: "booking-preview" },
    run: async (app) => {
      await openLink(app, "Intro call")
      await previewIt(app)
    },
    assert: async (app) => {
      const layer = previewLayer(app.page)
      ensure(await layer.getByText("Preview: what visitors see. Booking here adds a real event.").isVisible(), "the preview has no banner")
      ensure(await layer.getByRole("button", { name: "Book (preview)" }).isVisible(), "the preview's button does not read BOOK (PREVIEW)")
      // The viewer's width on a desktop; in a window too narrow for it, the dialog takes the screen (contract 5.1c C10).
      if (app.size === "desktop") ensure(Math.round((await layer.boundingBox()).width) === dialogWidth(app, "viewer"), "the preview is not the viewer's width")
    },
  },
  {
    // Asserting: a link is created, previewed (the banner shows), booked, then moved and canceled
    // through the booker's page; canceling asks, with focus on its no.
    name: "booking-flow",
    sizes: ["desktop", "phone"],
    run: async (app) => {
      const { page } = app
      await bookingLinks(app)
      // No links yet: the empty state's NEW LINK, as a first-time owner finds it.
      await press(app, page.locator('section[aria-label="Booking links"]').getByRole("button", { name: "New link", exact: true }).last())
      const form = linkForm(page)
      await form.getByRole("textbox", { name: "Title" }).fill("Office hours")
      await press(app, formPrimary(form, "Create link"))
      await toastGone(app)
      await linkPane(page).waitFor()
      await previewIt(app)
      const layer = previewLayer(page)
      ensure(await layer.getByText("Preview: what visitors see. Booking here adds a real event.").isVisible(), "the preview has no banner")
      await book(app, layer, "Ines Duarte", "ines.duarte@example.com")
      ensure(await layer.getByText("You're booked.").isVisible(), "booking did not confirm")
      await press(app, layer.getByRole("button", { name: "See their page" }))
      const before = (await rowIn(layer, "When").innerText()).trim()
      await press(app, layer.getByRole("button", { name: "Pick a new time" }))
      await press(app, layer.getByRole("radiogroup", { name: "New times" }).getByRole("radio").nth(1))
      await press(app, layer.getByRole("button", { name: "Move", exact: true }))
      await layer.getByText(/^Moved to /).waitFor()
      ensure((await rowIn(layer, "When").innerText()).trim() !== before, "MOVE did not change the time")
      await press(app, layer.getByRole("button", { name: "Cancel booking" }))
      const ask = page.getByRole("dialog", { name: "Cancel this booking?" })
      ensure(await ask.isVisible(), "canceling did not ask")
      ensure(await ask.getByRole("button", { name: "Keep it" }).evaluate((el) => el === document.activeElement), "the question's focus is not on its no")
      await press(app, ask.getByRole("button", { name: "Cancel booking" }))
      await layer.getByText("This booking is canceled.").waitFor()
      ensure(!(await layer.getByRole("button", { name: "Pick a new time" }).count()), "a canceled booking can still move")
    },
  },
  {
    // The visitor's page (brief C7, B), in the focus frame at 432, led by the owner's name (Vale 56): BOOK // 30 MIN, the title, "With …"
    // and the note; FREE TIMES as one chip group across the days; YOUR DETAILS; one primary BOOK.
    name: "calendar-booking-page",
    path: INTRO,
    scenario: "booking-links",
    sean: { kind: "undrawn", area: "booking", screen: "page" },
    assert: async (app) => {
      const { page } = app
      const frame = page.locator('[data-slot="app-frame-focus-column"]')
      const box = await frame.boundingBox()
      ensure(Math.round(box.width) === (app.phone ? app.viewport.width : 432), `the column is ${Math.round(box.width)} wide`)
      ensure(/^BOOK · 30 MIN$/i.test((await page.locator('[data-slot="page-head-overline"]').first().innerText()).trim()), "the head's overline is not BOOK · 30 MIN")
      ensure((await page.getByRole("heading", { level: 1 }).innerText()).trim() === "Intro call", "the head does not name the link")
      ensure(await page.getByText(/^With /).isVisible(), "the page does not say who it is with")
      // Vale 56: the page leads with the owner's name, not Vale's lockup; a phone shows three days, then MORE DAYS.
      ensure(!(await page.locator('[data-slot^="app-lockup"]').count()), "the visitor's page shows Vale's lockup")
      const host = page.locator('[data-slot="booking-host"]')
      ensure((await host.count()) === 1, "the page does not lead with the owner's name")
      // The owner's name, not an account's label ("Personal", "Work") or a stand-in ("Me").
      ensure((await host.innerText()).trim() === "Alex Rivera", `the page leads with "${(await host.innerText()).trim()}", not the owner's name`)
      ensure(await page.getByText("With Alex Rivera", { exact: true }).isVisible(), "the page does not say it is with the owner")
      const days = page.locator('[data-slot="booking-day"]')
      const more = page.getByRole("button", { name: "More days", exact: true })
      if (app.phone) {
        ensure((await days.count()) === 3, `a phone shows ${await days.count()} days, not three`)
        ensure(await more.isVisible(), "a phone has no MORE DAYS")
      } else ensure(!(await more.count()), "a desktop has MORE DAYS")
      ensure(await page.getByText(/^Times are in your time zone \(.+\)\.$/).isVisible(), "the page does not name the visitor's zone")
      ensure((await page.getByRole("radiogroup", { name: "Free times" }).count()) === 1, "the free times are not one chip group")
      ensure((await page.getByRole("radiogroup", { name: "Free times" }).getByRole("radio").count()) > 4, "the page offers almost no times")
      for (const name of ["Name", "Email", "Note"]) ensure(await page.getByRole("textbox", { name }).isVisible(), `YOUR DETAILS has no ${name}`)
      ensure((await page.getByRole("button", { name: "Book", exact: true }).count()) === 1, "the page has no BOOK")
    },
  },
  {
    // BOOK stays on (ADR-0131): pressed with nothing filled in, the times, NAME and EMAIL each say what is
    // missing, and focus goes to the first time.
    name: "booking-page-missing",
    path: INTRO,
    scenario: "booking-links",
    run: async (app) => {
      const { page } = app
      await press(app, page.getByRole("button", { name: "Book", exact: true }))
      for (const words of ["Pick a time.", "Add your name.", "Add your email address."]) ensure(await page.getByText(words, { exact: true }).isVisible(), `BOOK does not say “${words}”`)
      const times = page.getByRole("radiogroup", { name: "Free times" }).getByRole("radio")
      ensure(await times.first().evaluate((el) => el === document.activeElement), "focus is not on the first time")
      await press(app, times.first())
      ensure(!(await page.getByText("Pick a time.", { exact: true }).count()), "the times stay marked once one is picked")
      await ensureMarks(app, page, page.getByRole("button", { name: "Book", exact: true }), page.getByRole("textbox", { name: "Name" }), "Add your name.")
    },
  },
  {
    // Booked (brief C7): BOOKED, "You're booked.", the time, the host's-calendar line, and CHANGE OR
    // CANCEL with the private link and COPY LINK.
    name: "booking-booked",
    path: INTRO,
    scenario: "booking-links",
    sean: { kind: "undrawn", area: "booking", screen: "booked" },
    run: async (app) => {
      await book(app, app.page, "Ines Duarte", "ines.duarte@example.com")
    },
    assert: async ({ page }) => {
      ensure(await page.getByText("You're booked.").isVisible(), "booking did not confirm")
      const row = rowIn(page, "Change or cancel")
      ensure(await row.getByRole("button", { name: "Copy link" }).isVisible(), "the private link has no COPY LINK")
      ensure(await row.getByText("Keep it. It's only for you.").isVisible(), "the private link has no warning")
    },
  },
  {
    // The booker's change page (brief C7, C): BOOKING, the title, WHEN in their zone, BOOKED BY; PICK A NEW
    // TIME and CANCEL BOOKING.
    name: "booking-change",
    path: CHANGE,
    scenario: "booking-booked",
    sean: { kind: "undrawn", area: "booking", screen: "change" },
    assert: async ({ page }) => {
      ensure(/^BOOKING$/i.test((await page.locator('[data-slot="page-head-overline"]').first().innerText()).trim()), "the head's overline is not BOOKING")
      ensure((await rowIn(page, "Booked by").textContent()).includes("Rui Costa"), "BOOKED BY does not name the booker")
      ensure(await rowIn(page, "When").getByText(/^In your time zone \(.+\)$/).isVisible(), "WHEN does not name the zone")
      ensure(await page.getByRole("button", { name: "Pick a new time" }).isEnabled(), "the booking cannot move")
      ensure(await page.getByRole("button", { name: "Cancel booking" }).isVisible(), "the booking cannot be canceled")
    },
  },
  {
    name: "booking-change-new-times",
    path: CHANGE,
    scenario: "booking-booked",
    run: async (app) => {
      await press(app, app.page.getByRole("button", { name: "Pick a new time" }))
      await press(app, app.page.getByRole("radiogroup", { name: "New times" }).getByRole("radio").first())
    },
    assert: async ({ page }) => ensure(await page.getByRole("button", { name: "Move", exact: true }).isEnabled(), "MOVE cannot be used with a time picked"),
  },
  {
    // A link that is off, deleted, or was never one: the critical empty state.
    name: "booking-link-off",
    path: "/book/00000000000000000000000000000000",
    assert: async ({ page }) => ensure(await page.getByText("This link isn't active.").isVisible(), "an unknown link does not say it isn't active"),
  },
  {
    name: "booking-no-times",
    path: INTRO,
    scenario: "booking-no-times",
    assert: async ({ page }) => {
      ensure(await page.getByText("No free times right now.").isVisible(), "a link with no times does not say so")
      ensure(!(await page.getByRole("button", { name: "Book", exact: true }).count()), "BOOK shows with nothing to book")
    },
  },
  {
    // Asserting: someone else took the time first. The page says so in a compact critical banner, and
    // the times load again without it.
    name: "booking-just-taken",
    path: INTRO,
    scenario: "booking-just-taken",
    run: async (app) => {
      const { page } = app
      const first = page.getByRole("radiogroup", { name: "Free times" }).getByRole("radio").first()
      const gone = await first.getAttribute("aria-label")
      await book(app, page, "Ines Duarte", "ines.duarte@example.com")
      await page.getByText("That time was just taken. Pick another.").waitFor()
      await app.settle()
      ensure(!(await page.getByRole("radio", { name: gone, exact: true }).count()), "the times did not reload without the taken one")
      ensure(!(await page.getByRole("radiogroup", { name: "Free times" }).getByRole("radio", { checked: true }).count()), "a time is still picked")
      await page.mouse.move(0, 0)
    },
  },
  { name: "booking-loading", path: INTRO, scenario: "booking-loading", loading: true, assert: async ({ page }) => ensure(await page.getByRole("status").filter({ hasText: "Loading free times…" }).count(), "the loading page says nothing to a screen reader") },
  {
    name: "booking-canceled",
    path: CHANGE,
    scenario: "booking-canceled",
    assert: async ({ page }) => {
      ensure(await page.getByText("This booking is canceled.").isVisible(), "a canceled booking does not say so")
      ensure(await rowIn(page, "Was").count(), "a canceled booking does not say when it was")
      ensure(!(await page.getByRole("button", { name: "Pick a new time" }).count()), "a canceled booking can still move")
    },
  },
  {
    name: "booking-started",
    path: CHANGE,
    scenario: "booking-started",
    assert: async ({ page }) => ensure(await page.getByText("This booking has started, so it can't be changed here.").isVisible(), "a started booking does not say it can't change"),
  },
  {
    name: "booking-moved-out",
    path: CHANGE,
    scenario: "booking-moved-out",
    assert: async ({ page }) => {
      ensure(await page.getByText("It has moved as often as it can. Write to Alex Rivera.").isVisible(), "a booking moved five times does not say so")
      ensure(await page.getByRole("button", { name: "Cancel booking" }).isVisible(), "a booking moved five times cannot be canceled")
    },
  },
  {
    // The desktop app has no public address (ADR-0026): Booking links says the pages need the gateway.
    name: "booking-desktop-app",
    scenario: "booking-desktop",
    run: (app) => bookingLinks(app),
    assert: async ({ page }) => {
      ensure(await page.getByText("Booking pages need the gateway.").isVisible(), "the desktop app does not say booking pages need the gateway")
      ensure(!(await button(page, "New link").count()), "the desktop app offers NEW LINK")
    },
  },
  {
    // The menu-bar calendar (ADR-0054, ADR-0100; brief C8), as a browser shows `/?mini`: the window's
    // column on the ground. Its month is the shared month grid (ADR-0088).
    name: "mini-calendar",
    path: "/?mini",
    assert: async ({ page }) => miniParts(page),
  },
  {
    // The window at its own width, 320, as the tray opens it.
    name: "mini-calendar-window",
    path: "/?mini",
    sizes: ["desktop"],
    viewport: { width: 320, height: 760 },
    sean: { kind: "undrawn", area: "calendar", screen: "menu-bar" },
    assert: async ({ page }) => {
      await miniParts(page)
      const box = await page.locator('[data-slot="mini-calendar"]').boundingBox()
      ensure(Math.round(box.width) === 320, `the window is ${Math.round(box.width)} wide`)
    },
  },
  {
    // Quick add in the window (ADR-0054; brief C4, C8): a sentence and Enter add the event, and its
    // day shows it in the list.
    name: "mini-calendar-quick-add",
    path: "/?mini",
    sizes: ["desktop"],
    viewport: { width: 320, height: 760 },
    run: async (app) => {
      const { page } = app
      const field = page.getByRole("textbox", { name: "Quick add event" })
      ensure((await field.getAttribute("placeholder")) === "Add an event, like “lunch fri 1pm”", "the quick-add field's placeholder changed")
      await field.fill("Pick up the bikes fri 4pm")
      await field.press("Enter")
      await app.settle()
      const day = page.getByRole("region", { name: "Tomorrow", exact: true })
      await day.waitFor()
      ensure(await day.getByRole("button", { name: /^Pick up the bikes, 4:00 PM/ }).isVisible(), "the added event is not in its day's list")
      ensure((await page.getByRole("gridcell", { name: /^Friday, November 13/ }).getAttribute("aria-selected")) === "true", "the added event's day is not picked")
      await page.mouse.move(0, 0)
    },
  },
  {
    // The date-and-time picker and the month grid's keys (ADR-0088; briefs M8 and C3), from the
    // composer's Send later: a popover on a desktop, a sheet on a phone. It ends on Friday the 20th
    // picked, so the picture shows the block, and today's edge under the 12th.
    name: "picker-keys",
    sean: { kind: "undrawn", area: "mail", screen: "pick-date-time" },
    run: async (app) => {
      const { page } = app
      const message = await compose(app)
      const open = async () => {
        // A phone's composer has no Send later button (brief M6): More's Send later…, then its row.
        if (app.phone) {
          await press(app, toolRow(app, await sendLater(app, message), "Pick date and time…"))
          return page.getByRole("dialog", { name: "Send later" })
        }
        // (Held as an element: an open menu hides the form behind it from roles.)
        const later = await message.getByRole("button", { name: "Send later" }).elementHandle()
        await later.click()
        await app.settle()
        // The one button opens the menu and anchors the picker: it says the menu's state, not the picker's.
        ensure((await later.getAttribute("aria-expanded")) === "true" && (await later.getAttribute("aria-haspopup")) === "menu", "Send later does not say its menu is open")
        await press(app, page.getByRole("menuitem", { name: "Pick date and time…" }))
        ensure((await later.getAttribute("aria-expanded")) === "false", "Send later says its menu is open under the picker")
        return page.getByRole("dialog", { name: "Send later" })
      }
      let picker = await open()
      // Esc closes the picker, and only the picker.
      await page.keyboard.press("Escape")
      await app.settle()
      ensure(!(await picker.count()), "Esc did not close the picker")
      ensure(await message.isVisible(), "Esc in the picker closed the message too")
      picker = await open()
      const box = await picker.boundingBox()
      if (app.phone) ensure(Math.round(box.width) === app.viewport.width && Math.round(box.y + box.height) === app.viewport.height, "on a phone the picker is not a sheet at the foot")
      else ensure(Math.round(box.width) === 320, `the picker's popover is ${Math.round(box.width)} wide, not 320`)
      const focused = () => page.evaluate(() => `${document.activeElement?.getAttribute("role")}: ${document.activeElement?.getAttribute("aria-label")}`)
      const grid = (month) => picker.getByRole("grid", { name: month })
      const day = (name) => picker.getByRole("gridcell", { name })
      // It opens on the picked day: today.
      ensure(/^gridcell: Thursday, November 12/.test(await focused()), `the picker opened on "${await focused()}", not on its day`)
      ensure((await day(/^Thursday, November 12/).getAttribute("aria-selected")) === "true", "today is not the picked day")
      ensure((await day(/^Thursday, November 12/).getAttribute("aria-current")) === "date", "today is not marked as today")
      // Arrows move a day, and a week.
      await page.keyboard.press("ArrowRight")
      ensure(/November 13/.test(await focused()), `ArrowRight went to "${await focused()}"`)
      await page.keyboard.press("ArrowDown")
      ensure(/November 20/.test(await focused()), `ArrowDown went to "${await focused()}"`)
      ensure((await day(/^Thursday, November 12/).getAttribute("aria-selected")) === "true", "moving with the arrows picked a day")
      // Enter picks.
      await page.keyboard.press("Enter")
      ensure((await day(/^Friday, November 20/).getAttribute("aria-selected")) === "true", "Enter did not pick the day")
      ensure(await picker.isVisible(), "Enter in the grid closed the picker")
      // Page Down and Page Up move a month; the grid is named for it.
      await page.keyboard.press("PageDown")
      await app.settle()
      ensure(await grid("December 2026").isVisible(), "Page Down did not show December")
      ensure(/December 20/.test(await focused()), `Page Down went to "${await focused()}"`)
      await page.keyboard.press("PageUp")
      await app.settle()
      ensure(await grid("November 2026").isVisible(), "Page Up did not return to November")
      // Home and End: the week's ends.
      await page.keyboard.press("Home")
      ensure(/Sunday, November 15/.test(await focused()), `Home went to "${await focused()}"`)
      await page.keyboard.press("End")
      ensure(/Saturday, November 21/.test(await focused()), `End went to "${await focused()}"`)
      // An arrow off the month's edge shows the next month.
      for (let i = 0; i < 2; i++) await page.keyboard.press("ArrowDown")
      await app.settle()
      ensure(await grid("December 2026").isVisible() && /December 5/.test(await focused()), `two weeks down went to "${await focused()}"`)
      // The paging buttons.
      await press(app, picker.getByRole("button", { name: "Previous month" }))
      ensure(await grid("November 2026").isVisible(), "Previous month did not return to November")
      // A past day cannot be picked (Vale 54): it says so, a press does nothing, and the keys stop at today.
      const error = picker.getByText("Pick a time at least a minute from now.")
      ensure(!(await error.count()), "the picker shows the error before a past time is picked")
      ensure((await day(/^Wednesday, November 11/).getAttribute("aria-disabled")) === "true", "a past day can be picked")
      await day(/^Wednesday, November 11/).click({ force: true })
      await app.settle()
      ensure((await day(/^Friday, November 20/).getAttribute("aria-selected")) === "true", "pressing a past day picked it")
      // From the picked Friday 20th, two weeks up would be the 6th: the keys stop at today, the 12th.
      await day(/^Friday, November 20/).focus()
      await page.keyboard.press("ArrowUp")
      await page.keyboard.press("ArrowUp")
      ensure(/November 12/.test(await focused()), `two weeks up from the 20th went to the past: "${await focused()}"`)
      // Earlier today is still a day you can pick, and a time already gone is the field's error; the primary does not schedule.
      await press(app, day(/^Thursday, November 12/))
      await picker.getByRole("textbox", { name: "Time" }).fill("08:00")
      ensure(await error.isVisible(), "a time earlier today shows no error")
      ensure((await picker.getByRole("textbox", { name: "Time" }).getAttribute("aria-invalid")) === "true", "the Time field is not marked invalid")
      await press(app, picker.getByRole("button", { name: "Schedule", exact: true }))
      ensure(await picker.isVisible(), "a past time was scheduled")
      // Back on a day ahead, the error goes.
      await press(app, day(/^Friday, November 20/))
      ensure(!(await error.count()), "the error stayed after a day ahead was picked")
      await page.mouse.move(0, 0)
    },
    assert: async ({ page }) => {
      const picker = page.getByRole("dialog", { name: "Send later" })
      ensure((await picker.getByRole("button", { name: "Schedule", exact: true }).count()) === 1, "the picker does not have its one primary")
      ensure((await picker.getByRole("gridcell").count()) === 42, "the month is not six weeks")
      ensure((await picker.getByRole("columnheader").count()) === 7, "the month has no weekday initials")
    },
  },
  {
    // The time-zone picker (ADR-0088; brief C3), from a new event: "Yours" first, found by typing.
    name: "zone-picker",
    run: async (app) => {
      const { page } = app
      const form = await newEvent(app)
      const open = async () => {
        await press(app, form.getByRole("button", { name: "Change time zone" }))
        return page.getByRole("dialog", { name: "Time zone" })
      }
      let picker = await open()
      const options = picker.getByRole("option")
      ensure(/^Yours · Los Angeles/.test((await options.first().innerText()).trim()), `the first zone is "${await options.first().innerText()}", not yours`)
      const all = await options.count()
      ensure(all > 300, `the list has ${all} zones`)
      const search = picker.getByRole("combobox", { name: "Search time zones" })
      await search.fill("lisb")
      await app.settle()
      const found = await options.allInnerTexts()
      ensure(found.length === 1 && /^Lisbon/.test(found[0].trim()), `"lisb" found: ${found.join(" | ")}`)
      // By short name too, and by region.
      await search.fill("PST")
      await app.settle()
      ensure(/^Yours/.test((await options.first().innerText()).trim()), "your zone is not found by its short name")
      await search.fill("europe")
      await app.settle()
      ensure((await options.count()) > 20 && (await options.count()) < all, `"europe" found ${await options.count()} zones`)
      await search.fill("zzzz")
      await app.settle()
      ensure(await picker.getByText("No time zone like that.").isVisible(), "nothing found says nothing")
      await search.fill("lisbon")
      await app.settle()
      await press(app, options.first())
      ensure(!(await picker.count()), "picking a zone did not close the picker")
      ensure(/^Lisbon \(/.test((await form.locator('[data-slot="event-zone"]').innerText()).trim()), "the event does not show Lisbon")
      ensure(/your time\.$/.test((await form.locator('[data-slot="zone-note"]').innerText()).trim()), "the event does not say what that is on your clock")
      // The picture: the list open again, narrowed, with the picked zone marked.
      picker = await open()
      await picker.getByRole("combobox", { name: "Search time zones" }).fill("lis")
      await app.settle()
    },
  },
]
