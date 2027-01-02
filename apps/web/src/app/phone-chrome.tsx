import { AppFrameBottomRow, AppFrameTopRow, Button, FloatButton, Icon, TabBar, TabBarItem, TopBar, useAppFrame } from "@unicron/ui"

import { QuickCreateButton, type CreateHandlers } from "./quick-create"
import { returnToRoot, useScreen } from "./screen"
import { useUi } from "./ui-store"
import { usePersonName } from "./person"
import { useUpdateMark } from "./update-mark"
import { useAccountStep } from "@/features/settings/account-step"
import { initials } from "@/features/mail/format"
import { openTaskForm } from "@/features/calendar/planning"
import { openTeamLinkForm } from "@/features/team/link-form"
import { useWaitingOnYou, waitingMark } from "@/features/mail/waiting-on-you"
import type { Vertical, VerticalId } from "./verticals"

interface PhoneChromeProps {
  sections: Vertical[]
  active: Vertical
  onNavigate: (id: VerticalId) => void
  /** Settings is the screen: a pushed one, with no bottom row. */
  settingsOpen: boolean
  /** Search is the screen (ADR-0085): the search button current, no tab marked. */
  searchOpen: boolean
  onSettings: () => void
  onCloseSettings: () => void
  onSearch: () => void
  onCreate: () => void
  handlers: CreateHandlers
}

/**
 * The phone's top row (ADR-0122). On a section's first screen there is no
 * lockup: the page's large title leads, with the section's create button and
 * you (the way to Settings, with the update mark) on the same line. Once the
 * page has scrolled the frame shows the place as a small centred title, the
 * two buttons and a hairline. A pushed screen (an open item, Settings) gets
 * the top bar instead: back, then what its lane adds.
 */
export function PhoneTopRow({ active, settingsOpen, searchOpen, onSettings, onCloseSettings, onCreate, handlers }: Pick<PhoneChromeProps, "active" | "settingsOpen" | "searchOpen" | "onSettings" | "onCloseSettings" | "onCreate" | "handlers">) {
  const frame = useAppFrame()
  const mark = useUpdateMark()
  const name = usePersonName()
  const place = useScreen((s) => s.place)
  const pushed = useScreen((s) => s.pushed)
  const accountStep = useAccountStep((s) => s.step.kind)
  const inTeam = useUi((s) => s.mailTab === "team") && active.id === "mail"
  const inTasks = useUi((s) => s.calendarPlace === "tasks") && active.id === "calendar"
  // Duplicates and Recently deleted tidy up what is there, so nothing new starts from them (ADR-0139).
  const tidying = useUi((s) => s.contactsPlace.kind === "duplicates" || s.contactsPlace.kind === "deleted") && active.id === "contacts"
  if (frame.detailOpen || settingsOpen) {
    const back = frame.back?.onBack ?? (settingsOpen ? onCloseSettings : undefined)
    const words = settingsOpen ? (!frame.detailOpen ? active.label : accountStep === "list" ? "Settings" : "Accounts") : frame.detailOpen ? pushed?.back : undefined
    return (
      <AppFrameTopRow>
        {/* An open settings section goes back to the list of sections; the list goes back to the app. */}
        <TopBar
          // A pushed item, and every settings screen, says where Back goes, in the accent (ADR-0124, ADR-0133).
          start={
            words && back ? (
              <span className="-ms-3">
                <Button variant="link" size="lg" data-slot="top-bar-back" aria-label={`Back to ${words}`} onClick={back}>
                  <Icon name="chevron--left" />
                  {words}
                </Button>
              </span>
            ) : undefined
          }
          onBack={back}
          backLabel={frame.back?.label}
          actions={frame.detailOpen ? pushed?.actions : undefined}
        />
      </AppFrameTopRow>
    )
  }
  // Search has no row of its own: its field leads the page, with the way out beside it (ADR-0138).
  if (searchOpen) return null
  // In Tasks, what you add is a task (ADR-0137).
  return (
    <AppFrameTopRow
      headed
      title={place ?? undefined}
      // The small title is the page head collapsed: where the head is the section's switcher, so is it (ADR-0084).
      switcher={frame.head?.switcher}
      actions={
        <>
          {/* Team starts from a link someone sent, so its button opens one (ADR-0136). */}
          {inTeam ? <FloatButton label="Open a link" icon="link" onClick={openTeamLinkForm} /> : inTasks ? <FloatButton label="New task" icon="add" onClick={openTaskForm} /> : tidying ? null : <QuickCreateButton section={active} onCreate={onCreate} handlers={handlers} />}
          <FloatButton label="Settings" avatar={{ initials: initials({ name, email: name }) }} mark={mark} onClick={onSettings} />
        </>
      }
    />
  )
}

/**
 * The phone's bottom row (ADR-0122): the tab bar of sections, then Search as
 * a round button of its own. Scrolled, the frame
 * shrinks the bar to the active tab and the status strip joins the row
 * (States / 02; the strip is the shell's, app/status.tsx). A pushed item gets the detail row its lane fills; Settings
 * has no row. A team member's one section draws no tab bar (brief X10).
 * Search keeps the row (ADR-0085).
 */
export function PhoneBottomRow({ sections, active, onNavigate, settingsOpen, searchOpen, onSearch }: Pick<PhoneChromeProps, "sections" | "active" | "onNavigate" | "settingsOpen" | "searchOpen" | "onSearch">) {
  const frame = useAppFrame()
  const pushed = useScreen((s) => s.pushed)
  const mailMark = waitingMark(useWaitingOnYou().length)
  if (settingsOpen) return null
  if (frame.detailOpen) {
    return pushed && (pushed.start || pushed.fill || pushed.end) ? <AppFrameBottomRow variant="detail" start={pushed.start} fill={pushed.fill} end={pushed.end} /> : null
  }
  return (
    <>
      <AppFrameBottomRow
        variant="tabs"
        tabs={
          <TabBar label="Sections" value={searchOpen ? undefined : active.id} onValueChange={(id) => onNavigate(id as VerticalId)} onReselect={returnToRoot}>
            {sections.map((v) => (
              <TabBarItem key={v.id} value={v.id} icon={v.icon} label={v.label} mark={v.id === "mail" ? mailMark : undefined} />
            ))}
          </TabBar>
        }
        // On Search the button is the current place, and no tab is (cross-app decisions §6).
        end={<FloatButton label="Search" icon="search" size="l" current={searchOpen ? "page" : undefined} onClick={onSearch} />}
      />
    </>
  )
}
