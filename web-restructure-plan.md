# web/ restructure — implementation spec

Written by Claude (a planning sub-agent) for the session orchestrating the work. Nothing here is implemented.
Baseline: branch `claude/laughing-clarke-0nttwp` at `7116c34c`; every `file:line` below is of that commit. Since then `main` was merged in (`d6a96983`): under `web/` and `studies/` it changed 9 files and added or removed none (`account.js`, `shell.js`, `offline.js`, both pages by a few lines) — `style.css` and every study stylesheet are untouched, `shell.js` line numbers may be off by up to 6.

**Revision 2 (2026-12-12): the owner's answers to §9 are applied.** What changed: study CSS moves into the shell in this PR (new §3.8, chunks CSa and CSb, before the CSS split); the shared-HTML tool is dropped for a drift guard (C6 is gone, G10 joins C0); G1, G4, G7, G8 block and G5, G9 advise; §5, §9 and §10 follow. New owner questions: NQ1–NQ4 in §9.
Scratchpad used by the dry run: `/tmp/claude-0/s/516300386298/scratchpad` (may be cleared; everything needed is in this file).

## 0. Feasibility verdict

**Feasible as one PR, with two findings that change the brief and one thing that cannot be proven before merge.**

| # | Finding | Evidence | Consequence |
|---|---|---|---|
| F1 | The file move is mechanical and safe. | Dry run in a throwaway worktree: 81 `git mv`, 229 files changed (+624/−625), script + 5 hand edits. Quick loop **1545 passed, 1 skipped**; 201 long page tests passed (published site, offline, dialog focus/motion, fold motion, setup, study contract, shell states incl. the 125-state page walk, conformance, viewer3d, storage, status bar, NoR's own); `cn check work-and-world` **0 blocking**. | Chunk C1 is one script run. |
| F2 | **`@layer` on the shell's CSS changes how every study's CSS cascades.** Study CSS is unlayered; unlayered beats every layer whatever the specificity. | Probe: the whole of `style.css` wrapped in one `@layer`, fresh load of `/web/vascular`: `.seg button` (study, `font-size:13px`) now beats the shell's menu rule (12px) on `#model-mode`, `#model-dim`, `#review-mode` buttons, and `#vm-review` goes `display:none → flex`. Other studies and Setup: no difference on a fresh load. | **Resolved by the owner (Q1):** study CSS moves into the shell before the split (§3.8), so no unlayered study rule is left to win; whatever remains sits in `@layer studies`. The gate of §3.6 stays for it. |
| F3 | The reference-distance metric gets **worse**, not better, with any by-area split. | Import graph, 359 edges: before — distance 0/1 for 43%, mean 1.23; after (the tree in §1) — 31%, mean 1.70. A flat `shared/` is maximally cohesive by that metric. | The split is justified by **layering** (the folder graph becomes acyclic and one-directional, §1.3) and by path-driven tooling (`OFFLINE_NOT`, checks' `scanFiles`), not by distance. Say so in the PR. |
| F4 | Firefox and WebKit cannot be run here (only Chromium is installed under `/opt/pw-browsers`), and PR CI runs Chromium only (820 tests postponed to the nightly). | `ls /opt/pw-browsers`; `test_census.py`. | The CSS split is unproven on two supported engines until a `workflow_dispatch` of `tests.yml` with `depth: nightly` on the PR branch. Put that in §8 as a merge gate. |
| F5 | `quick.py affected` after the move reaches "nearly the whole set" (184 long tests, 59 min summed). | `quick.py` last line in the dry run. | Each chunk runs the quick loop with `--with`; the full set runs once per wave, in the background. |
| F6 | The move script must run **once**; a naive second run corrupted imports (`/base/follows.js` 404). Fixed in §2.2 (`moved_now`). | Caught by loading the page, not by the quick loop's first run. | The script below is the fixed one; second run rewrites 0 files. |

| F7 | Study CSS can go: all 397 lines in 16 files fall into components (252), marks (86), cursors (4), series colours (3), `[hidden]` (7), comments (45). Marks as data render the same. | Prototype: NoR's candidates and ring from 17 lines of data, **308 element cases, 0 differ** from its stylesheet (§3.8.2). | Two more chunks (CSa, CSb) and the PR's first user-visible changes (§3.8.3, twelve foreseen). The components unify four studies' variants; that, not the marks, is where looks move. |

Not doable "in one go": nothing structural. The long poles are CSb (four studies' panels onto one vocabulary) and C2 (serial inside itself).

---

## 1. Target tree

### 1.1 Folders

| Folder | Holds | Rationale |
|---|---|---|
| `web/` (top) | `index.html setup.html sw.js worker.js config.js` + assets | Addresses the site, the service worker and `new Worker("worker.js")` fix. Unmoved. |
| `web/base/` | Domain-free primitives both pages use; `tokens.css`, `base.css` | Imports nothing outside itself. The named cross-cutting folder the file-placement skill allows. |
| `web/formats/` | What an image is as data: TIFF, VSI, stacks, names, tags, channels | Imports nothing outside itself. Used by storage, both pages, `worker.js`. |
| `web/storage/` | The page's ways to files outside it: Drive, the device's copy, the study root, GitHub facts | Imports only `base/`, `formats/`. |
| `web/models/` | A study's model as a file: envelope, GT action log, folders, lock, area counts, summary CSV | **Deviation from the sketch** (which put `truth_folders` in `storage/`): these six are used by both pages and by `shell/study_stage.js`; nearest common ancestor is `web/`. Imports only `formats/`. |
| `web/shell/` | The chrome both pages draw: header, switcher, stage, account, welcome, guide, version, report, calls; `shell.css` | Imports `base formats models storage`. |
| `web/study/` | The study page: its composition root and page-wide parts; `study.css` | **Deviation**: no `study/page/`. `shell.js` stays at `web/study/shell.js`, the parent of the areas it composes (distance 1 to `image/ truth/ analysis/` instead of 2), and `new URL("../", import.meta.url)` (shell.js:1279), `<script src="study/shell.js">`, 30+ test mentions and three pack tests stay valid. |
| `web/study/image/` | Viewers, Load box, Open Image dialog, image menus; `image.css` | As sketched. `gt_area_map.js` goes here: its only importer is `viewer2d.js`. |
| `web/study/truth/` | The annotator's session: drafts, history, tagger, Edit History; `truth.css` | As sketched, minus what only the Analysis box imports. |
| `web/study/analysis/` | Analysis box, algorithm choice, tasks, batch run, summary; `analysis.css` | **Deviation**: `annotate_choice.js`, `truth_tasks.js`, `gt_areas.js` go here, not `truth/`: each has exactly one importer, in this folder (single-consumer rule). |
| `web/study-management/` | Study Setup, unmoved, name kept; `setup.css` joins it | Owner's decision. |

### 1.2 Moves (81) — `old → new`, all under `web/`

Not listed = unmoved: everything at `web/` top, all of `web/study-management/**`, and in `web/study/`: `shell.js page_state.js watched_state.js screen_layers.js offline.js settings_dialog.js status_resources.js actions.js python_files.js bridge.js`.

| New folder | From `shared/` | From `study/` |
|---|---|---|
| `base/` | `pending pacing follows placement motion text connection as_loaded action_log focus_return help tips dialog_motion fold_motion` `.js`; `style.css` (until C2 dissolves it) | `drag.js svg.js` |
| `shell/` | `header study_menu study_directory members study_stage stages study_request account welcome guide site_version problem_report browsers network_calls image_address` `.js` | — |
| `storage/` | `drive drive_throttle storage kept_images previews study_root study_layout github` `.js`; `study_layout.json` | — |
| `formats/` | `tiff_file vsi image_open stack file_fields channels channel_rows accepts image_names tags` `.js` | `tiff_codecs.js` |
| `models/` | `model_file truth_actions truth_folders lock area_counts summary_download` `.js` | — |
| `study/image/` | — | `viewer2d viewer3d image_layers image_menus image_dialog image_keeping image_study_data load_box depth_palettes view_key_icons gt_area_map` `.js` |
| `study/truth/` | — | `truth_drafts truth_history truth_tagger edit_history` `.js` |
| `study/analysis/` | — | `analysis_box algorithm_choice annotate_choice truth_tasks gt_areas batch_run summary_box summary_mask` `.js` |

`web/shared/` ends empty and is gone. `moves.tsv` (tab-separated `web/<old>\tweb/<new>`, one per line) is this table expanded; C1's first step writes it.

New files added by later chunks: `base/dom.js` (C3); `base/tokens.css base/base.css shell/shell.css study/study.css study/image/image.css study/truth/truth.css study/analysis/analysis.css formats/channels.css study-management/setup.css` (C2); `study/image/marks.js` (CSa).

Study files that change (never move): §2.4 for the move; CSa and CSb delete the 16 study CSS files and edit the studies' panels, layer code and `study.json` (§3.8); C3–C5 touch the files the brief names.

### 1.3 The layering the tree gives (measured, after the move)

```
base, formats            import nothing outside themselves
storage                  → base, formats
models                   → formats
shell                    → base, formats, models, storage
study, study-management  → all of the above; never each other (page-folders-apart, already enforced)
worker.js (top)          → formats, storage, study
```

Placement judgments, approved by the owner (Q7): `channel_rows.js` is a control living in `formats/` beside the data it draws (its two users are `viewer2d.js` and Setup's `view_defaults.js`); `image_address.js` is the study page's address but `setup.js` imports it, hence `shell/`.

---

## 2. Reference-update inventory

### 2.1 What references `web/` paths (measured)

| Form | Example | Count | Updated by |
|---|---|---|---|
| Relative imports in `.js`/`.mjs` (page code, tests, lab, dev tools) | `from "../shared/pending.js"` | 81 moved files + ~95 importers | script step 1 (resolves each specifier) |
| Slash paths in any text file | `web/shared/drive.js`, `/web/shared/pacing.js`, `shared/style.css` (HTML `href`), `study/gt_areas.js` | 261 + 159 hits | script step 2 |
| Path segments | `path.join(repo, "web", "shared", "x.js")`, `os.path.join(..., 'web', 'shared', 'x.json')` | 40 | script step 2 |
| Regex-escaped paths | `shared\\/drive` in `declared-checks.json` `scanFiles`; `web\/shared\/pacing\.js` in `fakes/outside_server.mjs`; `web/shared/drive\.js` in a Go test | 7 | **hand** (§2.3) |
| Derived stand-in names | `"/web/shared/image_open.real.js"` | 1 | **hand** |
| A directory variable | `SHARED = os.path.join(HERE, '..', 'web', 'shared')` | 1 | **hand** |
| Prose naming the folder alone | `web/shared/` in `page_folders.go` (comment, `Why`, `Fix`), one comment in `viewer2d.js:63` | 5 | **hand** |
| Generated | `dev/tools/test-image/test_reads.GENERATED.json` (81 stale paths) | 1 file | `python3 dev/tools/test-image/reads.py prune` in C1; `reads.py record` in §8 |
| Generated, unaffected by the move | `web-tests/shell-states.GENERATED.json`, `dev/requirements/shell-states.GENERATED.md` (selectors, no paths); `offline.json` (built from the tree) | — | `python3 dev/tools/build/shell_states.py --check` must stay clean |
| Never rewritten | `.claudinite/shared/**`, `web/version_history.*`, `product-wiki/**` | — | script's `SKIP` |

Provenance files **are** rewritten: `basics/reference-integrity` blocks on a provenance line naming a deleted path (20 findings in the dry run until they were swept).

Files changed by the move, by folder (dry run): web-tests 68 · web 100 (81 renames) · studies/*/web-tests 24 · nor-finder pack 17 (provenance 8, tests 4, checks 3, declared-checks, RULES.md) · docs 6 · lab 3 · dev/tools/model-migration 3 · dev/tools/test-image 2 · dev/tools/build 1 · dev/requirements 2 · studies/nor/web 1 · studies/vascular/docs 1.

### 2.2 The move script (run once, from the repo root, on a clean tree)

Save as a scratch file; it is not committed. `python3 restructure_move.py moves.tsv`.

```python
"""One-off: moves web/ files into area folders and rewrites every reference. Run from the repo root, on a clean tree:
  python3 restructure_move.py moves.tsv          (moves.tsv: old<TAB>new, repo-relative, one per line)
A second run moves nothing and rewrites nothing. Prints what it could not decide as LEFT lines."""
import os, re, subprocess, sys

moves = dict(l.rstrip('\n').split('\t') for l in open(sys.argv[1]) if l.strip() and not l.startswith('#'))
back = {v: k for k, v in moves.items()}
git = lambda *a: subprocess.run(['git', *a], check=True, capture_output=True, text=True).stdout

moved_now = set()
for old, new in moves.items():
    if os.path.exists(old):
        os.makedirs(os.path.dirname(new), exist_ok=True)
        git('mv', old, new)
        moved_now.add(new)

# never vendored canon, generated files, the built version history or the product wiki
SKIP = re.compile(r'^(\.claudinite/(shared|cache|temp|bin)/|.*GENERATED|web/version_history\.|product-wiki/|.*\.(png|jpg|webp|tif|tiff|whl|zip|gz|ico|pdf|npy|npz|bin|traineddata|onnx)$)')
tracked = [p for p in git('ls-files', '-z').split('\0') if p and not SKIP.match(p) and os.path.isfile(p)]

IMPORT = re.compile(r'''((?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)['"])(\.{1,2}/[^'"]+)(['"])''')
changed = set()

def rel(frm, to):
    r = os.path.relpath(to, os.path.dirname(frm)).replace(os.sep, '/')
    return r if r.startswith('.') else './' + r

# 1. relative imports, resolved: right for a file that moved, and for any file importing one that did
for p in tracked:
    if not p.endswith(('.js', '.mjs')):
        continue
    # a file an earlier run moved already has its imports right: read them from where it is now
    was = back[p] if p in moved_now else p
    text = open(p, encoding='utf-8').read()
    def fix(m):
        target = os.path.normpath(os.path.join(os.path.dirname(was), m.group(2))).replace(os.sep, '/')
        if target not in moves and was == p:
            return m.group(0)
        return m.group(1) + rel(p, moves.get(target, target)) + m.group(3)
    new = IMPORT.sub(fix, text)
    if new != text:
        open(p, 'w', encoding='utf-8').write(new); changed.add(p)

# 2. paths written as text: "web/shared/x.js", "/web/shared/x.js", "shared/x.js" from the app's top, and segments
pairs = sorted(((o[len('web/'):], n[len('web/'):]) for o, n in moves.items()), key=lambda t: -len(t[0]))
names = '|'.join(re.escape(o) for o, _ in pairs)
to = dict(pairs)
slash = re.compile(r'(?<![\w.-])(' + names + r')(?![\w])')
in_page = re.compile(r'(?<=web/)(' + names + r')(?![\w])')
def segs(o):
    return r'''(['"])''' + r'''\1\s*,\s*\1'''.join(re.escape(s) for s in o.split('/')) + r'''\1'''
segment = [(re.compile(segs(o)), n) for o, n in pairs]
for p in tracked:
    try:
        text = open(p, encoding='utf-8').read()
    except UnicodeDecodeError:
        continue
    page_code = p.endswith(('.js', '.mjs')) and p.startswith(('web/', 'studies/')) and '/web/' in '/' + p
    # in page code step 1 settled the specifiers: only a path spelled from web/ is text
    new = (in_page if page_code else slash).sub(lambda m: to[m.group(1)], text)
    for rx, n in segment:
        new = rx.sub(lambda m: ', '.join(m.group(1) + s + m.group(1) for s in n.split('/')), new)
    if new != text:
        open(p, 'w', encoding='utf-8').write(new); changed.add(p)

# 3. what is left for a person
olddirs = sorted({os.path.dirname(o) for o in moves} - {os.path.dirname(n) for n in moves.values()} - {'web/study'})
left = re.compile('|'.join(re.escape(d) + r'(?![\w-])' for d in olddirs) + r'''|(?<![\w.-])shared/[a-z_]+\.|['"]shared['"]|(shared|study)\\+/''')
print(f'{len(moves)} moves, {len(changed)} files rewritten')
for p in tracked:
    try:
        for n, l in enumerate(open(p, encoding='utf-8'), 1):
            if left.search(l):
                print(f'LEFT {p}:{n}: {l.strip()[:160]}')
    except UnicodeDecodeError:
        pass
```

Why each guard exists (repo-text-sweeps): the lookbehind `(?<![\w.-])` stops `.claudinite/shared/x.js`-like and `teststudy/x.js` matches; the old→new pairs are whole file paths, so nothing double-prefixes; segments are handled because 40 references are `path.join` built; regex-escaped and prose forms are reported, not guessed.

Dry-run output to expect: `81 moves, 175 files rewritten`, then on a second run `81 moves, 0 files rewritten`.

### 2.3 Hand edits after the script (all found by its `LEFT` lines; verified in the dry run)

| File | Edit |
|---|---|
| `.claudinite/local/packs/nor-finder/declared-checks.json` `scanFiles` ×5 (lines 138, 152, 166, 180, 239) | `shared\\/drive\|shared\\/account` → `storage\\/drive\|shell\\/account`; `shared\\/github` → `storage\\/github`; `shared\\/pacing` → `base\\/pacing`; `shared\\/placement` → `base\\/placement`; `study\\/tiff_codecs` → `formats\\/tiff_codecs` (`study\\/bridge` stays). Anchored text edits, never a JSON round-trip. |
| `web-tests/fakes/outside_server.mjs:26` | `web\/shared\/pacing\.js` → `web\/base\/pacing\.js` |
| `studies/nor/web-tests/slow_machine_page_driver.mjs:53` | `"/web/shared/image_open.real.js"` → `"/web/formats/image_open.real.js"` (the stand-in imports `./image_open.real.js`) |
| `web-tests/test_real_world_clock.py:15` | `'web', 'shared'` → `'web', 'base'`; rename `SHARED` to what it is (the pacing module's folder) |
| `.claudinite/local/packs/nor-finder/checks/study_layers_test.go:90` | the expected message's `web/shared/drive\.js` → `web/storage/drive\.js` (line 88's fixture was swept) |
| `.claudinite/local/packs/nor-finder/checks/page_folders.go:11,22,75` | wording: "share only what `web/shared/` holds" → the shared folders of §1.1; the `Fix` names them |
| `web/study/image/viewer2d.js:63` | comment `shared/channels.js` → drop the path (comment rule: no file paths) |
| `.claudinite/local/packs/nor-finder/provenance/*.md` (the 9 checks whose `scanFiles`/paths changed) | append a `scope-changed` entry each, as #1320 step 3 did (precedent: `## 2026-12-08 · scope-changed · the page's files moved into…`); `changing-pack-elements` skill says how. `claudinite/provenance-change-recorded` is advisory on it. |
| False positives to leave | `web-tests/storage_driver.mjs:163,193` and `web/study/shell.js:834` (`"shared"` is a storage section's id) |

### 2.4 Docs and rules touched by the sweep (review by eye, the script already rewrote the paths)

`docs/WARMUP.md`, `docs/LAYERS.md`, `docs/future-directions/**` (5), `dev/requirements/requirements.md`, `dev/requirements/study-stages-spec.md`, `studies/vascular/docs/MIGRATION.md`, `.claudinite/local/packs/nor-finder/RULES.md:76` (`web/shared/pending.js` → `web/base/pending.js`), `studies/nor/web/model-view-layer/layer.css:1` and `studies/nor/web/nor.js` (comments). `docs/WARMUP.md`'s map of `web/` needs a hand rewrite of the folder list (changing-observable-behavior: the doc claims a layout).

### 2.5 Things checked and found safe

- `new URL("../x", import.meta.url)` in moved files: `problem_report.js:35`, `account.js:30` only, both move sideways (`shared/` → `shell/`), depth unchanged. None of the files going one level deeper uses `import.meta.url`.
- `sw.js` names no folder; `navigator.serviceWorker.register("sw.js")` and `new Worker("worker.js?study=…")` are document-relative and unmoved.
- `build.py` `OFFLINE_NOT`/`PANELS` name only `study-management/**` paths: unchanged by the move. C2 adds `study-management/setup.css` to `OFFLINE_NOT`; CSb removes `web_files(d, 'style')`.
- `test_published_site.py:177,357` assert `study/shell.js` is listed: still true.
- Studies import nothing from `web/` (graph: 0 edges; `study-layers-apart` forbids it).

---

## 3. CSS split (chunk C2)

Source: `web/shared/style.css`, 1414 lines, ~1128 rules, 12 `!important`, 77 lines with `[hidden]`.

### 3.1 Layer order — one statement, first thing in `web/base/tokens.css`

```css
@layer reset, tokens, base, shell, study, image, truth, analysis, setup, studies, motion;
```

| Layer | File(s) | Linked by |
|---|---|---|
| `reset`, `base`, `motion` | `web/base/base.css` | both pages |
| `tokens` | `web/base/tokens.css` | both pages, **first** |
| `shell` | `web/shell/shell.css` | both |
| `image` (channels' rows only) | `web/formats/channels.css` | both (Setup's Image View Defaults draws channel rows) |
| `study` | `web/study/study.css` | index |
| `image` | `web/study/image/image.css` | index |
| `truth` | `web/study/truth/truth.css` | index |
| `analysis` | `web/study/analysis/analysis.css` | index |
| `setup` | `web/study-management/setup.css` + the 7 `panels/*.css` (each wrapped) | setup |
| `studies` | nothing, after §3.8; a study stylesheet the owner lets stay (NQ1) is one `@layer studies { … }` block | — |
| `image` (a study's marks) | no file: the rules `web/study/image/marks.js` makes from `study.json` `marks`, in a `<style>` opening `@layer image {` | the shell, at mount |

`<link rel="stylesheet">` only, no `@import`. `index.html`: tokens, base, shell, channels, study, image, truth, analysis (8). `setup.html`: tokens, base, shell, channels, setup, 7 panels (12; was 8). With the order statement first, link order no longer decides the cascade.

`!important` reverses layer order: an important declaration in an **earlier** layer wins. That is why `[hidden]` sits in `reset` (first) and the animations-off block in `motion` keeps its own exceptions in the same layer.

### 3.2 Section map — `style.css` line ranges → file (starting assignment; the rule decides, not the range)

Deciding rule: a rule goes to the file of the area that owns the element its **subject** selector names; a rule whose subject can exist on Setup's page must be in a file `setup.html` links. Inside a file, rules keep their relative source order.

| Lines | What | → file (layer) |
|---|---|---|
| 1–28, 137, 261, 752, 1177–1180, 1382 | theme colours, `--ink-amt`, spacing/radii, minimap size, control sizes, `--channel-tracks`, `--gt-part`, `--eye-*`, `--fold` | `base/tokens.css` (tokens) |
| 29–31 | `box-sizing`, `svg[hidden]` | `base/base.css` (reset) |
| 32–35 | `html, body` frame; body type and colours | base.css (base); the page grid rows → `shell.css` |
| 36–134 | header, logo, study switcher, stage tag, article link, Add my Study form and its marks | `shell/shell.css` |
| 135–144, 322–336, 358–367, 386–423, 609–620 | controls' one look, `.row`, `.shine`, `details.fold`, `button.link`, `.hint`, `.help`, `.menu`/`.pop`/`.opt`/`.col`, `.tabs`, `button.icon`, `.spin`, `button.working` | base.css (base) |
| 145–206, 225–257 | Load box, image selector, recent list, image foot, head icons, file tags and details | `study/image/image.css` |
| 207–224, 368–385, 698–720, 742–744 | `#layout` columns and gutters, `#view`, toolbar, zoom, the left bar's boxes and folding | `study/study.css` (`.box`/`.sec-head` that Setup's Literature and Results boxes use → base.css) |
| 258–320 | channel rows, colour picker, level sliders | `formats/channels.css` |
| 337–354, 412–419, 721–741, 767–779 | algorithm fold, runner, `.unpublished`, cards, Analysis box parts, progress, batch run | `study/analysis/analysis.css` |
| 424–430 | theme button | shell.css |
| 431–477, 506–513 | scroller, stage, overlay, views, minimap, area map, ruler | image.css |
| 478–505, 757–766, 1220–1224, 1397–1400, 1405–1414 | Edit History window, Upload Analysis checklist, the no-save line, mode button | `study/truth/truth.css` |
| 516–533, 550–604 | status bar common, rolling numbers, stage popup | shell.css |
| 534–549, 553–558 | status bar resources | study.css |
| 621–643 | busy, scan light | study.css |
| 644–697, 1225–1231 | Open Image dialog, chips, groups, extraction marks in rows | image.css |
| 745–751 | notice | shell.css |
| 753–756 | shared dialog frames (`#gt-dlg, #stage-*-dlg, #report-dlg, #batch-run-dlg, #request-dlg`) | split the selector list: one `dialog` frame rule in base.css if the snapshot allows, else per-file |
| 780–805, 841–877 | memory dialog, Resource Usage, Settings | study.css |
| 787–790, 806–840 | version history, what's new bubble, avatar and its menu | shell.css |
| 878–921 | 3D view, slices row, depth palettes | image.css |
| 922–959 | keys legend | study.css |
| 960–966, 1215–1217 | drawers' and held page's view transitions | study.css |
| 967–975 | animations off | base.css (motion) |
| 976–1015 | offline marks (header, status bar → shell.css), Prepare for Offline dialog (→ study.css) | split |
| 1016–1036 | welcome, consent guide | shell.css |
| 1037–1106, 1181–1197, 1200–1214 | Study Setup layout, rail, stages, Study images, sharing, batch bar, Results (the ~102 Setup-only rules) | `study-management/setup.css` |
| 1107–1125 | calls in flight, `#open-setup` | shell.css |
| 1126–1127 | data mode hides study panels | study.css |
| 1128–1133, 1168–1176 | tag chips, eye checkbox | base.css |
| 1134–1167, 1328–1333 | the image's tags and areas, areas drawn | image.css |
| 1198–1199 | `.lock-icon` | shell.css (both pages show it) |
| 1232–1288, 1294–1309, 1325–1327, 1334–1377 | ground-truth tasks, summary mask, mask warning, annotate choices | analysis.css |
| 1289–1293, 1310–1324 | drag hint, screen layers and docks | study.css |
| 1379–1396, 1401–1404 | the one fold, dialog close motion, reduced motion | base.css (base) |

Each `@media (prefers-reduced-motion)` and `@keyframes` stays beside the rule it serves.

### 3.3 `[hidden]`

In `base.css`:

```css
@layer reset {
  /* the browser's own rule reaches HTML elements only, and loses to any display an author rule sets */
  [hidden]:not([data-fold-going]) { display: none !important; }
}
```

- Replaces the `X[hidden] { display: none; }` rules: 67 rule lines in `style.css` (list: `grep -n '\[hidden\][^{]*{ *display: none; *}'`), plus 7 in study CSS and any in `panels/*.css`. Rules that do more stay, minus their `display` (`[data-fold][hidden] { height: 0; opacity: 0; }` :1384, `#edit-history[hidden]` :1399).
- **Not** replaced: `:not([hidden])`, `:has(... [hidden])` selectors (≈14) — they are logic, not hiding.
- `:not([data-fold-going])`: `fold_motion.js:34` keeps a part being hidden displayed while it fades, on engines that transition no `display` (Firefox), by an inline `display`. Inline loses to `!important`, so C5 replaces that inline style with the attribute; until C5 lands the selector is harmless. CSS transitions outrank `!important`, so `display … allow-discrete` on `[data-fold]` and `#edit-history` still runs.
- Evidence so far: fresh loads of five studies and Setup have **0** elements with `hidden` whose computed `display` is not `none`; appending the base rule changed nothing beyond run-to-run noise. Other states are covered by the C0 test.

### 3.4 Tokens (`base/tokens.css`, layer `tokens`) — name → value, what it replaces

Rule: value-for-value. A token replaces a literal only where the computed value stays identical; near values are **not** merged in this PR (merging 9.5/10/10.5px is a visible change and the owner's call).

Existing tokens, kept: `--bg --panel --line --text --dim --shade --tipbg --pink --blue --accent --yes --no --orange --warn --err --icon --lock --ink-amt --pad --r-panel --r-ctl --r-chip --mm-width --mm-height --ctl-h --bar-h --ctl-pad --field-pad --channel-tracks --gt-part --eye-open --eye-shut --fold`.

Colours — 110 raw hex uses outside the token blocks, 29 distinct (measured):

| Token | Value | Replaces (uses) |
|---|---|---|
| `--white` | `#fff` | 35: `color` 11 (text on accent → alias `--on-accent`), `border-color`/`border`/`outline` 9, `stroke`/`fill` 9 over the image, `filter` 4 |
| `--black` | `#000` | 16: `background` 5, `stroke` 5, `border-color` 4, `color`, `fill` |
| `--shadow-soft` / `--shadow` / `--shadow-strong` | `#0004` / `#0006` / `#0008` | `box-shadow` 3 / 10 / 3 |
| `--scrim` | `#0007` | dialog backdrops 3, `box-shadow` 2 |
| `--shadow-glow` | `#0005` | `filter` 1 |
| `--chip-dark` / `--chip-darker` | `#000a` / `#000c` | keys legend chips and labels, dark in either theme, 1 / 2 |
| `--bevel-light` / `--bevel-light-0` / `--bevel-dark-0` / `--bevel-dark` | `#ffffff59` / `#fff0` / `#0000` / `#00000059` | the colour picker's lit frame, 3 each |
| `--sheen` | `#ffffff90` | `.shine::after` |
| `--hair-light` / `--hair-lighter` / `--fill-faint` | `#fff6` / `#fff3` / `#ffffff14` | 1 each |
| `--mark` | `#ffd400` | `style.css:503` ×2 (`var(--gt-ring, #ffd400)`), `viewer2d.js:289`, `studies/nor/web/nor.js:29`, `studies/shelves/web/model-edit-layer/edit.js:37`, and 9 uses in NoR's and Shelves' CSS |
| `--stage-setup … --stage-public` | `#cf4037 #b98a06 #2a8f47 #2f6fe0 #f5c400` | each written twice today (`--c:` and a `background`) |
| `--done-ink` | `#2e9e4f` | 1 `color` |
| `--key-1 … --key-5` | `#b4b9c0 #6b7078 #4a5059 #d4d8dd #555b63` | keys legend and tiles, 1 each; name by role when reading the rule |
| `--key-cell` `--key-mark` `--key-mark-fill` `--key-bg` `--key-frame` `--key-box` `--key-box-fill` `--key-dim` | `#46d35a #ff5a78 #ff5a7833 #07090b #ffd166 #8dff98 #2fa83c33 #000a` | the 10 hex in `view_key_icons.js` (C5 moves them; C2 only defines them) |

Light theme: the 12 light values are written twice (`:root[data-theme=light]`, and `@media (prefers-color-scheme: light) :root:not([data-theme])`), plus `--ink-amt` and the `#theme` sun/moon pair. Plan: keep both blocks, adjacent in `tokens.css`, under a drift guard (§4, G6). `light-dark()` would write them once but changes the text of `--warn` that `status_bar_driver.mjs:231` reads — owner question Q5.

Font sizes — 14 distinct px, value-free names so no size is renamed by intent: `--fs-1: 9.5px` (2) · `--fs-2: 10px` (5) · `--fs-3: 10.5px` (3) · `--fs-4: 11px` (16) · `--fs-5: 12px` (46) · `--fs-6: 12.5px` (3) · `--fs-7: 13px` (34) · `--fs-8: 14px` (11) · `--fs-9: 15px` (4) · `--fs-10: 16px` (8) · `--fs-11: 18px` (3) · `--fs-12: 22px` · `--fs-13: 24px` · `--fs-14: 64px`. The four `font:` shorthands take the token inside the shorthand.

z-index — 10 distinct values, 23 uses; name by role from the rule, values unchanged: `--z-under: -1` · `--z-over: 1` (9) · `--z-3: 3` · `--z-float: 5` (3) · `--z-float-top: 6` · `--z-bubble: 10` · `--z-menu: 20` (2) · `--z-dock: 30` (2) · `--z-hint: 35` (2) · `--z-notice: 40`. `dialog_motion.js`'s `2147483647` stays where it is (it is the top layer's stand-in, not a rung).

Durations and easings — only what is shared or read from JS; a keyframe's own loop time stays beside it:

| Token | Value | Replaces |
|---|---|---|
| `--ease-out` | `cubic-bezier(.2, .8, .2, 1)` | `--fold`'s easing; `dialog_motion.js:4` `GROW` |
| `--t-fold` | `.2s` | `--fold`'s time (×2 in CSS); `GROW.duration` 200 |
| `--fold` | `var(--t-fold) var(--ease-out)` | unchanged name, same computed transitions |
| `--ease-drawer` / `--t-drawer` | `cubic-bezier(.25, .8, .25, 1)` / `.3s` | the drawers' view transition (:964–965) |
| `--ease-pop` | `cubic-bezier(.2, .8, .3, 1.15)` | 1 use |
| `--ease-slide` / `--t-slide` | `cubic-bezier(.2, .7, .3, 1)` / `220ms` | `nor/…/cards.js:205`, `vascular/…/tasks.js:114` (C5) |
| `--t-quick` / `--t-fast` / `--t-slow` | `.15s` / `.12s` / `.35s` | 4 / 2 / 7 transitions |

### 3.5 Nesting

Use native nesting only where a block of consecutive rules shares one leading selector and nesting keeps specificity identical (`#request-lines { … }`, `.channel .levels { … }`, `#gt-tasks { … }`). Never nest under a selector **list** (`:is()` desugaring takes the list's highest specificity) and never across the `[hidden]`/order-dependent pairs. Nesting is the last, optional sub-step; drop it wherever the snapshot moves.

### 3.6 Decision gate after C2a (the split alone)

C2a commits the stable partition + layers with **no other edit**, after CSb has left no study stylesheet (or only the listed, wrapped remains). Then compare against the baseline recorded after CSb (`BASE2`, §4.2):

- 0 differences → continue.
- A difference where a rule that came from a study (now a shell component) and an older shell rule swapped winners: they sit in different layers now. Fix by moving the component's rule to the layer where its old order holds, one commit; re-compare.
- More than ~30 distinct inversions, or any that needs `!important` to fix → **stop**, report to the orchestrator, and fall back to the same files **without** `@layer` (cascade stays specificity-then-order; only the partition order can move things).

### 3.7 Test dependencies on the stylesheet

- `web-tests/dialog_focus_driver.mjs:119` waits for a sheet matching `/style\.css/`. C0 changes the wait to "every `link[rel=stylesheet]` has its sheet" — true before and after.
- `offline_driver.mjs:272` needs "some sheet has rules": holds.
- `study_settings_driver.mjs:35`, `status_bar_driver.mjs:244` read **inline** `--gt-ring` / `--done`: untouched. `status_bar_driver.mjs:231`, `gt_history_window_driver.mjs:59`, `vessel_tasks_driver.mjs:129`, `gt_actions_page_driver.mjs:208` read **computed** custom properties (`--warn`, `--mm-*`, `--gt-ring`): keep those tokens' names and literal values.
- `declared-checks.json:209` (`motion-end-with-animations-off`) names `web/shared/style.css` in its `fix`; after C2 it names `web/base/base.css`. `placement.js:164` and a pack test fixture say "in style.css" in a marker comment: reword both.
- `build.py` `OFFLINE_NOT`: add `study-management/setup.css`; `test_published_site.py:354` (list == disk) keeps both honest.

### 3.8 Study CSS into the shell (chunks CSa, CSb) — owner decision on Q1

The owner's question was why a study needs CSS at all. Decision: in this PR the shell owns what study CSS styles; a study gives **markup that uses the shell's components** and **data for its marks**. Target: no stylesheet under any study's `web/`.

**Inventory** — 16 files, 397 lines (measured at `5433fcee`):

| Bucket | Lines | Where it is | Goes to |
|---|---|---|---|
| Components: task tools, task body, item cards, verdicts, steppers, tool rows, summary figures, generic bits, the Open Image path | 252 | every `tasks.css`, every `summary.css`, `vascular.css`, `browser.css`, 3 of `shelves/…/edit.css`, `nor/…/layer.css:33` | shell CSS, as components (3.8.1) — CSb |
| Marks over the image | 86 | `nor/…/layer.css` (36), `microglia/…/layer.css` (28), `shelves/…/layer.css` (12), `shelves/…/edit.css:1`, `nor/…/tasks.css:6-11,90-92` | data in `study.json`, rendered by the shell (3.8.2) — CSa |
| Cursors on the image | 4 | `vascular/…/layer.css`, `vascular/…/edit.css`, `shelves/…/edit.css:2` | a `data-cursor` the shell styles — CSa |
| Series colours (dark and light) | 3 | `vascular/…/summary.css:18-19`, `vascular/…/tasks.css:32` | `study.json` `palette`, set by the shell as `--viz-*` — CSb |
| `[hidden] { display: none }` only | 7 | 5 files | deleted; the shell's rules of today cover them until C2b's base rule (check each with the C0 hidden test) |
| Comments | 45 | — | the why of a look moves beside the data or the component |

#### 3.8.1 Components (CSb)

The shell styles a class vocabulary; a study keeps building its own markup, **keeps every id and class it has today** (tests select them) and adds the shell's class. No study id appears in shell CSS (`test_the_shell_names_no_study` extends to it). Until C2a the rules are appended to `web/base/style.css` under one header comment per target file, so C2a's partition sends them on.

| Component (shell class) | Replaces | Target file after C2a |
|---|---|---|
| `.task-tools` (Back/Skip links, key chips, a quiet `details.menu`) | nor `#task-tools`, `#card-menu`; vascular `#task-tools`, `#task-menu`; microglia `#mg-task-tools`; shelves `.bs-tools` | `study/analysis/analysis.css` |
| `.task-now`, `.task-stage` (+ `.leaving`), `.area-ok` | `#task-now`, `#task-stage`, `#area-ok`, `#mg-area-ok`, `#vm-tasks` | same |
| `.card` and its parts (`.crop-wrap .crop .marks .head .num .state .goto`, a facts `table`), `.card.task`, `.card.photo`, states `.approved .byyou .added` | nor `.card…`; vascular `.task-card`; microglia `.mg-card`; shelves `.bs-item` | same |
| `.verdict` (thumbs; `.up .down .on .remove`), `.verdict.words` (worded buttons), `.verdict.steps` | nor, microglia `.verdict`; vascular `.task-card .verdict`; shelves `.bs-verdicts` | same |
| `.stepper`, `.docked-card` | nor `.stepper`, `#selected-box` | same |
| `.tool-row` (pressed toggles and a range) | microglia `#mg-outline-tools` | same |
| `.row`, `.fields .field .chip`, `.pics .pic .pic-label`, `.facts`, `.reading` | shelves `.bs-row .bs-fields .bs-field .bs-chip .bs-swap .bs-add .bs-reading`; vascular `.pics .pic .arm-z .facts .w-now` | same |
| `.metrics`, `.hists .hist`, `.tiles .tile`, `.data-table` (+ wrap), `.legend`, `.share`, `.heat`, `.scale`, `.series-map`, `.sum-lines`, `.pick-list`, series `.c0`–`.c3` | vascular `.vm-*`, `#vm-summary …`; nor `#summary .hists/.hist/.density`; microglia `#mg-summary`; shelves `.bs-list` | same |
| `.col`, `.note` (+ `.err`), `.seg`, `.views`, `.check`, `.reset-row` | `vascular.css`; `nor/…/layer.css:33`; the shell's own `.menu .seg`, `.menu .col` (`style.css:403-409`) lose their `.menu` scope | `base/base.css` |
| `.path-trail`, `.link-row` | viewer `#viewer-path`, `#viewer-up`, `#viewer-trail`, `#viewer-link`; `#remote-dlg.throttled` hides `.path-trail` | `shell/shell.css` |
| `.over-image-edit` | shelves `.bs-text-edit` | `study/image/image.css` |

A text CSS wrote as `content:` (`shelves/…/summary.css:3`, "no text read") becomes `data-empty` on the element and `content: attr(data-empty)` in the shell. The four studies' colours inside components that are mark colours (a card's number in the finalists' colour, a pressed tool in the cell's magenta, a field's chip) come from the same data as the marks, set by the shell as custom properties on the study's panels.

Rules one study wrote broadly now meet every study's markup; each needs its scope decided, not copied: `.card button`, `.card table`/`td` (nor); `.col`, `.note`, `.seg`, `.views`, `.check` (vascular, unscoped); `#overlay path` (nor: today it also restyles the shell's own paths in the overlay while NoR is on show); `#overlay { overflow: visible }` (shelves).

#### 3.8.2 Marks as data (CSa)

`study.json` gains `marks`; the study's layer code puts `data-mark="<name>"` on what it draws and keeps its state classes; the shell (`web/study/image/marks.js`, new) turns the data into rules in one `<style data-study-marks>` it adds at mount and removes when the study leaves. The shell alone decides how a kind is drawn.

```json
"marks": {
  "edge":  { "shape": "outline", "opacity": 0.6,
             "states": { "pass": { "colour": { "control": "pass-c" }, "width": { "control": "pass-w" } },
                         "forced": { "stroke": "dotted", "opacity": 1 } },
             "annotating": { "colour": "#ffffff", "width": 1, "opacity": 0.8, "stroke": "solid",
                             "states": { "yes": { "hidden": true }, "no": { "hidden": true } } } },
  "ring":  { "shape": "ring", "colour": "#ffffff", "width": 1.25, "opacity": 0.9,
             "annotating": { "colour": "#ffd400", "width": 2, "opacity": 1 } }
},
"markToggles": [ { "control": "show-pass", "mark": "cand", "state": "pass" } ]
```

| Field | Values (the shell's vocabulary) |
|---|---|
| `shape` | `group`, `outline`, `ring`, `frame`, `line`, `label`, `handle`, `hit`, `image`, `glow` — each a fixed set of declarations the shell owns (`fill: none`, `vector-effect`, `pointer-events`, `image-rendering`, the glow's animation and its reduced-motion form) |
| `colour` | a hex, a shell token name (`{"token": "pink"}`), or a Model-menu control (`{"control": key}`) |
| `width`, `opacity`, `size` | numbers (screen px; 0–1; label px), or a control |
| `stroke` | `solid`, `dashed` (6 4), `short` (3 2), `dotted` (2 1), `cased` (a dark stroke under a light one) |
| `hidden` | `true` / `false` |
| `states` | state name → a partial look; a state is a class on the mark or on a mark it sits inside; `a+b` means both |
| `annotating` | a partial look and `states`, while the study makes ground truth |
| `markToggles` | a Model-menu toggle that hides a mark (in a state); the shell applies it only in the mode its `modelMenu` row `shows` |

Precedence is order alone, in this fixed sequence: a mark's look, its states as written, annotating, annotating's states, toggles. Every generated selector is `#overlay` + `:where(…)`, so each weighs one id and a later rule wins.

What the shell does that study code does today: sets `#overlay[data-mode]` from whether the study annotates; sets `#overlay[data-off]` and the controls' custom properties from the Model menu. Lent to the layer parts: `shell.marks.show(key, on)` and `shell.marks.tune(control, value)` where the study still owns the stored value, `shell.marks.colour(name, state)` for a colour script needs (microglia paints its outline image; shelves picks its label's ink), and `shell.viewer.cursor(kind)` (`grab`, `move`, `crosshair`, none). Vascular's `#mcv` cursors become `data-cursor` on its canvas.

**Proof** (scratch prototype, not for commit; `/tmp/claude-0/s/516300386298/scratchpad/marks/{marks_compile,nor_marks,prove}.mjs`, which may be cleared): a 46-line compile function and 17 lines of data for NoR's candidates and selection ring, against `nor/…/layer.css` + `tasks.css` — every combination of mode, pass/fail, forced, todo/yes/no and each of five toggles, seven drawn elements each: **308 element cases, 0 differ** in display, stroke, width, opacity, dash, fill, pointer-events, cursor, vector-effect. The 49 CSS lines involved became 35 generated rules. Not yet proven: NoR's added marks and truth marks, microglia, shelves (same mechanism; CSa repeats the proof per study before deleting each file).

Not in this PR: the colours vascular's canvas drawing holds in script (20 colour literals across the studies' layer code). They are not CSS; `shell.marks.colour` is the route when they move (NQ4).

#### 3.8.3 Expected visible changes

The owner accepts small ones. This is the list foreseen from the text of the rules; CSb's style diff is the definitive one — every difference it prints is either a row here or a new row the implementer adds, each with a before/after picture for the owner.

| # | Where | Before → after | Cause |
|---|---|---|---|
| E1 | Key chips on task buttons, all studies | five variants → two sizes (10 px; 9 px in `.task-tools` and `.tool-row`). Shelves' chips gain the border and go from .75 to .6 opacity; microglia's tool chips' margin 4 → 3 px | one `kbd.key-on` look |
| E2 | Shelves' verdict buttons | padding 8 px → 44 px tall; chosen: accent outline → filled | `.verdict.words` |
| E3 | Microglia's chosen thumb | gains the faint fill NoR's has | one `.verdict` |
| E4 | Shelves' book picture in its card | corners rounded; letterbox `#0002` → black | `.card` crop |
| E5 | Histograms | NoR: gap 12 → 10 px; vascular: the extra 10 px under each goes | one `.hists` |
| E6 | "Area is right" button | NoR, microglia: 6 → 8 px above; dims when disabled in all | `.area-ok` in `.task-now` |
| E7 | Shelves' task tools | gap 12 → 6 px, .9 em → 12 px | `.task-tools` |
| E8 | Vascular's segmented buttons | take the shell's `.seg` (padding `5px 4px` → `5px 10px`, no wrap); the F2 conflict on the Show and Model menus' buttons is settled for the shell's size | one `.seg` |
| E9 | NoR's added NoR, glowing | dash `4 3` → `3 2` | `short` |
| E10 | Shelves' book seen cover-on | dash `6 3` → `6 4` | `dashed` |
| E11 | The shell's own drawings over the image while NoR is on show (areas, mask) | no longer take NoR's `fill: none` and .6 stroke opacity — check each; restore in the shell's rule if one relied on it | `#overlay path` gone |
| E12 | Microglia's task tools | right-aligned today, NoR's and vascular's are not — one placement for all | `.task-tools` |

#### 3.8.4 What remains, and the contract

Nothing has to remain: every rule falls in a bucket above. Whether the single-study figures (vascular's map, heat grid, share bar, table, tiles; shelves' field chips — about 21 rules) become shell components or stay is the owner's (NQ1); the plan assumes they move.

- `export const style` leaves the contract; `shell.js` loads no study stylesheet; `build.py` `web_files(d, 'style')` and its callers go.
- `test_study_contract.py`: `test_a_study_lists_its_parts_in_its_page_module` reads `panels` only; new `test_a_study_brings_no_stylesheet` (no `.css` under a study's `web/`, the tests' study included); new `test_a_studys_marks_are_the_shells_vocabulary` (each `marks` entry: a known `shape`, `stroke`, every `control` a `modelMenu` key).
- Requirements (`dev/requirements/requirements.md`, the owner's decision of 2026-12-12): `req/shell/study/parts` (lines 3495, 3706) loses the stylesheet; new `req/shell/study/marks` and `req/shell/study/components` with their accept criteria; `docs/WARMUP.md:61`.
- If NQ1 is answered "stay", or a rule cannot move: it stays in its study file as one `@layer studies { … }` block, listed in the PR with its reason, and `test_a_study_brings_no_stylesheet` becomes "every study stylesheet is one `@layer studies` block and is on the list".
- No prose rule is added: the contract test carries it.

---

## 4. Tests written before the changes

### 4.1 Per chunk

**Fail-first** = behaviour or contract, must be seen failing for the right reason before the change. **Guard** = structural, added failing on today's tree, green after. **Unchanged** = the no-behaviour-change proof; must not be edited in that chunk except for a path the move forces.

| Chunk | Add or change first | Kind | Unchanged, must stay green |
|---|---|---|---|
| **C0** nets | `web-tests/page_styles.mjs` (new): `styles(page)` → per element, sorted `prop:value` of `getComputedStyle` for the element and its `::before/::after`, **skipping `--*`** (Chromium enumerates custom properties, in unstable order), under `VOLATILE` subtrees of `page_snapshot.mjs` plus `#empty`. `web-tests/style_sweep_driver.mjs` + `web-tests/test_style_sweep_page.py` (new): walks both pages (§4.2 matrix) and asserts **every element carrying `hidden` computes `display: none`** once the page is at rest; with `STYLE_SNAPSHOT=DIR` set also writes `styles.json` and `dom.txt` (`snapshot()` lines) per state. `shell_states_driver.mjs`: optional `STYLES` dir beside `RENDERS` (env `SHELL_STATES_STYLES` in `test_shell_states_page.py`). `dev/tools/build/style_diff.py` (new): compares two recordings under a noise mask. `dialog_focus_driver.mjs:119` wait reworded. **G10** `web-tests/test_shared_page_parts.py` (new, the owner's answer to Q2): the markup `index.html` and `setup.html` both carry stays identical — each element both pages hold under the same id among the request, report, history, welcome and guide dialogs, `#tip`, `#icons`, `#notice` and the closing scripts is equal as text, and the `<head>` lines are equal but for a named list (title, description, `og:*`, the stylesheet links). It passes today; prove it can fail by running it on a scratch copy with one attribute changed. | The hidden assertion is a real test: run it first; if it **fails today**, each failing element is a bug to report to the owner before C2b (it will change look). If it passes it is the guard C2b needs. | everything |
| **C1** move | Guard G1 (pack check, Go, with its test): the folder layering of §1.3 — `web/base` and `web/formats` import nothing outside themselves, `storage` ⊂ {base, formats}, `models` ⊂ {formats}, `shell` never imports `study*`; a `.js` under `web/` in no known folder is a finding. Written first, it fails on today's tree (`web/shared/` unknown). Extends `page_folders.go` (same file, same crossings list idea) — Q6. | Guard | All tests; only path literals change. `shell_states.py --check` clean. Pack tests 75/75. |
| **CSa** marks | Fail-first, teststudy (`study_conformance_driver.mjs`): its `study.json` gains `marks` and a toggle; an element its layer draws with `data-mark` computes the stroke, width and dash the data says; a state class changes it; annotating changes it; the toggle hides it; `shell.marks.tune` moves the colour; the `<style data-study-marks>` leaves with the study. Node unit `web-tests/test_marks.mjs` for the pure compile (order of precedence; an unknown `shape` or `stroke` is refused with a warning the test declares with `expecting()`). `test_study_contract.py::test_a_studys_marks_are_the_shells_vocabulary` (fails: no study has `marks`). Per study, in scratch and not committed: the equivalence run of §3.8.2 over every state combination, before its layer stylesheet is deleted. | Fail-first | NoR, microglia, shelves, vascular page tests unchanged and green (ids and classes survive); `test_*_render_cost_page.py` — if a count moves, say why before regenerating `render_counts.json`; style diff vs `BASE`: only rows E9–E11 of §3.8.3 |
| **CSb** components | `test_study_contract.py::test_a_study_brings_no_stylesheet` (fails: 16 files) and the `panels`-only form of `test_a_study_lists_its_parts_in_its_page_module`. Fail-first, teststudy: its task panel and summary use `.task-tools`, `.card.task`, `.verdict`, `.hist` with no stylesheet of its own and get the shell's look — assert the facts a requirement states (a task verdict button at least 44 px tall; the tools on one row; a `[data-empty]` list shows its text), not a full snapshot. `test_the_shell_names_no_study` extended to the shell's CSS (no `#mg-`, `#vm-`, `.bs-`, `nor` in a selector). | Fail-first | every study's page tests unchanged and green; `test_control_styles_page.py`; `test_drive_dialog.py` and the viewer's `image_browser` test; style diff vs `BASE`: **every difference is a row of §3.8.3 or a new row with its picture** |
| **C2a** split | G2 `web-tests/test_study_contract.py`: already there from CSb (`test_a_study_brings_no_stylesheet`, or its "one `@layer studies` block, on the list" form if anything stayed). G3 `web-tests/test_published_site.py` (or a new `test_page_sheets.py`): both pages link `base/tokens.css` first; `tokens.css` starts with the `@layer` statement naming exactly the layers used under `web/`; no `@import` under `web/`. | Guards (fail first) | `test_control_styles_page.py`, `test_shell_states_page.py`, `test_popups_page.py`, `test_left_bar_page.py`, `test_setup_*_page.py`, `test_dialog_*`, `test_fold_motion_page.py`, `test_offline_page.py`, studies' page tests + **snapshot identical** |
| **C2b** hidden | G4 declared check `hidden-rule-in-one-place`: a rule `…[hidden] { display: none; }` in any `.css` under `web/` or a study's `web/` outside `base.css`. Fails first with ~67 findings (the 7 in study CSS went with CSb). The C0 hidden test already passing. | Guard | as C2a + snapshot identical |
| **C2c** tokens | G5 declared check `raw-design-value`: a hex colour, a `font-size: <n>px`, a `z-index: <n>` outside `web/base/tokens.css` in `web/**/*.css` (not `data:` URLs). Fails first (≈110 + 137 + 23). G6 in `test_page_sheets.py`: the two light blocks declare the same properties with the same values. | Guards | as C2a + snapshot identical, incl. light and no-theme-light |
| **C3** helper | `web-tests/dom_helper_driver.mjs` + test (fail-first: module missing): `el(tag, props, ...kids)` assigns props, sets `data-help` from `help`, appends kids skipping falsy; `esc` covers `& < > " '`. G7 declared check `element-helper-in-one-file`: `const (el\|el_\|h\|html\|esc)\s*=\s*\(` in page code outside `web/base/dom.js`/`text.js` — fails first with 12 findings. Conformance (`study_conformance_driver.mjs` + teststudy): a part reaches `shell.el` and `shell.esc` (fail-first). | Fail-first + guard | every page test; DOM recording identical (`dom.txt`) |
| **C4** templates | `test_page_sheets.py`-style structural test: `setup.html` holds a `<template data-panel-template="X">` for `study view_defaults models algorithm sources` (fail-first). Conformance: a `<template data-template="name">` in a part's panels file is cloned by `shell.template("name")` and leaves with the study (fail-first, teststudy). | Fail-first | `test_setup_settings_page.py`, `test_setup_sources_page.py`, `test_setup_algorithm_page.py`, `test_study_settings_page.py`, `test_viewer3d_page.py`, vascular/nor/shelves page tests; **`dom.txt` identical** for Setup's five panels, `#v3-tools`, `.v3-slices`, the three studies' boxes |
| **C5** presentation | G8 declared check `display-set-in-script`: `\.style\.(display\|pointerEvents)\s*=` in page code (fails first, 8). G9: `duration: \d+` beside `cubic-bezier` in page code (fails first, 3). Unit-level: `motion.js` `timing("fold")` returns what the tokens say (fail-first, in a page). | Guards + fail-first | `test_image_layers_page.py`, `test_fold_motion_page.py`, `test_dialog_motion_page.py`, `test_keys_page.py`, `test_motion_pace.py`, NoR/vascular/shelves page tests + snapshot identical (computed `display`, `pointer-events`, `stroke`, `fill` unchanged) |

G4, G5, G7, G8, G9 are declared checks in `.claudinite/local/packs/nor-finder/declared-checks.json`, each with its pack test under `tests/` and a provenance file (`changing-pack-elements`, `writing-repo-scanning-checks` skills). They constrain how work is done and outlive the PR; none asserts that particular code exists. **Owner's answer (Q6): G1, G4, G7, G8 block; G5 and G9 are advisory** (declared with the advisory severity the pack's other advisory checks use, so `cn check` lists them without failing).

### 4.2 The visual-regression proof (computed styles, bit-identical)

Matrix recorded by `style_sweep_driver.mjs` (through the world and fakes, as `control_styles_driver.mjs` does):

| Axis | Values |
|---|---|
| Pages | each real study + `teststudy` on a fresh load; NoR with an image loaded, counted, annotating; Setup on each rail tab and each Study Settings sub-tab |
| Forced open | every `dialog` (`showModal()` then close), every `details.menu`, every popover — one at a time |
| Theme | `data-theme=dark`, `data-theme=light`, and no stored theme under `colorScheme: "light"` |
| Motion | on; `data-motion=off`; `reducedMotion: "reduce"` |
| Width | 1400, 1250, 1100, 680, 500 (the stylesheet's breakpoints are 1300, 1180, 700, 520) |

plus the 33 paths / 125 states of the shell-states walk via `SHELL_STATES_STYLES`.

Procedure:

0. Two baselines. `BASE` is recorded at C0's commit and judges C1 (identical) and CSa/CSb (the differences must be exactly §3.8.3's rows). **`BASE2` is recorded on the PR branch after CSb merges** and judges everything after it (C2a–C2c, C3–C5: identical). Each baseline is two recordings and its own mask.
1. At C0's commit: record twice → `BASE/a`, `BASE/b` (outside the repo). `style_diff.py BASE/a BASE/b --write-mask BASE/mask.json` — what differs between two runs of the same code is the noise mask (dry run: 5–16 of 800–2300 elements per page: `#empty` sizes with the random plug, status-bar resource colours, in-flight `transform`s). The mask must stay under 1% of elements; a larger one means the page was not at rest when read.
2. After each CSS commit: record → `NOW/`; `python3 dev/tools/build/style_diff.py BASE/a NOW --mask BASE/mask.json` must print `0 differences`. A difference prints element path, property, before, after.
3. Second proof, pictures: `SHELL_STATES_RENDERS=BASE/renders` before and `NOW/renders` after; `style_diff.py --pixels BASE/renders NOW/renders` (PIL, exact) on the 125 state pictures.

Commands:

```
STYLE_SNAPSHOT=$BASE/a python3 -m pytest -q web-tests/test_style_sweep_page.py
SHELL_STATES_STYLES=$BASE/a/states SHELL_STATES_RENDERS=$BASE/renders python3 -m pytest -q web-tests/test_shell_states_page.py
python3 dev/tools/build/style_diff.py $BASE/a $NOW --mask $BASE/mask.json
```

If a baseline is lost: `git worktree add` at C0's commit (or CSb's merge) and record there.

For CSa and CSb the recording must also reach what a fresh load never shows: the sweep opens each study **with a model** (NoR counted and annotating, a microglia cell picked, a shelves book current, vascular with a network) so marks and cards are on screen. Where the world cannot make a study's model yet, add the intent to `web-tests/world.mjs` (world-set-up) in C0, not a hand-written record. The before/after pictures for the owner are `SHELL_STATES_RENDERS`-style screenshots of those states from `BASE` and from the chunk's head, one pair per row of §3.8.3.

---

## 5. Chunks

| Chunk | What | Depends on | Runs | Owns (no other chunk edits these while it runs) |
|---|---|---|---|---|
| C0 | Safety nets + baseline recordings + the shared-markup drift guard (G10) | — | first, on the PR branch | `web-tests/test_shared_page_parts.py`, `web-tests/page_styles.mjs`, `style_sweep_driver.mjs`, `test_style_sweep_page.py`, `dev/tools/build/style_diff.py`, the `STYLES` hook in `shell_states_driver.mjs`/`test_shell_states_page.py`, `dialog_focus_driver.mjs:119` |
| C1 | The move | C0 | second, on the PR branch, alone | everything the script touches |
| CSa | Study marks as data (§3.8.2) | C1 | wave S, worktree **S1** | `web/study/image/marks.js` (new), every study's `model-view-layer/` and `model-edit-layer/`, the `marks`/`markToggles` keys of each `study.json`, `nor/…/tasks.css:6-11,90-92` and `tasks.js:139-145` (the area frame), the marks part of `shell.js` (mount, leave, what it lends), teststudy's layer |
| CSb | Study components (§3.8.1), then the contract | C1; **merges after CSa** | wave S, worktree **S2**, parallel with S1 | every study's `ground-truth-tasks/`, `summary-box/`, `image-browser/`, `vascular.css`, the panels HTML, the `palette` key of `study.json`, the appended component sections of `web/base/style.css`, `build.py` `web_files`, `shell.js` stylesheet loading, `test_study_contract.py`, the requirements document, teststudy's panels |
| C2a → C2b → C2c | CSS split+layers → `[hidden]` → tokens (+ nesting, light guard) | CSb merged, `BASE2` recorded | wave 1, worktree **A**, serial inside | every `.css`; the `<link>` lines of both pages; `build.py` `OFFLINE_NOT`; `marks.js`'s one line that opens the layer; `declared-checks.json` entries G4, G5 |
| C3 → C4 | Element helper → templates | CSb merged | wave 1, worktree **B**, serial inside, **parallel with A** | `web/base/dom.js`, `text.js`, the helper lines of 12 JS files, `shell.js` (what it lends, `mountNow`), `setup.html` `<body>` panels, `panels/*.js`, `index.html` new `<template>`s, `viewer3d.js`, the three studies' JS + panels HTML, teststudy, G7 |
| C5 | Presentation out of JS | C2, C4 merged | wave 2, worktree **C**, alone | `fold_motion.js`, `dialog_motion.js`, `motion.js`, `viewer2d.js:280–325`, `view_key_icons.js`, the study JS lines the brief names, small additions to the area CSS files, `[data-fold-going]`, G8, G9 |
| C7 | Final verification | all | orchestrator | — |

Order: **C0 → C1 → wave S (CSa ∥ CSb) → record `BASE2` → wave 1 (A ∥ B) → wave 2 (C5) → C7.**

Why the study-CSS chunks sit before the split: they change looks, and the split's proof is "nothing changed" — it needs a baseline taken after them. They also empty the study stylesheets, so C2a wraps nothing, C2b and C2c meet no study CSS, and the F2 inversions never arise. And they edit study JS that C3 and C4 edit too, so they cannot share a wave with B.

Conflict notes: S1 and S2 split the studies by part folder; they meet in `shell.js` (S1: marks; S2: the stylesheet loading, removed in CSb's **last** commit, after CSa is merged and every study stylesheet is gone), in `study.json` (different keys) and in `nor/…/tasks.css` (S1 takes six mark lines out first; S2 rebases). A and B overlap only in `index.html`/`setup.html` (A: `<head>` link lines; B: `<body>`), and in `declared-checks.json` (different entries — each appends at the end of the array, so the second to merge rebases a one-line conflict). C5 touches `nor/…/cards.js:205` and `vascular/…/tasks.js:114`, files C4 edited — hence after C4.

Worktree setup (learned in the dry run — a fresh worktree lacks four untracked things):

```
git worktree add -b restructure/cN <dir> <pr-branch>
ln -s /home/user/RaunTruth/web-tests/node_modules <dir>/web-tests/node_modules
for d in bin cache temp keys; do [ -e /home/user/RaunTruth/.claudinite/$d ] && ln -s /home/user/RaunTruth/.claudinite/$d <dir>/.claudinite/$d; done
cp -r /home/user/RaunTruth/web/vendor <dir>/web/; cp /home/user/RaunTruth/web/{studies,literature,version_history}.json <dir>/web/
```

Merge back onto the PR branch, per chunk, only after its reviewer approves:

1. In the chunk's worktree: `git rebase <pr-branch>` (resolve; a `GENERATED` file is never resolved by hand — regenerate).
2. Quick loop there: `python3 dev/tools/test-image/quick.py --with <chunk's patterns>`; `.claudinite/bin/cn check work-and-world` → 0 blocking.
3. On the PR branch: `git merge --ff-only restructure/cN`. One concern per commit is kept; no squash.
4. Remove the worktree. **Push once per wave** (push-in-batches): after C1; after wave S; after wave 1 (A and B both merged); after wave 2.

Before C1: search the open pull requests for files under `web/` (in-flight-work-first). Any open PR touching `web/shared/` or `web/study/` conflicts with the move; land it first or tell its session. While the PR is open, each merge of `main` into it: merge, then re-run the move script (it moves nothing already moved; a file `main` added under `web/shared/` shows as a `LEFT` line and needs a row in `moves.tsv`), quick loop.

---

## 6. Implementer prompts (Opus sub-agents)

### 6.0 Common block — paste into every implementer prompt where it says `{COMMON}`

```
NOTE: Claude wrote this prompt. Examine it for inconsistencies with the repository and with the plan; where they
disagree with what you find, stop and report rather than follow blindly.

Repository: /home/user/RaunTruth — a no-build vanilla-JS web app (native ES modules under web/ and studies/*/web/),
Python + Node/Playwright tests under web-tests/ and studies/*/web-tests/. Your working directory is the worktree
you were given; use absolute paths.
The full spec is /home/user/RaunTruth/web-restructure-plan.md (untracked, read it by that absolute path). Read the
sections your task names before anything else.
Read first: CLAUDE.md and what it imports, especially .claudinite/local/packs/nor-finder/RULES.md; the skills
.claudinite/shared/packs/basics/skills/{committing,writing-tests,repo-text-sweeps,file-placement}/SKILL.md; and,
before editing any pack file, changing-pack-elements and writing-repo-scanning-checks.

Working rules:
- Tests first. Write the tests your task lists, run them, and see each fail for the reason stated, before the
  change. Paste the failing output's last lines into your report.
- Tests bend the test surface (web-tests/, fakes, world.mjs), never web/ or a study's web/.
- No behaviour change unless your task says so. Ids, classes, data-attributes and DOM order survive: the tests
  select by ~498 ids and ~1,300 class selectors. (CSa and CSb may ADD classes and data-attributes; they remove none.)
- Never hand-edit a file with GENERATED in its name; run its generator.
- Comments: say why, never restate code, never name a file path, never describe how the code used to be.
- While working: python3 dev/tools/test-image/quick.py --with PATTERN   (foreground, about a minute)
  Before reporting: python3 dev/tools/test-image/quick.py affected > LOG 2>&1 in the BACKGROUND, watch the log for
  FAILED/ERROR; a foreground run of the whole set is refused by a check. Then .claudinite/bin/cn check work-and-world
  must print "0 blocking".
- A test that fails then passes on a re-run is not cleared: find why.
- Commits: one concern per commit; stage files by name (never git add -A); each message ends with
    Version-history: none      (CSa and CSb: see your task — one commit of the PR tells the visible change)
    Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
    Claude-Session: https://claude.ai/code/session_01KFq3mfauBPbVQrEiWGQ884
  Do not push. Do not open a pull request. Do not merge.
- Do not touch what your task's "Not yours" lists; another agent is editing it in parallel.

Report back: commits (sha + subject), tests added with their fail-first output, commands run with their last lines,
every place the plan was wrong or you deviated and why, anything left undone.
```

### 6.1 C0 — safety nets

```
{COMMON}
Task C0: build the nets that prove the later chunks change nothing visible. Plan sections: 3.3, 3.7, 4.1 (row C0), 4.2.
Goal: (1) web-tests/page_styles.mjs exporting styles(page): for every element, the sorted "prop:value" list of its
computed style and of its ::before/::after where content is not "none", skipping every property whose name starts
with "--", and skipping the VOLATILE subtrees of web-tests/page_snapshot.mjs plus #empty. (2) web-tests/
style_sweep_driver.mjs and web-tests/test_style_sweep_page.py, modelled on control_styles_driver.mjs and its test:
walk the matrix of plan 4.2 through the world and the fakes; at each state, once the page is at rest (idle(), and
atRest from page_motions.mjs), assert that every element carrying the hidden attribute computes display none; when
the environment variable STYLE_SNAPSHOT names a directory, also write per state a styles.json (from styles(page))
and a dom.txt (snapshot() of page_snapshot.mjs). (3) the same optional output in shell_states_driver.mjs, a STYLES
directory argument beside RENDERS, passed by test_shell_states_page.py from SHELL_STATES_STYLES. (4)
dev/tools/build/style_diff.py: compare two recordings; --write-mask from two runs of the same code; --mask to
apply it; --pixels DIR DIR for exact picture comparison; prints element path, property, before, after; exits 1 on
a difference. (5) web-tests/dialog_focus_driver.mjs line 119: wait until every link[rel=stylesheet] has its sheet,
in place of a sheet named style.css. (6) web-tests/test_shared_page_parts.py, guard G10 of plan 4.1: the
markup web/index.html and web/setup.html both carry stays identical; read both files as text, no browser; it
passes today, so prove it can fail on a scratch copy with one attribute changed, and paste that output. (7) The
sweep opens each study with a model on screen (plan 4.2, last paragraph), adding to web-tests/world.mjs any
intent that is missing.
Fail first: the hidden assertion is the one behaviour test. Run it on the tree as it is. If it fails, do NOT fix
the page: report each element, the state and its computed display. Prove the assertion can fail by pointing it at
a fixture page of the test's own where a hidden element is given display:flex.
Then record the baseline twice (BASE/a, BASE/b, in the directory the orchestrator names, outside the repo), write
the mask, and report its size per page; it must be under 1% of elements, else the page was not at rest: fix the wait.
Keep the sweep under what a long test may take; say its duration. It is a long test: mark it as the neighbours are.
Done when: both recordings exist, style_diff of a against b under the mask prints 0 differences, the new test and
test_shell_states_page.py and test_dialog_focus_page.py pass, quick loop green, 0 blocking.
Not yours: anything under web/ or studies/*/web/.
```

### 6.2 C1 — the move

```
{COMMON}
Task C1: move web/'s files into folders by area and update every reference. Plan sections: 0 (F6), 1, 2 (all).
Steps, in order:
1. Guard first (plan 4.1 row C1, G1) — ONLY if the orchestrator tells you the owner approved it: extend
   .claudinite/local/packs/nor-finder/checks/page_folders.go and its test so the layering of plan 1.3 is checked;
   see it fail on the tree as it is; commit it with its provenance entry.
2. Write moves.tsv from plan 1.2 (81 lines) and the script of plan 2.2 into your scratch directory, outside the
   repo. Check: every old path exists, no new path exists, no two rows share a new path.
3. Run the script ONCE. Expect "81 moves, 175 files rewritten" (the counts may differ slightly if main moved on:
   then explain the difference). Run it a second time: it must report 0 files rewritten.
4. Apply the hand edits of plan 2.3, each found among the script's LEFT lines. Any LEFT line the table does not
   name: decide, and list it in your report.
5. python3 dev/tools/test-image/reads.py prune ; python3 dev/tools/build/shell_states.py --check (must be clean).
6. Rewrite docs/WARMUP.md's map of web/ to the new tree (plan 1.1); read the other docs of plan 2.4 by eye.
7. Add the scope-changed provenance entries (plan 2.3).
8. Verify: every relative import under web/, studies/, web-tests/, lab/, dev/ resolves to a file (write the three-line
   check; the only expected misses are the tests' served stand-ins ./image_open.real.js and ./pacing.js?real|?held);
   open the page once through serveSite and see the study mount (title "NoR Finder", status "Ready"); python3 -m
   pytest -q -n 4 .claudinite/local/packs/nor-finder/tests (75 pass); quick loop; then in the background the long
   tests: web-tests/test_published_site.py test_offline_page.py test_dialog_focus_page.py test_setup_page.py
   test_study_contract.py test_shell_states_page.py test_study_conformance_page.py test_viewer3d_page.py
   test_storage_page.py test_status_bar_page.py test_real_world_clock.py studies/nor/web-tests (201 passed in the
   dry run); cn check: 0 blocking.
Commits: (a) the guard, if approved; (b) the move with the import and path rewrites and the hand edits — one
commit, because no smaller part of it leaves the tree working; (c) the pruned reads map; (d) docs; (e) provenance.
Use git mv only through the script, so history follows the files. Commit (b)'s message says the script made it and
that the plan's distance finding (F3) stands: the split is by layer, not by distance.
No test's assertion may change in this chunk: only path literals. web/study/shell.js, setup.js, index.html's
script tag and everything under web/study-management/ keep their paths.
Not yours: any change to what a file does. No CSS split (style.css only moves to web/base/style.css).
```

### 6.3 C2a — CSS split into layered files

```
{COMMON}
Task C2a: split web/base/style.css into per-area files under one declared layer order, changing no computed
style. Plan sections: 0 (F2), 3.1, 3.2, 3.6, 3.7, 4.1 (row C2a), 4.2. The orchestrator gives you BASE (the baseline
recordings and mask).
CSb ran before you: no stylesheet should be left under any study's web/ (if the orchestrator lists remains,
each is already one @layer studies block). Compare against BASE2, not BASE.
Tests first (see it fail): G3 (both pages link base/tokens.css first; tokens.css opens with the @layer statement;
no @import under web/).
Then:
1. Partition: every top-level rule, at-rule and comment of style.css goes to exactly one target file of plan 3.1,
   by the deciding rule of plan 3.2, keeping relative order inside each file. Do it with a script over an explicit
   map (rule index -> file) that you keep in your scratch directory, so that it can be re-run and reviewed; check
   by script that the multiset of rules after equals the multiset before (nothing lost, nothing doubled, no
   declaration edited).
2. Wrap each file's rules in its layer; base.css holds reset, base and motion blocks. Wrap each of
   web/study-management/panels/*.css in @layer setup. The component sections CSb appended to style.css carry a
   header naming their target file: follow it. Make the one-line change in web/study/image/marks.js that opens
   the generated rules with "@layer image {".
3. Link tags in web/index.html and web/setup.html as plan 3.1 lists; delete style.css. build.py OFFLINE_NOT gains
   study-management/setup.css. Update the declared check's fix text and the two marker comments of plan 3.7.
4. Record and compare (plan 4.2). Apply the decision gate of plan 3.6 exactly; if the inversions pass about 30,
   or one needs !important, STOP and report — do not improvise a fallback.
No declaration's value, no selector and no rule's content changes in this task, except the layer moves of step 4.
No tokens, no [hidden] rule, no nesting: those are the next two tasks.
Done when: style_diff prints 0 differences against BASE2 under the mask for the sweep and the 125 states, the
pictures compare exact, G3 passes, the unchanged tests of plan 4.1 row C2a pass, quick loop, affected in the
background, 0 blocking.
Not yours: any .js or .mjs under web/ or a study's web/; the <body> of either page.
```

### 6.4 C2b — one `[hidden]` rule

```
{COMMON}
Task C2b: replace the per-id "[hidden] { display: none; }" rules by one base rule. Plan sections: 3.3, 4.1 (row C2b), 4.2.
Tests first: G4, the declared check hidden-rule-in-one-place with its pack test and provenance file; see it report
the rules that are there (about 67). The C0 test (every hidden element computes display none) must already pass;
if the orchestrator told you it found exceptions, they are listed in your instructions with the owner's answer.
Then add the base rule exactly as plan 3.3 writes it (in @layer reset, with :not([data-fold-going])), and delete
each rule or declaration it makes redundant: a rule that only hides goes whole; a rule that also sets other
properties keeps them and loses its display; a selector that uses [hidden] as logic (:not([hidden]), :has(...))
is not touched. Do the same in the panels' stylesheets.
Check transitions still run: test_fold_motion_page.py, test_dialog_motion_page.py, test_popups_page.py and the
Edit History window's test.
Done when: G4 is silent, style_diff prints 0 differences, the C0 test passes, quick loop, affected, 0 blocking.
Not yours: any .js; tokens; nesting.
```

### 6.5 C2c — tokens, nesting, the light-theme guard

```
{COMMON}
Task C2c: design tokens for the raw values, then nesting where it is safe. Plan sections: 3.4, 3.5, 3.7,
4.1 (row C2c), 4.2.
Tests first: G5 (declared check raw-design-value, with its pack test and provenance; see it report the literals)
and G6 (the two light blocks declare the same properties and values; prove it can fail by changing one value in a
copy the test reads, not in the tree).
Then, one commit per family: colours; font sizes; the z-index ladder; durations and easings. Value for value: a
token replaces a literal only where the computed value is identical. Never merge two near values. Name a token by
its role when you can read the role from the rule; plan 3.4's names are a starting inventory, and its counts tell
you when you have found every use. Keep every existing token's name and literal value: four tests read computed
custom properties (plan 3.7). Define, without yet using them from script, the tokens plan 3.4 marks for C5
(--mark, --key-*, --ease-slide, --t-slide, --ease-out, --t-fold); --fold keeps its name and its computed value.
The studies' stylesheets take --mark for #ffd400 and nothing else in this task.
Last, and only where plan 3.5 allows: nesting, in a commit of its own that can be reverted alone.
Record and compare after every commit, in dark, light and no-stored-theme-light.
Done when: G5 and G6 pass, style_diff prints 0 differences after the last commit, quick loop, affected, 0 blocking.
Not yours: any .js; light-dark() (the owner has not decided it).
```

### 6.6 C3 — one element helper, one esc

```
{COMMON}
Task C3: one shared element helper and one esc. Plan section 4.1 (row C3).
The copies today: html(tag, {help, ...props}) at web/formats/channel_rows.js:10 (calls help(e, tip)) and, setting
data-help, at web/study/actions.js:31, web/study/image/viewer2d.js:58, viewer3d.js:173; el/el_(tag, props, ...kids)
at web/study/image/image_menus.js:21 and web/study-management/panels/sources.js:12; el(tag, cls, text) at
web/study-management/images_list.js:18, setup_literature.js:25 and studies/vascular/web/ground-truth-tasks/
tasks.js:26; h(tag, attrs, ...kids) with class/text/attributes at web/study-management/setup_sharing.js:92. esc at
web/base/text.js:7, and copies at web/study/settings_dialog.js:10 and studies/vascular/web/summary-box/
summary_view.js:13 (the latter leaves ' alone; the shared one also escapes it, which parses to the same DOM).
Read every call site before designing: the four shapes differ (props assigned as properties, attributes set, a
class and a text given positionally, help registered through help() or written as data-help). Design ONE el in
web/base/dom.js that serves them without changing the DOM any call produces — the same attributes, properties,
children and order. Say in your report how each old shape maps.
A study may not import from web/ (study-layers-apart): the shell lends it. Add el and esc to what web/study/shell.js
lends a study (beside svg: svgEl, line ~1633), record it in the requirements document where the lent surface is
listed (dev/requirements/requirements.md, req/shell/study/...), and prove it in the conformance test with the
tests' own study (web-tests/studies/teststudy).
Tests first: web-tests/dom_helper_driver.mjs with its pytest (fails: no module); the conformance assertion (fails:
not lent); G7, the declared check element-helper-in-one-file with its pack test and provenance (reports the 12
copies).
Then replace the copies, one commit per page area (shell-wide, study page, Study Setup, the vascular study).
Proof of no change: the orchestrator gives you BASE; record dom.txt with STYLE_SNAPSHOT and compare — identical.
Done when: the three tests pass, G7 is silent, dom.txt identical, quick loop --with setup --with viewer3d --with
vascular --with keys, affected in the background, 0 blocking.
Not yours: any .css; the <head> of either page; fold_motion.js, dialog_motion.js, view_key_icons.js.
```

### 6.7 C4 — templates

```
{COMMON}
Task C4: fixed markup out of script into <template>s. Plan section 4.1 (row C4). You continue in C3's worktree.
A. Study Settings' five panels (web/study-management/panels/{study,view_defaults,models,algorithm,sources}.js)
   build their fixed frame in script into the empty placeholders at web/setup.html:100-104. Declare each frame as
   <template data-panel-template="NAME"> in setup.html and have panel() clone it at the moment it builds the DOM
   today. Cloning at that moment, not inline markup, is deliberate: tests wait for a panel's elements to exist, and
   they must appear when they do now. Rows made from data (a model per row, a source per row, a channel per row)
   stay imperative.
B. web/study/image/viewer3d.js:186-209: the tools group and the slices row become <template>s in web/index.html;
   the values written into the string today (ZS.min, ZS.max) are set after cloning. The palettes list is made from
   data and stays.
C. Studies, through the panels file each part already names: studies/vascular/web/summary-box/summary_view.js:66-80,
   studies/shelves/web/ground-truth-tasks/tasks.js:233-288, studies/nor/web/ground-truth-tasks/cards.js:112-160.
   Today web/study/shell.js (mountNow, the loop over template[data-slot]) places only slotted templates and drops
   the rest. Extend it: a <template data-template="name"> in a part's panels file is kept for the study's lifetime,
   and the shell lends shell.template(name), which returns a fresh clone of its content; it leaves with the study
   as its panels do. Record it in the requirements document beside the parts' contract and prove it in the
   conformance test with the tests' own study. A card built per item keeps its per-item values in script: the
   template holds the fixed skeleton, script fills text, classes and data-attributes.
Tests first: the structural test for A (fails: no templates); the conformance test for shell.template (fails: not
lent). For B and C the proof is the existing tests unchanged plus an identical dom.txt for the states that show
those parts (plan 4.2; record before you start if the orchestrator's BASE lacks a state showing a NoR card, a
shelf item or the vascular summary).
Whitespace matters: innerHTML strings carry text nodes between elements; where layout depends on them (inline
elements), the template must keep them. dom.txt and the computed-style recording both must be identical.
One commit per part: A, B, the shell's template lending, then one per study.
Done when: both new tests pass, dom.txt and styles identical, test_setup_settings_page, test_setup_sources_page,
test_setup_algorithm_page, test_study_settings_page, test_viewer3d_page and the three studies' page tests pass,
quick loop, affected, 0 blocking.
Not yours: any .css; the <head> of either page. The header and the shared dialogs of both pages stay identical
in both files: G10 (web-tests/test_shared_page_parts.py) fails if you change one copy only.
```

### 6.8 C5 — presentation out of script

```
{COMMON}
Task C5: script stops setting styles and stops holding design values. Plan sections 3.3, 3.4, 4.1 (row C5).
Sites (line numbers are of the baseline commit; find them by content):
- web/study/image/viewer2d.js: the overlay groups shown by kind (g.style.display by on[kind]) -> the hidden
  attribute, which the base rule now honours on SVG too; the ring's g.style.pointerEvents = "none" and
  g.style.stroke = "var(--gt-ring, #ffd400)" -> a class on the ring's layer and a rule in image.css using
  var(--gt-ring, var(--mark)).
- studies/nor/web/model-view-layer/layer.js (ring.style.display, two sites), studies/nor/web/ground-truth-tasks/
  tasks.js (f.style.display, two sites), studies/vascular/web/model-view-layer/widths_look.js (pointerEvents):
  the hidden attribute, or a state class the study's marks data names (studies have no stylesheet after CSb).
- web/base/fold_motion.js: the inline display that keeps a part shown while it folds away -> the attribute
  data-fold-going plus a rule; the base rule already excepts it. The value kept per element today (shown.get(f)
  || "block") must survive: carry it in a custom property set on the element, read by the rule.
- Design values: web/base/dialog_motion.js GROW duplicates --fold; the 220 ms cubic-bezier slide written twice
  (studies/nor/web/ground-truth-tasks/cards.js, studies/vascular/web/ground-truth-tasks/tasks.js); the ten hex
  colours of web/study/image/view_key_icons.js; #ffd400 in studies/nor/web/nor.js and studies/shelves/web/
  model-edit-layer/edit.js.
Motion STAYS in script where script computes it: the dialog's grow is measured geometry, the fold's height is
measured, and three test helpers observe Element.prototype.animate (web-tests/dialog_motion_driver.mjs,
page_motions.mjs, fold_motion_driver.mjs). Only the timing moves: web/base/motion.js gains one function that reads
a named duration and easing from the tokens and returns the timing object animate() takes; the shell lends it to
studies. Read web-tests/fakes/motion_pace.mjs first: tests play motions 20 times faster through the browser, not
through these values.
view_key_icons.js: the drawings keep their shapes; fills and strokes become classes styled from the --key-* tokens.
A colour that is DATA is not presentation and stays: a channel's colour in nor.js (#ff69c8, #008cff), anything
painted to a canvas. Say in your report what you left and why.
Tests first: G8 and G9 (declared checks with pack tests and provenance; see them report the 8 and the 3); a page
test that motion.js's timing for the fold equals what the tokens say (fails: no function).
Proof: BASE from the orchestrator; computed styles identical in every recorded state (display, pointer-events,
stroke, fill among them); test_image_layers_page, test_fold_motion_page, test_dialog_motion_page, test_keys_page,
test_motion_pace and the three studies' page tests unchanged and green.
Done when: G8 and G9 silent, the timing test passes, style_diff 0 differences, quick loop, affected, 0 blocking.
Not yours: either page's HTML; build.py.
```

### 6.9 CSa — a study's marks as data (runs in wave S, before the split)

```
{COMMON}
Task CSa: what a study draws over the image takes its look from data in study.json, rendered by the shell; the
studies' layer stylesheets go. Plan sections: 0 (F7), 3.8 (all of it), 4.1 (row CSa), 4.2, 9 (NQ2, NQ4 — confirm
with the orchestrator how the owner answered). This is a FEATURE with small visible changes the owner accepted:
rows E9, E10, E11 of plan 3.8.3 are yours.
Requirement first: write req/shell/study/marks in dev/requirements/requirements.md (the owner's decision of
2026-12-12), with accept criteria the tests below prove.
Tests first, each seen failing: the teststudy conformance cases and web-tests/test_marks.mjs of plan 4.1 row CSa;
test_a_studys_marks_are_the_shells_vocabulary in web-tests/test_study_contract.py.
Then:
1. web/study/image/marks.js: a pure compile(marks, toggles, menu) -> rule text, and the mount that adds one
   <style data-study-marks> and removes it when the study leaves. Vocabulary, precedence and selector form are
   plan 3.8.2's; the shell, not the study, holds every declaration a shape or a stroke kind stands for.
2. The shell sets #overlay[data-mode] and [data-off] and the controls' custom properties; it lends
   shell.marks.show / tune / colour and shell.viewer.cursor to the layer parts (record each in the requirement).
3. One study at a time, in this order: nor, microglia, shelves, vascular. For each: write its marks in
   study.json; add data-mark to what its layer draws (classes stay); BEFORE deleting its stylesheet, prove in
   your scratch directory that the generated rules compute the same as the stylesheet for every combination of
   mode, state and toggle the study can reach (the prototype of plan 3.8.2 found 0 of 308 differing for NoR's
   candidates and ring: do the same for the added marks, truth marks, the area frame, microglia's cells, ring,
   frame and brush, shelves' books, corners and labels); paste the counts. A difference is either E9/E10/E11 or
   a finding to report. Then delete the file and its "export const style". One commit per study.
4. Colours a layer's script holds that its stylesheet also held (microglia's outline image, shelves' label ink)
   read shell.marks.colour; leave vascular's canvas colours (NQ4).
5. Study code stops toggling classes on #overlay and #scroller for looks; picking code that reads classes stays.
Version-history: the commit that lands the first visible change carries the line (writing-version-history skill,
at most 20 words a user reads); every other commit says none. Agree the wording with CSb through the orchestrator:
the PR tells it once.
Show: for each of E9-E11, a before and an after picture (plan 4.2), named by the row.
Done when: the four studies' layer and edit stylesheets are gone, their page tests pass unchanged, style_diff
against BASE shows only E9-E11, quick loop with --with each study's tests, affected in the background, 0 blocking.
Not yours: any ground-truth-tasks/, summary-box/ or image-browser/ folder (but nor's tasks.css lines 6-11 and
90-92 and the area frame in its tasks.js are yours — take them out first, in one commit, and tell the
orchestrator its sha); the loading of study stylesheets in shell.js; build.py.
```

### 6.10 CSb — a study's panels on the shell's components, and the contract (wave S, merges after CSa)

```
{COMMON}
Task CSb: the shell owns the look of what studies put in the left bar, the Summary box and the Open Image
dialog; every remaining study stylesheet goes, and the study contract stops offering one. Plan sections: 0 (F2,
F7), 3.8 (all), 4.1 (row CSb), 4.2, 9 (NQ1, NQ3 — confirm the owner's answers with the orchestrator).
This is a FEATURE: looks change slightly where four studies' variants become one (plan 3.8.3, E1-E8, E12).
Requirement first: req/shell/study/components in dev/requirements/requirements.md, and req/shell/study/parts
without the stylesheet (lines near 3495 and 3706), dated as the owner's decision of 2026-12-12.
Tests first, each seen failing: test_a_study_brings_no_stylesheet and the panels-only parts test in
web-tests/test_study_contract.py; the teststudy component cases; test_the_shell_names_no_study extended to CSS.
Then, one component of plan 3.8.1 per commit:
1. Write the component's rules at the end of web/base/style.css under a header comment naming the target file
   of plan 3.8.1 (the split that follows you reads it). Derive each from the studies' rules it replaces: lay the
   variants side by side, keep what they share, and where they differ choose one and add the row to the
   expected-changes list if it is not there. No study id and no study prefix in a shell selector.
2. In each study's panels and script, add the shell's class beside what is there. Remove no id and no class.
3. Delete the study rules the component replaced. A rule a study wrote broadly (plan 3.8.1, last paragraph)
   gets its scope decided for all studies; say what you decided.
4. Series colours: study.json "palette" (dark and light values), set by the shell as custom properties on the
   study's panels; the light values follow the theme the way the shell's tokens do.
Last, after the orchestrator tells you CSa is merged and you have rebased: delete the stylesheet loading in
shell.js mount and leave, web_files(d, 'style') in build.py and its callers, and correct docs/WARMUP.md.
The proof is a LIST, not zero: record against BASE; every difference style_diff prints is a row of plan 3.8.3
or a new row you add (element, property, before, after, why). For every row, a before and an after picture.
A difference you cannot explain is a bug: fix it. A change larger than "small" (a control moving, a size
changing by more than a few pixels, a colour changing): stop and report it for the owner's popup.
If a rule cannot move (say exactly why), leave it in its file as one @layer studies { } block, list it in your
report, and write the contract test in its "on the list" form (plan 3.8.4).
Version-history: one line for the PR, shared with CSa (see its prompt); every other commit says none.
Done when: no .css under any study's web/ (or only the listed remains), every study's page tests pass
unchanged, the list is complete with pictures, quick loop --with each study and test_study_contract, affected
in the background, 0 blocking.
Not yours: model-view-layer/ and model-edit-layer/ of any study, the marks keys of study.json, marks.js.
```

---

## 7. Reviewer prompts (Fable sub-agents)

### 7.0 Common block — paste where it says `{REVIEW}`

```
NOTE: Claude wrote this prompt. Examine it for inconsistencies with the repository and the plan; report them
rather than follow blindly.

You review one chunk of a restructure of /home/user/RaunTruth. You change nothing: no edits, no commits.
The spec is /home/user/RaunTruth/web-restructure-plan.md (absolute path; untracked). The chunk's commits are
BASE_SHA..HEAD_SHA in the worktree WORKTREE (the orchestrator fills these in, with the implementer's report).
Read CLAUDE.md, .claudinite/local/packs/nor-finder/RULES.md and the plan sections named below first.

Check, and cite file:line for every finding:
1. Correctness: does each commit do what its message says and what the plan's chunk asks, and nothing else?
2. No behaviour change beyond what the chunk allows: read the diff for any id, class, data-attribute, DOM order,
   event wiring or timing that moved. Re-run the chunk's proof yourself (commands below) rather than trust the report.
3. References: every path a moved or renamed thing had is updated — code, tests, build, declared checks (also
   regex-escaped and path.join forms), docs, requirements. Search the old names; a zero-hit search is evidence only
   at the case and form searched.
4. Tests genuinely fail first: for each new test or check, check out the commit that adds it (git stash is not
   needed: use git worktree or git show to a scratch copy) and run it against the code before the change; it must
   fail for the stated reason, not for a missing import or a typo. A test added after the code it tests, or one
   that cannot fail, is a finding.
5. Existing tests: no assertion weakened, deleted, skipped or marked flaky; only what the plan says may change.
6. Generated files: any diff in a file named GENERATED must be reproducible by its generator
   (python3 dev/tools/build/shell_states.py --check; python3 dev/tools/test-image/reads.py prune leaves no diff).
7. Pack elements: a changed or new check has its test, its provenance entry and a fix text that names real paths.
8. Comments: none restates code, names a file path, or tells how the code used to be. Commit messages: one concern
   each, the three footer lines present, files staged by name (no unrelated file in a commit).
9. Run: the chunk's quick loop command; .claudinite/bin/cn check work-and-world (0 blocking); the chunk's long
   tests in the background.

Verdict, exactly one of:
  APPROVE
  CHANGES NEEDED
    - <file>:<line> — <what is wrong> — <what would fix it>     (one line per finding; blocking ones first)
    - ...
Then, separately: "Notes (not blocking):" for what the owner may want to know.
Loop: the implementer fixes each finding in a NEW commit (no amend, no force), you re-review the new commits and
re-run the proof; the chunk merges into the PR branch only after APPROVE.
```

### 7.1 Per chunk — the chunk-specific part

| Chunk | `{REVIEW}` + |
|---|---|
| **C0** | Plan 4.1 row C0, 4.2. Does G10 name the shared parts by what both pages hold, and fail when one copy drifts (edit a scratch copy)? Does the sweep show each study with a model on screen? Is `styles(page)` deterministic: record twice yourself, is the mask under 1% per page, and does it mask only what is volatile (not whole pages)? Does the hidden assertion really fail on a fixture with a shown hidden element? Is anything under `web/` touched (it must not be)? Does the sweep cover the matrix of 4.2 — count pages × themes × widths in its output? Is `style_diff.py` exact (no tolerance) and does it exit 1 on one changed property (try it on an edited copy)? |
| **C1** | Plan 1, 2. `git diff --stat -M BASE..HEAD`: are the 81 renames detected as renames with high similarity (only import lines changed)? Re-derive the import graph and confirm 1.3's layering holds and nothing imports a path that does not exist. Run the script a second time: 0 rewrites. Grep, case-insensitively and in the forms of plan 2.1, for `web/shared`, `"shared"`, `shared\\/`, `'web', 'study', '<a moved name>'`. Open the page (serveSite) and confirm the study mounts. Did any test assertion change? Is `docs/WARMUP.md`'s map true? Were provenance entries appended, not rewritten? |
| **C2a** | Plan 3.1, 3.2, 3.6. Prove nothing was edited: concatenate the new files' rules, unwrap the layers, and compare as a multiset with `style.css` at BASE — every rule present once, byte-equal. For each layer move under the gate of 3.6: does it restore the old winner, and is there no `!important` added? Did CSb's component sections land in the files their headers name? Re-run the recording and `style_diff` against `BASE2` yourself (sweep + 125 states + pictures). Does `setup.html` link every file whose rules can match on it (the Setup states in the recording are the evidence)? G3 fails first? |
| **C2b** | Plan 3.3. For each deleted rule: was it only `display: none` on `[hidden]`? List any rule deleted that set more. Any `:not([hidden])`/`:has()` logic touched? Do the fold, the dialog close and Edit History still animate out (their tests, and by eye with `SHELL_STATES_RENDERS`)? `style_diff` 0. |
| **C2c** | Plan 3.4, 3.5. Each token: is its value byte-equal to every literal it replaced (script it: resolve `var()` in the new CSS and diff declarations against C2b's)? Any two near values merged? Any existing token renamed or revalued? Does nesting change a specificity (a nested rule under a selector list is a finding)? `style_diff` 0 in dark, light and no-theme-light, at all five widths. |
| **C3** | For each of the 12 replaced copies, compare the DOM the old and new call produce (attributes vs properties, `data-help` vs `help()`, child order, falsy kids). Is `el`/`esc` lent to studies recorded in the requirements document and exercised by the conformance test? Does any study now import from `web/` (it must not)? `dom.txt` identical. G7 fails first with the 12. |
| **C4** | Are panel templates cloned at the same moment the DOM was built before (no earlier existence a test's wait could race)? Whitespace text nodes preserved where inline layout depends on them? Per-item data still set in script, nothing data-driven frozen into a template? `shell.template` leaves with the study (switch study and back: `page_snapshot` comparison in the shell-states walk covers it)? `dom.txt` and styles identical. |
| **C5** | Is any motion's start, end or event order changed (`test_dialog_motion_page`, `test_fold_motion_page`, `page_motions.mjs` users)? Does the fold on an engine without `interpolate-size` still keep the part shown while it goes (read `fold_motion.js` against the new rule; Chromium has `interpolate-size`, so this path is **not** exercised by the local tests — say what evidence there is and flag it for the nightly)? Is a data colour wrongly moved to CSS? `style_diff` 0. G8/G9 fail first. |
| **CSa** | Plan 3.8.2, 3.8.3. Is every declaration a shape or stroke kind stands for in the shell, none in `study.json` (no raw CSS text, no selector, no dash numbers in a study's data)? Re-run the implementer's equivalence proof for two studies of your choice; are the only differences E9–E11? Does precedence in `marks.js` match the plan's sequence (write one case where a toggle, an annotating state and a viewing state all apply)? Does the `<style>` leave with the study (switch study and back)? Do `data-mode`/`data-off` follow the Model menu in both modes? Any study class or id removed (none may be)? Does a study still toggle a class on `#overlay`/`#scroller` for looks? Requirement written before the tests, tests before the code (commit order)? Render-cost counts: unchanged, or explained? |
| **CSb** | Plan 3.8.1, 3.8.3, 3.8.4. **Audit the list**: re-record yourself and run `style_diff` against `BASE`; every printed difference must be on the implementer's list, and every list row must show in the diff. Look at each before/after pair: is each "small"? Report any that is not as blocking, for the owner. For three components of your choice, lay the replaced study rules beside the shell's rule: was a difference between studies dropped silently? Any study id or prefix in shell CSS? Any study id or class removed? Do the broadly-written rules (`.card button`, `.note`, `.seg`, `#overlay path`) now match only what they should — check a study that never had them. Is `export const style` gone everywhere, the loader gone, `build.py` and `offline.json` consistent (`test_published_site.py`)? Requirement text matches what was built? Exactly one `Version-history:` line across CSa+CSb, at most 20 words, a user's words? |

---

## 8. Final verification (C7, the orchestrator)

1. On the PR branch after wave 2: `python3 dev/tools/build/shell_states.py --check`; `python3 dev/tools/build/test_census.py`.
2. **Full set, in the background, recording the reads map** (one run does both): `python3 dev/tools/test-image/reads.py record > LOG 2>&1`; watch `LOG` for `FAILED`/`ERROR`. Commit the regenerated `dev/tools/test-image/test_reads.GENERATED.json`. (Without recording: the command in `docs/WARMUP.md`, "The full set".)
3. Published site: `python3 dev/tools/build/build.py` (needs the network for `pip download`; else the tests' own build), then `python3 -m pytest -q web-tests/test_published_site.py web-tests/test_offline_page.py`; open `dev/build/site/app/offline.json` and confirm the new CSS files are listed and `study-management/setup.css` and any study `.css` are not.
4. Style proof once more on the final tree: §4.2 commands → `0 differences`, pictures exact.
5. Explore pass (`exploring-the-ui` skill): `for s in 1 2 3; do node web-tests/explore/explore.mjs --world owner --seed $s --steps 200 --focus-diff origin/main --out <scratch>/explore/owner-$s; done`, plus the `annotator` world; then the user and designer personas (`session.mjs`). Each finding triaged; a bug gets a test first.
6. Other engines — **merge gate** (F4): `gh workflow run tests.yml --ref <pr-branch> -f depth=nightly`; read the Firefox and WebKit jobs. Layers, nesting and the base `[hidden]` rule have only been seen on Chromium until then.
7. Tell the run in one line (tests-said-in-full): ran of all, passed, failed, flaky-marked, postponed, then the checks.
8. Version history: exactly **one** real `Version-history:` line in the PR, on a commit of CSa or CSb (the studies' panels and markings changed slightly, §3.8.3); every other commit says `none`. A second line only if the owner accepts another visible change (an exception found by the hidden test, Q3).
8a. The owner's before/after: the pictures for every row of §3.8.3's final list, shown in the conversation in order, one line each saying what moved (show-flow-states), before asking to merge.
9. PR hand-over: the folders-touched box (non-test folders, one line each), the F3 note, the list of §3.8.3 as built, any study rule that stayed and why, NQ1–NQ4 answered or listed.

---

## 9. Risks and open questions for the owner

### 9.1 Resolved (owner, 2026-12-12)

| # | Question | Answer |
|---|---|---|
| Q1 | Layers and study CSS | Study CSS moves into the shell in this PR: components and marks as data (§3.8); `@layer studies` wraps whatever remains. Small visible changes accepted, each listed with a before/after. |
| Q2 | Shared HTML | Keep the duplication; guard it with a drift check only (G10, in C0). No tool-written regions; C6 is dropped. |
| Q3 | A `hidden` element shown today | Decide per element when found; ask the owner. |
| Q4 | Motion | Stays in script; only timing values become tokens. |
| Q5 | Light theme twice | Keep both blocks under a drift guard (G6). |
| Q6 | Standing checks | G1, G4, G7, G8 blocking; G5, G9 advisory. |
| Q7 | Placement | As in §1, deviations included. |
| Q8 | Lent names | `el`, `esc`, `template`, `timing` — and, after §3.8, `marks` (`show`, `tune`, `colour`) and `viewer.cursor`. No component API is lent: components are classes (NQ3). |
| Q9 | Stylesheet count | Accepted (8 and 12; §3.8 adds no file). |

### 9.2 New, raised by the study-CSS chunks

| # | Decision | Recommended | Why |
|---|---|---|---|
| NQ1 | Figures only one study has (vascular's network map, heat grid, share bar, sortable table, tiles; shelves' field chips: about 21 rules). (a) Shell components under generic names, so **no** study stylesheet exists and the contract forbids one; (b) they stay in two study files inside `@layer studies`. | (a) | (a) is what makes "a study fits into the shell" a tested property and ends F2 for good; the next study with a table or a heat grid reuses them. Its cost: the shell carries components with one user today, against the single-consumer habit. (b) keeps the stylesheet door open for every study. |
| NQ2 | Marks as data are **compiled by the shell into rules** from a closed vocabulary (shapes, stroke kinds, states, toggles: §3.8.2), not hand-written CSS and not CSS text in JSON. Accept that as "the shell's own CSS renders"? The other way is a fixed set of mark roles with one look each, coloured by custom properties. | Accept the compile. | Proven identical on NoR (308 cases). It keeps each study's per-state looks; the fixed-roles way would force NoR, microglia and shelves onto one annotating behaviour (which marks hide once decided), a change larger than "small". Cost: one new 100–150 line shell module that writes rules. |
| NQ3 | How far "shell-owned components" goes in this PR. (a) The shell owns the **look** (classes); a study still builds its card's markup and behaviour. (b) The shell also **builds** cards, tools and verdicts from data (a component API). | (a) now; (b) as its own change. | (b) moves about 1,000 lines of the four studies' task script and their tests' selectors; it is behaviour, not presentation, and deserves its own requirements and review. (a) already empties the stylesheets. |
| NQ4 | Colours that live in study **script**, not CSS (vascular draws its network on a canvas; 20 colour literals across the studies' layer code). Move them to the marks data in this PR? | No; list as a known open item. | Not CSS, not in the brief's six items, and the canvas path has no computed style to prove against. `shell.marks.colour` is ready for it. |

Risks without a question:

| Risk | Mitigation |
|---|---|
| Other sessions' open PRs touching `web/` conflict with the move. | Search open PRs before C1; land or warn. Re-run the script after merging `main`. |
| The quick loop's map is blind to moved files until `reads.py record` (after `prune`, a moved file reaches no long test). | Use `--with PATTERN` explicitly in every chunk; record in C7. |
| The baseline recordings live in a scratch directory that a reboot clears. | They are reproducible from C0's commit in a worktree. |
| `fold_motion.js`'s fallback path never runs on Chromium (it has `interpolate-size`). | Reviewed by reading in C5; the nightly Firefox run is the test. |
| A page test passing only because the page was not at rest when read. | The mask-size bound (under 1%) in C0. |
| CSb unifies four studies' variants by judgment; a difference between studies could be dropped unnoticed. | The proof is a list audited by the reviewer against a fresh style diff, with a picture per row; anything not small stops for the owner. |
| The sweep cannot show a study's marks and cards without a model on screen. | C0 extends the sweep (and the world) to open each study with a model; CSa's per-study equivalence proof covers the state combinations a sweep cannot reach. |
| A study's render-cost counts (`render_counts.json`) may move when attributes are added to marks. | CSa explains any moved count before regenerating. |
| The PR now carries a feature (study CSS into the shell) beside a no-behaviour-change restructure. | The feature is two chunks with their own requirement, tests and one version-history line, landed before the second baseline; everything after it is still proven identical. |
| The PR is large (≈330 files). | One concern per commit, chunk order preserved, the move isolated in one commit whose diff is renames plus import lines. |

---

## 10. Size

| Chunk | Files touched | Lines | Implementer runs | Reviewer runs |
|---|---|---|---|---|
| C0 nets | ~9 (6 new) | +550 | 1 | 1 |
| C1 move | 229 (81 renames) | +624 / −625 (measured) | 1 | 1 |
| CSa marks | ~30 (1 new module; 7 study CSS deleted; 4 `study.json`; ~10 study JS; `shell.js`; teststudy; 3 tests; requirements) | −130 CSS, +200 JSON, +350 JS and tests | 1 | 1 |
| CSb components | ~45 (9 study CSS deleted; ~12 panels and study JS; `style.css`; `shell.js`; `build.py`; contract and conformance tests; requirements; WARMUP) | −270 CSS, +260 shell CSS, +250 tests and docs | 1 | 1 |
| C2a split | ~14 (9 new CSS, 7 panel CSS, 2 pages, build, `marks.js`, 1 test) | ~1,700 moved, +60 | 1 | 1 |
| C2b hidden | ~12 | −68 / +10 | 1 | 1 |
| C2c tokens | ~14 | ~300 changed | 1 | 1 |
| C3 helper | ~18 | +120 / −30 | 1 | 1 |
| C4 templates | ~16 | ~250 moved | 1 | 1 |
| C5 presentation | ~16 | ~120 | 1 | 1 |
| **Total** | **≈330 distinct** | **≈2,200 lines moved, ≈2,400 changed** | **10** | **10 + re-reviews (expect 6–10; CSb most)** |

Agents: 10 implementers + 10 reviewers + re-review rounds ≈ **26–30 agent runs**, at most 2 implementers at once (waves S and 1), plus the orchestrator's C7. Wall-clock: one more serial stage than before (wave S and the second baseline, ahead of the split), then bounded by C2 (three serial sub-chunks, each with a ~10–15 min recording) and by the two full-set runs (~60 min each on 4 cores). C6 is gone; its guard costs C0 one small test.
