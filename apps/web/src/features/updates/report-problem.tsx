import { useState } from "react"

import { TextField } from "@unicron/ui"
import { FormLayer, FormLayerForm } from "@/components/editor-frame"
import { useCore } from "@/core/queries"
import { useFieldCheck } from "@/lib/field-check"
import { useLeaveGuard } from "@/lib/leave-guard"

import { problemReport, reportUrl } from "./problem-report"
import { useUpdates } from "./use-updates"

/**
 * Report a problem (ADR-0133): what went wrong in your words, then the
 * details Vale would add, in a field you can change. Nothing goes anywhere
 * from here: the button opens a GitHub issue with that text in your own
 * browser, and you send it there. No mail, names or addresses are in it.
 */
export function ReportProblem({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <FormLayer open={open} onClose={onClose}>
      {open && <ReportForm onDone={onClose} />}
    </FormLayer>
  )
}

function ReportForm({ onDone }: { onDone: () => void }) {
  const version = useUpdates()?.version
  const { data: core } = useCore()
  const [what, setWhat] = useState("")
  const [details, setDetails] = useState(() => problemReport({ version, core: core?.kind, remote: core?.remote, agent: navigator.userAgent, width: window.innerWidth, height: window.innerHeight }))
  const fields = useFieldCheck({ what: !what.trim() && "Say what happened." })
  useLeaveGuard(() => !!what.trim())
  return (
    <FormLayerForm
      overline="Report a problem"
      title="Report a problem"
      primary={{ label: "Open on GitHub", icon: "launch" }}
      onSubmit={() => {
        if (!fields.check()) return
        window.open(reportUrl(what, details), "_blank", "noopener,noreferrer")
        onDone()
      }}
    >
      <TextField multiline label="What happened" helper="It goes to Vale's list on GitHub. Leave out anything private." value={what} onChange={(e) => setWhat(e.target.value)} error={fields.error("what")} data-form-focus="" />
      <TextField multiline label="Sent with it" helper="Change or remove anything. No mail or addresses are included." value={details} onChange={(e) => setDetails(e.target.value)} />
    </FormLayerForm>
  )
}
