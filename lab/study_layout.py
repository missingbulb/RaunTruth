"""Where a study keeps the files found by name (req/shell/study/layout): its study.json names none of them, and its id is
its folder's name. The names are web/storage/study_layout.json's, which the page reads too (web/storage/study_layout.js)."""
import json
import os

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
    """m, a study's study.json, with what its folder fixes filled in: its id, icon, poster and page module, and for a study
    that runs Python, where its Python, its algorithms and its ground truth's actions are."""
    sid = os.path.basename(os.path.normpath(folder))
    out = {**m, **defaulted(m), 'id': sid, 'icon': LAYOUT['icon'], 'poster': LAYOUT['poster'], 'page': LAYOUT['page'].replace('{id}', sid)}
    if m.get('python'):
        out['python'] = {'wheels': [], **m['python'], 'paths': LAYOUT['python']['paths']}
        out['algorithms'] = LAYOUT['algorithms']
        out['groundTruth'] = {**(m.get('groundTruth') or {}), 'actions': LAYOUT['truthActions']}
    return out


def read(folder):
    """The study.json in folder, completed."""
    return complete(json.load(open(os.path.join(folder, 'study.json'), encoding='utf-8')), folder)
