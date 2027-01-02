// Report a problem (ADR-0133): what it says about this copy of Vale, and the issue it opens.
import assert from "node:assert/strict"
import { test } from "node:test"

import { problemReport, reportUrl } from "../src/features/updates/problem-report.ts"

const about = { version: "0.1.0", core: "app", agent: "Browser 1", width: 1440, height: 900 }

test("the details say the version, where it runs, the browser and the window", () => {
  assert.equal(problemReport(about), "Vale 0.1.0\nOn this device\nBrowser 1\nWindow 1440 × 900")
  assert.match(problemReport({ ...about, remote: true }), /On a server/)
})

test("the issue has the first line as its title and both parts as its text", () => {
  const url = new URL(reportUrl("The week jumps & resets\nEvery time", "Vale 0.1.0"))
  assert.equal(url.origin + url.pathname, "https://github.com/snds/Vale/issues/new")
  assert.equal(url.searchParams.get("title"), "The week jumps & resets")
  assert.equal(url.searchParams.get("body"), "The week jumps & resets\nEvery time\n\n---\nVale 0.1.0")
})

test("details you emptied leave nothing behind, and a long report still fits an address", () => {
  assert.equal(new URL(reportUrl("Broken", " ")).searchParams.get("body"), "Broken")
  assert.ok(new URL(reportUrl("x".repeat(9000), "y")).searchParams.get("body").length <= 2000)
})
