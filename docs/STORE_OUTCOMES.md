# Store outcomes and the change matrix: design and plan

Status: plan; the owner answered §4 on 2026-12-16 (Q1-Q4 approved, S1, S3, S4, S7 accepted). Q5 waits for the flow-state
screenshots, Q7 only arises if the coverage spike fails.

## The problem

Since signed-in Drive arrived (Nov 1), 48 incidents had the same shape: Drive, the sign-in or the network changed
behind the page, and a later request met a state the page did not expect. About 10% of merged PRs since then carry
one, 21% in Dec 9-16. Five root causes produced 17 of the 27 page fixes:

| Root cause | Page fixes | Examples |
|---|---|---|
| An unknown answer shown as a verdict ("may not", "Viewer") | 5 | #847, #1134, #1206, #1559, #1569 |
| A save built from a load-time copy | 5 | #1512, #1541, #1545, #1566, #1596 |
| Token expiry handled per flow | 4 | #924, #1560 |
| An offline request that never ends, or offline learned late | 3 | #1601, #1570 |
| A dead id kept after a delete | 1 fixed, 1 open | #1437, #1636 |

15 of the 27 fixes landed in callers only. The 7 that landed in the store alone were the smallest and fixed every call
site at once. The store hands callers a value, `null` or a thrown `Error` with ad hoc flags, so the type checker cannot
see whether a caller looked at an outcome, and "could not say" is spelled at least seven ways and erased in places
(`roles()` in `web/storage/study_root.js`: `!!answers[k]`, `folders().catch(() => null)`).

## The design

1. **A closed set of outcomes.** Every store request answers one of `ok`, `missing` (not there for this account; stop
   trusting the id), `denied(why)` (view, unpermitted, not-picked, not-ours, signed-out), `changed` (writes only) or
   `unknown(why)` (offline, throttled, failed; never a verdict), plus `asking` for surfaces that draw before the
   answer. Each operation's type lists only the kinds it can produce.
2. **Exhaustive handling, enforced by `tsc`.** A caller reaches the value only through
   `outcome.settle("site", { ok, missing, … })`; a missing or extra handler does not compile.
3. **The store absorbs** sign-in loss (wait, then one retry after a 401), offline and hang guards, throttling, paging,
   and the classification of Drive's answers, in one function per provider.
4. **The change matrix**, the owner's action₁ × world change × action₂, factored through what action₁ leaves the page
   holding:
   - **Table 1**, decided once: held thing × world change → what action₂ meets at its door (a kind, absorbed, n/a, or
     SILENT: the change reaches no door and needs an explicit decision).
   - **Table 2**, generated: each terminal `settle` site declares the held things it relies on; every
     site × held × change cell that is live needs a test driving the chain, or an `unsupported(issue, why)` mark.
   - The explorer keeps sampling the full product; a finding that fits no row adds a row.
5. **One vocabulary** (`web-tests/store_matrix.json`) names each change's world intents and explorer event, so the
   contract test, `web-tests/world.mjs` and the explorer derive from the same list.
6. **A second provider** implements the `Provider` typedef and its own `classify`, and is accepted when the contract
   test passes on its fake.

## 1. Artefacts

| Artefact | Where | Notes |
|---|---|---|
| Outcome types, `Outcome` (`settle`, `map`), `Answer<T>` | `web/storage/outcomes.js` (new) | No provider knowledge; `site` a string literal, handlers inline |
| `classify(response, op)` | `web/storage/drive.js`, replacing `refused`, `throttled` and the scattered 403/404 checks | One wire answer → one kind |
| `Provider` typedef | `web/storage/storage.js` | `drive.js` and `account.js`'s settings client satisfy it |
| Table 1 and the vocabulary | `web-tests/store_matrix.json` (new) | `held`, `changes` (intents, explorer event), `cells`, `operations[op] = {kinds, holds}` |
| Generated doc | `dev/requirements/store-matrix.GENERATED.md` (new) | Tables 1 and 2 with their claims |
| Site lister | `dev/tools/build/store_sites.mjs` (new) | TypeScript AST over `web/**`, `studies/*/web/**`; op and kinds from resolved types |
| Census | `dev/tools/build/store_census.py` (new) | `test_census.py` adds "store matrix: N cells, M claimed, K unsupported" |
| `covering(page, site, held, change, body)` | `web-tests/store_cells.mjs` (new) | Proves the cell fired (below) |
| Contract test | `web-tests/store_contract_driver.mjs`, `test_store_contract.py` (new) | Node, on `fakes/google_drive_under_node.mjs` |
| Census tests | `web-tests/test_store_census.py` (drawn tree), `web-tests/test_store_matrix.py` (real tree) | |

**Held-thing declaration.** The default comes from the operation (a read by id holds `id`; a document save holds
`copy`, `id`, `verdict`). A site that differs says so in a comment above its `settle`, `// holds: listing, id`. It has
no runtime presence.

**Proof that a cell fired, with no code in `web/`.** Inside `body`, `covering` checks that (1) the fake's call log holds
the request with the wire answer Table 1 names (the fake records `answered = {status, reason}`), or the page is offline
for an offline cell; and (2) the site's handler for that kind ran, by V8 precise coverage matched to the handler's
source range from the lister (Chromium; other engines run the assertions without the proof). Commit 2 spikes both
assumptions (tests serve `web/` unbundled; coverage started mid-page counts later calls); if the spike fails, see Q7.

## 2. Migration: one PR

`tsc` stays green at each commit: commit 4 changes the signatures and a codemod appends a temporary `.orThrow()` to every
unconverted call; later commits replace each with `settle`; commit 10 deletes `orThrow`.

| # | Commit |
|---|---|
| 0 | Owner answers to §4; re-check open PRs for these paths |
| 1 | Requirements (§6) |
| 2 | `store_matrix.json`, lister, census, `covering`, contract driver, coverage spike: census and contract red |
| 3 | Fake knobs and world intents (`trashFile`, `device.goesOffline`/`backOnline`, `driveFailsOnce`, `driveThrottles`, `changedBetweenReadAndWrite`) |
| 4 | Store: `outcomes.js`, `classify`, wait and one retry after 401, throttle bookkeeping, `once` keeps `ok` only and drops kept answers for an id answered `missing`; `.orThrow()` codemod. Contract green |
| 5 | `study_root.js` stops erasing (`parsed`, `attempt`, `roles()`); saves answer `changed`/`denied(not-ours)`; `truth_folders.js` `{moved}` becomes `changed` |
| 6 | `web/shell/` callers; `account.js`'s own client onto the store's |
| 7 | `web/study/` callers |
| 8 | `web/study-management/` callers |
| 9 | `studies/viewer/web/image-browser/browser.js` |
| 10 | Delete `orThrow`, `StoreError`'s flags, `Access`'s `null`: census green |
| 11 | Explorer: generated events, change-aware allowances replacing the regex allow-lists, gap findings by cell |
| 12 | Explorer rounds, flow-state screenshots, durations refresh, Version-history line |

Deleted per-caller handling: 10 throttle sites, 7 signed-in pre-gates, `batch_run.js`'s hand 401 retry, the erasing
in `study_root.js` and `kept_images.js`, local result shapes in `data_mode.js`, `setup_sharing.js`,
`study_directory.js` and the truth tagger, and `account.js`'s second client.

Where the build departs from this plan:

- The signed-in pre-gates in `readRoles` (the study shell and Setup) stay: they skip a read that would only wait for a
  sign-in nobody asked for, which the store's wait cannot tell from one the person is about to give.
- `account.js` keeps its own settings client, since the settings sync runs before any store exists; it waits for
  sign-in and resends once after a 401 the same way the store does (Q1, Q2).

## 3. Guards

| Guard | Fails when |
|---|---|
| `tsc` (`test_types.py`) | a handler is missing or extra |
| Census (`test_store_matrix.py`) | a site has no holds; a live cell has neither claim nor `unsupported`; a SILENT cell has no decision; a claim names no cell; the generated doc is stale |
| `covering` | the fake saw no matching answer, or the handler did not run |
| Contract test | an operation × change does not answer the kind Table 1 names, or a type lists a kind no change produces |
| Read-count guard (#1543) | passes unmodified, except rows the owner approves in Q1/Q3 |
| Cost guard, `web-tests/store_matrix_budget.json` (new) | a cell over 1.5 s, or the total over its budget (measured + 20%) |

The cost guard is the rollback trigger: a breach fails this PR, and the revert is whole (no stored format changes).

## 4. Owner decisions before building

| Q | Decision | Case |
|---|---|---|
| Q1 | After a 401 on any read or write, wait for sign-in and repeat the request once | At most one extra request; ends "Google refused (401)" on saves. **Approved** |
| Q2 | `account.js`'s settings sync waits for sign-in like every other call | Same call, later; today it warns and drops. **Approved** |
| Q3 | Copy × renamed (S6): a name lookup that misses while the id is held asks the id once, answers `changed` | One read on the miss path; otherwise a duplicate settings or model file is created. **Approved** |
| Q4 | Binned files (S5): add `trashed` to reads that already fetch details, or accept as unsupported | No new request; real Drive answers a binned file by id. **Approved: add `trashed`** |
| Q5 | Wording per kind ("could not check"; one refusal line per `denied.why`) | Asked with flow-state screenshots before hand-off |
| Q7 | Only if the coverage spike fails: non-`ok` outcomes written to the problem report's action log | A product feature, but production code |

Silent cells:

| | Cell | Recommendation |
|---|---|---|
| S1 | A stale "may not" keeps controls hidden | Accept as `unsupported`: a reload re-asks (the alternative re-asks on tab return, a new call). **Accepted** |
| S2 | An image added elsewhere is not listed | Already the requirement: listed after a Setup rebuild |
| S3 | A stale name, or an item moved out of the study folder, still in the index | Accept until the Setup rebuild. **Accepted** |
| S4 | The screen shows a copy edited elsewhere | Accept: saves are guarded by `changed`. **Accepted** |
| S5 | A binned file still answers by id | Q4 |
| S6 | A renamed settings or model file gets a duplicate | Q3 |
| S7 | The screen shows a study whose settings file is gone | Accept: the next read answers `missing`. **Accepted** |
| S8 | A binned file downloaded by an id whose name the page holds still gives its bytes (no details read sees the bin) | Accept: a details read or the Setup rebuild meets it `missing`. **Accepted** |
| S9 | A save into a binned file or folder goes through, into the bin | The save reads `trashed` from Drive's answer to it, no extra request, and meets `missing`. **Approved** |
| S10 | A binned folder lists empty, its items binned with it | Accept until restored. **Accepted** |
| S11 | One whose write to a study's folder is taken away still saves to the files and folders their page made there: Drive keeps an owner's rights | Accept: Drive's rule; the manager can still move or delete them. **Accepted** |

## 5. Table 1, first fill

| Held ↓ / change → | Deleted / trashed | Renamed / moved | Edited / created elsewhere | Permission changed | Token expired / signed out | Offline |
|---|---|---|---|---|---|---|
| **An id** | `missing`; kept answers dropped (#1437, #1636, #1496, #1190). Trashed: **S5** | `ok`. Moved out of the study: **S3** | n/a | read `missing`; write `denied(view)` (#1198, #1304, #1389, #1529) | absorbed (#924, #1560); signed out: write `denied(signed-out)` | `unknown(offline)`; a kept image `ok` (#1601, #1570, #1622) |
| **A content copy** | save `missing` (#1437). On screen: **S7** | duplicate created: **S6** | save `changed` (#1512, #1541, #1545, #1566, #1596). On screen: **S4** | save `denied(view, not-ours, not-picked, unpermitted)` (#1516, #1525, #1058) | absorbed; signed out: `denied(signed-out)` | `unknown(offline)` (#1080) |
| **A verdict** | the gated write meets `missing` | n/a | n/a | stale "may": write `denied`. Stale "may not": **S1** | `asking`, never "may not" (#847, #1134, #1206, #1559) | `unknown(offline)`, the last one kept and marked (#1569) |
| **A listing** | picked item `missing` (#1496) | stale name: **S3** | not listed: **S2**; grown past a page: absorbed (#1542) | re-list `missing` (#1198, #1304, #1389) | absorbed; signed out: kept listings dropped (#1232) | `unknown(offline)`; kept listing served (#1243, #1622) |
| **The sign-in** | n/a | n/a | n/a | `denied(unpermitted)` (#694, #1052, #1058); per-file rule: `denied(not-picked)` (#1516, #1525) | absorbed (#924, #1560, #1493, #1621, #1189) | `unknown(offline)` |

Table 2, estimated (the census's count replaces it in commit 2): about 55 terminal sites and about 155 cells once
changes answering the same kind and `why` at the same request are merged (the contract test proves change → kind
once per operation: about 25 operations × 8 changes). About 60 s of cells across about 8 surface drivers, one page
each, no reloads between cells; existing Drive drivers claim their share by wrapping cases in `covering`.

## 6. Requirements and version history

In `dev/requirements/requirements.md`, before the tests: a new `req/shell/drive/outcomes`; `req/shell/account/sign-in-again`
amended for the retry (if Q1); `req/shell/data/roles` amended so an unanswered check says so; a new
`req/checks/store-matrix`. Accepted silent cells become `unsupported(issue, why)` tests.

`Version-history: When Drive cannot answer, the page says it could not check instead of guessing; expired sign-ins no longer fail saves.`

## 7. Risks, size, out of scope

| Risk | Mitigation |
|---|---|
| Conflicts in the busiest area (27 files import the store) | Open-PR check at commit 0; codemod last |
| A wrong `classify` is wrong everywhere | The contract test |
| The coverage proof does not work | Spike in commit 2; Q7 |
| Outcome caching changes read counts | Read-count guard unmodified |
| More cells than budgeted | The cost guard fails this PR |

Size: about 3,400-4,200 lines over 50-55 files, more than half tests.

Out of scope: running the contract table against real Drive (the owner's open call; it would catch #1052, #1512 and
#1516-type divergences between the fake and Google's rules); the read-to-write race (Drive has no conditional write,
so `changed` is best-effort); site, Python and service-worker loads; timing sequences beyond `asking`/`changed`,
which the explorer still samples.
