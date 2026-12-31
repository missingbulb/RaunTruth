"""Where a study keeps the files found by name (req/shell/study/layout): its study.json names none of them, and its id is
its folder's name. The names are web/storage/study_layout.json's, which the page reads too (web/storage/study_layout.js)."""
import glob
import json
import os
import re
import xml.etree.ElementTree as ET

LAYOUT = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web', 'storage', 'study_layout.json')))


def defaulted(m):
    """What the shell fills in where a study's study.json says nothing (req/shell/study/defaults)."""
    def menu(c):
        return {'on': True, **c} if c.get('kind') == 'toggle' else {**c, 'items': [menu(x) for x in c['items']]} if 'items' in c else c
    out = {
        'phases': m['phases'] if 'phases' in m else LAYOUT['defaults']['phases'] if m.get('python') else [],
        'files': {'from': LAYOUT['defaults']['from']['rooted' if m.get('root') else 'rootless'], **(m.get('files') or {})},
        'summary': {'mask': False, **(m.get('summary') or {})},
    }
    if 'actions' in m:
        out['actions'] = [{'kind': 'press', 'legend': False, **a} for a in m['actions']]
    if 'modelMenu' in m:
        out['modelMenu'] = [menu(c) for c in m['modelMenu']]
    if 'tips' in m:
        out['tips'] = [{'needs': ['keyboard'], **t} if (t.get('retires') or {}).get('keys') else t for t in m['tips']]
    if 'results' in m:
        out['results'] = {**m['results'], 'measures': [x if 'path' in x else {'count': [x['key']], **x} for x in m['results']['measures']]}
    return out


def complete(m, folder):
    """m, a study's study.json, with what its folder fixes filled in: its id, icon, poster and, unless it says it has none, page module, the
    module of its logic where it says it has one, the files of each panel it says it has, and for a study that runs Python, where its Python, its algorithms and its ground truth's actions are."""
    sid = os.path.basename(os.path.normpath(folder))
    said = {k: v for k, v in m.items() if k != 'page'}
    out = {**said, **defaulted(m), 'id': sid, 'icon': LAYOUT['icon'], 'poster': LAYOUT['poster']}
    if m.get('page') is not False:
        out['page'] = LAYOUT['page'].replace('{id}', sid)
    if m.get('logic'):
        out['logic'] = LAYOUT['logic']
    if 'panels' in m:
        out['panels'] = {p: {k: f for k, f in LAYOUT['panels'][p].items() if k != 'style' or has.get('style')} for p, has in m['panels'].items()}
    if m.get('python'):
        out['python'] = {'wheels': [], **m['python'], 'paths': LAYOUT['python']['paths']}
        out['algorithms'] = LAYOUT['algorithms']
        out['groundTruth'] = {**(m.get('groundTruth') or {}), 'actions': LAYOUT['truthActions']}
    return out


def read(folder):
    """The study.json in folder, completed."""
    return complete(json.load(open(os.path.join(folder, 'study.json'), encoding='utf-8')), folder)


# a look a picture draws, by its CSS property (req/setup/settings/looks)
LOOK_USED = re.compile(r'var\(--look-([a-z0-9-]+?)(?:-w)?\)')


def look_owners(folder):
    """{key: [part]}: each look the study's part pictures draw as their own, with every part whose picture does; a
    drawing marked data-context, and all inside it, draws a look only around a part's own, and the ring's picture is
    no part's."""
    pattern = os.path.join(folder, LAYOUT['looks'])
    head, tail = pattern.split('{part}')
    owners = {}
    for f in sorted(glob.glob(head + '*' + tail)):
        if os.path.normpath(f) == os.path.normpath(os.path.join(folder, LAYOUT['ring'])):
            continue
        part = f[len(head):len(f) - len(tail)]
        own = set()

        def walk(e):
            if 'data-context' in e.attrib:
                return
            own.update(LOOK_USED.findall(' '.join(e.attrib.values())))
            for k in e:
                walk(k)
        walk(ET.parse(f).getroot())
        for key in own:
            owners.setdefault(key, []).append(part)
    return owners


def with_look_parts(m, folder):
    """m with each look that names no part given the one part whose picture draws it as its own, where there is one."""
    if not m.get('looks'):
        return m
    owners = look_owners(folder)
    def placed(look):
        found = owners.get(look['key'], [])
        return look if 'part' in look or len(found) != 1 else {**look, 'part': found[0]}
    return {**m, 'looks': [placed(look) for look in m['looks']]}
