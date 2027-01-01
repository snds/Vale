// Settings › Mail's choices kept on this device (ADR-0128): what is stored is read one field at a time.
// Run: pnpm --filter web test   (node --test, TypeScript types stripped by Node).
import assert from "node:assert/strict"
import { test } from "node:test"

import { readMailChoices } from "../src/features/mail/choices.ts"

const defaults = { bundle: true, noReply: true, undoSeconds: 10, accountId: null }

test("nothing stored, or nothing readable, is the defaults", () => {
  for (const stored of [null, "", "{", "null", "[]"]) assert.deepEqual(readMailChoices(stored), defaults)
})

test("a stored choice is kept, and one that is not ours falls back alone", () => {
  assert.deepEqual(readMailChoices('{"bundle":false,"undoSeconds":30,"accountId":"work"}'), { bundle: false, noReply: true, undoSeconds: 30, accountId: "work" })
  assert.deepEqual(readMailChoices('{"undoSeconds":7,"noReply":false,"accountId":4}'), { ...defaults, noReply: false })
})
