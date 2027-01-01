# ADR-0130 · Builds GitHub never starts

- **Status:** Accepted
- **Date:** 2027-01-01
- **Changes:** [ADR-0072](0072-demo-app-for-mac.md): a push to main no longer cancels the demo build before it.

## What happened

Mac builds ended as cancelled with no failed step, for two reasons.

- **GitHub had no free Mac.** It stops trying after about 15 minutes. The [demo build of 2026-12-28](https://github.com/snds/vale/actions/runs/52399437601) and the [release build of 2026-12-21](https://github.com/snds/vale/actions/runs/50920463202) both say "The job was not acquired by Runner of type hosted even after multiple attempts".
- **The next merge cancelled it.** On 2026-12-31 and 2027-01-01, merges came faster than GitHub had Macs. Each one [cancelled the build before it](https://github.com/snds/vale/actions/runs/53066764875) and joined the queue at the back.

## Decisions

- On main, a demo build that is running or waiting for a Mac keeps its place. Only the newest push waits behind it, so the last demo published is always the newest app.
- A job that GitHub never started is tried again by itself, twice at most (`.github/workflows/retry-unstarted.yml`). It covers the demo and CI, which builds the release. A run with a real failure, or with a newer run after it, is left alone.
- A new push to a pull request replaces its older checks. They were holding places in the same queue. Every push to main keeps its own run, because it publishes.
- The demo's download stays up while it is replaced, and a build with a newer one behind it does not publish. On 2027-01-01 an [older build](https://github.com/snds/vale/actions/runs/53075646639) deleted the download, GitHub refused its new release, and there was no demo for half an hour.

## Trade-off

During a run of merges, the demo may be built once from an older commit before the newest one. That costs one extra Mac build.
