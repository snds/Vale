// Appearance's choices (ADR-0133): what is read back from storage, and the page's text size.
import assert from "node:assert/strict"
import { test } from "node:test"

import { DEFAULT_LOOK, readLook, textPercent, TEXT_NAMES, TEXT_SCALES } from "../src/lib/look.ts"

test("nothing stored, or something broken, is the standard look", () => {
  assert.deepEqual(readLook(null), DEFAULT_LOOK)
  assert.deepEqual(readLook("not json"), DEFAULT_LOOK)
  assert.deepEqual(readLook("null"), DEFAULT_LOOK)
})

test("a stored choice is kept, and one value that is not ours does not take the rest with it", () => {
  const look = readLook(JSON.stringify({ density: "compact", textSize: 99, previewLines: 3, photos: "yes", underline: true }))
  assert.deepEqual(look, { ...DEFAULT_LOOK, density: "compact", previewLines: 3, underline: true })
})

test("the text size is the stop's, or the device's own within limits", () => {
  assert.equal(textPercent({ textSize: 2, matchText: false }, 2), 100)
  assert.equal(textPercent({ textSize: 5, matchText: false }, 1), 137.5)
  assert.equal(textPercent({ textSize: 5, matchText: true }, 1.2), 120)
  assert.equal(textPercent({ textSize: 2, matchText: true }, 3), 150)
  assert.equal(TEXT_NAMES.length, TEXT_SCALES.length)
})
