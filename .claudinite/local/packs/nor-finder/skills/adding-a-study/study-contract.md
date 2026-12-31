# The study contract

A study is a folder with a `study.json`, and a `requirements.md` for what its page does beyond the shell
(`req/<id>`, `req/checks/spec-layout`):

- Every study under `studies/` is listed: the header's study switcher may offer it, to those who can read its Drive
  root, and to everyone once its stage is released (`web/shell/members.js`). The landing page lists no study.
- `web/` — its page part: the study's page module at the top (its lifecycle, and what its parts share) and a folder per
  UI part it adds to the shell, each part's module listed by the page module (`export const parts`) and naming the panels
  and style beside it, mounted and added by the shell into its slot (`req/shell/study/parts`): `model-view-layer/` (what it draws over the image), `model-edit-layer/`, `ground-truth-tasks/` (its GT actions, the left bar's tasks
  and what they show), `context-menu/` and `summary-box/`; beside them
  `services/` (what its algorithm asks the page for) and `model/` (page-free logic the parts share). The page module also
  declares `viewState`, its own view-state keys (`{}` where none; a study declaring none is refused); its parts draw
  from the shell's watched state and change the model only by `shell.gt.act` ([page-layers.md](page-layers.md)).
- `algorithm-tests/` and `web-tests/` — its tests, split by what they check: `algorithm-tests/` the Python algorithm's
  answers (its bridge tests too, which check them in the page's Python), `web-tests/` the page and the study's `web/` code.
- `article` — optional, a link to the study's article, which the header shows beside its name (`req/shell/study/article`).
- Fixed places, which `study.json` never names (`req/shell/study/layout`, `web/storage/study_layout.json`): the id is the folder's
  name, the page module `web/<id>.js`, the icon `web/icon.svg`, the poster `web/poster.jpg`, the Python `algorithm/`, the
  algorithms `web/algorithms.json` and `web/algorithm_metrics.json`, the GT actions `web/model/gt_actions.js`.
- `icon`, `poster` and `description` — its tab icon (an SVG), its shared link's preview (a 1200 × 630 JPEG), both
  at those places, and in `study.json` one line of at most 160 characters for that preview. Required of every study under
  `studies/` (`req/shell/site/icons`); a poster is a screenshot of the study's page at work under a banner with
  its icon, title and a tagline.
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
  shown otherwise); a box it leaves empty is not shown. The page's other slots: `toolbar-end` (the toolbar's right end),
  `tasks-end`, `view-top`, `views` (beside the image view), `over-image` (floating over the image) and `body`;
  there is no right bar.
- `panels` — optional, which of `tasks`, `summary` and `browser` (its own way to find an image, in the Open Image
  dialog, `req/shell/study/sandbox/image-browser`) the study draws in a frame of its own,
  `{"tasks": {}, "summary": {}}`, `"style": true` in one with a stylesheet (`req/shell/study/sandbox/panels`).
  Such a panel is not a part of the page module: its module, at its fixed place, exports `watches` and
  `mount(shell)`, and what it may ask of the page is the `shell` it is handed (`web/sandbox/inside/panel.js`).
  Its frame cuts off a popup of its own: use `shell.menu` and `data-help`, which the page draws.
- `"page": false` — a study all of whose page code runs in the sandbox: no page module, only `web/logic.js` and its
  `panels`; where it is left out, the page loads `web/<id>.js` (`req/shell/study/sandbox`).
- `keeps` — optional, what such a study keeps in the browser through the shell (`web/study/study_contract.d.ts`):
  `settings`, the key of a panel's own settings, begun with the study's id, and the words Settings lists it by;
  `toggles`, its words for the Model menu's toggles kept; `old`, keys it kept before, deleted as it opens.
- `files` — `from`, the places it opens images from (`local`, this computer, `store`, the storage system its root is in, or both:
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
  script), for what the page needs before any Python (an algorithm list, say).
- `groundTruth` — for a study where annotating is open (Setup, Develop, Analyze): its `button`, its `actions` (the module of pure functions that keeps its
  ground truth as GT actions: `start`, `run`, `describe`, `where`, `document`, `load`) and optionally its `ring`
  colour. Its folders are made by Study Setup's Set up extractions, under the root; the layout and the reader's
  rule are `web/models/truth_folders.js`'s. Every study records what its tagger does through `shell.gt` (`act`, `ran`, `model`,
  `on`, the page module's alone): the log, Undo and Redo, Save Draft and Load draft, the Edit
  History window, the file's `history` and the tagger's own submission offered back from Drive are the shell's
  (`req/shell/ground-truth/history` and its neighbours, `web/models/truth_actions.js`, `web/study/truth/truth_history.js`,
  `web/study/truth/edit_history.js`); the study draws the model it is handed.
- `thumbs` — optional, the folder of ready-made thumbnails for the Open Image dialog.

The shell's controls draw from one page state (`web/study/page_state.js`: the image open, the minimap) and
change only it, never each other; a study reaches it as `shell.page`.

The shell reads and shows every image itself (`web/formats/image_open.js`, `req/shell/image/open`): TIFFs and what the
browser decodes, each channel under the file's name and colour and in the file's order, which no study changes, a stack
flattened and slice by slice. Python starts only at the first `call`
(`req/shell/python/on-run`), its files kept on the device in the background meanwhile, and is handed the image's file
as stored (`req/shell/python/file-bytes`). Its entry module offers `ready()` (JSON, what Python tells the page once
loaded; what the page needs before any Python ships beside the page part instead), `read(path)`, `VERSIONS` and
`STAGES`,
as `lab/README.md` says. It runs with no network and no storage, handed the study's modules and named packages alone,
and
can ask the page for nothing (`req/shell/study/sandbox/algorithm`). The shell
forwards every call and knows none of their meanings; Unload has it let the open image go. `mount(shell)` returns the study's hooks; the list, and
what `shell` offers, heads `web/study/shell.js`, and the viewer's own heads `web/study/image/viewer2d.js`; a study draws over the 3D
view through `shell.viewer.three` (its camera, the stack's place in it and its hooks, listed where `web/study/image/viewer3d.js` builds it). The header's
switcher swaps studies in place, in the same page, each with a Python of its own, so a study must be able to
leave: every listener it adds outside its own panels takes `shell.signal` (req/shell/study/switch-in-place).
`web-tests/studies/teststudy/` is the smallest study there is; the shell's own tests run on it. The tests' server
serves it at `/studies/teststudy/` and `/app/teststudy`, beside the real studies; the site never publishes it.
`studies/viewer/`, the Image Viewer the page opens on, is the study with nothing of its own: what the
shell shows there is what every study gets.

The shell publishes a study's `study.json`, its `web/` folder (Python there stays home) and the
modules directly in its `algorithm/` folder, and nothing else of it (req/shell/site/published-files): keep the
page's files in those places, and everything else in the study is research that never ships.

The 3D viewer keeps the 2D viewer's interface and adds a 3D view beside it; a method shared by
several studies (one study's candidates-then-filters flow, say) is lifted out of its study once a
second study needs it, not before.
