import Collaboration from "@tiptap/extension-collaboration"
import { Placeholder } from "@tiptap/extensions"
import { useEditor } from "@tiptap/react"
import type * as Y from "yjs"

import { Button, useAppFrame } from "@unicron/ui"
import { FormLayer, FormLayerForm } from "@/components/editor-frame"
import { FormatBar } from "@/components/format-bar"
import { RichEditor } from "@/components/rich-editor"
import { MAIL_EXTENSIONS, richTextClass } from "@/components/use-rich-editor"

import { DRAFT_FIELD } from "./team-doc"

/** The shared reply's text, live for everyone with the link (ADR-0060). */
function useTogether(doc: Y.Doc, readOnly = false) {
  return useEditor(
    {
      extensions: [
        // Yjs keeps the undo history, per person.
        ...MAIL_EXTENSIONS.map((e) => (e.name === "starterKit" ? e.configure({ heading: false, codeBlock: false, undoRedo: false }) : e)),
        Collaboration.configure({ document: doc, field: DRAFT_FIELD }),
        Placeholder.configure({ placeholder: "Write the reply together" }),
      ],
      immediatelyRender: true,
      editable: !readOnly,
      editorProps: {
        attributes: { role: "textbox", "aria-label": "Reply, written together", "aria-multiline": "true", class: richTextClass(false) },
      },
    },
    [doc, readOnly],
  )
}

interface TogetherProps {
  doc: Y.Doc
  /** Who shared it, for a teammate's "who sends it" line. */
  from: string | null
  /** The owner's way to send it: it opens in the composer. A teammate has none. */
  onUseReply?: (html: string) => void
}

const sender = (from: string | null) => `${from?.split(" ")[0] ?? "The person who shared it"} sends it`

/** The reply, written together (ADR-0136), where the reply field stands on a conversation of your own. */
export function TogetherReply({ doc, from, onUseReply }: TogetherProps) {
  const editor = useTogether(doc)
  return (
    <div role="group" aria-label="Reply, written together" data-slot="together-reply">
      <p aria-hidden className="type-caption text-muted-foreground">
        Reply, written together
      </p>
      <RichEditor
        editor={editor}
        bar={
          <div data-slot="together-foot">
            <FormatBar editor={editor} />
            {onUseReply ? (
              <Button variant="secondary" size="sm" onClick={() => onUseReply(editor.isEmpty ? "" : editor.getHTML())}>
                Use as reply
              </Button>
            ) : (
              <span className="type-caption text-muted-foreground">{sender(from)}</span>
            )}
          </div>
        }
      />
    </div>
  )
}

/** The same on a phone: the whole screen, from "Reply together" at the foot. */
export function TogetherReplyLayer({ open, onOpenChange, subject, ...props }: TogetherProps & { open: boolean; onOpenChange: (open: boolean) => void; subject: string }) {
  return (
    <FormLayer open={open} onClose={() => onOpenChange(false)}>
      {open && <TogetherReplyForm {...props} subject={subject} onDone={() => onOpenChange(false)} />}
    </FormLayer>
  )
}

function TogetherReplyForm({ doc, from, onUseReply, subject, onDone }: TogetherProps & { subject: string; onDone: () => void }) {
  const editor = useTogether(doc)
  const phone = useAppFrame().phone
  return (
    <FormLayerForm
      overline={subject}
      title="Reply together"
      primary={onUseReply ? { label: "Use as reply", icon: "reply" } : { label: "Done" }}
      cancel={false}
      onSubmit={() => {
        onDone()
        onUseReply?.(editor.isEmpty ? "" : editor.getHTML())
      }}
    >
      <RichEditor editor={editor} bar={<FormatBar editor={editor} mode={phone ? "keyboard" : "field"} />} />
      <p className="type-caption text-muted-foreground">{onUseReply ? "Everyone with the link writes here. Only you send it." : `Everyone with the link writes here. ${sender(from)}.`}</p>
    </FormLayerForm>
  )
}
