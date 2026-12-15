# Release intake — 15 December 2026

Read-only source comparison at main `75cf4eaf6612afc769c03cad7110a9a363c304ca` / tree `e0a95820030b3187374f77d8e128c10fe394c32d`. The latest public release is [2026.51.1](https://github.com/OpenAEC-Foundation/open-office-studio/releases/tag/v2026.51.1), published 15 December at 12:28:40 UTC. Its annotated tag resolves to `5ba360f9e5b6c9a91933a769cd8a72254cc125a0` / tree `bf336467e99de8ba75d5d477c84532dead59edfd`. The declared product freeze `f7681531` is an actual ancestor; the release adds only nine version, packaging and release-note files.

| Change | In current main | In current release | Source conclusion |
|---|---|---|---|
| [#445 CalDAV collection href deduplication](https://github.com/OpenAEC-Foundation/open-office-studio/pull/445) | Yes, merge `e71cd773` | No | The only additional merged product fix. Normalize the trailing slash before duplicate comparison. Merged at 12:10:40 UTC, after the freeze but before publication; publication time alone does not establish inclusion. |
| [#452 separated-duplicate test and README count](https://github.com/OpenAEC-Foundation/open-office-studio/pull/452) | Yes, merge `75cf4eaf` | No | Test/documentation only; no additional product behavior. |
| [#449 collaboration instructions](https://github.com/OpenAEC-Foundation/open-office-studio/pull/449) | Yes, merge `f7681531` | Yes | Policy documentation already present at the product freeze. |
| [#443 layout history](https://github.com/OpenAEC-Foundation/open-office-studio/issues/443), delivery [PR #446](https://github.com/OpenAEC-Foundation/open-office-studio/pull/446) | Feature not merged | No | PR #446 remains open. Its shared CalDAV component is separately in main through #445. |
| [#450 Navigator and regional input](https://github.com/OpenAEC-Foundation/open-office-studio/pull/450) | Whole PR not merged | No | PR #450 remains open. Its CalDAV component is already in main through #445; the other proposed product changes are not part of this release. |

The complete release-to-main tree diff is exactly `README.md`, `packages/email/src/agenda/caldav.test.ts` and `packages/email/src/agenda/caldav.ts`. The latter product blob matches the original #445 fix head exactly; see [intake.json](intake.json) and [source-diff.patch](source-diff.patch). Git ancestry and the official comparison API agree.

[Producer 49528808522](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/49528808522) is a completed successful tag-push run at the exact release commit, with all five jobs successful. This intake retained official metadata for the run, jobs, artifacts, release, tag and selected PRs. It did **not** download any Office archive or release asset, inspect installed packages, independently verify signatures/checksums, or establish that arbitrary publisher package bytes contain the expected source. Those remain producer/package binding limits, not new platform passes.

No release, tag, cancellation, CI dispatch, PR comment, merge or GUI operation was performed. Other computer remains the release owner. This proof-only branch records source intake and is not an instruction to publish or merge.
