# Studies outside this repo: a design proposal

**Status: proposal, nothing here is decided or built.** Written 2026-12-30 for the owner's review. It answers one
question: how a person with no write access to this repo starts a study in a repo of their own, has the app load it,
and improves its algorithm with their own Claude, with no help from RaunTruth's owner and without cloning this repo.

## The answer in one paragraph

A study becomes **a repo of its own made from a template**, and reaches RaunTruth through three things this repo
publishes: **a Python package** holding the lab and its skills, **a versioned study API** the page code is written to,
and **the app's loader**, which opens any study from its Drive root. The study's Drive settings file, which its owner
already controls, names the code the app runs. Nothing is registered with RaunTruth and no release of this site is
needed. The one large piece of work is the browser boundary of #1842, #1728 and #1678: a stranger's study cannot run
in the shell's origin, as every study does today.

## What ties a study to this repo today

| # | Tie | Where |
|---|---|---|
| 1 | The site's build copies `studies/<id>/` into the site, lists it in `studies.json` and writes `app/<id>.html` | `dev/tools/build/build.py` |
| 2 | The study's page code runs in the shell's own origin, on a wide API of shared objects (757 lines of types; 13,500 lines of study JS use it) | `web/study/study_contract.d.ts`, `web/study/shell.js` |
| 3 | The worker fetches the study's Python from the site, by path | `web/worker.js` |
| 4 | The lab finds a study at `<this repo>/studies/<id>` | `lab/study.py`, `lab/fetch.py`, `lab/freeze.py` |
| 5 | The skills are Claudinite packs local to this repo, and name `lab/` and `studies/` paths | `.claudinite/local/packs/lab/`, `nor-finder/` |
| 6 | The study's page tests run on this repo's test world | `web-tests/world.mjs` |
| 7 | The model format is read from this repo on GitHub | `web/storage/github.js` |
| 8 | The shell and the studies change together, in one pull request; no API version exists | everywhere |

What is already outside: the images, the ground truth, the members and the stage all live in the study's Drive root
and its settings file (`rauntruth-study.json`). That root is the study's identity in this design.

## The flow, end to end

Dana runs a lab. She has a GitHub account and Claude Code; she has never seen this repo.

| Step | What Dana does | What makes it work | New? |
|---|---|---|---|
| 1. Start | Presses "Use this template" on the study template repo; names it; private or public | A template repo: `study.json`, `algorithm/`, `scorer.py`, `web/`, `model.schema.json`, `docs/`, `.claude/settings.json`, one workflow | new |
| 2. Tools arrive | Opens the repo in Claude Code (web or terminal) | A SessionStart hook in the template runs `pip install rauntruth-lab==<pin>` and `rauntruth sync`, which writes the package's skills into `.claude/skills/` (git-ignored) | new |
| 3. Storage | Makes a Drive folder with `Data/` and `Literature/`, opens rauntruth.com/app/setup, signs in, picks the folder | Study Setup writes the settings file into the root, as today; a new study needs no listing on the site | changed |
| 4. First algorithm | Tells Claude "start the study"; answers its questions | The `adding-a-study`, `paper-intake`, `image-algorithm-development` and `designing-a-scoring-method` skills, from the package; `rauntruth run` | moved |
| 5. Tagging tools | Asks Claude for the ground-truth controls | `designing-ground-truth-tasks`, written against the study API; `rauntruth preview` serves the bundle and a headless browser opens the live shell on it, with a local image | new |
| 6. Publish code | Merges to `main` | The template's workflow runs `rauntruth build` and `rauntruth check`, and commits the bundle to a `bundle` branch | new |
| 7. Load in the app | In Study Setup's Algorithm panel, points the study at her repo, or drops the bundle file | The settings file records the code: by reference (repo and commit) or by value (files in the Drive root). The app at `/app/s/<root>` reads it, checks each hash, and runs the code in a sandbox | new |
| 8. Ground truth | Shares the Drive root with her taggers; they open the link and tag | As today: Drive decides who is a member; the stage decides what is open | none |
| 9. Improve | Tells Claude "improve the algorithm" | `rauntruth fetch` reads the locked models and images, `rauntruth run --write` scores; the lab's skills, trick pool and recipe book come from the package | moved |
| 10. Ship a version | Merges; the app offers the new version in Study Setup | Step 6 and 7 again; the settings file's pin moves only when she says so | new |
| 11. Review and publish | Moves the stage to Review, then Public; makes the repo public if it was private | `rauntruth freeze` commits the ground truth into her repo; the pin names the commit a reader can run | moved |

### Each piece

**The package (`rauntruth-lab`).** `lab/` as it is, with the study's folder the working directory rather than
`studies/<id>`. It carries the trick pool, the recipe book and the skills as package data, so one pinned version fixes
all three. This repo's own studies use the same package, from the checkout. Published to PyPI at each site release.
Why a package and a hook rather than a Claude Code plugin: a repo-declared plugin marketplace is not loaded in cloud
sessions, and is not downloaded for a collaborator without a command of their own
([cloud environments](https://code.claude.com/docs/en/cloud-environments.md),
[plugin install](https://code.claude.com/docs/en/plugins/install.md)); a SessionStart hook is part of the clone and
runs in both.

**The bundle.** What the app loads, built by `rauntruth build`: `manifest.json` (the study API version, the lab
version, a SHA-256 per file), `study.json`, the page code as one module and one stylesheet, the Python as one
archive, `model.schema.json`, the metrics. A bundle is a handful of small files; the largest study today holds
207 KB of Python.

**Where the code is read from.** The settings file names it, in one of two ways:

- *By reference*, for a public repo: owner, repo and commit. The app reads
  `raw.githubusercontent.com/<owner>/<repo>/<commit>/...`, a host the page already uses.
- *By value*, for a private repo or no repo at all: the bundle's files sit in a `Code/` folder of the Drive root. The
  owner drops the bundle into Study Setup, which writes them there. Whoever may read the root may run the study, and
  no one else can read its code. No GitHub token ever reaches the page, and RaunTruth runs no server.

Going public is switching from the second to the first.

**The sandbox.** The study's page code runs in an `iframe` with `sandbox="allow-scripts"`, served with a
Content-Security-Policy that allows no network, and is handed its code as bytes by the shell. It speaks to the shell
only by messages, which the shell treats as data: the study API of #1842, part by part. The Python runs the same way,
in #1678's network-less worker. This is the same boundary Figma plugins and VS Code webviews use.

**The study API's version.** The manifest names the API version the study was written to. The shell serves each
version it ever published from a frozen adapter (`/frame/v1/`), so a shell release cannot break a study whose paper
is in print. Today's `study-contributes-data` rule already pushes studies toward data the shell reads; the API is
that rule made a contract.

**The study's address and list.** `/app/s/<root id>`. A study enters a person's list when they set it up in Study
Setup or open its link; signed in, that list is kept in the account's app-data folder on Drive, which the page already
uses, so it follows them to another device. On each load the page asks Drive which of those roots the account can
still read, the one batched request `req/shell/study/members` makes today over the site's list. The release's
`studies.json` goes. The page does not search the account's Drive for studies: today it only checks roots it was
given, and a search (possible under the `drive.readonly` scope the page holds, by the settings file's name) would be a
new call, not run here, and the owner's to approve.

**This repo's own studies** move out the same way, into repos of their own, so the mechanism has one path and the
owner's studies test it daily.

## What was checked

| Claim | How | Result | Trust |
|---|---|---|---|
| A sandboxed frame given a module as bytes can run it and draw, and reaches nothing | A scratch page, Chromium only: 12 probes from the study's module (fetch, image, WebSocket, beacon, import, worker, the parent's document and storage, its own storage, IndexedDB, Cache Storage, navigating the top page) | The module ran and drew on its canvas; 0 requests reached a logging server; every read of the shell threw | Chromium only. Firefox and WebKit are not installed here; untested |
| The same frame without the `sandbox` attribute, on another origin | Same page | Its own storage, IndexedDB and Cache Storage opened, and it navigated the top page | So the attribute is needed, not only another origin |
| Python with no network | #1678's experiment, 2026-12-20 | 0 requests; Pyodide and onnxruntime ran | Chromium only, as #1678 says |
| The page may read a public repo's files at a commit | `curl` with an `Origin` header | `access-control-allow-origin: *`, served as `text/plain` | Measured. Text is enough: the shell hands code over as bytes |
| A cloud session can install a public package | `curl` and `git ls-remote` from this session | PyPI 200; an unattached public repo's git, archive and raw files all 200 | One session, one environment. The docs say an unattached repo's archive is refused, so PyPI is the route to rely on |
| A SessionStart hook travels into cloud sessions; a repo-declared plugin marketplace does not | Claude Code's docs, read 2026-12-30 | As stated | From the docs, not run |
| `rauntruth preview` against the live shell from a headless browser | Not run | - | Unproven. An `https` page reading `http://localhost` is allowed in Chromium; untested here |
| A view layer drawn in a frame keeps up with zoom and pan | Not run | - | Unproven, and the largest technical risk: vascular's layers follow the pointer every frame |

## What the walk-through found missing

1. **The browser boundary is the critical path.** #1842, #1728 and #1678 stop being tentative: without them, a link to
   a stranger's study is code running with the visitor's Google token. All five studies' page code (13,500 lines)
   must move from shared objects to the message API.
2. **An API version and a compatibility promise**, which nothing has today (tie 8).
3. **The lab reads Drive only through link-shared files.** A lab with unpublished images may refuse "anyone with the
   link". The lab needs a second way in: a local folder (`rauntruth fetch --from <dir>`), filled by Drive for desktop
   or a download.
4. **Shelves' outside code** (Tesseract, onnxruntime, models from jsDelivr) has to become #1678's declared, hashed
   `needs`, fetched by the shell.
5. **A study's page tests** need the test world outside this repo, or a smaller one in the package. Not designed here.
6. **Abuse.** Anyone can make `/app/s/<root>` show anything. The frame should be served from a domain that is not
   rauntruth.com, and the page should say whose study this is.
7. **Google's quota and consent screen** are the site's, shared by every lab's users.
8. **The weekly improvement round** and the mutation sweep are Claudinite tasks of this repo. An outside repo gets the
   skills, not the schedule; a scheduled round there is the lab's own to set up.

## Decisions that are the owner's

1. **The order.** Open loading first for repos the owner trusts (their own, moved out and private), then the sandbox
   for everyone; or the sandbox first, and nothing moves out until it is done.
2. **How private the improvement loop must be**: link-shared files as today, or a local-folder route from the start
   (gap 3).
3. **A public list of studies**: none, one a lab opts into, or one the owner curates.
4. **How long an API version is kept alive** once a paper cites a study.
5. **Whether outside labs' tricks and recipes come back** to the shared pool, and how.
6. **Who the study author is assumed to be**: this design needs a GitHub account and Claude Code. A biologist with
   neither can tag and review, but cannot author.
