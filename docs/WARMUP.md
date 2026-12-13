# Repo warm-up — read this first

The repo is **one page and several studies**. The page (`web/`, the shell) knows how to load an
image, run Python in the browser, show the image, keep the user's settings and send ground truth to
GitHub. A study (`studies/<id>/`) is one piece of research: its data, its algorithms, its own flow
on the page, its ground truth and its docs. The shell knows no study; a study knows the shell only
through the contract below. [`dev/requirements/requirements.md`](../dev/requirements/requirements.md) states what the shell must do; each study's own page is in its `studies/<id>/requirements.md`.

Working on a study? Read its own warm-up next: [NoR Finder](../studies/nor/docs/WARMUP.md), [Vascular Measurements](../studies/vascular/docs/WARMUP.md), [Bookshelf Reader](../studies/shelves/docs/WARMUP.md).

## Layers

| Layer | Where | Swapped by |
|---|---|---|
| Shell: loading (computer, or the remote store: everything Google Drive, its reads, writes, folder access and words, is in `web/storage/drive.js`, and identity, signing in and the settings it keeps, is in `web/shell/account.js`; nothing else knows Google; the Open Image dialog is `web/study/image/image_dialog.js`, and what is kept on the device of the images opened, thumbnails, folder previews and the images themselves, `web/study/image/image_keeping.js`), the left bar's three boxes (`web/study/image/load_box.js`, `web/study/analysis/analysis_box.js`, `web/study/analysis/summary_box.js`, which `web/study/shell.js` wires together), the Python runtime, status and memory (the status bar's resources in `web/study/status_resources.js`; the calls in flight to another server, shown in the status bar and in the place they fill, in `web/shell/network_calls.js`), notices, theme, side bars, version history, downloads, ground-truth submission, Study Setup for a study's owners (the page `web/setup.html`, a layout of its own, the stages across the top and a rail of the study's aspects, which loads `web/study-management/setup.js`, its own entry built from the shared folders alone (`web/base/`, `web/formats/`, `web/storage/`, `web/models/`, `web/shell/`), never `web/study/`, with Data Management, `web/study-management/data_mode.js`, the study's own page holding none of it: the tree of the study's listed folders, the Tags box and Study images, the study index it writes and Load study images reads, kept in the study's one study file in its root, with the tags, by `web/storage/study_root.js`, the tag rules in `web/formats/tags.js`, previews made in the browser by `web/study-management/previews_writer.js`), the TIFF reader and writer (`web/formats/tiff_file.js`), working offline and making a study available offline from the Storage tab (`web/study/offline.js`, with the service worker `web/sw.js`) | `web/` | — |
| Viewer: shows the opened image and what a study draws over it, zoom, pan, the minimap, each channel's row and its black and white points (`web/formats/channels.js`, the rows drawn by `web/formats/channel_rows.js`) | `web/study/image/viewer2d.js`; `web/study/image/viewer3d.js` adds a 3D view of a z-stack | the image: a stack in 3D where the study's layers draw there (`on3d`) |
| Study: its panels, its flow, its Python | `studies/<id>/` | `/app/<id>` (rauntruth.com/app/nor) |
| The site's own pages around the app: the landing page, privacy, terms, license, icons, poster, the retired root service worker | `site/` | — |

A study's own page code is layered too, model, parts and services, its parts drawn from the shell's watched state:
[`docs/LAYERS.md`](LAYERS.md) pictures it.

The 3D viewer keeps the 2D viewer's interface and adds a 3D view beside it; a method shared by
several studies (the NoR study's candidates-then-filters flow, say) is lifted out of its study once a
second study needs it, not before.

## The study contract

A study is a folder with a `study.json`, and a `requirements.md` for what its page does beyond the shell
(`req/<id>`, `req/checks/spec-layout`):

- Every study under `studies/` is listed: the header's study switcher may offer it, to those who can read its Drive
  root, and to everyone once its stage is released (`web/shell/members.js`). The landing page lists no study.
- `web/` — its page part: the study's page module at the top (its lifecycle, and what its parts share) and a folder per
  UI part it adds to the shell, each part's module listed by the page module (`export const parts`) and naming the panels
  and style beside it, mounted and added by the shell into its slot (`req/shell/study/parts`): `channel-display/` (how its images are read or previewed),
  `model-view-layer/` (what it draws over the image), `model-edit-layer/`, `ground-truth-tasks/` (its GT actions, the left bar's tasks
  and what they show), `context-menu/`, `toolbar-controls/` (a control of its own in the toolbar) and `summary-box/`; beside them
  `services/` (what its algorithm asks the page for) and `model/` (page-free logic the parts share). The page module also
  declares `viewState`, its own view-state keys (`{}` where none; a study declaring none is refused); its parts draw
  from the shell's watched state and change the model only by `shell.gt.act` ([`docs/LAYERS.md`](LAYERS.md)).
- `algorithm-tests/` and `web-tests/` — its tests, split by what they check: `algorithm-tests/` the Python algorithm's
  answers (its bridge tests too, which check them in the page's Python), `web-tests/` the page and the study's `web/` code.
- `article` — optional, a link to the study's article, which the header shows beside its name (`req/shell/study/article`).
- Fixed places, which `study.json` never names (`req/shell/study/layout`, `web/storage/study_layout.json`): the id is the folder's
  name, the page module `web/<id>.js`, the icon `web/icon.svg`, the poster `web/poster.jpg`, the Python `algorithm/`, the
  algorithms `web/algorithms.json` and `web/algorithm_metrics.json`, the GT actions `web/model/gt_actions.js`.
- `icon`, `poster` and `description` — its tab icon (an SVG), its shared link's preview (a 1200 × 630 JPEG), both
  at those places, and in `study.json` one line of at most 160 characters for that preview. Required of every study under
  `studies/` (`req/shell/site/icons`); a poster is a screenshot of the study's page at work under a banner with
  its icon, title and a tagline, as NoR's.
- `view` (optional) — how an image opens: `upper` (the quantile each
  channel's contrast tops out at, 0.998 when it says none), `stretch` (`false` to show an 8-bit image as stored, a
  photo), and for the 3D view `render` (`brightest` or `surface`); the µm between slices when the file does not say is
  the study file's z-step, set in Study Setup (`req/setup/z-step`).
- `python` — `paths` (folders, relative to the study, its modules are imported from), `entry` (the
  module the page imports), `packages` (from Pyodide's own set) and `wheels` (from PyPI, vendored
  by `dev/tools/build/build.py`).
- `web` — `module`, an ES module exporting `mount(shell)`; optionally `panels`, an HTML file of
  `<template data-slot="…">` elements the shell puts into its slots before mounting, and
  `<template data-template="…">` elements a part clones with `shell.template(name)`, and `style`, its
  stylesheet, one `@layer studies` block. Studies import nothing from `web/`: the shell lends them `el`, `esc`, `kept` (a list kept across redraws: `req/shell/kept-lists`),
  `svg`, `popup`, `template` and `timing` (a motion's pace from the tokens). The left bar is the shell's (`req/shell/left-bar/shells`): a study adds no box, and fills the
  shell's boxes through `processing` (Processing: the algorithm's choice, settings, button and the tools correcting
  its result), `tasks` (Ground Truth Tasks, shown while the study makes ground truth) and `summary` (Summary,
  shown otherwise); a box it leaves empty is not shown. The page's other slots: `toolbar` (the toolbar's left, how
  the study's results are drawn over the image: `req/shell/image/toolbar`), `toolbar-end` (its right end),
  `tasks-end`, `view-top`, `views` (beside the image view), `over-image` (floating over the image) and `body`;
  there is no right bar.
- `files` — `from`, the places it opens images from (`local`, this computer, `drive`, Google Drive, or both:
  `req/shell/load/from`), what Load accepts, and the text the empty view shows.
- `root` — optional, the link of the study's Google Drive root folder, the only folder the repo names. Who may read it is Drive's sharing, members only until the study is shared by link (`web/shell/members.js`). The one study file
  in it, `rauntruth-study.json`, names its data and ground-truth folders by id, else they are found by name (`Data`,
  `GT curated`, `GT submissions`, `GT`; `web/storage/study_root.js`). The Drive dialog browses the data folder alone, with no
  link to paste. What a person may do is Drive's sharing: writing to the root lets them open Study Setup, to the extractions folder
  save ground truth (`req/shell/annotate/no-save`). A study's panels step aside on Study Setup's page.
- `channels` — what the study says of the image's channels, by place, as starting points the user changes: `name`, `colour` (`#rrggbb`),
  `shown` at first, and optionally `depth` (in 3D, coloured by depth from the start: `true`, or a palette's name), `about` (the (?)'s description, at most 100 words) and `black` and
  `white` (its first points, 0–255). A channel it leaves out takes what the file says, then its place
  (red, green, blue…); the Image Viewer names none.
- `actions` — optional, the study's keyboard shortcuts as data, which the shell wires, lists in the keys legend and
  marks on the buttons they mirror (`req/shell/image/keys`); the module hands over only their handlers and the
  states they wait on, through `shell.actions.handle` and `shell.actions.report`.
- `progress` — the status line while Python installs (`install`), loads the study (`load`), takes the
  image's file (`open`) and runs each action (by its name).
- `generated` — optional, files under `web/` the site's build writes from the study's own scripts (output path:
  script), for what the page needs before any Python (Vascular's algorithm list).
- `groundTruth` — for a study where annotating is open (Setup, Develop, Analyze): its `button`, its `actions` (the module of pure functions that keeps its
  ground truth as GT actions: `start`, `run`, `describe`, `where`, `document`, `load`) and optionally its `ring`
  colour. Its folders are made by Study Setup's Set up extractions, under the root; the layout and the reader's
  rule are `web/models/truth_folders.js`'s. Every study records what its tagger does through `shell.gt` (`act`, `ran`, `model`,
  `on`, the page module's alone, and `legacy` for a store from before the log): the log, Undo and Redo, Save Draft and Load draft, the Edit
  History window, the file's `history` and the tagger's own submission offered back from Drive are the shell's
  (`req/shell/ground-truth/history` and its neighbours, `web/models/truth_actions.js`, `web/study/truth/truth_history.js`,
  `web/study/truth/edit_history.js`); the study draws the model it is handed.
- `driveThumbs` — optional, the folder of ready-made thumbnails for the Google Drive dialog.

The shell's controls draw from one page state (`web/study/page_state.js`: the image open, the minimap) and
change only it, never each other; a study reaches it as `shell.page`.

The shell reads and shows every image itself (`web/formats/image_open.js`, `req/shell/image/open`): TIFFs and what the
browser decodes, each channel under the file's name and colour, a stack flattened and slice by slice; a study's
module may return `order(im)`, the file's channel for each of its own channels, where display colours do not say
which is which (Vascular's `web/channel-display/channel_order.js`, NoR's role rule). Python starts only at the first `call`
(`req/shell/python/on-run`), its files kept on the device in the background meanwhile, and is handed the image's file
as stored (`req/shell/python/file-bytes`). Its entry module offers `ready()` (JSON, what Python tells the page once
loaded; what the page needs before any Python ships beside the page part instead), `Session(path)`, which reads
what its algorithms need from the file, and `call(action, args)` (JSON result and optional bytes). The shell
forwards every call and knows none of their meanings; Unload has it let the open image go. `mount(shell)` returns the study's hooks; the list, and
what `shell` offers, heads `web/study/shell.js`, and the viewer's own heads `web/study/image/viewer2d.js`; a study draws over the 3D
view through `shell.viewer.three` (its camera, the stack's place in it and its hooks, listed where `web/study/image/viewer3d.js` builds it). The header's
switcher swaps studies in place, in the same page and the same Python, so a study must be able to
leave: every listener it adds outside its own panels takes `shell.signal` (req/shell/study/switch-in-place).
`web-tests/studies/teststudy/` is the smallest study there is; the shell's own tests run on it. The tests' server
serves it at `/studies/teststudy/` and `/app/teststudy`, beside the real studies; the site never publishes it.
`studies/viewer/`, the Image Viewer the page opens on, is the study with nothing of its own: what the
shell shows there is what every study gets.

The shell publishes a study's `study.json`, its `web/` folder (Python there stays home) and the
modules directly in its `algorithm/` folder, and nothing else of it (req/shell/site/published-files): keep the
page's files in those places, and everything else in the study is research that never ships.

## Run

```
pip install -r requirements.txt
python3 dev/tools/test-image/quick.py
python3 dev/tools/build/build.py
python3 dev/tools/build/serve.py 8000
```

then open `http://localhost:8000/` (the landing page), `http://localhost:8000/app/` (the Image Viewer),
or `http://localhost:8000/app/nor`. `serve.py` serves `/app/nor` from
the `app/nor.html` the build writes, as Cloudflare does; a plain file server would answer a reload there
with a 404.
The build assembles under `dev/build/site/` exactly what is published (req/shell/site/published-files), with the
site's pages at the top, the app under `app/` and the studies under `studies/`, as rauntruth.com serves
them (req/shell/site/app-address); serving the repo root instead and
opening `/web/` shows the page with every file of every study reachable.
`quick.py` is the loop to work in (req/checks/quick-loop): every test of at most 3 s by
`dev/tools/test-image/long_test_durations.json`, and the long tests the change reaches narrowly, about a minute in
the foreground. `--with PATTERN` adds the long tests whose name holds it, for the scenario being changed; `quick.py
list` says what would run and why, and which long tests are nearest 3 s; its last line says how many long tests the
change reaches that it left out, which `quick.py affected` runs with the short ones, in the background. It picks them
by `test_reads.GENERATED.json`, the files each test read when the nightly Tests run recorded them
(req/checks/quick-loop/reads; `reads.py record` makes it from a run here). Like the full set it needs Node, the
page's libraries and Chromium; where none is installed, `python3 -m pytest web-tests studies -m "not full"` runs the
tests that need neither. Neither replaces the full set before a push.

The full set (`PYTHONPATH=dev/tools/test-image python3 dev/tools/test-image/shard.py run -p shard
$(python3 dev/tools/test-image/shard.py paths) -n $(python3 dev/tools/test-image/shard.py workers) --dist worksteal`)
also needs Node, the page's libraries (`python3 web-tests/page_libraries.py`) and Playwright's Chromium. It runs as CI
does: two pytest-xdist workers per core, since the browser tests mostly wait on the page, the longest tests first, and
`worksteal` hands a worker that is done another's waiting tests, so one long file does not hold the run; then the tests
marked `alone`, which time code against a bound, on one worker with nothing beside them. A test that asserts how long
something takes carries that mark. Every failure is printed with its traceback the moment it fails, not only in the summary at the end
(`dev/tools/build/pytest_ci.py`), so a session runs the set in the background, its output in a log, and watches that
log with Monitor for `FAILED` and `ERROR` lines, starting on the first while the rest still runs; a foreground run of
many tests is refused (`suite-in-background`). Each test keeps its files under its own `tmp_path`; the one writing into the tree, the offline test's build,
writes each file whole.

Every test as CI runs it is one command in its engine's test image, with no way off the machine
(`dev/tools/test-image/`). Build Chromium's with `python3 dev/tools/test-image/inputs.py --context /tmp/inputs && docker
build --build-arg ENGINE=chromium -t rauntruth-tests -f /tmp/inputs/dev/tools/test-image/Dockerfile /tmp/inputs`, or
pull CI's, `ghcr.io/missingbulb/rauntruth/tests:<tag>-chromium` with the tag `inputs.py --tag` prints; then:

```
sh dev/tools/test-image/run.sh rauntruth-tests
```

`firefox` or `webkit` in place of `chromium`, and as run.sh's second argument, run the set on that engine.

## Map

```
web/              the shell's two pages and their entry points (index.html, setup.html, sw.js, worker.js), in folders
                  by layer, each importing only folders listed above it, the two pages never each other; an area
                  folder's stylesheet sits beside its code, in a CSS layer of the order base/tokens.css declares:
  base/           domain-free primitives both pages use: pending work, pacing, motion, dialogs, help; the CSS layer
                  order and the tokens (tokens.css) and the base rules (base.css)
  formats/        what an image is as data: TIFF, VSI, stacks, channels, names, tags
  storage/        the page's ways to files outside it: Drive, the device's copy, the study root, GitHub
  models/         a study's model as a file: its envelope, the ground-truth action log, folders, lock, counts
  shell/          the chrome both pages draw: header, study switcher, stages, account, welcome, guide, version
  study/          the study page: shell.js, its composition root, and its page-wide parts (Python bridge, offline)
    image/        the viewers, the Load box, the Open Image dialog, the image menus
    truth/        the annotator's session: drafts, history, the tagger, Edit History
    analysis/     the Analysis and Summary boxes, the algorithm choice, ground-truth tasks, batch runs
  study-management/  Study Setup and Data Management
web-tests/        the shell's tests, run on TestStudy
web-tests/studies/teststudy/  the smallest study, for the shell's tests only, never published; states.json, its part of the shell's states tree
studies/nor/      the NoR Finder study: study.json, requirements.md, web/, algorithm/, lab/, data/, docs/, algorithm-tests/, web-tests/
studies/vascular/ the Vascular Measurements study: study.json, requirements.md, algorithm/, web/, lab/, data/, docs/, algorithm-tests/, web-tests/
studies/shelves/  the Bookshelf Reader, an image-processing outlier: study.json, requirements.md, algorithm/, web/, data/, docs/, algorithm-tests/, web-tests/
studies/viewer/   the Image Viewer, the page's default: any image, no analysis
lab/              the shared lab: fetches a study's data and ground truth, runs and scores every version (lab/README.md)
docs/             this map
dev/requirements/ the shell's spec and the repo's checks, and the shell's states tree
dev/tools/build/  the site build, the version history and the tests' pytest hooks
dev/build/site/   the published tree: the build assembles the shell (at its root) and the studies'
                  published parts here; wrangler.json uploads it to Cloudflare (rauntruth.com)
```
