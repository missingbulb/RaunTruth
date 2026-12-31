"""The shell's states (req/checks/shell-states): from the element tree and its rules
(dev/requirements/shell-states.json), with each study's own elements grafted in from its states.json
(req/checks/spec-layout), every state the paths reach and what each element shows there: the browser test's
expectations, computed as the tests run and written nowhere. The shell's paths open the study it names; a study's own
paths open it, and are kept apart (req/checks/shell-states/per-study).

    python3 dev/tools/build/shell_states.py          # exit 1, naming them, when the rules leave a case unchecked
    python3 dev/tools/build/shell_states.py --json   # print every study's expectations
"""
import copy
import glob
import json
import os
import re
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..')
RULES = os.path.join(ROOT, 'dev', 'requirements', 'shell-states.json')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build import study_dirs, study_layout, web_files

# what each action leaves changed; the browser test does the same action on the page
# an image coming in ends annotation mode: Start and Load are offered for it again (req/shell/annotate/choice)
ASK = {'annotating': False, 'route': 'none', 'edited': False, 'walked': False}
# a page opened afresh: no image, nothing chosen, no annotation mode
FRESH = {'image': 'none', 'stack': False, 'counted': False, 'imageLarge': False, 'selected': 'nothing', 'notice': False,
         'imageFits': True, 'hasDraft': False, **ASK}
ACTIONS = {
    'load': ('Load', {'image': 'local', 'stack': False, 'counted': False, 'imageLarge': False, **ASK}),
    'stack': ('Load a stack', {'image': 'local', 'stack': True, 'counted': False, 'imageLarge': False, **ASK}),
    # an image larger than the view, which opens below 100% (req/shell/image/opens-fitted)
    'large': ('Load a large image', {'image': 'local', 'imageLarge': True, 'stack': False, 'counted': False, **ASK}),
    # the study's first step run: by Start and Run where nothing was started yet, which shows the runner (req/shell/analysis/start)
    'count': ('Count', lambda s: {'counted': True, 'route': 'scratch' if s['route'] == 'none' else s['route']}),
    # how the image open gets its analysis (req/shell/annotate/choice): the study opens afresh on the same image in
    # annotation mode, from Start and Run, which presses the first step of a study that has one such step
    # (req/shell/analysis/start), from the work this device kept, or from an Analysis File of the store; the store's
    # alone is first shown read-only
    'scratch': ('Start, and Run', lambda s: {'annotating': True, 'route': 'scratch', 'counted': s['runs'], 'edited': False, 'walked': False}),
    # Start New alone, the runner offered and the algorithm not run (req/shell/processing/runner)
    'new': ('Start New', {'annotating': True, 'route': 'scratch', 'counted': False, 'edited': False, 'walked': False}),
    'local': ('Continue local work', {'annotating': True, 'route': 'local', 'counted': False, 'edited': True, 'walked': False}),
    'viewdrive': ('Load an Analysis File', {'route': 'drive', 'annotating': False, 'counted': False, 'edited': False, 'walked': False}),
    'edit': ('Edit this analysis', {'annotating': True, 'route': 'drive', 'counted': False, 'edited': False, 'walked': False}),
    # the walk of the ground-truth tasks moved on from where it opened, by a sideways swipe over the image
    'next': ('Swipe to the next', {'walked': True}),
    'draft': ('Save Draft', {'hasDraft': True, 'edited': True}),
    'folder': ('Folder', {'selected': 'folder'}),
    # an image chosen on Study Setup, which opens nothing there (req/setup/image)
    'image': ('Image', {'selected': 'image'}),
    'offline': ('Offline', {'online': False}),
    'online': ('Online', {'online': True}),
    'unload': ('Unload', {'image': 'none', 'stack': False, 'counted': False, 'imageLarge': False, **ASK}),
    # the study's images in its Drive folder, the one a user of a study that opens none from the computer takes
    'drive': ('Load from Drive', {'image': 'original', 'stack': False, 'counted': False, 'imageLarge': False, **ASK}),
    # Study Setup, the study's other page, from the avatar's menu and back (req/setup/page): each opens its page afresh, with no image
    'data': ('Open Study Setup', {'managing': True, **FRESH}),
    'leave': ('Leave Study Setup', {'managing': False, **FRESH}),
    # to another study and Back to this one, which opens afresh, with no image
    'restudy': ('Away and back', {'image': 'none', 'stack': False, 'counted': False, 'imageLarge': False, **ASK}),
    'ok': ('OK', {'notice': False}),
    'zoom': ('Zoom in', {'imageFits': False}),
}
# the actions after which the study has opened afresh on the same image
AFRESH = ('scratch', 'new', 'local', 'edit')
START = {'image': 'none', 'counted': False, 'selected': 'nothing', 'online': True, 'stack': False,
         'notice': False, 'imageFits': True, 'imageLarge': False, 'managing': False, 'annotating': False, 'route': 'none',
         'hasDraft': False, 'maySave': False, 'edited': False, 'owns': False, 'walked': False}
STATES = ('shown', 'disabled', 'held', 'folded', 'hidden')
# what the page shows of an element, as the browser reads it: on (shown, usable, a box open), off (shown, disabled),
# held (shown, saying it needs the internet, req/shell/offline/default), folded (a box shown folded), gone (not
# shown); unchecked where the case is undecided. What a held element holds keeps its own state.
SEEN = {'shown': 'on', 'disabled': 'off', 'held': 'held', 'folded': 'folded', 'hidden': 'gone', 'under-hidden': 'gone',
        'in-folded': 'gone'}


def derived(s):
    """What the rules may name besides the vars: the study makes ground truth for this user, and the image carries a model:
    the algorithm's run, an annotation loaded, or the study's empty model Start New puts on it; never for a study that keeps
    no GT actions (req/shell/image/keys)."""
    return {**s, 'makesTruth': s['annotating'] and s['stage'] in ANNOTATING,
            'hasModel': s['keepsLog'] and (s['counted'] or s['route'] in ('scratch', 'local', 'drive'))}


def nodes(tree, parent=None, depth=0):
    for n in tree:
        yield n, parent, depth
        yield from nodes(n.get('children', []), n, depth + 1)


def check_rules(rules, tree, roots, paths):
    names = set(rules['vars']) | {'makesTruth', 'hasModel'}
    seen = set()
    for n, _, _ in nodes(tree):
        assert n['name'] not in seen, f"two elements named {n['name']!r}"
        seen.add(n['name'])
        assert n.get('req', '').startswith('req/'), f"{n['name']} names no requirement"
        for case in n.get('rule', []):
            assert case['is'] in STATES, f"{n['name']}: {case['is']!r} is not a state"
            assert case.get('approval', 'owner') in ('owner', 'tentative', 'undecided'), n['name']
            for k, vs in case.get('when', {}).items():
                assert k in names, f"{n['name']}: no var {k!r}"
                allowed = rules['vars'].get(k, [False, True])
                assert all(v in allowed for v in vs), f"{n['name']}: {k} is never {vs}"
    for name, root in roots.items():
        for k, v in root.items():
            assert k in rules['vars'] and v in rules['vars'][k], f"root {name!r}: {k} is never {v!r}"
    for p in paths:
        assert p['root'] in roots, f"no root {p['root']!r}"
        assert all(a in ACTIONS for a in p['actions']), f"an action unknown on {p['root']}: {p['actions']}"


def facts(study):
    """What the study itself says, from its study.json, the settings its states.json opens it with, and its panels: whether it opens images from the computer,
    has steps of its own after Load,
    shows a z-stack in 3D (req/shell/viewer-3d), offers the summary's mask (req/shell/summary/mask), walks its ground
    truth by areas (req/shell/ground-truth/areas), names an article (req/shell/study/article), and has an algorithm
    for the shell's Run algorithm to run, which Start presses (req/shell/processing/runner), and declares controls for the
    toolbar's Model menu (req/shell/image/toolbar); and which of its panels the page frames (req/shell/study/sandbox/panels)."""
    d, own = study['study'], study.get('settings') or {}
    return {'fromComputer': 'local' in d['files']['from'], 'hasSteps': bool(d['phases']),
            'shows3d': study.get('opens3d', False), 'masks': (d.get('summary') or {}).get('mask') is True,
            'walksAreas': 'areas' in (own.get('groundTruth') or {}), 'namesArticle': bool(own.get('article')), 'keepsLog': 'actions' in (d.get('groundTruth') or {}),
            'runs': any(ph.get('action') for ph in d['phases']), 'declaresModel': bool(d.get('modelMenu')),
            'framesTasks': 'tasks' in (d.get('panels') or {}), 'framesSummary': 'summary' in (d.get('panels') or {})}


def walk(study, roots, paths):
    """Each path, as [(label, state)], the root's state first and then one after each action."""
    out = []
    for p in paths:
        s = {**START, **facts(study), **roots[p['root']]}
        states = [('Start', dict(s))]
        for a in p['actions']:
            label, change = ACTIONS[a]
            s = {**s, **(change(s) if callable(change) else change)}
            # an image from the computer, open for whoever annotates, is told it cannot be submitted
            # (req/shell/extractions/save); the study opening afresh in annotation mode tells it again
            if a in ('load', 'large', 'stack', 'drive', 'unload', 'restudy') or a in AFRESH:
                s['notice'] = derived(s)['makesTruth'] and s['image'] == 'local'
            states.append((label, dict(s)))
        out.append((p, states))
    return out


# the stages whose users may annotate: those the stage table opens annotating in (web/shell/stages.js)
ANNOTATING = ('Setup', 'Develop', 'Analyze')
DEFAULT = -1  # an element's own state when none of its cases matches: as its parent shows


def own(n, s):
    """The element's own state here: the first case matching, as (state, approval, req, which case, or DEFAULT)."""
    d = derived(s)
    for i, case in enumerate(n.get('rule', [])):
        if all(d[k] in vs for k, vs in case.get('when', {}).items()):
            return case['is'], case.get('approval', 'owner'), case.get('req', n['req']), i
    return 'shown', 'owner', n['req'], DEFAULT


def cells(tree, s, used, seen, key, unfolded=False):
    """{name: (state, approval)} for every element: its own state, unless a parent hidden or folded hides it. used
    gains (element, case) for each case deciding here; seen, those of them the browser can see decide, no parent
    hiding the element and the case not undecided. unfolded: as though every folded box were open."""
    out = {}
    for n, parent, _ in nodes(tree):
        state, approval, _, case = own(n, s)
        used.add((key(n), case))
        if parent is not None:
            up, up_approval = out[parent['name']]
            if up in ('hidden', 'under-hidden'):
                state, approval = 'under-hidden', up_approval
            elif up in ('folded', 'in-folded') and not unfolded:
                state, approval = 'in-folded', up_approval
        if state not in ('under-hidden', 'in-folded') and approval != 'undecided':
            seen.add((key(n), case))
        out[n['name']] = (state, approval)
    return out


def cases(n):
    """The cases an element can be decided by: each of its own, and its default unless a case always matches."""
    rule = n.get('rule', [])
    return list(range(len(rule))) + ([] if any(not c.get('when') for c in rule) else [DEFAULT])


def build(rules, studies):
    """studies: {id: its states.json, and its study.json as 'study'}. The shell's paths open rules['study'], each
    study's own paths open it; every study walked has the shell's tree with its grafts. Gives ({id: expectations}
    for the shell's study and each study walking paths of its own, the gaps over them all)."""
    shell = {n['name'] for n, _, _ in nodes(rules['tree'])}
    walked = [(rules['study'], rules['roots'], rules['paths'])] + [
        (i, st.get('roots', {}), st['paths']) for i, st in sorted(studies.items()) if st.get('paths')]
    used, seen, trees, paths, every = set(), set(), {}, [], []
    shows, steady, unwalked, soft, reached, acted = {}, set(), set(), set(), set(), set()
    for i, roots, ps in walked:
        tree = trees.get(i) or graft(copy.deepcopy(rules), studies[i])['tree']
        check_rules(rules, tree, roots, ps)
        # an element differing in the study has its cases counted as the study's
        own = set(studies[i].get('differ', {}))
        key = lambda n, i=i, own=own: n['name'] if n['name'] in shell and n['name'] not in own else f"{i}: {n['name']}"
        if i not in trees:
            trees[i] = tree
            every += [(key(n), k) for n, _, _ in nodes(tree) for k in cases(n)]
            steady |= {key(n) for n, _, _ in nodes(tree) if n.get('steady')}
            # an element marked unwalked: what it holds is unwalked with it, and so are its own cases no state shows
            off = set()
            for n, parent, _ in nodes(tree):
                if parent is not None and (parent.get('unwalked') or parent['name'] in off):
                    off.add(n['name'])
            unwalked |= {(key(n), k) for n, _, _ in nodes(tree) for k in cases(n)
                         if n['name'] in off or (k != DEFAULT and n['rule'][k].get('unwalked'))}
            soft |= {(key(n), k) for n, _, _ in nodes(tree) for k in cases(n) if n.get('unwalked')}
            # nothing checks an undecided case: the matrix lists it
            soft |= {(key(n), k) for n, _, _ in nodes(tree) for k in cases(n) if k != DEFAULT and n['rule'][k].get('approval') == 'undecided'}
        for p, states in walk(studies[i], roots, ps):
            acted |= set(p['actions'])
            reached |= {(k, json.dumps(v)) for _, s in states for k, v in s.items()}
            rows = [(label, cells(tree, s, used, seen, key)) for label, s in states]
            for n, _, _ in nodes(tree):
                shows.setdefault(key(n), set()).update(SEEN[c[n['name']][0]] for _, c in rows if c[n['name']][1] != 'undecided')
            paths.append({'study': i, 'root': p['root'], 'stage': roots[p['root']]['stage'],
                          'signedIn': roots[p['root']]['signedIn'], 'maySave': roots[p['root']].get('maySave', False),
                          'actions': p['actions'], 'settings': studies[i].get('settings') or {},
                          'states': [{'label': label, 'expect': {k: (None if a == 'undecided' else SEEN[v]) for k, (v, a) in c.items()},
                                      # the elements a case not the owner's decides, where the browser sees it decide
                                      'unapproved': {k: a for k, (v, a) in c.items() if a != 'owner' and v not in ('under-hidden', 'in-folded')},
                                      # and those it decides inside a folded box, seen once the box is unfolded
                                      'folded': {k: a for k, (v, a) in cells(tree, s, set(), set(), key, True).items()
                                                 if a != 'owner' and v != 'under-hidden' and c[k][0] == 'in-folded'}}
                                     for (label, c), (_, s) in zip(rows, states)]})
    every = list(dict.fromkeys(every))
    case = lambda k: 'its default' if k == DEFAULT else f'case {k + 1}'
    names = list(dict.fromkeys(name for name, _ in every))
    gaps = {
        'cases no state reaches': [f"{name}, {case(k)}" for name, k in every if (name, k) not in used],
        # a case the browser never sees decide checks nothing: a parent hides the element wherever it decides; one
        # marked unwalked says why no path shows it
        'cases decided only where a parent hides the element, and not marked unwalked': [
            f"{name}, {case(k)}" for name, k in every if (name, k) in used and (name, k) not in seen and (name, k) not in unwalked | soft],
        'cases marked unwalked that a state shows': [f"{name}, {case(k)}" for name, k in every if (name, k) in seen and (name, k) in unwalked],
        # an element showing the same in every state checks only that it is there: one marked steady says why it never changes
        'elements every state shows the same, and not marked steady': [
            n for n in names if len(shows[n]) < 2 and n not in steady and not all((n, k) in unwalked | soft for m, k in every if m == n)],
        'elements marked steady that states show differently': [n for n in names if len(shows[n]) > 1 and n in steady],
        'actions no path takes': [a for a in ACTIONS if a not in acted],
        'values of the vars no state has': [f"{k} {json.dumps(v)}" for k, vs in rules['vars'].items() for v in vs
                                            if (k, json.dumps(v)) not in reached],
    }
    elements = {i: [{'name': n['name'], 'select': n['select'], 'control': bool(n.get('control')), 'box': bool(n.get('box')),
                     'parent': parent['name'] if parent else None} for n, parent, _ in nodes(tree)] for i, tree in trees.items()}
    files = {i: {'elements': {i: elements[i]}, 'paths': [p for p in paths if p['study'] == i]} for i in trees}
    # req/shell/study/switch-in-place, once in the shell's study and in each study saying why it switches: after the
    # first of its longest paths
    switching = [rules['study']] + sorted(i for i, st in studies.items() if st.get('switch'))
    assert set(switching) <= set(files), f"no paths to switch from in {set(switching) - set(files)}"
    for f in (files[i] for i in switching):
        longest = max(range(len(f['paths'])), key=lambda k: (len(f['paths'][k]['actions']), -k))
        f['paths'][longest]['switch'] = True
    return files, {k: v for k, v in gaps.items() if v}


def graft(rules, study):
    """The rules with each of the study's grafts put in the tree: under the element it names, after the child it
    names, or first; and a shell element as the study's `differ` says it differs there: its rule, and why it is steady."""
    for name, fields in study.get('differ', {}).items():
        el = [n for n, _, _ in nodes(rules['tree']) if n['name'] == name]
        assert el, f"no element {name!r} to differ"
        assert set(fields) <= {'rule', 'steady', 'unwalked'}, f"{name}: a study's element differs in its rule alone"
        # a rule of the study's own says for itself whether it is steady there
        if 'rule' in fields and 'steady' not in fields:
            el[0].pop('steady', None)
        el[0].update(fields)
    for g in study.get('grafts', []):
        under = [n for n, _, _ in nodes(rules['tree']) if n['name'] == g['under']]
        assert under, f"no element {g['under']!r} to graft under"
        children = under[0].setdefault('children', [])
        at = 0
        if 'after' in g:
            names = [c['name'] for c in children]
            assert g['after'] in names, f"{g['under']} holds no {g['after']!r}"
            at = names.index(g['after']) + 1
        children[at:at] = g['tree']
    return rules


def opens3d(d):
    """Whether the study opens a stack in 3D (req/shell/study/viewer-choice): one of its layers draws there, or it has none,
    and its logic does not say otherwise."""
    said = [open(f, encoding='utf-8').read() for part in ('model-view-layer', 'model-edit-layer')
            for f in glob.glob(os.path.join(d, 'web', part, '*.js'))]
    logic = os.path.join(d, 'web', 'logic.js')
    if os.path.isfile(logic) and re.search(r'^export const on3d = false;', open(logic, encoding='utf-8').read(), re.M):
        return False
    return not said or any(re.search(r'^export const on3d = true;', t, re.M) for t in said)


def load():
    """(the shell's rules, {id: what each study's states.json says, with its study.json as 'study' and its
    panels' HTML as 'panels'})."""
    with open(RULES, encoding='utf-8') as f:
        rules = json.load(f)
    studies = {}
    for d in study_dirs():
        if not os.path.exists(os.path.join(d, 'states.json')):
            continue
        i = os.path.basename(d)
        with open(os.path.join(d, 'states.json'), encoding='utf-8') as f, \
                open(os.path.join(d, 'study.json'), encoding='utf-8') as g:
            studies[i] = {**json.load(f), 'study': study_layout.complete(json.load(g), d), 'dir': d}
        studies[i]['opens3d'] = opens3d(d)
        panels = web_files(d, 'panels')
        if panels:
            studies[i]['panels'] = ''.join(open(os.path.join(d, f), encoding='utf-8').read() for f in panels)
    return rules, studies


def expectations():
    """{id: its expectations}: the shell's study's first, then each study walking paths of its own."""
    rules, studies = load()
    files, gaps = build(rules, studies)
    assert not gaps, f'the rules leave a case unchecked: {gaps}'
    return {rules['study']: files[rules['study']], **{i: f for i, f in files.items() if i != rules['study']}}


def main(argv):
    files, gaps = build(*load())
    for kind, what in gaps.items():
        print(f'{kind}: ' + '; '.join(what))
    if gaps:
        return 1
    if '--json' in argv:
        print(json.dumps(files, ensure_ascii=False))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
