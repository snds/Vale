// Settings (ADR-0128, ADR-0133): a desktop's page beside its sections, a phone's cards, and every section the demo shows.
import { area, button, ensure, ensureMarks, formatBar, formLayer, formPrimary, press, settingsButton, sidebar, toastGone } from "./helpers.mjs"
import { calendarHours, calendarView } from "./calendar.mjs"

/** The list of sections: a desktop's in the sidebar's place, or a phone's cards. */
const sectionList = (page) => page.getByRole("navigation", { name: "Settings sections" })

/** A desktop shows the sections in the sidebar's place and the open one as a page (ADR-0128). */
const inWindow = (app) => app.size === "desktop"

/** Opens Settings, and one section of it when given. Mail's, calendar's and search's scenes use it too. */
export const settings = async (app, section) => {
  // On a desktop Settings is the whole window, with no second way in while it is open (ADR-0128).
  if (!(inWindow(app) && (await sectionList(app.page).count()))) await press(app, settingsButton(app.page))
  // A section's name, or its name and then more ("About, Server update available"; "Accounts, Robin Ash" on a phone).
  if (section) await press(app, sectionList(app.page).getByRole("button", { name: new RegExp(`^${section}( ?, |$)`) }))
}

/** The way back from a pushed section: a phone's top bar names where it goes. */
const back = (app) => press(app, app.page.getByRole("button", { name: /^Back( to |$)/ }).first())

/** The open section: its page, headed by its name. */
const sectionShows = async (page, name) => (await page.getByRole("region", { name, exact: true }).count()) > 0 && (await page.getByRole("heading", { name, exact: true, level: 1 }).first().isVisible())

/** The section list's names, in order, without what a mark or your name adds after the comma. */
export const listed = (page) =>
  sectionList(page)
    .getByRole("button")
    .evaluateAll((els) =>
      els
        .map((el) => (el.getAttribute("aria-labelledby") ? document.getElementById(el.getAttribute("aria-labelledby")) : el))
        .map((el) => (el.querySelector(".sr-only") ?? el).textContent.trim())
        .filter((name) => !name.startsWith("Back to "))
        .map((name) => name.split(",")[0]),
    )

/** A card of the open section, by its heading. */
const region = (page, name) => page.getByRole("region", { name, exact: true })
/** A row that holds its own control, by its name. A row that opens something is a button. */
const row = (page, name) => page.getByRole("group", { name, exact: true })

/** A row's select: a small one on a desktop, the value as a button on a phone. */
const select = (app, name) => (app.phone ? row(app.page, name).getByRole("button") : app.page.getByRole("combobox", { name, exact: true }))
/** What a row's select says now. */
export const value = async (app, name) => (await select(app, name).innerText()).trim()
/** Picks a value for a row: from its list, or on a phone from the sheet it opens. */
export const choose = async (app, name, to) => {
  await press(app, select(app, name))
  await press(app, app.phone ? app.page.getByRole("dialog", { name, exact: true }).getByText(to, { exact: true }) : app.page.getByRole("option", { name: to, exact: true }))
}

/** A reload, as a browser that kept this tab's storage: the app starts again on what it saved. */
const reload = async (app) => {
  await app.page.reload()
  await app.page.waitForFunction(() => !!document.getElementById("root")?.innerText.trim())
  await app.settle()
}

/** Nothing pointed at and nothing focused, for the picture. */
const rest = async ({ page }) => {
  await page.mouse.move(0, 0)
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur())
}

/** The Manage screen of the account named `name`, from Settings › Accounts. */
const manage = async (app, name) => {
  await settings(app, "Accounts")
  await press(app, region(app.page, "Your accounts").getByRole("button", { name, exact: true }))
}

const silent = async (page, what) => ensure(!(await page.locator("[data-sonner-toast]").count()), `${what} raised a toast`)

export const scenes = [
  {
    // A desktop's Accounts beside the sections; on a phone and at medium width, you and then the sections in
    // cards. The work account has lost its Google sign-in, as drawn. On the way, every section is reached from
    // the list and comes back.
    name: "settings",
    scenario: "sign-in-needed",
    sizes: ["desktop", "phone", "medium"],
    sean: { kind: "drawn", area: "settings", screen: "settings" },
    run: async (app) => {
      const { page } = app
      await settings(app)
      const names = await listed(page)
      ensure(names.length === 10, `the demo lists ${names.length} sections: ${names.join(", ")}`)
      const split = inWindow(app)
      for (const name of names) {
        await press(app, sectionList(page).getByRole("button", { name: new RegExp(`^${name}(, |$)`) }))
        ensure(await sectionShows(page, name), `${name} did not open from the list of sections`)
        if (split) {
          const current = sectionList(page).locator("[aria-current]")
          ensure((await current.count()) === 1 && (await current.getAttribute("aria-label")) === name, `the list does not mark ${name}, alone, as the open section`)
        } else {
          // Pushed: Back returns to the list, which marks nothing.
          if (app.phone) ensure(await button(page, "Back to Settings").isVisible(), `${name}'s Back does not say Settings`)
          await back(app)
          ensure(await sectionList(page).isVisible(), `Back from ${name} did not return to the list of sections`)
          ensure(!(await sectionList(page).locator("[aria-current]").count()), "a pushed section's list marks one current")
        }
      }
      if (split) {
        await press(app, sectionList(page).getByRole("button", { name: "Accounts", exact: true }))
        ensure(!(await sidebar(page).count()), "the app's sidebar still shows beside the sections")
        // Back to where you were, and in again.
        await press(app, page.getByRole("button", { name: "Back to Mail", exact: true }))
        ensure((await sidebar(page).count()) && !(await sectionList(page).count()), "Back to Mail did not leave Settings")
        await settings(app)
      }
      // The pointer leaves the last row it pressed, and the page is at its top again.
      await rest(app)
      await page.evaluate(() => document.querySelectorAll("[data-scroll-root], main, [data-slot]").forEach((el) => el.scrollTop && (el.scrollTop = 0)))
      await app.settle()
    },
    assert: async (app) => {
      const { page } = app
      if (inWindow(app)) {
        ensure(/^\s*Settings\s*$/.test(await page.locator('[data-slot="settings-label"]').innerText()) && (await page.getByRole("heading", { name: "Accounts", level: 1 }).isVisible()), "the header does not read Settings, then Accounts")
        const work = row(page, "Work")
        ensure(/Signed out by Google\. New mail has stopped\./.test(await work.textContent()), "the work account does not say what signing out means for the mail")
        ensure(await work.getByRole("button", { name: "Sign in", exact: true }).isVisible(), "the work account has no Sign in")
        return
      }
      ensure(await page.getByRole("heading", { name: "Settings", level: 1 }).isVisible(), "the page head does not say Settings")
      const you = sectionList(page).getByRole("button", { name: /^Accounts, / })
      ensure(/2 accounts/.test(await you.textContent()) && /1 needs sign-in/.test(await you.textContent()), "your row does not count the accounts and say that one needs you")
    },
  },
  {
    // A phone's Settings with nothing wrong: you, then the sections in three cards, and nothing above them.
    name: "settings-phone-index",
    sizes: ["phone"],
    run: async (app) => {
      await settings(app)
      await rest(app)
    },
    assert: async ({ page }) => {
      const cards = await sectionList(page).locator('[data-slot="setting-card"]').evaluateAll((els) => els.map((el) => el.querySelectorAll("button").length))
      ensure(cards.join() === "1,4,2,3", `the cards hold ${cards.join(", ")} rows, not 1, 4, 2 and 3`)
      ensure(!(await sectionList(page).getByText(/needs sign-in|not syncing/).count()), "your row is marked with nothing wrong")
    },
  },
  { name: "settings-accounts", sizes: ["desktop", "phone", "medium"], sean: { kind: "undrawn", area: "settings", screen: "accounts" }, run: (app) => settings(app, "Accounts") },
  {
    // ADD AN ACCOUNT opens first run's step 2 inside the Settings column, not the focus frame (brief
    // T1, X8; ADR-0107): the same form, under the pushed screen's head. Adding it returns to the list.
    name: "settings-add-account",
    scenario: "accounts-addable",
    sizes: ["desktop", "phone", "medium"],
    sean: { kind: "undrawn", area: "settings", screen: "add-account" },
    run: async (app) => {
      const { page } = app
      await settings(app, "Accounts")
      await press(app, page.getByRole("region", { name: "Add an account", exact: true }).getByRole("button", { name: "iCloud", exact: true }))
      ensure(!(await page.getByRole("main", { name: "First run" }).count()), "ADD AN ACCOUNT opened the focus frame")
      ensure(await page.getByRole("heading", { name: "Add iCloud" }).isVisible(), "the Settings column does not show Add iCloud")
      await page.getByRole("textbox", { name: "Email address" }).fill("robin.ash@icloud.com")
      await page.getByRole("textbox", { name: "Name on sent mail" }).fill("Robin Ash")
      await page.getByLabel("App-specific password").fill("abcd-efgh-ijkl-mnop")
      await page.mouse.move(0, 0)
      await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur())
    },
    assert: async ({ page }) => {
      ensure(await page.getByRole("button", { name: "Add account", exact: true }).isVisible(), "the form has no ADD ACCOUNT")
      ensure(await page.getByText("Checked before saving.").isVisible(), "ADD ACCOUNT has no Checked before saving.")
    },
  },
  {
    // Adding from Settings: the toast names the address and the list shows the new account, waiting for its first sync.
    name: "settings-add-account-done",
    scenario: "accounts-addable",
    sizes: ["desktop"],
    run: async (app) => {
      const { page } = app
      await settings(app, "Accounts")
      await press(app, page.getByRole("region", { name: "Add an account", exact: true }).getByRole("button", { name: "iCloud", exact: true }))
      await page.getByRole("textbox", { name: "Email address" }).fill("robin.ash@icloud.com")
      await page.getByLabel("App-specific password").fill("abcd-efgh-ijkl-mnop")
      await press(app, page.getByRole("button", { name: "Add account", exact: true }))
      ensure(/Added robin\.ash@icloud\.com/.test(await page.locator("[data-sonner-toast]").first().innerText()), "the toast does not read Added robin.ash@icloud.com")
      ensure(/iCloud · first sync/.test(await region(page, "Your accounts").getByRole("button", { name: "robin.ash", exact: true }).textContent()), "the new account's row does not read iCloud · first sync")
      await page.mouse.move(0, 0)
    },
  },
  {
    // Manage an account, pushed in the column (brief T1).
    name: "settings-manage-account",
    sizes: ["desktop", "phone", "medium"],
    sean: { kind: "undrawn", area: "settings", screen: "manage-account" },
    run: (app) => manage(app, "Personal"),
    assert: async ({ page }) => {
      for (const label of ["Name", "Address", "Provider", "Mail", "Calendars and contacts"]) ensure(await page.getByRole("group", { name: label, exact: true }).count(), `Manage has no ${label} row`)
      ensure(/me@personal\.example/.test(await row(page, "Address").textContent()), "Manage does not show the account's address")
      ensure(await button(page, "Remove account").isVisible(), "Manage has no REMOVE ACCOUNT")
      // The web demo cannot remove an account: REMOVE ACCOUNT is off and says why (Vale 60).
      const remove = button(page, "Remove account")
      ensure((await remove.getAttribute("aria-disabled")) === "true" || (await remove.isDisabled()), "the web demo's REMOVE ACCOUNT is not off")
      const why = await remove.evaluate((el) => (el.getAttribute("aria-describedby") ?? "").split(" ").map((id) => document.getElementById(id)?.textContent?.trim() ?? "").join(" "))
      ensure(/Not in the demo/.test(why), `REMOVE ACCOUNT's reason is "${why}"`)
    },
  },
  {
    // REMOVE ACCOUNT asks first, with focus on Cancel (cross-app decisions §10), and the demo's server says no.
    // Played as the desktop app (where removing an account works), since the web demo's button is off (Vale 60).
    name: "settings-remove-account",
    scenario: "desktop-update-ready",
    run: async (app) => {
      const { page } = app
      await manage(app, "Personal")
      await press(app, button(page, "Remove account"))
    },
    assert: async ({ page }) => {
      const question = page.getByRole("dialog").filter({ hasText: "Remove me@personal.example?" })
      ensure(await question.isVisible(), "REMOVE ACCOUNT did not ask")
      ensure(/Mail on the server is not affected\./.test(await question.innerText()), "the question does not say the server's mail stays")
      ensure((await page.evaluate(() => document.activeElement?.textContent?.trim())) === "Cancel", "focus is not on Cancel")
      ensure(await question.getByRole("button", { name: "Remove", exact: true }).isVisible(), "the yes does not repeat the verb")
    },
  },
  {
    // A failed save: the control stays as it was, with one critical line under it (brief T0).
    name: "settings-save-failed",
    scenario: "settings-save-fails",
    run: async (app) => {
      const { page } = app
      await settings(app, "Mail")
      const quote = page.getByRole("switch", { name: "Quote the message" })
      ensure(await quote.isChecked(), "the quote switch does not start on")
      await press(app, quote)
    },
    assert: async ({ page }) => {
      ensure(await page.getByRole("switch", { name: "Quote the message" }).isChecked(), "the switch did not return to on")
      const line = page.locator('[data-slot="save-failed"]')
      ensure((await line.count()) === 1, `${await line.count()} failure lines show, not one`)
      ensure(/read-only on this computer/.test(await line.innerText()), "the line does not give the server's words")
      ensure(!(await page.locator("[data-sonner-toast]").count()), "a failed save raised a toast")
    },
  },
  {
    // A team member: Accounts, Appearance, and Shortcuts and gestures.
    name: "settings-member",
    scenario: "member",
    sizes: ["desktop", "phone", "medium"],
    run: async (app) => {
      const { page } = app
      await settings(app)
      const names = await listed(page)
      ensure(JSON.stringify(names) === JSON.stringify(["Accounts", "Appearance", "Shortcuts and gestures"]), `the member's sections are: ${names.join(", ")}`)
      await press(app, sectionList(page).getByRole("button", { name: /^Accounts(, |$)/ }))
    },
    assert: async ({ page }) => {
      ensure(/Noor Haddad/.test(await region(page, "Shared inbox").innerText()) && (await page.getByText("Its accounts belong to the owner.").isVisible()), "the member's card does not say whose accounts these are")
      ensure(await button(page, "Sign out").isVisible(), "the member has no SIGN OUT")
    },
  },
  {
    // The gateway's owner: its sign-out is the last group of Accounts, no longer a button under the list (brief T1).
    name: "settings-gateway",
    scenario: "gateway-owner",
    sizes: ["desktop"],
    run: async (app) => {
      const names = await (await settings(app), listed(app.page))
      ensure(names.includes("Team") && names.includes("About") && !names.includes("Notifications") && !names.includes("Gateway updates"), `the owner's sections are: ${names.join(", ")}`)
      await press(app, sectionList(app.page).getByRole("button", { name: "Accounts", exact: true }))
    },
    assert: async ({ page }) => {
      const signedIn = row(page, "Signed in")
      ensure(/This server/.test(await signedIn.textContent()), "the gateway's row does not say This server")
      ensure(await signedIn.getByRole("button", { name: "Sign out", exact: true }).isVisible(), "the gateway's row has no SIGN OUT")
    },
  },
  {
    // Signatures and templates: a row per account with its signature's first line, and a row per template. Each opens its form.
    name: "settings-signatures",
    sizes: ["desktop", "phone", "medium"],
    sean: { kind: "undrawn", area: "settings", screen: "signatures" },
    run: (app) => settings(app, "Signatures and templates"),
    assert: async ({ page }) => {
      for (const name of ["Personal", "Work"]) ensure(/No signature/.test(await region(page, "Signatures").getByRole("button", { name, exact: true }).textContent()), `${name}'s signature row does not say No signature`)
      const templates = region(page, "Templates")
      ensure(await templates.getByRole("button", { name: "New template", exact: true }).isVisible(), "Templates has no New template")
      ensure(await templates.getByRole("button", { name: "Thanks, will reply soon", exact: true }).isVisible(), "the demo's template has no row")
      // Vale 3: the long name fits whole in the section list.
      if (await sectionList(page).isVisible()) {
        const item = sectionList(page).getByRole("button", { name: "Signatures and templates", exact: true })
        ensure(!(await item.evaluate((el) => [el, ...el.querySelectorAll("*")].some((e) => e.scrollWidth > e.clientWidth + 1))), "Signatures and templates is cut in the section list")
      }
    },
  },
  {
    // A row opens the form layer with the rich-text field and its format bar; SAVE keeps it, and the row
    // shows its first line. Opened again, the form holds what was saved (the picture).
    name: "settings-signature-edit",
    sizes: ["desktop", "phone", "medium"],
    sean: { kind: "undrawn", area: "settings", screen: "signature-edit" },
    run: async (app) => {
      const { page } = app
      await settings(app, "Signatures and templates")
      const personal = () => region(page, "Signatures").getByRole("button", { name: "Personal", exact: true })
      const open = async () => {
        await press(app, personal())
        return page.getByRole("dialog", { name: /Signature/ })
      }
      let form = await open()
      ensure(/Personal/.test(await form.innerText()), "the signature form does not name the account")
      const text = form.getByRole("textbox", { name: "Signature for me@personal.example" })
      await text.click()
      await page.keyboard.type("Robin Ash")
      await page.keyboard.press("Enter")
      await page.keyboard.type("Ash and Oak Studio · +1 503 555 0142")
      await formatBar(app, form, ["Bold", "Italic", "Link", "Bulleted list", "Numbered list", "Quote", "Code"])
      await press(app, formPrimary(form, "Save"))
      await form.waitFor({ state: "detached" })
      await app.settle()
      ensure(/Robin Ash/.test(await personal().textContent()), "the row does not show the signature's first line")
      ensure(!/Studio/.test(await personal().textContent()), "the row shows more than the first line")
      form = await open()
      ensure(/Ash and Oak Studio/.test(await form.innerText()), "the form does not hold the saved signature")
      await page.mouse.move(0, 0)
    },
  },
  {
    // A template's form (brief T3): NAME, SUBJECT ("Fills in when the message has none."), the text, SAVE.
    name: "settings-template-form",
    sizes: ["desktop", "phone", "medium"],
    sean: { kind: "undrawn", area: "settings", screen: "template-form" },
    run: async (app) => {
      const { page } = app
      await settings(app, "Signatures and templates")
      await press(app, region(page, "Templates").getByRole("button", { name: "New template", exact: true }))
      const form = page.getByRole("dialog", { name: /New template/ })
      ensure(await form.getByText("Fills in when the message has none.").isVisible(), "SUBJECT has no helper")
      await ensureMarks(app, form, formPrimary(form, "Save"), form.getByRole("textbox", { name: "Name" }), "Add a name so you can find it.")
      await form.getByRole("textbox", { name: "Name" }).fill("Invoice reminder")
      await form.getByRole("textbox", { name: "Subject (optional)" }).fill("Invoice 0142 is due Friday")
      await form.getByRole("textbox", { name: "Template text" }).click()
      await page.keyboard.type("Hi, a quick note that invoice 0142 is due on Friday. Thanks for sorting it.")
      ensure(!(await form.getByText("Add a name so you can find it.").count()), "NAME stays marked with a name in it")
      await page.mouse.move(0, 0)
    },
  },
  {
    // A saved template shows in the list with its subject. Delete is in its form; the toast's Undo brings it back.
    name: "settings-template-delete",
    run: async (app) => {
      const { page } = app
      await settings(app, "Signatures and templates")
      const templates = region(page, "Templates")
      await press(app, templates.getByRole("button", { name: "New template", exact: true }))
      const form = page.getByRole("dialog", { name: /New template/ })
      await form.getByRole("textbox", { name: "Name" }).fill("Invoice reminder")
      await form.getByRole("textbox", { name: "Subject (optional)" }).fill("Invoice 0142 is due Friday")
      await form.getByRole("textbox", { name: "Template text" }).click()
      await page.keyboard.type("Hi, a quick note that invoice 0142 is due on Friday.")
      await press(app, formPrimary(form, "Save"))
      await form.waitFor({ state: "detached" })
      await app.settle()
      const saved = () => templates.getByRole("button", { name: "Invoice reminder", exact: true })
      ensure(/Invoice 0142 is due Friday/.test(await saved().textContent()), "the saved template's row does not show its subject")
      await press(app, saved())
      await press(app, page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }))
      await page.getByRole("dialog").waitFor({ state: "detached" })
      await app.settle()
      ensure(!(await saved().count()), "Delete left the row")
      const toast = page.locator("[data-sonner-toast]").filter({ hasText: "Deleted Invoice reminder" })
      await press(app, toast.getByRole("button", { name: "Undo", exact: true }))
      await saved().waitFor()
      ensure(/Invoice 0142 is due Friday/.test(await saved().textContent()), "Undo did not bring the template back with its subject")
      await page.mouse.move(0, 0)
    },
  },
  {
    // Mail (ADR-0128, ADR-0133): the same cards at every size. Undo send is a choice of four, and Default
    // account shows with more than one account.
    name: "settings-mail",
    sizes: ["desktop", "phone", "medium"],
    sean: { kind: "drawn", area: "settings", screen: "mail" },
    run: (app) => settings(app, "Mail"),
    assert: async (app) => {
      const { page } = app
      for (const group of ["Reading", "Inbox", "Sending", "Replying", "Checking"]) ensure(await region(page, group).count(), `Mail has no ${group} group`)
      for (const [name, is] of Object.entries({ "Mark as read": "When opened", "Load remote images": "Ask each time", "Undo send": "10 seconds", "Default account": "Personal", "Check for new mail": "Every 2 minutes" })) ensure((await value(app, name)) === is, `${name} reads “${await value(app, name)}”, not ${is}`)
      if (inWindow(app)) {
        const card = await page.locator(".setting-card").first().boundingBox()
        ensure(card.width <= 616, `a card is ${card.width} wide, more than the page's 680 less its margins`)
      }
      for (const name of ["Bundle newsletters", "No reply yet"]) ensure(await page.getByRole("switch", { name, exact: true }).isChecked(), `${name} is not on`)
      ensure(!(await page.getByText(/Notify for|Summaries/).count()), "Mail shows a row it has no setting for")
      await silent(page, "Mail")
    },
  },
  {
    // Each Mail row changes its real setting and the change outlives a reload (brief T2): the demo
    // keeps what was saved in this tab, as the core keeps it on disk (scenario settings-kept).
    name: "settings-mail-kept",
    scenario: "settings-kept",
    sizes: ["desktop", "phone"],
    run: async (app) => {
      const { page } = app
      await settings(app, "Mail")
      for (const [name, to] of [["Load remote images", "From contacts"], ["Mark as read", "After 3 seconds"], ["Check for new mail", "Every 15 minutes"], ["Undo send", "20 seconds"], ["Default account", "Work"]]) await choose(app, name, to)
      for (const name of ["Write below the quote", "Ask for read receipts", "Screener", "Bundle newsletters", "No reply yet"]) await press(app, page.getByRole("switch", { name, exact: true }))
      // Quote off turns Write below the quote off, with its reason.
      await press(app, page.getByRole("switch", { name: "Quote the message" }))
      ensure(await page.getByText("Needs Quote the message.").isVisible(), "Write below the quote does not say why it is off")
      ensure(!(await page.locator("[data-sonner-toast]").count()), "a saved setting raised a toast")
      await reload(app)
      // The Inbox follows: no newsletters row. A new message starts from the chosen account.
      ensure(!(await page.getByRole("button", { name: /^Newsletters/ }).count()), "the newsletters are still one row in the Inbox")
      await settings(app, "Mail")
    },
    assert: async (app) => {
      const { page } = app
      for (const [name, is] of [["Load remote images", "From contacts"], ["Mark as read", "After 3 seconds"], ["Check for new mail", "Every 15 minutes"], ["Undo send", "20 seconds"], ["Default account", "Work"]]) ensure((await value(app, name)) === is, `${name} did not survive a reload`)
      for (const [name, on] of [["Quote the message", false], ["Ask for read receipts", true], ["Screener", true], ["Bundle newsletters", false], ["No reply yet", false]]) ensure((await page.getByRole("switch", { name, exact: true }).isChecked()) === on, `${name} did not survive a reload`)
    },
  },
  {
    // Senders you decided: each says what was decided, with the way back. A second decision is in the row's
    // menu. Let in takes the row away.
    name: "settings-senders-decided",
    scenario: "senders-decided",
    sizes: ["desktop", "phone", "medium"],
    sean: { kind: "undrawn", area: "settings", screen: "senders" },
    run: async (app) => {
      const { page } = app
      await settings(app, "Mail")
      const list = region(page, "Senders you decided")
      ensure((await list.getByRole("group").count()) === 4, `Senders you decided lists ${await list.getByRole("group").count()}, not four`)
      const text = await list.innerText()
      for (const says of ["Kept out", "Blocked", "Always in People", "Always in Updates"]) ensure(text.includes(says), `no sender says ${says}`)
      ensure(await list.getByRole("button", { name: /^Unblock, / }).isVisible(), "the blocked sender has no Unblock")
      ensure(await list.getByRole("button", { name: /^Reset category, / }).isVisible(), "the sender in People has no Reset category")
      await press(app, list.getByRole("button", { name: /More actions.*Design Systems Weekly/ }))
      const second = page.getByRole(app.phone ? "button" : "menuitem", { name: "Reset category", exact: true })
      ensure(await second.first().isVisible(), "the second decision is not in the row's menu")
      await page.keyboard.press("Escape")
      await app.settle()
      await press(app, list.getByRole("button", { name: /^Let in, (Riley Growth|hi@growth\.example)/ }))
      await page.waitForFunction(() => !document.querySelector('[aria-label="Senders you decided"]')?.textContent?.includes("hi@growth.example"))
      await app.settle()
      ensure((await list.getByRole("group").count()) === 3, "Let in left the row")
      await list.evaluate((el) => el.scrollIntoView({ block: "center" }))
      await rest(app)
    },
  },
  {
    // Calendar: Time, Calls and, on a computer, Menu bar. Weeks start on Sunday until Monday is picked. No
    // week numbers and no default alert (W4).
    name: "settings-calendar",
    sizes: ["desktop", "phone", "medium"],
    sean: { kind: "undrawn", area: "settings", screen: "calendar" },
    run: (app) => settings(app, "Calendar"),
    assert: async (app) => {
      const { page } = app
      for (const group of ["Time", "Calls"]) ensure(await region(page, group).count(), `Calendar has no ${group} card`)
      ensure((await region(page, "Menu bar").count()) === (app.phone ? 0 : 1), app.phone ? "a phone has a Menu bar card" : "Calendar has no Menu bar card")
      ensure(await page.getByRole("switch", { name: "Open calls in their own apps" }).isChecked(), "Open calls in their own apps is not on")
      if (!app.phone) ensure(await page.getByRole("switch", { name: "Show what's next" }).isChecked(), "Show what's next is not on")
      ensure((await value(app, "Weeks start on")) === "Sunday", "weeks do not start on Sunday")
      ensure(!(await page.getByText(/Week numbers|Default alert/).count()), "Calendar shows a row it has no setting for")
    },
  },
  {
    // Weeks start on (Vale 46): Monday is kept on this device, and outlives a reload.
    name: "settings-week-starts",
    sizes: ["desktop", "phone"],
    run: async (app) => {
      await settings(app, "Calendar")
      await choose(app, "Weeks start on", "Monday")
      await reload(app)
      await settings(app, "Calendar")
    },
    assert: async (app) => {
      ensure((await value(app, "Weeks start on")) === "Monday", "Monday did not outlive a reload")
      const first = await app.page.evaluate(() => localStorage.getItem("vale.calendar.weekStarts"))
      ensure(first === "1", `the device keeps ${first}, not Monday`)
    },
  },
  {
    // Calendar's switches change their settings and outlive a reload; Show what's next needs the menu
    // bar and says so. A failed save returns the switch with its line (scenario settings-save-fails).
    name: "settings-calendar-kept",
    scenario: "settings-kept",
    sizes: ["desktop"],
    run: async (app) => {
      const { page } = app
      await settings(app, "Calendar")
      await press(app, page.getByRole("switch", { name: "Open calls in their own apps" }))
      await press(app, page.getByRole("switch", { name: "Calendar in the menu bar" }))
      ensure(await page.getByText("Needs Calendar in the menu bar.").isVisible(), "Show what's next does not say why it is off")
      await reload(app)
      await settings(app, "Calendar")
      ensure(!(await page.getByRole("switch", { name: "Open calls in their own apps" }).isChecked()), "Open calls in their own apps did not survive a reload")
      ensure(!(await page.getByRole("switch", { name: "Calendar in the menu bar" }).isChecked()), "Calendar in the menu bar did not survive a reload")
      await press(app, page.getByRole("switch", { name: "Calendar in the menu bar" }))
      ensure(await page.getByRole("switch", { name: "Show what's next" }).isChecked(), "Show what's next lost its own setting")
    },
  },
  {
    // A failed save in Calendar and Notifications: the control returns, one line under its row (brief T0).
    name: "settings-calendar-save-failed",
    scenario: "settings-save-fails",
    sizes: ["desktop"],
    run: async (app) => {
      const { page } = app
      await settings(app, "Calendar")
      const calls = page.getByRole("switch", { name: "Open calls in their own apps" })
      await press(app, calls)
      ensure(await calls.isChecked(), "Open calls in their own apps did not return to on")
      ensure(/read-only on this computer/.test(await region(page, "Calls").locator('[data-slot="save-failed"]').innerText()), "no line under Open calls in their own apps")
      ensure(!(await page.locator("[data-sonner-toast]").count()), "a failed save raised a toast")
    },
  },
  {
    // The second time zone (ADR-0088; brief T4): a row in Settings › Calendar on the zone picker,
    // "None" first. Picked there, it still adds its column of hours to the calendar's time grid.
    name: "settings-second-zone",
    run: async (app) => {
      const { page } = app
      await settings(app, "Calendar")
      const zone = row(page, "Second time zone")
      ensure(/None/.test(await zone.textContent()), "the row does not start at None")
      await press(app, zone.getByRole("button"))
      const picker = page.getByRole("dialog", { name: "Second time zone" })
      const options = picker.getByRole("option")
      ensure((await options.first().innerText()).trim().startsWith("None"), "the second zone's list does not start with None")
      ensure(!(await picker.getByRole("option", { name: /Los Angeles/ }).count()), "the second zone's list offers your own zone")
      await picker.getByRole("combobox", { name: "Search time zones" }).fill("lisbon")
      await app.settle()
      await press(app, options.first())
      ensure(/Lisbon \(/.test(await zone.textContent()), "the row does not show Lisbon")
      // The time grid's second gutter.
      // The Day as hours (ADR-0098: cards by default, an Hours switch).
      await calendarView(app, "Day")
      await calendarHours(app, true)
    },
    assert: async ({ page }) => {
      const gutter = page.locator('[data-slot="second-zone"]')
      ensure(await gutter.isVisible(), "the time grid has no second column of hours")
      ensure((await gutter.getAttribute("aria-label")) === "Hours in Lisbon", "the second column is not Lisbon's")
    },
  },
  {
    // Appearance (brief T9): one Theme row, System, Light and Dark. A chip switches the whole app at
    // once, and the choice is read back after a reload. The picture ends on the picture's own theme.
    name: "settings-appearance",
    sizes: ["desktop", "phone", "medium"],
    sean: { kind: "undrawn", area: "settings", screen: "appearance" },
    run: async (app) => {
      const { page } = app
      await settings(app, "Appearance")
      const chips = () => page.getByRole("radiogroup", { name: "Theme" })
      const dark = () => page.evaluate(() => document.documentElement.classList.contains("dark"))
      const own = app.theme === "dark" ? "Dark" : "Light"
      const other = app.theme === "dark" ? "Light" : "Dark"
      ensure(await chips().getByRole("radio", { name: own, exact: true }).isChecked(), `${own} is not the checked theme`)
      await press(app, chips().getByRole("radio", { name: other, exact: true }))
      ensure((await dark()) === (other === "Dark"), `${other} did not switch the app`)
      const ground = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
      const stored = await page.evaluate(() => localStorage.getItem("theme"))
      ensure(stored === (other === "Dark" ? "dark" : "light"), `the choice is stored as ${stored}`)
      // A reload: the harness writes the picture's theme on every load, so the scene puts back what the
      // app stored, as a browser that kept its storage would; the app must start on it.
      await page.context().addInitScript((t) => localStorage.setItem("theme", t), stored)
      await page.reload()
      await page.waitForFunction(() => !!document.getElementById("root")?.innerText.trim())
      await app.settle()
      ensure((await dark()) === (other === "Dark"), `${other} did not survive a reload`)
      ensure((await page.evaluate(() => getComputedStyle(document.body).backgroundColor)) === ground, "the ground changed on reload")
      // Back to the picture's theme, in Settings › Appearance.
      await settings(app, "Appearance")
      await press(app, chips().getByRole("radio", { name: own, exact: true }))
      await page.mouse.move(0, 0)
    },
    assert: async (app) => {
      const chips = app.page.getByRole("radiogroup", { name: "Theme" })
      ensure((await chips.getByRole("radio").count()) === 3, "the Theme row does not have its three choices")
      const picked = app.theme === "dark" ? "Dark" : "Light"
      ensure(await chips.getByRole("radio", { name: picked, exact: true }).isChecked(), `${picked} is not the checked theme`)
    },
  },
  {
    // Appearance's other choices (ADR-0133): each changes the page's root at once and outlives a reload. Roomy,
    // Large, two preview lines and photos show in the two sample messages.
    name: "settings-appearance-choices",
    sizes: ["desktop", "phone"],
    sean: { kind: "drawn", area: "settings", screen: "appearance-choices" },
    run: async (app) => {
      const { page } = app
      await settings(app, "Appearance")
      const root = (name) => page.evaluate((n) => document.documentElement.getAttribute(n), name)
      const size = () => page.evaluate(() => getComputedStyle(document.documentElement).fontSize)
      ensure((await size()) === "16px" && (await root("data-density")) === null, "Appearance does not start at the standard size and density")
      const slider = page.getByRole("slider", { name: "Text size" })
      ensure((await slider.getAttribute("aria-valuetext")) === "Standard", "Text size does not start at Standard")
      await slider.focus()
      await page.keyboard.press("ArrowRight")
      await app.settle()
      ensure((await size()) === "18px" && (await slider.getAttribute("aria-valuetext")) === "Large", `one step up is ${await size()}, not 18px`)
      await press(app, page.getByRole("radiogroup", { name: "Density" }).getByRole("radio", { name: "Roomy", exact: true }))
      ensure((await root("data-density")) === "roomy", "Roomy did not reach the page")
      await choose(app, "Preview lines", "2 lines")
      await press(app, page.getByRole("switch", { name: "Sender photos" }))
      await choose(app, "More contrast", "On")
      ensure((await root("data-contrast")) === "more", "More contrast did not reach the page")
      await choose(app, "Less motion", "On")
      ensure((await root("data-motion")) === "reduced", "Less motion did not reach the page")
      await press(app, page.getByRole("switch", { name: "Underline links" }))
      await silent(page, "a choice of looks")
      await reload(app)
      ensure((await size()) === "18px" && (await root("data-density")) === "roomy" && (await root("data-contrast")) === "more" && (await root("data-motion")) === "reduced" && (await root("data-underline-links")) === "", "a choice did not outlive a reload")
      await settings(app, "Appearance")
      ensure((await value(app, "Preview lines")) === "2 lines", "Preview lines did not outlive a reload")
      await rest(app)
    },
    assert: async ({ page }) => {
      ensure(await page.getByRole("switch", { name: "Sender photos" }).isChecked(), "Sender photos did not outlive a reload")
      ensure(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), "larger text makes the page scroll sideways")
    },
  },
  {
    // The Inbox with those choices: smallest text and Compact on one picture, Largest and Roomy on the other.
    name: "settings-appearance-inbox-compact",
    run: async (app) => {
      await app.page.evaluate(() => localStorage.setItem("vale.look", JSON.stringify({ textSize: 0, density: "compact", previewLines: 0 })))
      await reload(app)
    },
    assert: async ({ page }) => ensure((await page.evaluate(() => document.documentElement.dataset.density)) === "compact", "the Inbox is not Compact"),
  },
  {
    name: "settings-appearance-inbox-large",
    sizes: ["desktop", "phone", "medium"],
    run: async (app) => {
      await app.page.evaluate(() => localStorage.setItem("vale.look", JSON.stringify({ textSize: 5, density: "roomy", previewLines: 3, photos: true })))
      await reload(app)
    },
    assert: async ({ page }) => {
      ensure((await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)) === "22px", "the Inbox is not at the largest text")
      ensure(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), "the largest text makes the Inbox scroll sideways")
    },
  },
  {
    // Shortcuts and gestures: the picture of the tiles as set (no words, hidden from screen readers), a select
    // for each, the keys in Mail and Calendar as buttons, and the keys that stay the same. A phone has swipes alone.
    name: "settings-shortcuts",
    sizes: ["desktop", "phone", "medium"],
    sean: { kind: "undrawn", area: "settings", screen: "shortcuts" },
    run: (app) => settings(app, "Shortcuts and gestures"),
    assert: async (app) => {
      const { page } = app
      const swipes = region(page, "Swipes in the mail list")
      const picture = swipes.locator("[inert]")
      ensure((await picture.getAttribute("aria-hidden")) === "true", "the swipe picture is not hidden from screen readers")
      ensure((await picture.locator('[data-slot="swipe-action"]').count()) === 2, "the picture does not show the demo's two tiles, Read and Archive")
      for (const [name, is] of [["Swipe right", "Read or unread"], ["Swipe left", "Archive"], ["Swipe left, second button", "Nothing"], ["Swipe left, third button", "Nothing"]]) ensure((await value(app, name)) === is, `${name} does not read ${is}`)
      ensure(await swipes.getByText("All the way runs it.").isVisible(), "Swipe left does not say that all the way runs it")
      if (app.phone) return ensure(!(await region(page, "Keys in Mail").count()), "a phone lists keys")
      ensure(await region(page, "Keys in Mail").getByRole("button", { name: "Change the key for Archive, or back to the inbox, E" }).isVisible(), "Archive has no key button")
      ensure(await region(page, "Keys in Mail").getByRole("button", { name: "Add a key for Snooze until next week" }).isVisible(), "a command with no key has no Add")
      ensure(await region(page, "Keys in Calendar").getByRole("button", { name: /^Change the key for Go to today, / }).isVisible(), "Go to today has no key button")
      const facts = region(page, "These stay the same")
      ensure((await facts.getByRole("group").count()) === 7, `These stay the same lists ${await facts.getByRole("group").count()} keys, not seven`)
      ensure(!(await facts.getByRole("button").count()), "a fixed key can be changed")
      ensure(!(await button(page, "Reset keys").count()), "Reset keys shows with nothing changed")
    },
  },
  {
    // A key, remapped (brief T6): ARCHIVE to X saves silently; then S, Star's key, for Next conversation swaps the two,
    // and the toast names the other command. Reset keys shows. The picture: a key button waiting, "Press a key".
    name: "settings-shortcuts-capture",
    sizes: ["desktop", "medium"],
    sean: { kind: "undrawn", area: "settings", screen: "shortcuts-capture" },
    run: async (app) => {
      const { page } = app
      await settings(app, "Shortcuts and gestures")
      const mail = region(page, "Keys in Mail")
      // The key button ends the command's row, after Use no key while it waits.
      const keyOf = (does) => mail.getByRole("group", { name: does, exact: true }).locator(".key-box button")
      await press(app, keyOf("Archive, or back to the inbox"))
      ensure(/press a key/i.test(await keyOf("Archive, or back to the inbox").innerText()), "the key button does not wait for a key")
      await page.keyboard.press("x")
      await app.settle()
      ensure((await keyOf("Archive, or back to the inbox").innerText()).trim() === "X", "Archive's key is not X")
      ensure(!(await page.locator("[data-sonner-toast]").count()), "a key with no clash raised a toast")
      await press(app, keyOf("Next conversation"))
      await page.keyboard.press("s")
      await app.settle()
      const toast = page.locator("[data-sonner-toast]").filter({ hasText: "Swapped with Star or unstar" })
      await toast.waitFor()
      ensure((await keyOf("Next conversation").innerText()).trim() === "S", "Next conversation did not take S")
      ensure((await keyOf("Star or unstar").innerText()).trim() === "J", "Star did not take Next conversation's J")
      await toastGone(app)
      // Esc gives up a capture and keeps the key.
      await press(app, keyOf("Mark unread"))
      await page.keyboard.press("Escape")
      await app.settle()
      ensure((await keyOf("Mark unread").innerText()).trim() === "U", "Esc did not keep Mark unread's key")
      ensure(await button(page, "Reset keys").isVisible(), "Reset keys does not show with keys changed")
      await press(app, keyOf("Snooze until tomorrow"))
      await page.mouse.move(0, 0)
    },
  },
  {
    // Swipes and keys outlive a reload (scenario settings-kept). Use no key takes a command's key away, and
    // Reset keys brings the defaults back, with Undo.
    name: "settings-shortcuts-kept",
    scenario: "settings-kept",
    sizes: ["desktop", "phone"],
    run: async (app) => {
      const { page } = app
      await settings(app, "Shortcuts and gestures")
      await choose(app, "Swipe left, third button", "Star")
      const keyOf = (does) => region(page, "Keys in Mail").getByRole("group", { name: does, exact: true }).locator(".key-box button")
      const keyIs = async (does) => (await keyOf(does).innerText()).trim()
      const archive = "Archive, or back to the inbox"
      if (!app.phone) {
        await press(app, keyOf(archive))
        await page.keyboard.press("x")
        await app.settle()
        await press(app, keyOf("Mark unread"))
        await press(app, button(page, "Use no key"))
        ensure((await keyIs("Mark unread")) === "Add", "Use no key left a key on Mark unread")
      }
      await silent(page, "a change")
      await reload(app)
      await settings(app, "Shortcuts and gestures")
      ensure((await value(app, "Swipe left, third button")) === "Star", "the third button did not survive a reload")
      ensure((await region(page, "Swipes in the mail list").locator('[inert] [data-slot="swipe-action"]').count()) === 3, "the picture does not show the third tile")
      if (app.phone) return
      ensure((await keyIs(archive)) === "X", "Archive's key did not survive a reload")
      ensure((await keyIs("Mark unread")) === "Add", "the removed key came back after a reload")
      await press(app, button(page, "Reset keys"))
      const toast = page.locator("[data-sonner-toast]").filter({ hasText: "Keys reset to the defaults" })
      await toast.waitFor()
      ensure((await keyIs(archive)) === "E", "Reset keys did not bring E back")
      await press(app, toast.getByRole("button", { name: "Undo", exact: true }))
      ensure((await keyIs(archive)) === "X", "Undo did not bring the keys back")
      await page.mouse.move(0, 0)
    },
  },
  {
    // AI: who answers, as four choices, Nobody chosen; nothing else until there is someone.
    name: "settings-ai",
    sizes: ["desktop", "phone", "medium"],
    sean: { kind: "undrawn", area: "settings", screen: "ai" },
    run: (app) => settings(app, "AI"),
    assert: async ({ page }) => {
      const who = page.getByRole("radiogroup", { name: "Who answers" })
      ensure((await who.getByRole("radio").count()) === 4, "Who answers is not four choices")
      ensure(await who.getByRole("radio", { name: "Nobody" }).isChecked(), "Nobody is not chosen")
      ensure(!(await row(page, "Connection").count()), "a connection row shows while AI is off")
      ensure(!(await page.getByRole("switch", { name: /Summaries/ }).count()), "the drawn Summaries switch is built (W6)")
    },
  },
  {
    // Claude with your key: the key goes in once; saved, the row says where it is, with Replace and Remove. The
    // model is a select of what the service lists. No toast.
    name: "settings-ai-key",
    sizes: ["desktop", "phone"],
    sean: { kind: "undrawn", area: "settings", screen: "ai-key" },
    run: async (app) => {
      const { page } = app
      await settings(app, "AI")
      await press(app, page.getByRole("radio", { name: "Claude", exact: true }))
      const key = page.getByRole("form", { name: "Key" })
      await ensureMarks(app, key, key.getByRole("button", { name: "Save", exact: true }), key.getByLabel("Key"), "Paste the key first.")
      await key.getByLabel("Key").fill("sk-ant-api03-demo-key-0042")
      await press(app, key.getByRole("button", { name: "Save", exact: true }))
      const saved = row(page, "Key")
      ensure(/In your system keychain\./.test(await saved.textContent()), "the saved key's row does not say where it is")
      for (const name of ["Replace", "Remove"]) ensure(await saved.getByRole("button", { name, exact: true }).isVisible(), `the saved key has no ${name}`)
      ensure(!(await page.getByText("sk-ant-api03-demo-key-0042").count()), "the key is shown back")
      await row(page, "Connection").getByText("Connected", { exact: true }).waitFor()
      ensure((await value(app, "Model")) === "claude-opus-5-5", `Model reads ${await value(app, "Model")}`)
      await silent(page, "saving the key")
      // Remove asks first, focus on Cancel.
      await press(app, saved.getByRole("button", { name: "Remove", exact: true }))
      ensure(await page.getByRole("dialog", { name: "Remove the key?" }).isVisible(), "Remove did not ask")
      ensure((await page.evaluate(() => document.activeElement?.textContent?.trim())) === "Cancel", "focus is not on Cancel")
      await page.keyboard.press("Escape")
      await app.settle()
      await rest(app)
    },
  },
  {
    // A model on this computer: its address, the model from what it lists, Connected. It outlives a reload.
    name: "settings-ai-kept",
    scenario: "settings-kept",
    sizes: ["desktop"],
    run: async (app) => {
      const { page } = app
      await settings(app, "AI")
      await press(app, page.getByRole("radio", { name: "This computer", exact: true }))
      ensure(await page.getByRole("textbox", { name: "Server address" }).isVisible(), "no Server address")
      await choose(app, "Model", "qwen3:8b")
      await reload(app)
      await settings(app, "AI")
      ensure(await page.getByRole("radio", { name: "This computer", exact: true }).isChecked(), "the choice did not survive a reload")
      await row(page, "Connection").getByText("Connected", { exact: true }).waitFor()
      ensure((await value(app, "Model")) === "qwen3:8b", "the model did not survive a reload")
      await page.mouse.move(0, 0)
    },
  },
  {
    // Notes: Sync (encryption off until there is one), Reading's two switches, and moving notes in and out. A team
    // member has no Notes section (settings-member).
    name: "settings-notes",
    sizes: ["desktop", "phone", "medium"],
    sean: { kind: "undrawn", area: "settings", screen: "notes" },
    run: (app) => settings(app, "Notes"),
    assert: async ({ page }) => {
      const sync = row(page, "Sync between devices")
      ensure(/Through a small server you run\./.test(await sync.textContent()) && (await sync.getByRole("button", { name: "Set up", exact: true }).isVisible()), "Sync between devices is not off with Set up")
      const sealed = page.getByRole("switch", { name: "End-to-end encryption" })
      ensure(!(await sealed.isChecked()) && (await sealed.getAttribute("aria-disabled")) === "true" && (await page.getByText("Needs sync between devices.").isVisible()), "End-to-end encryption is not off with its reason")
      ensure((await page.getByRole("switch", { name: "Find text in images" }).isChecked()) && (await page.getByText("Read on this device.").isVisible()), "Find text in images is not on with its line")
      ensure(await page.getByRole("switch", { name: "Move checked items down" }).isChecked(), "Move checked items down is not on")
      ensure(/Apple Notes, Google Keep, or Markdown/.test(await row(page, "Import").textContent()), "Import does not name its sources")
      ensure(/Every note as Markdown/.test(await row(page, "Export").textContent()), "Export does not say what it saves")
    },
  },
  {
    // The two switches outlive a reload (scenario settings-kept), and save without a toast.
    name: "settings-notes-kept",
    scenario: "settings-kept",
    sizes: ["desktop"],
    run: async (app) => {
      const { page } = app
      await settings(app, "Notes")
      await press(app, page.getByRole("switch", { name: "Find text in images" }))
      await press(app, page.getByRole("switch", { name: "Move checked items down" }))
      ensure(!(await page.locator("[data-sonner-toast]").count()), "a switch raised a toast")
      await reload(app)
      await settings(app, "Notes")
      ensure(!(await page.getByRole("switch", { name: "Find text in images" }).isChecked()), "Find text in images did not survive a reload")
      ensure(!(await page.getByRole("switch", { name: "Move checked items down" }).isChecked()), "Move checked items down did not survive a reload")
    },
  },
  {
    // Set up sync (brief T5) in the form layer: its parts, Esc, Discard changes?, and Ctrl+Enter's TURN ON SYNC; the
    // row then reads Connecting… with CHANGE, and after a reload too. The picture: the form again, now SAVE and TURN OFF SYNC.
    name: "settings-sync-setup",
    sizes: ["desktop", "phone"],
    sean: { kind: "undrawn", area: "settings", screen: "sync-setup" },
    run: async (app) => {
      const { page } = app
      await settings(app, "Notes")
      const sync = () => row(page, "Sync between devices")
      const open = async () => {
        await press(app, sync().getByRole("button", { name: /^(Set up|Change)$/ }))
        return page.getByRole("dialog", { name: /Sync between devices/ })
      }
      await formLayer(app, {
        open,
        write: async (form) => {
          await form.getByRole("textbox", { name: "Server address" }).fill("ws://localhost:1")
          await form.getByLabel("Token").fill("relay-token-from-the-demo-0042")
        },
        primary: "Turn on sync",
      })
      ensure(/Connecting…/.test(await sync().textContent()) && (await sync().getByRole("button", { name: "Change", exact: true }).isVisible()), "the row does not read Connecting… with CHANGE")
      ensure((await page.getByRole("switch", { name: "End-to-end encryption" }).getAttribute("aria-disabled")) !== "true", "encryption stays off limits with sync on")
      await reload(app)
      await settings(app, "Notes")
      ensure(await sync().getByRole("button", { name: "Change", exact: true }).isVisible(), "sync did not survive a reload")
      const form = await open()
      ensure(await formPrimary(form, "Save").isVisible(), "the form has no SAVE once sync is on")
      ensure(await form.getByRole("button", { name: "Turn off sync", exact: true }).isVisible(), "the form has no TURN OFF SYNC")
      ensure((await form.getByRole("textbox", { name: "Server address" }).inputValue()) === "ws://localhost:1", "the form does not hold the relay")
      await page.mouse.move(0, 0)
      await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur())
    },
  },
  {
    // openSyncSetup() (ADR-0111): the Notes banner's OPEN SYNC lands on Settings › Notes, its sync row giving the relay's words.
    name: "settings-sync-from-notes",
    scenario: "relay-error",
    sizes: ["desktop", "phone"],
    run: async (app) => {
      const { page } = app
      await area(app, "Notes")
      await press(app, page.locator('[data-slot="banner"]').filter({ hasText: "Notes didn't sync" }).getByRole("button", { name: "Open sync" }))
      ensure(await sectionShows(page, "Notes"), "OPEN SYNC did not open Settings › Notes")
      const sync = row(page, "Sync between devices")
      ensure(/The relay refused the token/.test(await sync.textContent()), "the sync row does not give the relay's words")
    },
  },
  {
    // Turn on end-to-end encryption (brief T5): the question with its line and three consequences, the yes TURN ON,
    // focus on Cancel. A relay is set up and up to date (scenario notes-synced).
    name: "settings-encryption-confirm",
    scenario: "notes-synced",
    sizes: ["desktop", "phone"],
    sean: { kind: "undrawn", area: "settings", screen: "encryption" },
    run: async (app) => {
      const { page } = app
      await settings(app, "Notes")
      ensure(/Up to date/.test(await page.getByRole("group", { name: "Sync between devices", exact: true }).textContent()), "sync is not Up to date")
      await press(app, page.getByRole("switch", { name: "End-to-end encryption" }))
    },
    assert: async ({ page }) => {
      const question = page.getByRole("dialog", { name: /Turn on end-to-end encryption\?/ })
      ensure(await question.isVisible(), "TURN ON did not ask")
      ensure(/Only your devices will be able to read your notes\./.test(await question.innerText()), "the question has no line")
      const lines = question.getByRole("listitem")
      ensure((await lines.count()) === 3, `the question lists ${await lines.count()} consequences, not three`)
      for (const [i, words] of ["You'll get a key.", "stop working", "deletes the readable copies"].entries()) ensure((await lines.nth(i).innerText()).includes(words), `consequence ${i + 1} does not say “${words}”`)
      ensure((await page.evaluate(() => document.activeElement?.textContent?.trim())) === "Cancel", "focus is not on Cancel")
      ensure(await question.getByRole("button", { name: "Turn on", exact: true }).isVisible(), "the yes is not TURN ON")
    },
  },
  {
    // Turned on, it stays on, and the key's row copies the key without showing it; after a reload too.
    name: "settings-encryption-on",
    scenario: "notes-synced",
    sizes: ["desktop", "phone"],
    run: async (app) => {
      const { page } = app
      await page.context().grantPermissions(["clipboard-write", "clipboard-read"])
      await settings(app, "Notes")
      const sealed = page.getByRole("switch", { name: "End-to-end encryption" })
      await press(app, sealed)
      const question = page.getByRole("dialog", { name: /Turn on end-to-end encryption\?/ })
      await press(app, question.getByRole("button", { name: "Turn on", exact: true }))
      await question.waitFor({ state: "detached" })
      await app.settle()
      ensure(await sealed.isChecked(), "encryption is not on")
      await reload(app)
      await settings(app, "Notes")
      const key = row(page, "Encryption key")
      ensure(/Each new device asks for it once\./.test(await key.textContent()), "the key did not survive a reload")
      await press(app, key.getByRole("button", { name: "Copy key", exact: true }))
      ensure(/It leaves the clipboard after 90 seconds\./.test(await key.textContent()), "copying does not say when the key leaves the clipboard")
      await page.mouse.move(0, 0)
    },
  },
  // "New mail on your phone" until ADR-0085 named it Notifications; the scene keeps its name so its pictures pair up.
  // Brief T8: the two choices, the phone's schedule chosen; nothing else until the relay is.
  {
    name: "settings-phone",
    run: (app) => settings(app, "Notifications"),
    assert: async ({ page }) => {
      const choices = page.getByRole("radiogroup", { name: "New mail on your phone" })
      ensure(await choices.getByRole("radio", { name: "When the phone checks" }).isChecked(), "the phone's schedule is not chosen")
      ensure(!(await page.getByRole("button", { name: "Send a test" }).count()), "SEND A TEST shows without a relay")
    },
  },
  {
    // Right away, through your own server: its address, its token and (this browser has no push service) a
    // UnifiedPush address, then Connect; the accounts it watches, and Send a test. It outlives a reload.
    name: "settings-notifications-relay",
    scenario: "settings-kept",
    sizes: ["desktop", "phone", "medium"],
    sean: { kind: "undrawn", area: "settings", screen: "notifications" },
    run: async (app) => {
      const { page } = app
      await settings(app, "Notifications")
      const right = () => page.getByRole("radio", { name: "Right away", exact: true })
      await press(app, right())
      const form = page.getByRole("form", { name: "Your server" })
      await ensureMarks(app, form, form.getByRole("button", { name: "Connect", exact: true }), form.getByRole("textbox", { name: "Address", exact: true }), "Enter the server's address.")
      ensure(await form.getByText("Enter the token.").isVisible(), "the empty token is not marked too")
      await form.getByRole("textbox", { name: "Address", exact: true }).fill("https://push.ash-home.example")
      await form.getByLabel("Token").fill("relay-token-from-the-demo-0042")
      await form.getByRole("textbox", { name: "UnifiedPush address" }).fill("https://ntfy.sh/vale-ash-7f3k")
      await press(app, form.getByRole("button", { name: "Connect", exact: true }))
      await region(page, "Accounts").waitFor()
      ensure(await form.getByText("Saved. Leave empty to keep it.").isVisible(), "the token's helper does not say it is saved")
      ensure(await form.getByRole("button", { name: "Save", exact: true }).isVisible(), "Connect did not become Save")
      await press(app, button(page, "Send a test"))
      ensure(await page.locator("[data-sonner-toast]").filter({ hasText: "Test sent" }).isVisible(), "Send a test raised no Test sent")
      await toastGone(app)
      await reload(app)
      await settings(app, "Notifications")
      ensure(await right().isChecked(), "the server did not survive a reload")
      await rest(app)
    },
    assert: async ({ page }) => {
      const accounts = region(page, "Accounts")
      ensure((await accounts.getByRole("group").count()) === 2 && (await accounts.getByText("Right away", { exact: true }).count()) === 2, "the two accounts do not both say Right away")
      ensure(!(await button(page, "Connect").count()), "Connect shows once connected")
    },
  },
  {
    // Back to the phone's own checks: saved at once, and the server's cards go.
    name: "settings-notifications-schedule",
    scenario: "relay-connected",
    sizes: ["desktop"],
    run: async (app) => {
      const { page } = app
      await settings(app, "Notifications")
      await region(page, "Accounts").waitFor()
      await press(app, page.getByRole("radio", { name: "When the phone checks", exact: true }))
      ensure(!(await region(page, "Accounts").count()), "the server's accounts stay with the phone's own checks")
      ensure(!(await page.getByRole("form", { name: "Your server" }).count()), "the server's form stays with the phone's own checks")
    },
  },
  {
    // Team: a row a person with the email; Owner, or Invited while an invitation is out; a new link and Remove in
    // each row's menu; Invite someone beside the heading.
    name: "settings-team-members",
    scenario: "gateway-owner",
    sizes: ["desktop", "phone", "medium"],
    sean: { kind: "undrawn", area: "settings", screen: "team-members" },
    run: async (app) => {
      await settings(app, "Team")
      await region(app.page, "People").waitFor()
      await rest(app)
    },
    assert: async ({ page }) => {
      const people = region(page, "People")
      ensure((await people.getByRole("group").count()) === 4, "Team does not list the four people")
      const owner = people.getByRole("group", { name: "Me", exact: true })
      ensure(/Owner/.test(await owner.textContent()) && !(await owner.getByRole("button").count()), "the owner's row does not say Owner, alone")
      const priya = people.getByRole("group", { name: "Priya Raman", exact: true })
      ensure(/priya@studio\.example/.test(await priya.textContent()) && /Invited/.test(await priya.textContent()), "an invited person's row has no email or Invited")
      ensure(!/Invited/.test(await people.getByRole("group", { name: "Sam Okafor", exact: true }).textContent()), "a person who joined still says Invited")
      ensure(await people.getByRole("button", { name: "Invite someone", exact: true }).isVisible(), "People has no Invite someone")
    },
  },
  {
    // Invite someone: one form for the name and email; Make a link shows the link in the same form, once.
    name: "settings-team-invite",
    scenario: "gateway-owner",
    sizes: ["desktop", "phone"],
    run: async (app) => {
      const { page } = app
      await settings(app, "Team")
      await press(app, button(page, "Invite someone"))
      const form = page.getByRole("dialog", { name: /Invite someone/ })
      await ensureMarks(app, form, formPrimary(form, "Make a link"), form.getByRole("textbox", { name: "Name" }), "Enter their name.")
      await form.getByRole("textbox", { name: "Name" }).fill("Ana Duarte")
      await form.getByRole("textbox", { name: "Email" }).fill("ana@example.com")
      await press(app, formPrimary(form, "Make a link"))
      await rest(app)
    },
    assert: async ({ page }) => {
      const form = page.getByRole("dialog", { name: /Invite someone/ })
      const link = form.getByRole("group", { name: "Invitation link", exact: true })
      ensure(/\/join#demo-invitation-/.test(await link.textContent()), "the form does not show the link")
      ensure(await link.getByRole("button", { name: "Copy link", exact: true }).isVisible(), "the link has no Copy link")
      ensure(await link.getByText("Send this to Ana. It works once, for 7 days, and won't show again.").isVisible(), "the link does not say what it is good for")
      ensure(await formPrimary(form, "Done").isVisible(), "the form does not end with Done")
    },
  },
  {
    // A new link for someone already on the team, from the row's menu.
    name: "settings-team-new-link",
    scenario: "gateway-owner",
    sizes: ["desktop"],
    run: async (app) => {
      const { page } = app
      await settings(app, "Team")
      await press(app, button(page, "More actions for Priya Raman"))
      await press(app, page.getByRole("menuitem", { name: "New link", exact: true }))
    },
    assert: async ({ page }) => ensure(await page.getByRole("dialog", { name: /Priya Raman/ }).getByRole("group", { name: "Invitation link", exact: true }).isVisible(), "New link did not show a link"),
  },
  {
    // REMOVE asks first (decisions §10), with focus on the no; the yes removes the person.
    name: "settings-team-remove",
    scenario: "gateway-owner",
    sizes: ["desktop", "phone"],
    run: async (app) => {
      const { page } = app
      await settings(app, "Team")
      await press(app, page.getByRole("button", { name: "More actions for Sam Okafor" }))
      await press(app, page.getByRole("menuitem", { name: "Remove", exact: true }).or(page.getByRole("button", { name: "Remove", exact: true })).first())
    },
    assert: async ({ page }) => {
      const question = page.getByRole("dialog").filter({ hasText: "Remove Sam Okafor?" })
      ensure(await question.isVisible(), "REMOVE did not ask")
      ensure(/Sam is signed out right away\. Mail assigned to Sam goes back to nobody\./.test(await question.textContent()), "the question does not say what removing does")
      ensure((await page.evaluate(() => document.activeElement?.textContent?.trim())) === "Keep Sam", "focus is not on Keep Sam")
      ensure(await question.getByRole("button", { name: "Remove", exact: true }).isVisible(), "the yes does not repeat the verb")
    },
  },
  {
    // The yes takes them off the team: three people are left, and no toast says so.
    name: "settings-team-removed",
    scenario: "gateway-owner",
    sizes: ["desktop"],
    run: async (app) => {
      const { page } = app
      await settings(app, "Team")
      await press(app, page.getByRole("button", { name: "More actions for Sam Okafor" }))
      await press(app, page.getByRole("menuitem", { name: "Remove", exact: true }))
      await press(app, page.getByRole("dialog").filter({ hasText: "Remove Sam Okafor?" }).getByRole("button", { name: "Remove", exact: true }))
      await page.getByRole("dialog").waitFor({ state: "detached" })
      await app.settle()
    },
    assert: async ({ page }) => {
      ensure((await region(page, "People").getByRole("group").count()) === 3, "the removed member is still listed")
      ensure(!(await page.getByRole("group", { name: "Sam Okafor", exact: true }).count()), "Sam Okafor is still on the team")
    },
  },
  {
    // About, on the desktop app with an update downloaded: the version, that the next one is ready, and Restart to
    // update, the page's one filled button.
    name: "settings-about-app",
    scenario: "desktop-update-ready",
    sizes: ["desktop", "phone", "medium"],
    sean: { kind: "undrawn", area: "settings", screen: "about" },
    run: async (app) => {
      await settings(app, "About")
      await region(app.page, "This app").waitFor()
      await rest(app)
    },
    assert: async ({ page }) => {
      const card = region(page, "This app")
      ensure(/Vale 0\.1\.0-main\.20261104171200/.test(await card.textContent()), "This app does not say its version")
      ensure(/0\.1\.0-main\.20261111090500 is ready/.test(await card.textContent()), "the line does not say the update is ready")
      ensure(await card.getByRole("button", { name: "Restart to update", exact: true }).isVisible(), "a ready update has no Restart to update")
      ensure(!(await card.getByRole("button", { name: "Check now", exact: true }).count()), "Check now shows beside Restart to update")
      ensure(await card.getByRole("switch", { name: "Update by itself" }).isChecked(), "Update by itself is not on")
      ensure((await region(page, "About").locator('[data-slot="button"][data-variant="default"]').count()) === 1, "About has another filled button beside Restart to update")
      await silent(page, "an update that is ready")
    },
  },
  {
    // Report a problem: what happened, and what goes with it in a field you can change. The button opens GitHub
    // in your own browser with both filled in; nothing is sent from here.
    name: "settings-report-problem",
    sizes: ["desktop", "phone"],
    sean: { kind: "drawn", area: "settings", screen: "report-problem" },
    run: async (app) => {
      const { page } = app
      await page.evaluate(() => (window.open = (url) => ((window.opened = url), null)))
      await settings(app, "About")
      const open = async () => {
        await press(app, button(page, "Report a problem"))
        return page.getByRole("dialog", { name: /Report a problem/ })
      }
      let form = await open()
      await ensureMarks(app, form, formPrimary(form, "Open on GitHub"), form.getByRole("textbox", { name: "What happened" }), "Say what happened.")
      await form.getByRole("textbox", { name: "What happened" }).fill("The week view jumps back to today")
      ensure(/^Vale /.test(await form.getByRole("textbox", { name: "Sent with it" }).inputValue()), "the details do not start with the version")
      await press(app, formPrimary(form, "Open on GitHub"))
      await form.waitFor({ state: "detached" })
      const sent = new URL(await page.evaluate(() => window.opened))
      ensure(sent.hostname === "github.com" && sent.searchParams.get("title") === "The week view jumps back to today", `the report opened ${sent}`)
      ensure(!/@|Personal|Work/.test(sent.searchParams.get("body")), "the report holds an account or an address")
      form = await open()
      await form.getByRole("textbox", { name: "What happened" }).fill("The week view jumps back to today")
      await rest(app)
    },
  },
  {
    // Vale 20: a newer gateway image marks the way into Settings and About, for the gateway's owner only
    // (cross-app decisions §3: one signal for every update). No toast.
    name: "settings-server-update-mark",
    scenario: "gateway-owner",
    sizes: ["desktop", "phone"],
    sean: { kind: "undrawn", area: "settings", screen: "server-update-mark" },
    assert: async ({ page }) => {
      const way = settingsButton(page).first()
      await page.waitForFunction(() => [...document.querySelectorAll("button")].some((b) => /^Settings, Server update available/.test(b.getAttribute("aria-label") ?? "")))
      ensure(/Server update available/.test(await way.getAttribute("aria-label")), `the way into Settings is not marked: ${await way.getAttribute("aria-label")}`)
      ensure(!(await page.locator("[data-sonner-toast]").count()), "a newer server image raised a toast")
    },
  },
  {
    // A team member cannot update the server: no mark for them (Vale 20).
    name: "settings-server-update-member",
    scenario: ["member", "gateway-owner"],
    sizes: ["desktop"],
    assert: async ({ page }) => {
      await page.waitForTimeout(400)
      ensure((await settingsButton(page).first().getAttribute("aria-label")) === "Settings", "a team member sees the server's update mark")
    },
  },
  {
    // RESTART TO UPDATE: the demo opens again on the version that was ready, and the mark goes.
    name: "settings-about-restart",
    scenario: "desktop-update-ready",
    sizes: ["desktop"],
    run: async (app) => {
      await settings(app, "About")
      await press(app, region(app.page, "This app").getByRole("button", { name: "Restart to update", exact: true }))
    },
    assert: async ({ page }) => {
      const group = region(page, "This app")
      ensure(/up to date/i.test(await group.textContent()), "after the restart the line does not say Up to date.")
      ensure(await group.getByRole("button", { name: "Check now", exact: true }).isVisible(), "Check now does not come back")
      ensure((await sectionList(page).getByRole("button", { name: /^About(, |$)/ }).getAttribute("aria-label")) === "About", "the update mark stays after the restart")
    },
  },
  {
    // About for the server's owner, with the update helper and a newer version out: Update is the one filled
    // button; the automatic check; Restart.
    name: "settings-about-server",
    scenario: "gateway-owner",
    sizes: ["desktop", "phone", "medium"],
    sean: { kind: "undrawn", area: "settings", screen: "about-server" },
    run: async (app) => {
      await settings(app, "About")
      await region(app.page, "Server").waitFor()
      await rest(app)
    },
    assert: async ({ page }) => {
      const server = region(page, "Server")
      ensure(!(await region(page, "This app").count()), "a server's owner in a browser sees This app")
      const version = server.getByRole("group", { name: /^Vale server / })
      ensure(/0\.1\.0-main\.20261111090500 is ready\./.test(await version.textContent()), "the version's row does not say the newer one is ready")
      const words = await region(page, "About").locator('[data-slot="button"][data-variant="default"]').evaluateAll((els) => els.map((el) => el.textContent.trim()))
      ensure(words.join() === "Update", `About's filled buttons are ${JSON.stringify(words)}, not Update alone`)
      ensure(await server.getByText("Your mail and settings stay as they are. Back up the server first.").isVisible(), "Update does not say what it leaves alone")
      ensure(await server.getByRole("switch", { name: "Look for updates" }).isVisible() && (await server.getByText("It only looks. You decide when to update.").isVisible()), "Look for updates does not say it only looks")
      ensure(await row(page, "Restart the server").getByRole("button", { name: "Restart", exact: true }).isVisible(), "the server cannot be restarted")
      ensure(!(await server.getByRole("group", { name: "Update command", exact: true }).count()), "the command shows with the update helper set up")
    },
  },
  {
    // With no host helper: no UPDATE TO, and UPDATE COMMAND with the command in mono and COPY.
    name: "settings-about-server-command",
    scenario: "gateway-no-helper",
    sizes: ["desktop", "phone"],
    run: async (app) => {
      await settings(app, "About")
      await region(app.page, "Server").waitFor()
      await app.page.mouse.move(0, 0)
    },
    assert: async ({ page }) => {
      const server = region(page, "Server")
      ensure(!(await server.getByRole("button", { name: "Update", exact: true }).count()), "UPDATE TO shows without the host helper")
      ensure(!(await server.getByRole("button", { name: "Restart", exact: true }).count()), "RELOAD SERVER shows without the host helper")
      const command = server.getByRole("group", { name: "Update command", exact: true })
      ensure(/docker compose pull/.test(await command.textContent()), "UPDATE COMMAND does not show the command")
      ensure(await command.getByRole("button", { name: "Copy", exact: true }).isVisible(), "UPDATE COMMAND has no COPY")
      ensure(await server.getByRole("link", { name: "Show me how" }).isVisible(), "About does not say where the host helper's steps are")
    },
  },
  {
    // UPDATE TO: the line says the gateway goes away, the status says UPDATING SERVER, and when the
    // gateway is back it asks everyone to sign in: the door (brief X9).
    name: "settings-about-server-updating",
    scenario: "gateway-owner",
    sizes: ["desktop"],
    run: async (app) => {
      const { page } = app
      await settings(app, "About")
      await press(app, region(page, "Server").getByRole("button", { name: "Update", exact: true }))
      ensure(await page.getByText(/^updating server$/i).first().isVisible(), "the status does not say UPDATING SERVER")
      await page.getByRole("main", { name: "Sign in" }).waitFor({ timeout: 20_000 })
      await app.settle()
    },
    assert: async ({ page }) => {
      ensure(await page.getByLabel("Gateway password", { exact: true }).isVisible(), "the gateway came back without its door")
    },
  },
  {
    // The update mark (DC12): on the sidebar's item, the rail's item and the phone's top-right button,
    // from the desktop app's own updater, and no toast.
    name: "settings-update-mark",
    scenario: "desktop-update-ready",
    sizes: ["desktop", "phone", "medium"],
    assert: async ({ page }) => {
      const name = await settingsButton(page).getAttribute("aria-label")
      ensure(/^Settings, Update ready$/.test(name ?? ""), `the way into Settings is named ${JSON.stringify(name)}, not "Settings, Update ready"`)
      ensure(!(await page.locator("[data-sonner-toast]").count()), "an update that is ready raised a toast")
    },
  },
]
