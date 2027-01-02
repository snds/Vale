import { useTheme } from "next-themes"
import { createContext, use, useEffect, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react"

import { useUi } from "@/app/ui-store"
import { useDemoUpdate } from "@/app/update-mark"
import { VERTICALS } from "@/app/verticals"
import { Command, CommandDialog, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut, FilterChip, FilterChipGroup, Icon, Kbd, toast, useAppFrame, type IconName } from "@unicron/ui"
import { isDesktopApp, isMember } from "@/core/client"
import { useKeyBindings, useScreener } from "@/core/queries"
import { setCalendarHours, useCalendarViewPrefs } from "@/features/calendar/view-prefs"
import { openMissed, useMissedReminders } from "@/features/calendar/missed-reminders"
import { openRestoreContacts } from "@/features/contacts/open-restore"
import { LANES } from "@/features/mail/lanes"
import { openSharedNote } from "@/features/notes/open-shared-note"
import { startAddAccount } from "@/features/onboarding/start-add-account"
import { FOUND_KINDS, useFound, type FoundKind } from "@/features/search/found"
import { openSearch } from "@/features/search/open"
import { useSettingsSections } from "@/features/settings/sections"
import { useUpdates } from "@/features/updates/use-updates"
import { withUpdates } from "@/features/updates/update-client"
import { keyLabel, searchKey } from "@/lib/keys"

const LANE_ICONS: Record<string, IconName> = {
  inbox: "vale--inbox",
  screener: "user--admin",
  unread: "email--new",
  starred: "star",
  snoozed: "time",
  waiting: "notification",
  scheduled: "vale--outbox",
  sent: "send--alt",
  archive: "archive",
}

/** "Check for updates" from the menu: checks, and opens Settings › About, where the outcome shows. */
function checkForUpdates() {
  useUi.getState().openSettings("about")
  void withUpdates((c) => c.check()).catch((e) => toast.error("Couldn't check for updates", { description: String(e) }))
}

const apple = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform)
const mod = apple ? "⌘" : "Ctrl+"
const alt = apple ? "⌥" : "Alt+"

type Create = Record<"mail" | "calendar" | "contacts" | "notes", () => void>

/** A row's way to run: close the menu, then do it. */
type Run = (fn: () => void) => () => void

/**
 * ⌘K / Ctrl+K and the sidebar's Search (ADR-0096, ADR-0127): find anything,
 * and do or reach anything by name, from one dialog near the top. Before you
 * type it lists what you can do, in groups (CREATE, MAIL, GO TO, SETTINGS,
 * VIEW, and VALE in the desktop app). While you type it shows the best of
 * each kind, with chips that say how many there are, then DO: the commands
 * that match, and the whole Search page for these words. ↑ and ↓ move, Enter
 * opens, Tab goes to the next kind. Off while writing a message. A team
 * member has mail, and their own settings sections. Mounted once at the root.
 */
export function CommandPalette({ onCreate }: { onCreate: Create }) {
  const open = useUi((s) => s.paletteOpen)
  const setOpen = useUi((s) => s.setPaletteOpen)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "k" || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return
      // The composer keeps the keyboard while you write.
      if (useUi.getState().composer) return
      e.preventDefault()
      useUi.getState().setPaletteOpen(!useUi.getState().paletteOpen)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  return (
    <CommandDialog open={open} onOpenChange={setOpen} title="Search" description="Find mail, events, people and notes, or type what you want to do" className="top-24">
      <SearchAndDo onCreate={onCreate} close={() => setOpen(false)} />
    </CommandDialog>
  )
}

/** The dialog's content, mounted while it is open, so each opening starts empty. */
function SearchAndDo({ onCreate, close }: { onCreate: Create; close: () => void }) {
  const [query, setQuery] = useState("")
  const [kind, setKind] = useState<FoundKind | "all">("all")
  // The highlighted row. Results come after the words, so until you move, the first result takes the highlight.
  const [picked, setPicked] = useState("")
  const [moved, setMoved] = useState(false)
  const member = isMember()
  const q = query.trim()
  const found = useFound(q, kind, member)
  const first = found.groups[0]?.items[0]?.value

  const run: Run = (fn) => () => {
    close()
    fn()
  }
  const commands = (
    <>
      {!member && <CreateGroup run={run} onCreate={onCreate} />}
      <MailGroup run={run} />
      <GoToGroup run={run} member={member} />
      <SettingsGroup run={run} member={member} />
      {!member && <ViewGroup run={run} />}
      {isDesktopApp() && <ValeGroup run={run} />}
    </>
  )
  const kinds: (FoundKind | "all")[] = ["all", ...FOUND_KINDS.map((k) => k.id)]
  const typed = (words: string) => {
    setQuery(words)
    setMoved(false)
  }
  const keys = (e: ReactKeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") setMoved(true)
    // The field and the rows are one Tab stop, so Tab is free to go through the kinds, as the foot says.
    if (e.key !== "Tab" || !q || member) return
    e.preventDefault()
    setKind(kinds[(kinds.indexOf(kind) + (e.shiftKey ? -1 : 1) + kinds.length) % kinds.length]!)
    setMoved(false)
  }

  return (
    <>
      <Command value={!moved && first ? first : picked} onValueChange={setPicked} onKeyDown={keys} onPointerMove={() => setMoved(true)}>
        <CommandInput autoFocus placeholder="Search, or type what you want to do" value={query} onValueChange={typed} />
        {q && !member && (
          <FilterChipGroup label="Search in" scroll value={kind} onValueChange={(v) => (setKind(v as FoundKind | "all"), setMoved(false))}>
            <FilterChip value="all">All</FilterChip>
            {FOUND_KINDS.map((k) => (
              <FilterChip key={k.id} value={k.id} count={found.counts[k.id]}>
                {k.label}
              </FilterChip>
            ))}
          </FilterChipGroup>
        )}
        <CommandList className="max-h-120">
          {!q && commands}
          {found.groups.map((g) => (
            <CommandGroup key={g.kind} heading={g.label} forceMount>
              {g.items.map((item) => (
                <CommandItem key={item.value} value={item.value} forceMount onSelect={run(item.open)}>
                  <Icon name={g.icon} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="fade-truncate">
                      <Matched text={item.title} query={q} />
                    </span>
                    <span className="fade-truncate type-meta text-muted-foreground">{item.detail}</span>
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          ))}
          {q && kind === "all" && (
            // Not forced, unlike the results: only the commands that match stand here.
            <CommandGroup heading="Do">
              <GroupedContext value={true}>{commands}</GroupedContext>
            </CommandGroup>
          )}
          {q && (
            <CommandGroup forceMount>
              {/* The last row in every app (cross-app decisions §6). Its value never matches, so a command that does ranks above it. A team member has mail alone. */}
              <CommandItem value="search-everything" forceMount onSelect={run(() => openSearch(member ? "mail" : kind, q))}>
                <Icon name="search" />
                {member ? `Search mail for “${q}”` : kind === "all" ? `Search everything for “${q}”` : `See every match for “${q}”`}
              </CommandItem>
            </CommandGroup>
          )}
        </CommandList>
      </Command>
      <div className="flex flex-wrap items-center gap-4 rule-t px-4 py-2 type-meta text-muted-foreground">
        <span>
          <Kbd>↑</Kbd> <Kbd>↓</Kbd> move
        </span>
        <span>
          <Kbd>↩</Kbd> open
        </span>
        {q && !member && (
          <span>
            <Kbd>tab</Kbd> next kind
          </span>
        )}
        {!q && (
          <span>
            <Kbd>?</Kbd> every key
          </span>
        )}
      </div>
    </>
  )
}

/** True inside DO, where the commands stand under one heading. */
const GroupedContext = createContext(false)

/** A group of commands under its own heading; while typing, all of them stand under DO. */
function Group({ heading, children }: { heading: string; children: ReactNode }) {
  return use(GroupedContext) ? <>{children}</> : <CommandGroup heading={heading}>{children}</CommandGroup>
}

/** A result's title with the words that matched in a heavier weight, as the canvas draws them. */
function Matched({ text, query }: { text: string; query: string }) {
  const words = query.split(/\s+/).filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
  if (!words.length) return text
  return text.split(new RegExp(`(${words.join("|")})`, "gi")).map((part, i) =>
    i % 2 ? (
      <mark key={i} className="bg-transparent font-semibold text-inherit">
        {part}
      </mark>
    ) : (
      part
    ),
  )
}

/** CREATE: a new thing of each kind, a quick note about what is open, and a shared note by its link. */
function CreateGroup({ run, onCreate }: { run: Run; onCreate: Create }) {
  const { data: keys } = useKeyBindings()
  const quickLabel = useUi((s) => s.quickContext?.label)
  return (
    <Group heading="Create">
      <CommandItem onSelect={run(onCreate.mail)} keywords={["compose", "write", "email", "message"]}>
        <Icon name="edit" />
        New message
        {keys?.["mail.compose"] && <CommandShortcut>{keyLabel(keys["mail.compose"])}</CommandShortcut>}
      </CommandItem>
      <CommandItem onSelect={run(onCreate.calendar)} keywords={["meeting", "appointment"]}>
        <Icon name="calendar" />
        New event
      </CommandItem>
      <CommandItem onSelect={run(onCreate.contacts)} keywords={["person", "people"]}>
        <Icon name="user--multiple" />
        New contact
      </CommandItem>
      <CommandItem onSelect={run(onCreate.notes)}>
        <Icon name="notebook" />
        New note
      </CommandItem>
      <CommandItem onSelect={run(() => useUi.getState().openQuickNote())} keywords={["jot", "scratch", "quick", "note"]}>
        <Icon name="edit" />
        Quick note{quickLabel ? ` about ${quickLabel}` : ""}
        <CommandShortcut>{alt}N</CommandShortcut>
      </CommandItem>
      <CommandItem onSelect={run(openSharedNote)} keywords={["link", "shared", "open", "note"]}>
        <Icon name="link" />
        Open a shared note…
      </CommandItem>
    </Group>
  )
}

/** MAIL: every lane, as Mail's folders list them. */
function MailGroup({ run }: { run: Run }) {
  const { data: screener } = useScreener()
  return (
    <Group heading="Mail">
      {LANES.filter((l) => l.id !== "screener" || screener?.enabled).map((l) => (
        <CommandItem key={l.id} value={`mail ${l.label}`} onSelect={run(() => useUi.getState().showMailTab(l.id))}>
          <Icon name={LANE_ICONS[l.id] ?? "email"} />
          {l.label}
        </CommandItem>
      ))}
    </Group>
  )
}

/** GO TO: each section and its places, Restore contacts, Search with its key, and Missed reminders once that list was raised. */
function GoToGroup({ run, member }: { run: Run; member: boolean }) {
  const { data: keys } = useKeyBindings()
  const missed = useMissedReminders((s) => s.raised && s.items.length > 0)
  const ui = useUi.getState
  const key = searchKey(keys)
  return (
    <Group heading="Go to">
      {!member && (
        <>
          {VERTICALS.map((v) => (
            <CommandItem key={v.id} value={`go to ${v.label}`} onSelect={run(() => ui().setVertical(v.id))}>
              <Icon name={v.icon} />
              {v.label}
            </CommandItem>
          ))}
          <CommandItem value="go to Tasks" onSelect={run(() => (ui().setVertical("calendar"), ui().setCalendarPlace("tasks")))} keywords={["to do", "checklist"]}>
            <Icon name="task" />
            Tasks
          </CommandItem>
          <CommandItem value="go to Booking links" onSelect={run(() => (ui().setVertical("calendar"), ui().setCalendarPlace("booking")))} keywords={["schedule", "appointment", "link"]}>
            <Icon name="link" />
            Booking links
          </CommandItem>
          <CommandItem value="go to Duplicates" onSelect={run(() => (ui().setVertical("contacts"), ui().setContactsPlace({ kind: "duplicates" })))} keywords={["merge", "contacts"]}>
            <Icon name="copy" />
            Duplicates
          </CommandItem>
          <CommandItem value="go to Recently deleted" onSelect={run(() => (ui().setVertical("contacts"), ui().setContactsPlace({ kind: "deleted" })))} keywords={["trash", "deleted", "contacts"]}>
            <Icon name="trash-can" />
            Recently deleted
          </CommandItem>
          <CommandItem value="go to Restore contacts" onSelect={run(openRestoreContacts)} keywords={["undo", "contacts", "earlier"]}>
            <Icon name="restart" />
            Restore contacts
          </CommandItem>
        </>
      )}
      {/* Search as a place (ADR-0085), from where you are. */}
      <CommandItem value="go to Search" onSelect={run(() => openSearch())} keywords={["find", "look for"]}>
        <Icon name="search" />
        Search
        {key && <CommandShortcut>{keyLabel(key)}</CommandShortcut>}
      </CommandItem>
      {!member && missed && (
        <CommandItem value="go to Missed reminders" onSelect={run(openMissed)} keywords={["reminders", "alerts", "missed"]}>
          <Icon name="notification" />
          Missed reminders
        </CommandItem>
      )}
    </Group>
  )
}

/** SETTINGS: Settings, each section this person has by name, Add an account…, and the keys list. */
function SettingsGroup({ run, member }: { run: Run; member: boolean }) {
  const sections = useSettingsSections()
  const ui = useUi.getState
  return (
    <Group heading="Settings">
      <CommandItem onSelect={run(() => ui().openSettings())} keywords={["preferences", "options"]}>
        <Icon name="settings" />
        Settings
        <CommandShortcut>{mod},</CommandShortcut>
      </CommandItem>
      {sections.map((s) => (
        <CommandItem key={s.id} value={`settings ${s.name}`} onSelect={run(() => ui().openSettings(s.id))} keywords={s.keywords}>
          <Icon name={s.icon} />
          {s.name}
        </CommandItem>
      ))}
      {!member && (
        <CommandItem onSelect={run(startAddAccount)} keywords={["account", "sign in", "gmail", "outlook", "imap"]}>
          <Icon name="add" />
          Add an account…
        </CommandItem>
      )}
      <CommandItem onSelect={run(() => ui().setShortcutsOpen(true))} keywords={["keyboard", "shortcuts", "keys", "hotkeys"]}>
        <Icon name="keyboard" />
        Keyboard shortcuts
        <CommandShortcut>?</CommandShortcut>
      </CommandItem>
    </Group>
  )
}

/** VIEW: the theme by its names, the calendar's hours, and the sidebar (where it can collapse). */
function ViewGroup({ run }: { run: Run }) {
  const { setTheme } = useTheme()
  const { hours } = useCalendarViewPrefs()
  const collapsed = useUi((s) => s.sidebarCollapsed)
  // The sidebar collapses only where it shows in full; narrower, the frame draws its rail anyway.
  const expanded = useAppFrame().layout === "expanded"
  return (
    <Group heading="View">
      {/* The same three choices as Settings › Appearance, saved in the same place (ADR-0082). */}
      <CommandItem onSelect={run(() => setTheme("system"))} keywords={["appearance", "device", "automatic", "auto", "dark mode", "light mode"]}>
        <Icon name="devices" />
        Theme: System
      </CommandItem>
      <CommandItem onSelect={run(() => setTheme("light"))} keywords={["appearance", "light mode", "light", "day"]}>
        <Icon name="sun" />
        Theme: Light
      </CommandItem>
      <CommandItem onSelect={run(() => setTheme("dark"))} keywords={["appearance", "dark mode", "dark", "night"]}>
        <Icon name="moon" />
        Theme: Dark
      </CommandItem>
      <CommandItem onSelect={run(() => setCalendarHours(!hours))} keywords={["calendar", "hours", "grid", "week", "day"]}>
        <Icon name="time" />
        {hours ? "Hide hours" : "Show hours"}
      </CommandItem>
      {expanded && (
        <CommandItem onSelect={run(() => useUi.getState().setSidebarCollapsed(!collapsed))} keywords={["sidebar", "rail", "collapse", "expand"]}>
          <Icon name={collapsed ? "side-panel--open" : "side-panel--close"} />
          {collapsed ? "Show sidebar" : "Collapse sidebar"}
          <CommandShortcut>{mod}\</CommandShortcut>
        </CommandItem>
      )}
    </Group>
  )
}

/** VALE, in the desktop app (ADR-0076): its updates and a reload. Their outcome shows in Settings › About. */
function ValeGroup({ run }: { run: Run }) {
  const state = useUpdates()?.state
  const demoReady = useDemoUpdate((s) => s.offered !== null)
  const ready = state === "ready" || demoReady
  return (
    <Group heading="Vale">
      <CommandItem onSelect={run(checkForUpdates)} keywords={["update", "upgrade", "new version", "about"]}>
        <Icon name="renew" />
        Check for updates
      </CommandItem>
      {ready && (
        <CommandItem onSelect={run(() => void withUpdates((c) => c.restart()).catch((e) => toast.error("Couldn't restart Vale", { description: String(e) })))} keywords={["update", "install", "restart"]}>
          <Icon name="restart" />
          Restart to update
        </CommandItem>
      )}
      <CommandItem onSelect={run(() => void withUpdates((c) => c.reload()).catch((e) => toast.error("Couldn't reload Vale", { description: String(e) })))} keywords={["restart", "relaunch", "reopen"]}>
        <Icon name="restart" />
        Reload app
      </CommandItem>
    </Group>
  )
}
