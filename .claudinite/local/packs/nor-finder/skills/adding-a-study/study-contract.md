# The study contract

A study is a folder with a `study.json`, and a `requirements.md` for what its page does beyond the shell
(`req/<id>`, `req/checks/spec-layout`):

- Every study under `studies/` is listed: the header's study switcher may offer it, to those who can read its Drive
  root, and to everyone once its stage is released (`web/shell/members.js`). The landing page lists no study.
- `web/` — its page code, every line of which runs in the page's sandbox (`req/shell/study/sandbox`): no network, no
  storage, no sign-in, nothing of the page but its own panels. `logic.js` (what it draws over the image, its gestures,
  its right-click menu, its ground truth, what a run starts with and answers), a folder per panel
  (`ground-truth-tasks/`, `summary-box/`, `image-browser/`), `model/` (the plain calculation they share) and `services/`
  (engines the logic starts). It imports nothing from `web/`: [page-layers.md](page-layers.md) lists what it is lent.
- `algorithm-tests/` and `web-tests/` — its tests, split by what they check: `algorithm-tests/` the Python algorithm's
  answers (its bridge tests too, which check them in the page's Python), `web-tests/` the page and the study's `web/` code.
- `article` — optional, a link to the study's article, which the header shows beside its name (`req/shell/study/article`).
- Fixed places, which `study.json` never names (`req/shell/study/layout`, `web/storage/study_layout.json`): the id is the folder's
  name, the logic `web/logic.js`, each panel's module with
  its `.html` and its `.css` beside it, the icon `web/icon.svg`, the poster `web/poster.jpg`, the Python
  `algorithm/`, the algorithms `web/algorithms.json` and `web/algorithm_metrics.json`, the GT actions
  `web/model/gt_actions.js`.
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
- `panels` — optional, the places the study draws in, each in a frame of its own: `tasks` (Analysis Tasks, in the left
  bar's Analysis box, shown while the user annotates), `summary` (its Summary box) and `browser` (its own way to find
  an image, in the Open Image dialog, `req/shell/study/sandbox/image-browser`): `{"tasks": {}, "summary": {}}`,
  `"style": true` in one with a stylesheet. The left bar, the toolbar and all else are the shell's
  (`req/shell/left-bar/shells`): a study adds no box, button or floating panel.
- `keeps` — optional, what the shell keeps of the study's in the browser (`web/study/study_contract.d.ts`):
  `settings`, the key of a panel's own settings, begun with the study's id, and the words Settings lists it by;
  `toggles`, its words for the Model menu's toggles kept; `old`, keys it kept before, deleted as it opens.
- `files` — `from`, the places it opens images from (`local`, this computer, `store`, the storage system its root is in, or both:
  `req/shell/load/from`), and what Load accepts.
- `root` — optional, the link of the study's Google Drive root folder, the only folder the repo names. Who may read it is Drive's sharing, members only until the study is shared by link (`web/shell/members.js`). The one study file
  in it, `rauntruth-study.json`, names its data and ground-truth folders by id, else they are found by name (`Data`,
  `GT curated`, `GT submissions`, `GT`; `web/storage/study_root.js`). The Drive dialog browses the data folder alone, with no
  link to paste. What a person may do is Drive's sharing: writing to the root lets them open Study Setup, to the extractions folder
  save ground truth (`req/shell/annotate/no-save`). Study Setup's page shows none of a study's panels.
- `channels` — what the study says of the image's channels, by place, as starting points the user changes: `name`, `colour` (`#rrggbb`),
  `shown` at first, and optionally `depth` (in 3D, coloured by depth from the start: `true`, or a palette's name), `about` (the (?)'s description, at most 100 words) and `black` and
  `white` (its first points, 0–255). A channel it leaves out takes what the file says, then its place
  (red, green, blue…); the Image Viewer names none.
- `actions` — optional, the study's keyboard shortcuts as data, which the shell wires, lists in the keys legend and
  marks on the buttons they mirror (`req/shell/image/keys`); the tasks' panel hands over only their handlers and the
  states they wait on, through `shell.actions.handle` and `shell.actions.report`.
- `progress` — the status line while Python installs (`install`), loads the study (`load`), takes the
  image's file (`open`) and runs each action (by its name).
- `groundTruth` — for a study where annotating is open (Setup, Develop, Analyze): optionally how many `areas` an
  image is cut into and its `ring` colour. Its GT actions are pure functions, in their fixed place: `start`, `run`,
  `describe`, `where`, `document`, `load`. Its folders are made by Study Setup's Set up extractions, under the root;
  the layout and the reader's rule are `web/models/truth_folders.js`'s. Every study records what its tagger does
  through `shell.gt.act`: the log, Undo and Redo, Save Draft and Load draft, the Edit History window, the file's
  `history` and the tagger's own submission offered back from Drive are the shell's
  (`req/shell/ground-truth/history` and its neighbours, `web/models/truth_actions.js`,
  `web/study/truth/truth_history.js`, `web/study/truth/edit_history.js`); the study draws the model it is handed.

The shell's controls draw from one page state (`web/study/page_state.js`: the image open, the minimap) and
change only it, never each other; a study watches what it may of it (`page.` keys).

The shell reads and shows every image itself (`web/formats/image_open.js`, `req/shell/image/open`): TIFFs and what the
browser decodes, each channel under the file's name and colour and in the file's order, which no study changes, a stack
flattened and slice by slice. Python starts only at the first `call`
(`req/shell/python/on-run`), its files kept on the device in the background meanwhile, and is handed the image's file
as stored (`req/shell/python/file-bytes`). Its entry module offers `ready()` (JSON, what Python tells the page once
loaded; what the page needs before any Python ships under `web/` instead), `read(path)`, `VERSIONS` and
`STAGES`,
as `lab/README.md` says. It runs with no network and no storage, handed the study's modules and named packages alone,
and
can ask the page for nothing (`req/shell/study/sandbox/algorithm`). The shell
forwards every call and knows none of their meanings; Unload has it let the open image go. The header's
switcher swaps studies in place, in the same page, each with frames and a Python of its own, which go with it
(req/shell/study/switch-in-place).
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
