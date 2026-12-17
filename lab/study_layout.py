"""Where a study keeps the files found by name (req/shell/study/layout): its study.json names none of them, and its id is
its folder's name. The names are web/storage/study_layout.json's, which the page reads too (web/storage/study_layout.js)."""
import json
import os

LAYOUT = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web', 'storage', 'study_layout.json')))


def complete(m, folder):
    """m, a study's study.json, with what its folder fixes filled in: its id, icon, poster and page module, and for a study
    that runs Python, where its Python, its algorithms and its ground truth's actions are."""
    sid = os.path.basename(os.path.normpath(folder))
    out = {**m, 'id': sid, 'icon': LAYOUT['icon'], 'poster': LAYOUT['poster'], 'page': LAYOUT['page'].replace('{id}', sid)}
    if m.get('python'):
        out['python'] = {**m['python'], 'paths': LAYOUT['python']['paths']}
        out['algorithms'] = LAYOUT['algorithms']
        out['groundTruth'] = {**(m.get('groundTruth') or {}), 'actions': LAYOUT['truthActions']}
    return out


def read(folder):
    """The study.json in folder, completed."""
    return complete(json.load(open(os.path.join(folder, 'study.json'), encoding='utf-8')), folder)
