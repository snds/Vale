import { AppFrameSidebar, Button, Icon, NavItem } from "@unicron/ui"
import { useUpdateMark } from "@/app/update-mark"

import { useSettingsNav } from "./place"

/**
 * Settings' sections in the sidebar's place (ADR-0128), as the canvas draws them: the way back to where
 * you were, then every section in one list. It is always full, since it is the only way between them.
 */
export function SettingsSidebar({ backTo, onBack }: { backTo: string; onBack: () => void }) {
  const { all, open, pick } = useSettingsNav()
  const mark = useUpdateMark()
  const current = open ?? all[0]
  return (
    <AppFrameSidebar flush label="Settings sections" lockup={<BackTo name={backTo} onBack={onBack} />}>
      <div className="flex flex-col gap-0.5">
        {all.map((s) => (
          <NavItem key={s.id} label={s.name} icon={s.icon} current={s.id === current?.id} mark={s.id === "about" ? mark : undefined} onClick={() => pick(s.id)} />
        ))}
      </div>
    </AppFrameSidebar>
  )
}

/** It stands where the lockup does, and the frame gives that slot the lockup's own props: they are left here. */
function BackTo({ name, onBack }: { name: string; onBack: () => void }) {
  return (
    <span className="-ms-2.5 flex min-w-0">
      <Button variant="ghost-muted" size="sm" onClick={onBack}>
        <Icon name="chevron--left" data-icon="inline-start" />
        Back to {name}
      </Button>
    </span>
  )
}
