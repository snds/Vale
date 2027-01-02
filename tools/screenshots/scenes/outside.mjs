// Outside the app, in the focus frame: first run (brief X8; ADR-0107) and the gateway's door, to sign
// in or join the team (brief X9; ADR-0112). The demo plays a gateway's door through the scenarios
// gateway-signin, gateway-join and invitation-ended (apps/web/src/core/demo-scenarios/settings.ts).
import { button, ensure, ensureMarks, press } from "./helpers.mjs"

/** The focus frame's column, while first run shows. */
const firstRun = (page) => page.getByRole("main", { name: "First run" })
/** The providers, in order. */
const PROVIDERS = ["Gmail", "Outlook or Microsoft 365", "iCloud", "Fastmail", "Another provider"]
const providers = (page) => firstRun(page).getByRole("region", { name: "Providers" }).locator("[data-open-row]")
const provider = (page, name) => providers(page).filter({ hasText: name })
/** Whether the providers show, and not one's form. */
const onWelcome = (page) => page.getByRole("heading", { name: "Add your first account", level: 1 }).isVisible()

/** One provider's form, from the list. */
const step2 = async (app, name) => {
  await press(app, provider(app.page, name))
  ensure(!(await onWelcome(app.page)), `${name} did not open its form`)
}

/** A password provider's form, filled as a person would, with the scene's own address. */
const fillPassword = async (page) => {
  await page.getByRole("textbox", { name: "Email" }).fill("robin.ash@icloud.com")
  await page.getByRole("textbox", { name: "Name on mail you send" }).fill("Robin Ash")
  await page.getByLabel("App password").fill("abcd-efgh-ijkl-mnop")
}

/** Nothing in the picture has focus or a hover by chance. */
const still = async (app) => {
  await app.page.mouse.move(0, 0)
  await app.page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur())
  await app.settle()
}

/** The gateway's door, by what it asks: "Sign in" or "Join the team". */
const door = (page, name) => page.getByRole("main", { name })
/** The door's one primary (decisions §4). */
const primaries = (page, name) => door(page, name).locator('[data-slot="button"][data-variant="default"]')
/** A field's error, as the Text Field shows it: the field is invalid and the line under it says what. */
const fieldError = async (page, label) => {
  const field = page.getByLabel(label, { exact: true })
  if ((await field.getAttribute("aria-invalid")) !== "true") return null
  const ids = ((await field.getAttribute("aria-describedby")) ?? "").split(/\s+/).filter(Boolean)
  const lines = await Promise.all(ids.map((id) => page.locator(`[id="${id}"]`).innerText()))
  return lines.join(" ").trim()
}
/** Types into the password field and presses the door's primary, as a person would. */
const tryPassword = async (app, label, password, primary) => {
  await app.page.getByLabel(label, { exact: true }).fill(password)
  await press(app, button(app.page, primary))
}

/** The door's primary, when the right password opens the app: the page loads again, then settles. */
const getIn = async (app, label, password, primary) => {
  const { page } = app
  await page.getByLabel(label, { exact: true }).fill(password)
  await Promise.all([page.waitForEvent("load"), button(page, primary).click()])
  await page.waitForFunction(() => !!document.getElementById("root")?.innerText.trim())
  await app.settle()
}

/** Mail's state for someone with no account: "Add your first account." and ADD ACCOUNT. */
const mailNoAccount = (page) => page.getByRole("button", { name: "Add account", exact: true })

export const scenes = [
  {
    // The mark, where mail is kept, the providers, what works without an account, Not now.
    // The web preview can't add a password account, so those four are off, with their reason.
    name: "onboarding-welcome",
    scenario: "no-account",
    sizes: ["desktop", "phone", "medium"],
    sean: { kind: "undrawn", area: "onboarding", screen: "welcome" },
    run: still,
    assert: async ({ page }) => {
      ensure(await firstRun(page).isVisible(), "first run does not show for someone with no account")
      ensure(await onWelcome(page), "the title is not Add your first account")
      const names = await providers(page).locator(".setting-name").allInnerTexts()
      ensure(JSON.stringify(names) === JSON.stringify(PROVIDERS), `step 1 lists ${names.join(", ")}`)
      ensure(await firstRun(page).getByText("Calendar and Notes work without an account.").isVisible(), "step 1 does not say what works without an account")
      ensure(await button(page, "Not now").isVisible(), "step 1 has no NOT NOW")
      // No primary on this step: each row is the action (decisions §4).
      ensure(!(await firstRun(page).locator('[data-slot="button"][data-variant="default"]').count()), "step 1 has a primary button")
    },
  },
  {
    // A provider this build cannot add is off, says why in a visible line tied to it, and stays in
    // the tab order (#37); pressing it goes nowhere.
    name: "onboarding-disabled-provider",
    scenario: "no-account",
    sizes: ["desktop"],
    run: async (app) => {
      const { page } = app
      const icloud = provider(page, "iCloud")
      ensure((await icloud.getAttribute("aria-disabled")) === "true", "iCloud is not off in the web preview")
      ensure(await icloud.getByText("Needs the desktop app").isVisible(), "the off provider does not say why")
      // Tab from Outlook reaches iCloud.
      await provider(page, "Outlook or Microsoft 365").focus()
      await page.keyboard.press("Tab")
      ensure(await icloud.evaluate((el) => el === document.activeElement), "Tab skips the off provider")
      await page.keyboard.press("Enter")
      await app.settle()
      ensure(await onWelcome(page), "the off provider opened a form")
    },
  },
  {
    // NOT NOW enters the app, and this device remembers it: after a reload Mail's own empty state
    // shows, not first run. Its ADD ACCOUNT opens step 1 again, and NOT NOW there goes back.
    name: "onboarding-not-now",
    scenario: "no-account",
    run: async (app) => {
      const { page } = app
      await press(app, button(page, "Not now"))
      ensure(!(await firstRun(page).count()), "NOT NOW did not leave first run")
      ensure(await mailNoAccount(page).isVisible(), "NOT NOW did not open Mail")
      await page.reload()
      await page.waitForFunction(() => !!document.getElementById("root")?.innerText.trim())
      await app.settle()
      ensure(!(await firstRun(page).count()), "after a reload first run showed again")
      await press(app, mailNoAccount(page))
      ensure(await firstRun(page).isVisible(), "Mail's ADD ACCOUNT did not open step 1")
      ensure(await onWelcome(page), "Mail's ADD ACCOUNT did not open first run at the providers")
      await press(app, button(page, "Not now"))
      ensure(await mailNoAccount(page).isVisible(), "NOT NOW from Mail's ADD ACCOUNT did not return to Mail")
      await still(app)
    },
  },
  {
    // Step 2 for a password provider: the address, the name, the app password with
    // its help and link above it, and Add account.
    name: "onboarding-password",
    scenario: ["no-account", "accounts-addable"],
    sizes: ["desktop", "phone", "medium"],
    sean: { kind: "undrawn", area: "onboarding", screen: "add-account" },
    run: async (app) => {
      await step2(app, "iCloud")
      await fillPassword(app.page)
      await still(app)
    },
    assert: async ({ page }) => {
      ensure(await page.getByRole("heading", { name: "Add iCloud", level: 1 }).isVisible(), "step 2's title is not Add iCloud")
      ensure(await page.getByRole("link", { name: "Make one on Apple's site" }).isVisible(), "the password's help has no link")
      ensure(await button(page, "Add account").isVisible(), "step 2 has no ADD ACCOUNT")
    },
  },
  {
    // Another provider: its servers under INCOMING (IMAP) and OUTGOING (SMTP), each SERVER, PORT and
    // SECURITY, then the optional calendar and contacts servers.
    name: "onboarding-imap",
    scenario: ["no-account", "accounts-addable"],
    sizes: ["desktop", "phone"],
    run: async (app) => {
      await step2(app, "Another provider")
      await still(app)
    },
    assert: async ({ page }) => {
      for (const group of ["Incoming", "Outgoing"]) {
        const box = page.getByRole("region", { name: group, exact: true })
        for (const field of ["Server", "Port", "Security"]) ensure(await box.getByLabel(field, { exact: true }).count(), `${group} has no ${field}`)
      }
      ensure(await page.getByLabel("Calendar server (optional)").count(), "Another provider does not ask for a calendar server")
    },
  },
  {
    // ADD ACCOUNT stays on (ADR-0131): pressed with nothing typed, every field it needs says so at once.
    name: "onboarding-imap-missing",
    scenario: ["no-account", "accounts-addable"],
    sizes: ["desktop", "phone"],
    run: async (app) => {
      const { page } = app
      await step2(app, "Another provider")
      await ensureMarks(app, page, button(page, "Add account"), page.getByRole("textbox", { name: "Email" }), "Enter your email address.")
      ensure(await page.getByText("Enter the password.").isVisible(), "the empty password is not marked")
      ensure((await page.getByText("Enter the server.").count()) === 2, "the two empty servers are not marked")
      await page.getByRole("textbox", { name: "Email" }).fill("robin.ash")
      ensure(await page.getByText("That isn't an email address.").isVisible(), "half an address is not marked")
    },
  },
  {
    // The server turns the password down: the form stays as typed, with what to do about it in a
    // compact critical Banner under the title.
    name: "onboarding-wrong-password",
    scenario: ["no-account", "accounts-addable", "wrong-password"],
    run: async (app) => {
      const { page } = app
      await step2(app, "iCloud")
      await fillPassword(page)
      await press(app, button(page, "Add account"))
      await still(app)
    },
    assert: async ({ page }) => {
      const alert = firstRun(page).locator('[data-slot="banner"][role="alert"]')
      ensure(await alert.isVisible(), "a refused password shows no critical Banner")
      ensure(/Apple didn't accept that password\./.test(await alert.innerText()), "the Banner does not say what Apple did and what to use")
      ensure((await page.getByRole("textbox", { name: "Email" }).inputValue()) === "robin.ash@icloud.com", "the form lost what was typed")
    },
  },
  {
    // Done: no third screen. The Inbox opens, the status says FIRST SYNC // the account, and the
    // toast names the address.
    name: "onboarding-done",
    scenario: ["no-account", "accounts-addable"],
    run: async (app) => {
      const { page } = app
      await step2(app, "iCloud")
      await fillPassword(page)
      await press(app, button(page, "Add account"))
      ensure(!(await firstRun(page).count()), "adding the account did not leave first run")
      const toast = page.locator("[data-sonner-toast]").first()
      ensure(/Added robin\.ash@icloud\.com/.test(await toast.innerText()), "the toast does not read Added robin.ash@icloud.com")
      await page.mouse.move(0, 0)
      // On a phone the toast holds the strip's slot for its time (5.1c C6); the strip comes back after it.
      if (app.phone) await toast.waitFor({ state: "detached", timeout: 15_000 })
      await app.settle()
    },
    assert: async ({ page }) => {
      ensure(await page.getByText(/First sync · Robin Ash/i).first().isVisible(), "the status does not say FIRST SYNC · Robin Ash")
    },
  },
  {
    // Gmail with the build's own client: what Google will ask for and the Banner about its warning page.
    // The wait takes the button's place, with Cancel, which ends it quietly, and a way to open the page again.
    name: "onboarding-oauth-wait",
    scenario: ["no-account", "oauth-waits"],
    loading: true,
    sizes: ["desktop", "phone", "medium"],
    sean: { kind: "undrawn", area: "onboarding", screen: "browser-wait" },
    run: async (app) => {
      const { page } = app
      await step2(app, "Gmail")
      ensure(await page.getByRole("heading", { name: "Add Gmail", level: 1 }).isVisible(), "step 2's title is not Add Gmail")
      ensure(await firstRun(page).locator('[data-slot="banner"]').filter({ hasText: "Google shows a warning first" }).isVisible(), "Gmail's step has no Banner about Google's warning page")
      ensure(await button(page, "Use your own Google client").isVisible(), "Gmail's step has no USE YOUR OWN CLIENT")
      const go = page.getByRole("button", { name: /Continue in browser/ })
      await press(app, go)
      const wait = page.getByRole("status").filter({ hasText: "Waiting for your browser" })
      ensure(await wait.isVisible(), "the wait does not say Waiting for your browser")
      ensure(!(await go.count()), "the button stays while it waits")
      await press(app, button(page, "Open the page again"))
      await wait.waitFor()
      await press(app, button(page, "Cancel"))
      ensure(await go.isVisible(), "CANCEL did not end the wait")
      ensure(!(await firstRun(page).locator('[data-slot="banner"][role="alert"]').count()), "CANCEL raised an error")
      await press(app, go)
      await page.mouse.move(0, 0)
      await app.settle()
    },
  },
  {
    // A build with no Google sign-in set up opens on the own-client form: CLIENT ID and CLIENT
    // SECRET with Google's instructions, SAVE CLIENT. Saved, the sign-in shows with CHANGE CLIENT,
    // which opens the form again with REMOVE CLIENT.
    name: "onboarding-own-client",
    scenario: "no-account",
    sizes: ["desktop", "phone"],
    run: async (app) => {
      const { page } = app
      await step2(app, "Gmail")
      ensure(await page.getByText(/^This copy of Vale isn't registered with Google/).isVisible(), "the own-client form does not say this build has no sign-in")
      await page.getByRole("textbox", { name: "Client ID" }).fill("123456789012-desktop.apps.googleusercontent.com")
      await press(app, button(page, "Save and continue"))
      ensure(await button(page, "Change your Google client").isVisible(), "a saved client does not offer CHANGE CLIENT")
      await press(app, button(page, "Change your Google client"))
      ensure(await button(page, "Stop using this one").isVisible(), "a saved client's form has no REMOVE CLIENT")
      await press(app, button(page, "Stop using this one"))
      ensure(await page.getByText(/^This copy of Vale isn't registered with Google/).isVisible(), "REMOVE CLIENT did not return to the form")
      await still(app)
    },
    assert: async ({ page }) => {
      ensure(await page.getByRole("link", { name: "Show me how" }).isVisible(), "the client form has no guide link")
      ensure(await page.getByLabel("Client secret").count(), "Google's client form has no CLIENT SECRET")
    },
  },
  {
    // The gateway's door (brief X9): EMAIL with its helper, PASSWORD and one primary
    // SIGN IN, in the focus frame.
    name: "outside-signin",
    scenario: "gateway-signin",
    sizes: ["desktop", "phone", "medium"],
    sean: { kind: "undrawn", area: "outside", screen: "gateway-sign-in" },
    run: async (app) => {
      const { page } = app
      ensure(await door(page, "Sign in").isVisible(), "the gateway's door does not show")
      await still(app)
    },
    assert: async ({ page }) => {
      ensure(await page.getByLabel("Password", { exact: true }).isVisible(), "the door has no Password")
      ensure(await page.getByText("Only if you were invited.").isVisible(), "EMAIL has no helper")
      ensure(await page.getByRole("heading", { name: "Sign in to Vale" }).isVisible(), "the door does not say what it signs in to")
      ensure((await primaries(page, "Sign in").count()) === 1 && (await button(page, "Sign in").isVisible()), "the door's one primary is not SIGN IN")
      ensure(!(await page.getByRole("navigation", { name: "Vale" }).count()) && !(await page.getByRole("tablist", { name: "Sections" }).count()), "the app shows behind the door")
    },
  },
  {
    // A wrong password is the field's error, in the shared words (decisions §4): a member's first,
    // then the owner's, which the picture shows.
    name: "outside-signin-wrong",
    scenario: "gateway-signin",
    sizes: ["desktop", "phone"],
    run: async (app) => {
      const { page } = app
      await page.getByLabel("Email", { exact: true }).fill("noor@studio.example")
      await tryPassword(app, "Password", "not-my-password", "Sign in")
      const member = await fieldError(page, "Password")
      ensure(member === "That email and password don't match.", `a member's wrong password says ${JSON.stringify(member)}`)
      await page.getByLabel("Email", { exact: true }).fill("")
      await tryPassword(app, "Password", "letmein", "Sign in")
      await still(app)
    },
    assert: async ({ page }) => {
      const owner = await fieldError(page, "Password")
      ensure(owner === "That isn't the password for this server.", `the owner's wrong password says ${JSON.stringify(owner)}`)
      ensure(await door(page, "Sign in").isVisible(), "a wrong password left the door")
    },
  },
  {
    // The right password goes in: the door gives way to the app (the demo's gateway takes its own).
    name: "outside-signin-done",
    scenario: "gateway-signin",
    sizes: ["desktop"],
    run: async (app) => {
      const { page } = app
      await getIn(app, "Password", "demo-gateway-password", "Sign in")
      ensure(!(await door(page, "Sign in").count()), "the door stays after the right password")
    },
    assert: async ({ page }) => {
      ensure(await page.getByRole("navigation", { name: "Vale" }).isVisible(), "signing in did not open the app")
    },
  },
  {
    // Joining the team at /join#<code> (brief X9): CHOOSE A PASSWORD, at least 12 characters, and JOIN.
    name: "outside-join",
    scenario: "gateway-join",
    path: "/join#demo-invitation-1-k3v9x2",
    sizes: ["desktop", "phone", "medium"],
    sean: { kind: "undrawn", area: "outside", screen: "join" },
    run: still,
    assert: async ({ page }) => {
      ensure(await door(page, "Join the team").isVisible(), "the invitation does not open the door to join")
      ensure(await page.getByLabel("New password", { exact: true }).isVisible(), "the door has no New password")
      ensure(await page.getByRole("heading", { name: "Join Alex Rivera on Vale" }).isVisible(), "the door does not say who invited you")
      ensure((await page.getByLabel("Your email", { exact: true }).inputValue()) === "noor@studio.example", "the door does not say which address it is for")
      ensure(await page.getByText("At least 12 characters.").isVisible(), "CHOOSE A PASSWORD has no helper")
      ensure((await primaries(page, "Join the team").count()) === 1 && (await button(page, "Join").isVisible()), "the door's one primary is not JOIN")
    },
  },
  {
    // A short password is the field's error; one of 12 or more joins, and the app opens off the invitation's address.
    name: "outside-join-short",
    scenario: "gateway-join",
    path: "/join#demo-invitation-1-k3v9x2",
    sizes: ["desktop"],
    run: async (app) => {
      const { page } = app
      await tryPassword(app, "New password", "short", "Join")
      const said = await fieldError(page, "New password")
      ensure(said === "At least 12 characters.", `a short password says ${JSON.stringify(said)}`)
      await getIn(app, "New password", "a long enough passphrase", "Join")
      ensure(new URL(page.url()).pathname === "/", "joining did not leave the invitation's address")
    },
    assert: async ({ page }) => {
      ensure(await page.getByRole("navigation", { name: "Vale" }).isVisible(), "joining did not open the app")
    },
  },
  {
    // A used or expired invitation says so as soon as it opens, with nothing to press.
    name: "outside-invitation-ended",
    scenario: "invitation-ended",
    path: "/join#demo-invitation-used-9q2w7e",
    sizes: ["desktop", "phone"],
    sean: { kind: "undrawn", area: "outside", screen: "invitation-ended" },
    run: still,
    assert: async ({ page }) => {
      ensure(await page.getByText("This invitation has ended").isVisible(), "a spent invitation does not say it has ended")
      ensure(await page.getByText(/Ask for a new link\.$/).isVisible(), "a spent invitation does not say what to do")
      ensure(!(await page.getByLabel("New password", { exact: true }).count()), "a spent invitation still asks for a password")
    },
  },
]
