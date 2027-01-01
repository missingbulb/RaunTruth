"""req/shell/study/knows-none, req/shell/study/folder-and-address, req/shell/study/layout: the shell knows no study, and a study
is a folder whose study.json says what the study decides, its files at the places the layout fixes. The shell running a study
is test_study_runs.py.

How it works: it globs each study's folder for its pages, stylesheets and scripts and reads them as text, to hold
every study to the layout and the shell to knowing none.
"""
import glob
import json
import os
import re
import sys
from html.parser import HTMLParser

import pytest
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
WEB = os.path.join(ROOT, 'web')
sys.path.insert(0, os.path.join(ROOT, 'dev', 'tools', 'build'))
import build

STUDIES = [os.path.join(d, 'study.json') for d in build.study_dirs()]


def manifest(path):
    """A study's study.json, with what its folder fixes filled in (req/shell/study/layout)."""
    return build.study_layout.read(os.path.dirname(path))


def own(path):
    """A study's study.json as written."""
    return json.load(open(path))


def panels_html(m, base):
    """Every panel the study's page module and its parts add, as one text (req/shell/study/parts)."""
    return ''.join(open(os.path.join(base, f), encoding='utf8').read() for f in build.web_files(base, 'panels'))


def test_a_studys_stylesheet_is_one_block_of_the_studies_layer():
    """req/shell/study/parts: each stylesheet under a study's web/ is one @layer studies block, nothing outside it but
    comments, so the shell's declared layer order puts the study's rules after its own."""
    sheets = [f for d in build.study_dirs() for f in glob.glob(os.path.join(d, 'web', '**', '*.css'), recursive=True)]
    assert len(sheets) >= 2 * 4, f'read only {len(sheets)} study stylesheets: a study that analyzes has one for each of its two panels'
    wrong = []
    for f in sheets:
        text = re.sub(r'/\*.*?\*/', '', open(f, encoding='utf8').read(), flags=re.S).strip()
        head = re.match(r'@layer\s+studies\s*\{', text)
        depth, end = 0, None
        for i, c in enumerate(text):
            depth += {'{': 1, '}': -1}.get(c, 0)
            if c == '}' and depth == 0:
                end = i
                break
        if not head or end != len(text) - 1:
            wrong.append(os.path.relpath(f, ROOT))
    assert not wrong, 'not one @layer studies block:\n' + '\n'.join(wrong)


def test_a_study_sets_the_images_cursor_only_as_data():
    """req/shell/image/cursor: no study's stylesheet sets the cursor of the image's scroller, the shell's element; a study
    declares it in its study.json's cursors, and every icon one names is an <svg> its page parts hold."""
    sheets = [f for d in build.study_dirs() for f in glob.glob(os.path.join(d, 'web', '**', '*.css'), recursive=True)]
    assert len(sheets) >= 2 * 4, f'read only {len(sheets)} study stylesheets: a study that analyzes has one for each of its two panels'
    wrong = []
    for f in sheets:
        text = re.sub(r'/\*.*?\*/', '', open(f, encoding='utf8').read(), flags=re.S)
        for sel, body in re.findall(r'([^{}]+)\{([^{}]*)\}', text):
            if '#scroller' in sel and re.search(r'(^|;)\s*cursor\s*:', body):
                wrong.append(f'{os.path.relpath(f, ROOT)}: {sel.strip()}')
    assert not wrong, "a study's stylesheet sets the scroller's cursor:\n" + '\n'.join(wrong)
    icons = [(path, c['icon']) for path in STUDIES for c in own(path).get('cursors', []) if 'icon' in c]
    assert len(icons) >= 2, f'found only {len(icons)} declared cursor icons'
    for path, sel in icons:
        base = os.path.join(os.path.dirname(path), 'web')
        html = ''.join(open(f, encoding='utf8').read() for f in glob.glob(os.path.join(base, '**', '*.html'), recursive=True))
        ident = re.fullmatch(r'#([\w-]+) > svg', sel)
        assert ident and re.search(r'id="%s"[^>]*>\s*<svg' % re.escape(ident.group(1)), html), f'{path}: cursor icon {sel} is no <svg> of its page'


def test_there_are_studies_and_the_default_is_one():
    ids = [manifest(p)['id'] for p in STUDIES]
    assert {'viewer', 'teststudy'} <= set(ids), ids


# req/shell/study/layout: what a study's folder fixes, which its study.json never names
FIXED = ('id', 'icon', 'poster', 'web', 'algorithms', 'model')


@pytest.mark.parametrize('path', STUDIES, ids=lambda p: os.path.basename(os.path.dirname(p)))
def test_a_study_names_nothing_its_folder_fixes(path):
    m = own(path)
    assert not set(FIXED) & set(m), f'study.json names what the layout fixes: {set(FIXED) & set(m)}'
    assert 'paths' not in (m.get('python') or {}) and 'actions' not in (m.get('groundTruth') or {})


@pytest.mark.parametrize('path', STUDIES, ids=lambda p: os.path.basename(os.path.dirname(p)))
def test_a_studys_gt_actions_sit_with_its_model_code(path):
    """req/shell/study/layout, req/shell/study/layers: a study keeping GT actions keeps them where the layout says, which is
    among its pure model code in web/model/, the one folder its parts and services all reach."""
    base = os.path.dirname(path)
    kept = sorted(os.path.relpath(f, base) for f in glob.glob(os.path.join(base, 'web', '**', 'gt_actions.js'), recursive=True))
    assert kept in ([], [build.study_layout.LAYOUT['truthActions']]), kept
    assert all(f.split(os.sep)[:2] == ['web', 'model'] for f in kept), kept


@pytest.mark.parametrize('path', STUDIES, ids=lambda p: os.path.basename(os.path.dirname(p)))
def test_a_study_lists_its_parts_in_its_page_module(path):
    """req/shell/study/parts: the page module lists the study's parts, each a module in its part's own folder, and every
    panel and stylesheet under its web/ is one a module names, in its own folder."""
    m, base = manifest(path), os.path.dirname(path)
    # all its page code in the sandbox, it has no page module
    page = open(os.path.join(base, m['page']), encoding='utf8').read() if 'page' in m else ''
    listed = re.search(r'export const parts = \{([^}]*)\}', page)
    imports = dict(re.findall(r'import \* as (\w+) from "\./([^"]+)"', page))
    parts = re.findall(r'"([\w-]+)": (\w+)', listed.group(1) if listed else '')
    for part, var in parts:
        assert imports.get(var, '').startswith(part + '/'), (part, imports.get(var))
    named = set()
    for js in ([m['page']] if 'page' in m else []) + ['web/' + imports[var] for _, var in parts]:
        for name in re.findall(r'(?:panels|style) = "([^"]+)"', open(os.path.join(base, js), encoding='utf8').read()):
            named.add(os.path.normpath(os.path.join(os.path.dirname(js), name)).replace(os.sep, '/'))
    # a panel in a frame of its own: its files are the study.json's to name (req/shell/study/sandbox/panels)
    for files in m.get('panels', {}).values():
        assert os.path.exists(os.path.join(base, files['module'])), files['module']
        named |= {files[k] for k in ('markup', 'style') if k in files}
    files = set(build.web_files(base, 'panels')) | set(build.web_files(base, 'style'))
    assert files == named, f'panels and stylesheets no module names: {files - named}; named but missing: {named - files}'


@pytest.mark.parametrize('path', STUDIES, ids=lambda p: os.path.basename(os.path.dirname(p)))
def test_a_studys_page_module_declares_its_view_state(path):
    """req/shell/study/watched: every study's page module, or its logic where it has no page module, declares its view state,
    `{}` where it keeps none; the shell refuses one that declares none."""
    m, base = manifest(path), os.path.dirname(path)
    module = m.get('page') or m['logic']
    text = open(os.path.join(base, module), encoding='utf8').read()
    assert re.search(r'^export const viewState = ', text, re.M), module


@pytest.mark.parametrize('path', STUDIES, ids=lambda p: os.path.basename(os.path.dirname(p)))
def test_a_study_names_files_that_exist(path):
    m, base = manifest(path), os.path.dirname(path)
    for key in ('title', 'files'):
        assert key in m, f'{key} missing'
    # req/shell/study/settings: a study with no root, having no settings file, names its channels here
    assert 'root' in m or 'channels' in m, 'channels missing'
    # req/shell/study/viewer-choice: the shell chooses the viewer per image, from what the study's layers draw on
    assert 'viewer' not in m, 'a study names no viewer: the shell chooses it per image'
    for part in ('model-view-layer', 'model-edit-layer'):
        js = glob.glob(os.path.join(base, 'web', part, '*.js'))
        if js:
            said = ''.join(open(f, encoding='utf-8').read() for f in js)
            for k in ('on2d', 'on3d'):
                assert re.search(rf'^export const {k} = (true|false);', said, re.M), f'its {part} says whether it draws on the {k[2:]} viewer ({k})'
    # req/shell/study/visibility: every study under studies/ is offered; the tests' own studies live with the tests
    assert 'visibility' not in m, 'a study does not name its visibility: every study under studies/ is listed'
    offered = os.path.dirname(base) == os.path.join(ROOT, 'studies')
    # req/shell/python/on-run: Python is for running a step, so a study names its Python exactly when it has a step
    assert ('python' in m) == bool(m['phases']), 'a study names python when, and only when, it has a step to run'
    assert 'listed' not in m, 'a study says who sees it in visibility (req/shell/study/visibility)'
    assert 'generated' not in m, 'the build runs none of a study\'s code: it contributes data (req/shell/site/published-files)'
    module = m.get('page') or m['logic']
    assert os.path.isfile(os.path.join(base, module)), module
    # a page module left beside "page": false would be read by nothing
    assert 'page' in m or not os.path.exists(os.path.join(base, 'web', m['id'] + '.js')), f"{m['id']} says it has no page module, and has one"
    # req/shell/offline/per-study: what its page fetches beyond Python, kept offline with it, each file on jsDelivr,
    # whose files the site's service worker keeps, pinned: a package at an exact version, or a GitHub repository's
    # file at a whole commit hash
    for u in m.get('offline', []):
        assert (re.fullmatch(r'https://cdn\.jsdelivr\.net/npm/(@[\w.-]+/)?[\w.-]+@\d+\.\d+\.\d+/[\w./-]+\.\w+', u)
                or re.fullmatch(r'https://cdn\.jsdelivr\.net/gh/[\w.-]+/[\w.-]+@[0-9a-f]{40}/[\w./-]+\.\w+', u)), u
    # req/shell/ground-truth/history: a study that runs Python keeps its pure GT actions and its algorithms where the
    # layout says
    if m.get('python'):
        assert os.path.isfile(os.path.join(base, m['groundTruth']['actions'])), m['groundTruth']['actions']
        assert os.path.isfile(os.path.join(base, m['algorithms']['list'])), m['algorithms']['list']
    py = m.get('python') or {'paths': [], 'entry': None}
    assert not m['phases'] or any(os.path.isfile(os.path.join(base, d, py['entry'] + '.py')) for d in py['paths']), py
    for c in m.get('channels', []):
        # what the viewer can draw (web/formats/channels.js): a name, a #rrggbb colour or none (the file's then), shown or
        # not, a description short enough for its (?), and black and white points on the 8-bit planes
        assert isinstance(c.get('name'), str) and c['name'], c
        assert 'colour' not in c or re.fullmatch(r'#[0-9a-fA-F]{6}', c['colour']), c
        assert isinstance(c.get('shown'), bool), c
        assert len(c.get('about', '').split()) <= 100, f"{c['name']}: about runs past 100 words"
        # coloured by depth in 3D from the start: true (a palette no other channel has) or a palette's name
        assert c.get('depth') is None or c['depth'] is True or (isinstance(c['depth'], str) and c['depth']), c
        black, white = c.get('black', 0), c.get('white', 255)
        assert 0 <= black < white <= 255, c
    # req/shell/data/roles: its Drive root, a folder link, and nothing under it or about who holds a role
    assert 'drive' not in m['files'] and 'folders' not in m['files'], 'a study names its Drive root alone, in root'
    assert 'permissions' not in m, "who holds a role is Drive's sharing of the study's folders"
    if 'root' in m:
        assert re.search(r'/folders/[\w-]{10,}', m['root']), m['root']
    # req/shell/load/from: where it opens images from, its own or the shell's default (req/shell/study/defaults)
    places = m['files'].get('from')
    assert isinstance(places, list) and places and set(places) <= {'local', 'store'}, 'files.from lists where the study opens images from: local, store or both'
    assert 'local' not in places or 'root' not in m, 'only the Image Viewer, outside the stages, opens files from this computer'
    if 'thumbs' in m:
        assert os.path.isdir(os.path.join(base, m['thumbs']))
    # req/shell/site/icons: its own tab icon, link-preview poster and description, published with its page part;
    # required of every study a person can open, every one under studies/
    assert os.path.isfile(os.path.join(base, m['icon'])), m['icon']
    if offered:
        assert 'description' in m, 'a study a person can open has its own description'
        im = Image.open(os.path.join(base, m['poster']))
        assert (im.format, im.size) == ('JPEG', (1200, 630)), m['poster']
    if 'description' in m:
        d = m['description']
        assert isinstance(d, str) and d.strip() == d and '\n' not in d and 0 < len(d) <= 160, d


@pytest.mark.parametrize('path', STUDIES, ids=lambda p: os.path.basename(os.path.dirname(p)))
def test_a_study_names_its_stage_and_steps(path):
    """req/shell/study/stage, req/shell/steps: a real study with a root is in the stage its settings file names, so its
    study.json names none (the tests' own study names the one its root's absent settings file would); one without is
    outside the stages. Its own steps are its study.json's, or the shell's default."""
    m = manifest(path)
    if 'root' in m:
        if os.path.realpath(os.path.dirname(os.path.dirname(path))) == os.path.realpath(os.path.join(ROOT, 'studies')):
            assert 'stage' not in m, "a study with a root is in the stage its settings file names, not its study.json's"
        # req/shell/ground-truth/folders: its ground-truth folders are under its root, named there, not here
        assert not {'submissions', 'curated', 'label'} & m.get('groundTruth', {}).keys(), "the root's settings file names the ground-truth folders"
    else:
        assert m.get('stage') is None, 'a study with no root is outside the stages: stage null'

    assert isinstance(m.get('phases'), list), 'phases: the study\'s own steps, [] for none'
    keys = [p['key'] for p in m['phases']]
    assert len(set(keys)) == len(keys) and not {'load', 'submit'} & set(keys), 'a step\'s key is its own, and not one of the shell\'s'
    assert all(p.get('name') for p in m['phases'])


def keys_within(v, at=()):
    """Every key of every object within v, as its path, lists entered by index."""
    if isinstance(v, dict):
        for k, x in v.items():
            yield at + (k,)
            yield from keys_within(x, at + (k,))
    elif isinstance(v, list):
        for i, x in enumerate(v):
            yield from keys_within(x, at + (i,))


def without(v, at):
    """A copy of v with the key at the path at taken out."""
    v = json.loads(json.dumps(v))
    parent = v
    for k in at[:-1]:
        parent = parent[k]
    del parent[at[-1]]
    return v


def restated(m, base):
    """The keys of a study.json the shell would fill in as they are, each one's path; a key the study cannot do without
    is not one of them."""
    whole = build.study_layout.complete(m, base)

    def same(at):
        try:
            return build.study_layout.complete(without(m, at), base) == whole
        except (KeyError, TypeError):
            return False
    return [at for at in keys_within(m) if same(at)]


@pytest.mark.parametrize('path', STUDIES, ids=lambda p: os.path.basename(os.path.dirname(p)))
def test_a_study_restates_no_default(path):
    """req/shell/study/defaults: a study's study.json says only where it differs from what the shell fills in, so no key
    of it can be taken out without changing the study the shell completes; and an action outside the keys' legend
    carries no words, which nothing shows."""
    m, base = own(path), os.path.dirname(path)
    keys = list(keys_within(m))
    assert len(keys) >= 3, f'read only {len(keys)} keys'
    said = ['.'.join(map(str, at)) for at in restated(m, base)]
    assert not said, f'study.json restates what the shell fills in: {said}'
    unseen = [f"{a['id']}.{k}" for a in m.get('actions', []) if not a.get('legend') for k in ('label', 'title') if k in a]
    assert not unseen, f'words of actions the legend never lists: {unseen}'


# the real studies with a root on Drive
ROOTED = [p for p in STUDIES if os.path.realpath(os.path.dirname(os.path.dirname(p))) == os.path.realpath(os.path.join(ROOT, 'studies'))
          and 'root' in own(p)]


def test_the_settings_sweep_reads_every_rooted_study():
    assert len(ROOTED) >= 4, [os.path.basename(os.path.dirname(p)) for p in ROOTED]


@pytest.mark.parametrize('path', ROOTED, ids=lambda p: os.path.basename(os.path.dirname(p)))
def test_a_rooted_study_leaves_what_its_owner_sets_to_its_settings_file(path):
    """req/shell/study/settings: what a study's owner sets lives in its settings file on Drive, so a study with a root holds
    none of it in its study.json; its title and description stay, for the build's Study Directory and link previews."""
    m = own(path)
    held = {k for k in ('stage', 'article', 'channels') if k in m} | {f'groundTruth.{k}' for k in ('areas', 'ring') if k in (m.get('groundTruth') or {})}
    assert not held, f'its settings file holds these: {sorted(held)}'


@pytest.mark.parametrize('path', STUDIES, ids=lambda p: os.path.basename(os.path.dirname(p)))
def test_what_a_study_keeps_in_the_browser_is_under_its_own_name(path):
    """req/shell/study/sandbox/panels: the browser's storage is every study's and the shell's, so the key a study has the shell
    keep begins with the study's id, and has words for Settings. Its old keys are test_old_keys_js.py's."""
    keeps, sid = own(path).get('keeps', {}), os.path.basename(os.path.dirname(path))
    settings = keeps.get('settings')
    assert not settings or settings['key'].startswith(sid + '-'), 'not the study\'s own key'
    assert not settings or settings['key'] not in keeps.get('old', []), 'a key both kept and deleted'
    assert not settings or settings.get('label'), 'settings kept, with no words for them'


@pytest.mark.parametrize('path', STUDIES, ids=lambda p: os.path.basename(os.path.dirname(p)))
def test_a_study_filling_the_summary_says_whether_it_counts_inside_a_mask(path):
    """req/shell/summary/mask: a study filling the Summary box may say it can count inside the shell's mask, the shell's
    default being that it cannot; one not filling it offers no mask."""
    m = manifest(path)
    fills = 'data-slot="summary"' in panels_html(m, os.path.dirname(path)) or 'summary' in m.get('panels', {})
    mask = (m.get('summary') or {}).get('mask')
    if fills:
        assert mask in (True, False), 'summary.mask: true when the study counts inside the shell\'s mask, false when it cannot'
    else:
        assert mask is not True, 'a study with no Summary box offers no mask'


@pytest.mark.parametrize('path', STUDIES, ids=lambda p: os.path.basename(os.path.dirname(p)))
def test_a_study_offering_algorithms_lists_them_for_the_shell(path):
    """req/shell/processing/algorithms: a study offering several algorithms names, as data, the file listing them, each
    with its key, title, icon and how it works, and its numbers in a file of their own, what they were measured on and
    each one's precision and recall; and it draws no list of them of its own."""
    m, base = manifest(path), os.path.dirname(path)
    if build.web_files(os.path.dirname(path), 'panels'):
        html = panels_html(m, base)
        assert not re.search(r'<template data-slot="processing">\s*(<div[^>]*>\s*)?<select', html), f"{m['id']} draws its own list of algorithms"
    if 'algorithms' not in m:
        return
    named = m['algorithms']
    assert set(named) <= {'list', 'metrics', 'history'} and 'list' in named, f"{m['id']}: algorithms names its list, and its numbers and history if any: {named}"
    own = json.load(open(os.path.join(base, named['list'])))
    assert len(own) >= 2, f"{m['id']} lists {len(own)} algorithms"
    marked = [a['key'] for a in own if a.get('default') is True]
    assert len(marked) == 1, f"{m['id']}: its list marks one algorithm default, the one the page runs, never taken from the order: {marked}"
    keys = [a['key'] for a in own]
    assert len(set(keys)) == len(keys), keys
    for a in own:
        assert all(isinstance(a.get(k), str) and a[k] for k in ('key', 'title', 'icon')), a
        # the outline of its steps, whole or as its lines
        about = a.get('about')
        assert about and (isinstance(about, str) or all(isinstance(ln, str) and '\n' not in ln for ln in about)), a
        assert not {'precision', 'recall', 'note'} & set(a), f"{a['key']}: its numbers are in the metrics file"
    if 'metrics' in named:
        q = json.load(open(os.path.join(base, named['metrics'])))
        assert isinstance(q.get('measured'), str) and q['measured'], f"{m['id']}: its numbers say what they were measured on"
        assert set(q['versions']) & set(keys), f"{m['id']}: its numbers are for none of the algorithms it lists"
        for k, v in q['versions'].items():
            # unmeasured, with no ground truth to score on, is unknown: both null, never a zero
            unknown = v['precision'] is None and v['recall'] is None
            assert unknown or (0 <= v['precision'] <= 1 and 0 <= v['recall'] <= 1), (k, v)


class Panels(HTMLParser):
    """A study's panels: each slot template's slot, and each box (a section of class box) a template holds, a part's
    own template (data-template, which the shell lends through shell.template) among them."""
    def __init__(self, html):
        super().__init__(); self.slot, self.slots, self.boxes = None, [], []
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'template':
            self.slot = a.get('data-slot')
            if 'data-template' not in a:
                self.slots.append(self.slot)
        elif tag == 'section' and 'box' in (a.get('class') or '').split():
            self.boxes.append((self.slot, a.get('id')))


# the slots inside the shell's own left-bar boxes, and the slots elsewhere on the page, the Open Image dialog's own browser's
# among them (req/shell/study/parts)
BOX_SLOTS = {'summary', 'tasks'}
PAGE_SLOTS = {'toolbar-end', 'view-top', 'docked', 'body', 'image-browser'}


def test_a_docked_panel_names_its_corner():
    """req/shell/image/screen-layers: nothing of a study floats over the image but the panels it docks, each naming one of
    the four corners the shell keeps; the slot that let a study place anything there is gone."""
    from html.parser import HTMLParser
    corners = {'top-left', 'bottom-left', 'top-right', 'bottom-right'}

    class Docked(HTMLParser):
        def __init__(self):
            super().__init__(); self.depth = None; self.tops = []

        def handle_starttag(self, tag, attrs):
            a = dict(attrs)
            if tag == 'template':
                self.depth = 0 if a.get('data-slot') == 'docked' else None
                return
            if self.depth is None:
                return
            if self.depth == 0:
                self.tops.append((tag, a.get('data-dock')))
            if tag not in ('br', 'img', 'input', 'hr', 'meta', 'link'):
                self.depth += 1

        def handle_endtag(self, tag):
            if tag == 'template':
                self.depth = None
            elif self.depth:
                self.depth -= 1

    for study in sorted(os.path.dirname(s) for s in STUDIES):
        for html in glob.glob(os.path.join(study, 'web', '*.html')):
            text = open(html, encoding='utf8').read()
            assert 'data-slot="over-image"' not in text, f'{html}: the over-image slot is retired; dock a panel instead'
            d = Docked(); d.feed(text)
            for tag, corner in d.tops:
                assert corner in corners, f'{html}: a docked <{tag}> names one of {sorted(corners)}, not {corner!r}'


def test_the_left_bar_is_the_shells_and_a_study_fills_its_boxes():
    """req/shell/left-bar/shells: the shell lays out the left bar, its three boxes Load, Analysis and Summary; a study adds
    no box anywhere, only its parts inside the shell's boxes (its tasks in Analysis, its summary in Summary) and the
    page's other slots."""
    page = open(os.path.join(WEB, 'index.html'), encoding='utf8').read()
    left = page[page.index('<aside id="left">'):page.index('</aside>', page.index('<aside id="left">'))]
    boxes = re.findall(r'<section class="box foldable[^"]*" id="([\w-]+)"', left)
    assert boxes == ['image-box', 'analysis-box', 'summary-box'], f'the left bar\'s boxes are {boxes}'
    for bid, slots in (('analysis-box', ('tasks',)), ('summary-box', ('summary',))):
        m = re.search(rf'<section class="box foldable[^"]*" id="{bid}"[^>]*>(.*?)</section>', left, re.S)
        for slot in slots:
            assert f'data-slot-for="{slot}"' in m.group(1), f'{bid} holds the study\'s {slot} slot'
    assert 'data-slot-for="left"' not in page, 'the left bar has no slot of its own for a study\'s boxes'
    seen = 0
    for path in STUDIES:
        m = manifest(path)
        # a panel in a frame of its own fills the slot it is named for
        framed = set(m.get('panels', {}))
        seen += len(framed)
        # its image browser's place is in the Open Image dialog
        assert framed <= BOX_SLOTS | {'browser'}, f"{m['id']} has panels no place of the shell's holds: {framed - BOX_SLOTS}"
        if not build.web_files(os.path.dirname(path), 'panels'):
            continue
        p = Panels(panels_html(m, os.path.dirname(path)))
        seen += len(p.slots)
        assert set(p.slots) <= BOX_SLOTS | PAGE_SLOTS, f"{m['id']} fills slots the shell has not: {set(p.slots) - BOX_SLOTS - PAGE_SLOTS}"
        assert not p.boxes, f"{m['id']} adds boxes of its own: {p.boxes}"
    assert seen >= 9, f'read only {seen} templates: the sweep is not finding them all'


def test_the_shell_lists_the_ground_truth_tasks_and_their_submit():
    """req/shell/ground-truth/tasks, req/shell/views/second: a study draws no task rows, progress bar or Submit Ground
    Truth of its own, names no submit button, marks no item view as only viewing, and never turns the item view's
    switch on or off; the shell has no Tasks view."""
    page = open(os.path.join(WEB, 'index.html'), encoding='utf8').read()
    assert 'id="tasks-bar"' not in page and 'tasks-end' not in page, 'the Tasks view is retired: no bar, no slot for it'
    seen = 0
    for path in STUDIES:
        m, base = manifest(path), os.path.dirname(path)
        assert 'button' not in (m.get('groundTruth') or {}), f"{m['id']}: Submit Ground Truth is the shell's"
        if build.web_files(os.path.dirname(path), 'panels'):
            html = panels_html(m, base)
            seen += 1
            for what in ('id="gt-tasks"', 'id="gt-bar"', 'data-viewing'):
                assert what not in html, f"{m['id']} draws {what}: the shell lists the tasks"
            assert not re.search(r'>[^<]*Submit ground truth', html, re.I), f"{m['id']} has a Submit Ground Truth of its own"
    assert seen >= 4


def test_the_header_offers_the_studies_each_visitor_may_see_by_title(tmp_path):
    """req/shell/study/visibility: the build's list holds every study under studies/, which of them a visitor is
    offered being the page's to decide from Drive's sharing (shell/study/members); one with no root is outside the
    stages, its stage null."""
    for sid, title in (('zeta', 'Zeta Counter'), ('alpha', 'Alpha Viewer'), ('mine', 'My Own')):
        os.makedirs(tmp_path / 'studies' / sid)
        root = dict(root='https://drive.google.com/drive/folders/1AbC-dEf_ghi?usp=sharing') if sid == 'alpha' else {}
        (tmp_path / 'studies' / sid / 'study.json').write_text(json.dumps(dict(title=title, **root)))
    icon = 'web/icon.svg'
    assert build.studies(str(tmp_path)) == [{'id': 'alpha', 'title': 'Alpha Viewer', 'stage': 'Setup', 'icon': icon, 
                                             'root': 'https://drive.google.com/drive/folders/1AbC-dEf_ghi?usp=sharing'},
                                            {'id': 'mine', 'title': 'My Own', 'icon': icon, 'stage': None},
                                            {'id': 'zeta', 'title': 'Zeta Counter', 'icon': icon, 'stage': None}]


@pytest.mark.parametrize('path', STUDIES, ids=lambda p: os.path.basename(os.path.dirname(p)))
def test_a_study_running_python_names_its_packages_and_wheels(path):
    """A study's python names both lists, [] for none: the page reads each of them for every study it lists."""
    py = manifest(path).get('python')
    if py is not None:
        assert isinstance(py.get('packages'), list) and isinstance(py.get('wheels'), list), 'python.packages and python.wheels: lists, [] for none'


@pytest.mark.parametrize('path', STUDIES, ids=lambda p: os.path.basename(os.path.dirname(p)))
def test_each_result_measure_has_a_key_of_its_own(path):
    """req/shell/study/settings: the settings file holds a measure's label under the measure's key, which the study.json keeps."""
    keys = [m.get('key') for m in (manifest(path).get('results') or {}).get('measures') or []]
    assert all(isinstance(k, str) and k for k in keys) and len(set(keys)) == len(keys), keys


def test_the_build_vendors_every_studys_wheels():
    assert set(build.wheels()) >= {w for p in STUDIES for w in manifest(p).get('python', {}).get('wheels', [])}


def test_the_runner_is_the_shells():
    """req/shell/processing/runner: the Analysis box's one Run algorithm button is the shell's; a study names the Python
    action of each step its algorithm runs, never a button, and its panels put nothing in the runner."""
    page = open(os.path.join(WEB, 'index.html'), encoding='utf8').read()
    box = re.search(r'<section class="box foldable[^"]*" id="analysis-box"[^>]*>(.*?)</section>', page, re.S).group(1)
    assert re.search(r'<button[^>]*\bid="run"', box), 'the Analysis box holds the shell\'s Run algorithm button'
    assert 'data-slot-for="processing"' not in page, 'the runner has no slot for a study to fill'
    assert len(STUDIES) >= 5, f'read only {len(STUDIES)} studies'
    actions = 0
    for path in STUDIES:
        m = manifest(path)
        for p in m['phases']:
            assert 'button' not in p, f"{m['id']} names a button for its step {p['key']}: the runner is the shell's"
        actions += sum(1 for p in m['phases'] if p.get('action'))
        if m.get('python') and m['phases']:
            assert any(p.get('action') for p in m['phases']), f"{m['id']} names no Python action for Run algorithm to call"
        if build.web_files(os.path.dirname(path), 'panels'):
            p = Panels(panels_html(m, os.path.dirname(path)))
            assert 'processing' not in p.slots, f"{m['id']} puts controls of its own in the runner"
    assert actions >= 4, f'only {actions} steps name an action: the sweep is not reading them'


MODEL_KINDS = {'toggle', 'choice', 'range', 'colour', 'group'}


def test_the_toolbar_menu_is_the_shells():
    """req/shell/image/toolbar: the toolbar has the shell's Model menu and no Show menu, the views being the keys
    legend's; a study puts no menu of its own there, and declares what Model holds as data."""
    page = open(os.path.join(WEB, 'index.html'), encoding='utf8').read()
    bar = page[page.index('<div class="toolbar">'):page.index('data-slot-for="toolbar-end"')]
    assert not re.search(r'\bid="show"', bar), 'the toolbar holds no Show menu: its views are the keys legend\'s'
    assert re.search(r'<details[^>]*\bid="model"', bar), 'the toolbar holds the shell\'s Model'

    def items(xs, where):
        for x in xs:
            assert x.get('kind') in MODEL_KINDS, f'{where}: {x} is not one of {MODEL_KINDS}'
            if x['kind'] == 'group':
                items(x['items'], where)
            else:
                assert re.fullmatch(r'[a-z][\w-]*', x.get('key', '')), f'{where}: {x} names no key'
                assert x.get('label') or x.get('title'), f'{where}: {x} has no name, a label or a tooltip'
            if x['kind'] == 'choice':
                assert x['options'] and all(o.get('value') and o.get('label') for o in x['options']), f'{where}: {x}'
    declared = 0
    for path in STUDIES:
        m = manifest(path)
        declared += len(m.get('modelMenu', []))
        items(m.get('modelMenu', []), m['id'])
        if build.web_files(os.path.dirname(path), 'panels'):
            html = panels_html(m, os.path.dirname(path))
            for t in re.findall(r'<template data-slot="(?:toolbar|toolbar-end)">(.*?)</template>', html, re.S):
                assert '<details' not in t, f"{m['id']} puts a menu of its own in the toolbar"
    assert declared >= 3, f'only {declared} Model controls declared: the sweep is not reading them'


def test_the_areas_map_is_the_shells():
    """req/shell/ground-truth/area-map: the walk's areas show on the shell's minimap in every viewer; no study draws a map,
    a box or a picture of its own for them."""
    scripts = 0
    for path in STUDIES:
        m, base = manifest(path), os.path.dirname(path)
        if build.web_files(os.path.dirname(path), 'panels'):
            html = panels_html(m, base)
            assert 'mm-areas' not in html and 'mm-head' not in html, f"{m['id']} draws an areas map of its own"
        for js in glob.glob(os.path.join(base, 'web', '**', '*.js'), recursive=True):
            scripts += 1
            assert not re.search(r'\bareas\.map\(', open(js, encoding='utf8').read()), f'{js}: the shell draws the areas map'
    assert scripts >= 15, f'read only {scripts} study scripts'


def test_no_part_paints_while_downloading():
    """An image is drawn once it is read: the contract has no painter of its bytes as they arrive, and no study brings one."""
    scripts = [f for d in build.study_dirs() for f in glob.glob(os.path.join(d, 'web', '**', '*.js'), recursive=True)]
    assert len(scripts) >= 15, f'read only {len(scripts)} study scripts'
    named = [os.path.relpath(f, ROOT) for f in [os.path.join(WEB, 'study', 'study_contract.d.ts'), *scripts]
             if re.search(r'\bPainter\b|\bpainter\s*[:(?]', open(f, encoding='utf8').read())]
    assert not named, f'a painter of the bytes as they arrive: {named}'


def test_no_part_orders_an_images_channels():
    """req/shell/image/open: an image's channels stay as its file has them: no study has a part that orders them."""
    pages = [f for d in build.study_dirs() for f in glob.glob(os.path.join(d, 'web', '*.js'))]
    assert len(pages) >= 5, f'read only {len(pages)} study page modules'
    named = [os.path.relpath(f, ROOT) for f in [os.path.join(WEB, 'study', 'study_contract.d.ts'), *pages]
             if 'channel-display' in open(f, encoding='utf8').read()]
    assert not named, f'a channel display still: {named}'


HISTORY_COUNTS = ('cycles', 'tokens', 'owner_prompts', 'options', 'images_tagged')
LOCKED_METRICS = {'precision', 'recall', 'f1', 'F1'}


def history_of(path):
    """A study's manifest, folder and the keys its list of algorithms names; None for a study that lists none."""
    m, base = manifest(path), os.path.dirname(path)
    if 'algorithms' not in m:
        return None
    keys = [a['key'] for a in json.load(open(os.path.join(base, m['algorithms']['list'])))]
    return m, base, keys


def history_date_problem(entry):
    """Why an entry's date is wrong, or None: the key is always there, a day or null where nobody dated the version."""
    if 'date' not in entry:
        return f"{entry.get('key')}: the date is present, null where nobody dated the version"
    d = entry['date']
    if d is not None and not (isinstance(d, str) and re.fullmatch(r'\d{4}-\d{2}-\d{2}', d)):
        return f"{entry.get('key')}: the date is a day or null, not {d!r}"
    return None


def test_a_history_date_is_a_day_or_null_and_never_missing():
    """req/setup/algorithm/history: unknown stays unknown."""
    assert history_date_problem({'key': 'a', 'date': '2026-12-09'}) is None
    assert history_date_problem({'key': 'a', 'date': None}) is None
    assert history_date_problem({'key': 'a'})
    assert history_date_problem({'key': 'a', 'date': ''})
    assert history_date_problem({'key': 'a', 'date': '09/12/2026'})


@pytest.mark.parametrize('path', STUDIES, ids=lambda p: os.path.basename(os.path.dirname(p)))
def test_a_study_listing_algorithms_keeps_their_development_history(path):
    """req/setup/algorithm/history: the file is where the layout puts it, in its format, with the current algorithm's and
    the scorer's pseudocode, each at most ten lines, and a list of versions."""
    got = history_of(path)
    if got is None:
        return
    m, base, keys = got
    assert m['algorithms'].get('history') == 'web/development_history.json', f"{m['id']}: the layout names the history"
    doc = json.load(open(os.path.join(base, m['algorithms']['history'])))
    assert doc['format'] == 'rauntruth-development-history/1', doc.get('format')
    for part in ('algorithm', 'scorer'):
        text = doc['pseudocode'][part]
        assert isinstance(text, str) and 0 < len(text.strip().splitlines()) <= 10, f"{m['id']}: pseudocode.{part}"
    assert isinstance(doc['versions'], list) and doc['versions']


@pytest.mark.parametrize('path', STUDIES, ids=lambda p: os.path.basename(os.path.dirname(p)))
def test_every_listed_algorithm_has_a_history_entry_with_every_count_present(path):
    """req/setup/algorithm/history: one entry per version, with its key, date, idea and the five counts, each a number or
    null, the key always there; a count nobody recorded is null, never 0."""
    got = history_of(path)
    if got is None:
        return
    m, base, keys = got
    versions = json.load(open(os.path.join(base, 'web', 'development_history.json')))['versions']
    by_key = {v['key']: v for v in versions}
    assert len(by_key) == len(versions), 'one entry per version'
    assert set(keys) <= set(by_key), f"{m['id']}: no history entry for {sorted(set(keys) - set(by_key))}"
    dates = [v['date'] for v in versions if v.get('date')]
    assert dates == sorted(dates, reverse=True), f"{m['id']}: the entries stand newest first: {dates}"
    for v in versions:
        assert history_date_problem(v) is None, history_date_problem(v)
        assert all(isinstance(v.get(k), str) and v[k] for k in ('key', 'idea')), v
        for c in HISTORY_COUNTS:
            assert c in v, f"{v['key']}: the count {c} is present, null where nobody recorded it"
            assert v[c] is None or (isinstance(v[c], int) and not isinstance(v[c], bool) and v[c] >= 0), (v['key'], c, v[c])


@pytest.mark.parametrize('path', STUDIES, ids=lambda p: os.path.basename(os.path.dirname(p)))
def test_a_history_entry_holds_no_metric_against_locked_models(path):
    """req/setup/algorithm/history: precision, recall and F1 against the owner's locked models are the metrics file's;
    the lab's own grade, with what judged it, may stand."""
    got = history_of(path)
    if got is None:
        return
    m, base, keys = got
    for v in json.load(open(os.path.join(base, 'web', 'development_history.json')))['versions']:
        assert not LOCKED_METRICS & set(v), f"{v['key']}: {sorted(LOCKED_METRICS & set(v))} belong to the metrics file"
        if 'lab_grade' in v:
            assert set(v['lab_grade']) == {'f1', 'judged_by'}, v['lab_grade']


def test_every_format_a_study_accepts_has_a_drawn_sample():
    # each kind of file a study opens is opened, drawn, by test_every_format_page.py, or is
    # named undrawn with why: a new study or a new format cannot skip it
    import study_samples
    accepted = {e.strip().lower() for p in STUDIES for e in (manifest(p).get('files', {}).get('accept') or '').split(',') if e.strip()}
    assert len(accepted) >= 4, accepted
    missing = sorted(e for e in accepted if not study_samples.drawable(e) and e not in study_samples.UNDRAWN)
    assert not missing, f'no drawn sample of {missing}: add a drawer to study_samples.py, or name it in UNDRAWN with why'
