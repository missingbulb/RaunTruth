# Studies outside this repo: a design proposal

**Status: proposal, nothing here is built.** Written 2026-12-30 and reshaped the same day after a walk-through with the
owner. Where a choice is marked *owner's direction*, the owner leaned that way in the walk-through and has not yet
confirmed it in writing. It answers one question: how a person with no write access to this repo starts a study in a
repo of their own, has the app load it, and improves its algorithm with their own Claude, with no help from
RaunTruth's owner and without cloning this repo.

## The answer in one paragraph

A study lives in its owner's public GitHub repo and its owner's Drive folder. The Drive root is the study's identity: its settings
file, which the owner already controls, names the code the app runs. A person's list of studies is their own, built
from the links they opened and the studies they set up. The app runs a study's code in a browser sandbox that reaches
no network and none of the shell. The lab's tools, skills, tricks and recipes are fetched, pinned, from this public
repo by the study's own Claude session. Nothing is registered with RaunTruth, and no release of this site is needed
to add a study.

## What ties a study to this repo today

| # | Tie | Where | Pillar that cuts it |
|---|---|---|---|
| 1 | The site's release lists every study (`studies.json`) and writes `app/<id>.html` | `dev/tools/build/build.py` | 1 |
| 2 | The build copies `studies/<id>/` into the site; the worker fetches the study's Python from the site | `build.py`, `web/worker.js` | 2 |
| 3 | The model format is read from this repo on GitHub | `web/storage/github.js` | 2 |
| 4 | The study's page code runs in the shell's own origin, on a wide API of shared objects (757 lines of types; 13,500 lines of study JS use it) | `web/study/study_contract.d.ts`, `web/study/shell.js` | 3 |
| 5 | The shell and the studies change together, in one pull request; no API version exists | everywhere | 3 |
| 6 | The lab finds a study at `<this repo>/studies/<id>` | `lab/study.py`, `lab/fetch.py`, `lab/freeze.py` | 4 |
| 7 | The skills are Claudinite packs local to this repo, and name `lab/` and `studies/` paths | `.claudinite/local/packs/lab/`, `nor-finder/` | 4 |
| 8 | A study's page tests run on this repo's test world | `web-tests/world.mjs` | none yet |

Already outside: the images, the ground truth, the members and the stage live in the study's Drive root and its
settings file (`rauntruth-study.json`).

## The four pillars

There is one way of running a study, never two side by side (owner, 2026-12-30). So the sandbox comes first, done in
this repo with nothing moving out; after it, the other three pillars are independent of each other.

| Pillar | What changes | The seam | What it gives alone |
|---|---|---|---|
| 1. Discovery | A person's study list is their own; the site ships none | The settings file gains a `code` entry whose first value is "built in: `<id>`"; the code still ships with the site | A second lab runs an existing study on its own Drive folder, with no release |
| 2. Code loading | `code` may also name a public GitHub repo, folder and commit | None: it waits for pillar 3, because outside code never runs unsandboxed | The owner's studies move to repos of their own |
| 3. Sandbox and study API | The algorithm in a network-less worker; page parts behind messages; layers sent as SVG, masks and glTF | Done in this repo, study by study, part by part; nothing moves out | The visitor's Google token is out of every study's reach |
| 4. Lab outside the repo | The lab takes a study's folder from anywhere; skills, tricks and recipes fetched pinned from this repo; an init skill lays out a new repo | Works on a study's algorithm and scorer alone, with no page | Someone else's Claude builds and improves an algorithm in their repo |

**The one dependency:** code loading (pillar 2) needs the sandbox (pillar 3) first. An earlier draft let the owner's
own repos load unsandboxed from a short list meanwhile; that was a second way of running a study, and is dropped.

### Pillar 1: discovery

- **Address.** A study opens at `/app/s/<root id>`, the id of its Drive root. The readable addresses (`/app/nor`) are
  lost for outside studies; a short link can stand in for print. Whether the owner's studies keep theirs as aliases
  is open.
- **Entering a person's list.** A study enters when they set it up in Study Setup (Google's folder picker) or open
  its link. The page does not search the account's Drive: today it only checks roots it was given.
- **Keeping the list.** Signed in, the list is kept in the account's app-data folder on Drive, which the page already
  uses, so it follows the person to another device. Signed out, on the device only. On each load the page asks Drive
  which of those roots the account can still read: the one batched request `req/shell/study/members` makes today over
  the site's list.
- **Finding more, optional.** A search of the account's Drive for settings files, by name, is possible under the
  `drive.readonly` scope the page holds. It finds a file the account owns or was shared by name, never one shared
  only by link and not yet opened. A new network call: the owner's to approve, not run here.
- **Signed out.** Unchanged: the page reads link-shared files with the site's key (`req/shell/drive/credentials`), a
  study in Review opens at its address for anyone (`req/shell/study/review-link`).
- **A new visitor with no link** sees an empty list. Whether a demo study greets them is the owner's.

| Persona | How they reach a study | Works? |
|---|---|---|
| Study owner | Sets it up in Study Setup | Yes |
| Tagger | Opens the link the owner sent; the root is shared with their account | Yes |
| Viewer in the lab | The same | Yes |
| Publication reviewer | Opens the link signed out; the root is shared by link | Yes, as today |
| Reader of the article | The link in the article, signed out | Yes, while the owner keeps the folder where it is and shared |

### Pillar 2: code loading

- **What is loaded.** A bundle built from the study's repo: a manifest (the study API version, a SHA-256 per file),
  `study.json`, the page code, the Python, `model.schema.json`, the metrics. It is what the site's build already
  copies for an in-repo study. The largest study's Python is 207 KB.
- **Where it is read from.** A public GitHub repo, and nothing else: owner, repo, folder and commit, read by the
  browser from `raw.githubusercontent.com`, a host the page already uses. RaunTruth serves none of it and runs no
  server. Reviewers and readers get the code's history and can check each hash against the commit.
- **No private repos.** Decided by the owner on 2026-12-30, to be checked with the first labs: a study needs a
  GitHub repo, and it is public. Their reasoning: a study's author already works in a repo with Claude Code, so the
  repo is no added hurdle, and public code is what lets a reviewer check what ran. What stays private is what Drive
  holds: the images, the ground truth and the members. Dropped with it: a copy of the code in the Drive root, and a
  GitHub sign-in in the page.
- **One repo, several studies.** Nothing forces a repo per study: `code` names a folder inside the repo. Separate
  repos let one study go public without the others.
- **Dependencies, a later step.** Not part of this change (see Shelves, under pillar 3). When it is built: a study declares what it needs beyond its own code (Python packages, and files such as
  Tesseract's engine and language data) in one pinned, hashed list, the `needs` list of #1880. The shell downloads them, checks
  each hash and hands the bytes to the sandbox. Shelves loads these from jsDelivr itself today.

### Pillar 3: sandbox and study API

Specified in #1879, which is the one place its design, decisions, budgets and steps are kept. In short:

- **The algorithm** runs in a worker the browser refuses network to: the image and settings in, a model out. Python
  packages load in it as today.
- **The page parts** that are panels (the tagging tools, the summary box) draw inside a sandboxed frame; everything
  else a study does is a message the shell treats as data.
- **A study does not draw on the image.** It sends the shell a drawing in a standard form (SVG for 2D, a mask for
  pixels, glTF for 3D, drawn by a 3D library), coloured in the study's looks, and the shell shows it and does the
  picking.
- **Drags** are built both ways early in the work and chosen by the owner from the measurements.
- **Shelves leaves the build first**, its tests with it, and comes back with #1880, which loads a study's non-Python
  libraries.
- **No study paints the image while it downloads**, and no check of a study's source is kept: the sandbox refuses.

### Pillar 4: the lab outside the repo

- **Starting.** *Owner's direction.* The person makes an empty public repo and tells their Claude to run
  an init skill from this public repo. The skill lays out the study's folders and adds the hook below. No template
  repo.
- **The tools.** A session-start hook in the study's repo fetches a pinned version of the lab from this repo: the
  runner, the skills, the trick pool and the recipe book, so one pin fixes all of them. The study never copies or
  clones them by hand. A hook rather than a Claude Code plugin: a repo-declared plugin marketplace is not loaded in
  cloud sessions ([cloud environments](https://code.claude.com/docs/en/cloud-environments.md)), and a hook is part
  of the clone.
- **The loop.** As today: fetch the locked models and their images through the study file, run every version, score,
  record. The lab's commands take the study's folder as an argument; this repo's studies pass `studies/<id>`.
- **Tests.** The contract and algorithm tests come with the pinned tools and run in the study's repo. Page tests are
  the gap (below).
- **Building.** A workflow the init skill adds builds the bundle on merge.
- **Not carried over:** the weekly improvement round and the mutation sweep are scheduled tasks of this repo. An
  outside repo gets the skills, not the schedule.

## What was checked

| Claim | How | Result | Trust |
|---|---|---|---|
| A sandboxed frame given a module as bytes runs it, draws, and reaches nothing | A scratch page: 12 probes from the module (fetch, image, WebSocket, beacon, import, worker, the parent's document and storage, its own storage, IndexedDB, Cache Storage, navigating the top page) | It ran and drew; 0 requests reached a logging server; every read of the shell threw | Chromium only; Firefox and WebKit untested |
| The same frame without the `sandbox` attribute | Same page | Its own storage opened and it navigated the top page | So the attribute is needed, not only another origin |
| Python with no network | The experiment recorded in #1678 (closed into #1879), 2026-12-20 | 0 requests; Pyodide and onnxruntime ran | Chromium only |
| The page may read a public repo's files at a commit | `curl` with an `Origin` header | `access-control-allow-origin: *` | Measured |
| A cloud session reaches this public repo and PyPI | `git ls-remote`, archive, raw file and PyPI from one session | All 200 | One session; the docs say an unattached repo's archive is refused, so the route needs a second look |
| Signed out, a study opens for anyone | The requirements | As stated | Read, not run |
| Drive's limits for signed-out visitors | [Google's quotas page](https://developers.google.com/workspace/drive/api/guides/quotas), read 2026-12-30; the per-visit cost counted from the requirements | About 500 visits a minute; per day about 13,000 visitors at 25 MB an image, about 2,000 at 170 MB a stack, against a 1 TiB daily limit Google does not yet enforce | Estimates: the per-visit cost is not measured, and how Google counts a "user" for a key is not on the page |
| A message round trip to a frame is fast enough for clicks and drags | Not run | - | Unproven |
| Large files pass into the sandbox without a copy | Not run | - | Unproven |
| The studies' 2D layers can be sent as SVG and masks | Their files read, the drawing calls counted | Four of five draw SVG in 2D; two add pixel pictures | Not ported, not run |
| A 3D library draws glTF over the shell's ray-cast stack | Not run | - | Unproven; #1879 measures it first |

## Gaps no pillar covers yet

1. **A study's page tests** need the test world outside this repo, or a smaller one shipped with the tools.
2. **Drive refuses a popular link-shared file** for a time once many people download it; Google publishes no number.
   A published study's images are the likely case, and the lock is on the file, so it would reach signed-in readers
   too. Not verified from Google's own pages.
3. **A link lasts only as long as the Drive folder.** A printed article's link breaks if the owner moves or unshares
   it.
4. **The lab reads Drive only through link-shared files.** A lab with unpublished images may refuse that; a
   local-folder route would be needed.
5. **Abuse.** Anyone can make `/app/s/<root>` show anything; the page should say whose study it is.
6. **Google's quota and consent screen** are the site's, shared by every lab's users.

## Decisions that are the owner's

1. **The Drive search** for studies, a new network call (pillar 1).
2. **What a new visitor with no link sees**: nothing, or a demo study.
3. **Readable addresses** for the owner's own studies, kept as aliases or dropped.
4. **Drags**: the glyph alone or the model too, chosen from the measurements #1879 takes.
5. **How long a study API version is kept alive** once a paper cites a study.
6. **Whether outside labs' tricks and recipes come back** to the shared pool, and how.
7. **The order of pillars 1, 2 and 4**, after the sandbox.

## Decided

- **One way of running a study** (owner, 2026-12-30): no second route kept for a study the main one does not serve.
  It puts the sandbox first and switches Shelves off until outside libraries can be loaded.

- **A study's code is in a public GitHub repo** (owner, 2026-12-30; to be checked with the first labs). This differs
  from the adoption plan's "studies private by default": under it a study's algorithm, tagging tools and article
  notes are public from its first commit, and only its Drive contents are private.

## Raised in the walk-through, not decided

- **Code from any address, not only GitHub.** What the app needs is an address it can fetch and a known folder
  layout, the repo being where changes are tracked. A lab wanting private source could then serve its built files
  from GitHub Pages or a host of its own. That host must allow other sites to read its files; the shell would fetch
  from any `https` address, run none of it itself, check each hash and hand the bytes to the sandbox. This would
  loosen "a public GitHub repo" above to "a public address".
- **Phishing is what the sandbox does not stop.** A study's own panels could draw a box that looks like a sign-in.
  Answers raised: the page says whose study this is; the study's area looks apart from the shell's; or a study
  describes its controls and the shell draws them.
