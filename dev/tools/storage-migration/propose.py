"""The list of what the owner moves by hand in Drive to reach the storage of 2026-12-09 (req/shell/extractions/migration):
for each study, read by Claude itself from the study's settings file, its root's listing and the link-shared folders they name, the models to
move from the Analysis folder to their images' folders, the previews files to move from the Previews folder, the data
folders taggers need write access to, the images whose names repeat (to rename first), and what is left behind. It
changes nothing in Drive and prints names and paths only, never an id or an email address.

    python3 dev/tools/storage-migration/propose.py [STUDY ...]

A study's settings file is read by the id in RAUNTRUTH_STUDY_<STUDY>, as the lab reads it (req/lab/study-file); its root
is the one its study.json names.
"""
import argparse
import json
import os
import re
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', '..', '..', 'lab'))
import fetch

ANALYSIS, PREVIEWS_FOLDER = 'Analysis', 'Previews'
# the names a root's folders are found by where the settings file names none, lower-cased, as the page finds them
NAMES = dict(data=('data',), extractions=('analysis', 'extractions'), previews=('previews',))
ROOT_ID = re.compile(r'/folders/([^/?#]+)')
NEW_PREVIEWS = 'RaunTruth-previews.tiff'
# a data folder's previews file as it was named inside the folder before the Previews folder
OLD_PREVIEWS = 'rauntruth-previews.tiff'
MODEL = re.compile(r'^(.+)__([0-9a-f]{8})\.json$')
RUN = re.compile(r'^run_(.+?)__(.+)\.json$')
OLDER = re.compile(r'^(x_[0-9a-f]{16}|gt_.+@.+)\.json$')
EMAIL = re.compile(r'[^\s/@:]+@[^\s/@]+\.[A-Za-z]+')
MIN_ID = 8

stem = lambda name: re.sub(r'\.[^.]*$', '', name)
model_name = lambda image_name: f'{stem(image_name)}_model.json'


class Study:
    """What one study's storage said, collected as the list is built."""

    def __init__(self, name):
        self.name = name
        self.rename_first, self.moves, self.apart, self.left, self.cannot, self.write = [], [], [], [], [], []
        self.ids = set()
        self.root = None

    def child(self, kind):
        """The id of the root's folder of that kind, by its name; None where the root holds none or was not listed."""
        return next((e['id'] for e in self.root or [] if e.get('folder') and e['name'].lower() in NAMES[kind]), None)

    def note(self, *ids):
        self.ids.update(i for i in ids if isinstance(i, str))


def walk(transport, study, folder, path, tree):
    """The listing of a folder and, below it, of every subfolder: tree[id] = (path, entries). A folder that cannot be
    listed is named in study.cannot with what it stops."""
    try:
        entries = transport.listing(folder)
    except Exception as e:
        study.cannot.append((path, str(e) if isinstance(e, fetch.CannotList) else f'{type(e).__name__}'))
        return
    tree[folder] = (path, entries)
    for e in entries:
        study.note(e['id'])
        if e.get('folder'):
            walk(transport, study, e['id'], path + [e['name']], tree)


def data_tree(transport, study, sf):
    doc, index = sf.doc, sf.index
    named = {f['id']: f['name'] for f in index.get('folders') or [] if isinstance(f, dict) and f.get('id') and f.get('name')}
    listed = [i for i in doc.get('folders') or [] if isinstance(i, str)] or [i for i in [doc.get('data'), study.child('data')] if isinstance(i, str)][:1]
    if not listed and study.root is not None:
        study.cannot.append(('Data', 'the settings file names no data folder and the root holds none of that name, so no image\'s folder could be read'))
    tree = {}
    for n, fid in enumerate(listed, 1):
        study.note(fid)
        name = named.get(fid) or f'data folder {n}'
        study.write.append(name)
        walk(transport, study, fid, [name], tree)
    return tree


def held_images(sf, tree, study):
    """The index's images with a SHA-256 that its folder's listing, where there is one, still holds."""
    out = []
    for i in sf.index_images():
        study.note(i['id'], i.get('folder'))
        if not isinstance(i.get('sha'), str):
            continue
        listing = tree.get(i.get('folder'))
        out.append(dict(i, held=listing is None or any(e['id'] == i['id'] for e in listing[1])))
    return out


def where(i):
    return '/'.join(list(i.get('path') or []))


def apart_by(i):
    """What tells one image of a repeated name from another in Drive: its size and its SHA-256's start, as far as the index holds them."""
    facts = ([f'{i["size"]} bytes'] if isinstance(i.get('size'), int) else []) + [f'SHA-256 {i["sha"][:8]}']
    return f' ({", ".join(facts)})'


def repeated(images):
    seen = {}
    for i in images:
        seen.setdefault((i.get('folder'), stem(i['name'])), []).append(i)
    return {k: v for k, v in seen.items() if len(v) > 1}


def propose_models(transport, study, sf, images, tree):
    folder = sf.doc.get('extractions') if isinstance(sf.doc.get('extractions'), str) else study.child('extractions')
    if not folder:
        return
    study.note(folder)
    try:
        entries = transport.listing(folder)
    except Exception as e:
        study.cannot.append((ANALYSIS, f'{e if isinstance(e, fetch.CannotList) else type(e).__name__}; so no model could be proposed'))
        return
    shared = repeated([i for i in images if i['held']])
    repeats = {i['id']: (k, v) for k, v in shared.items() for i in v}
    found = {}
    for e in sorted(entries, key=lambda e: e['name']):
        study.note(e['id'])
        n, label = e['name'], f"{ANALYSIS}/{e['name']}"
        if e.get('folder'):
            study.left.append(f'{label}/: a folder, not read: Runs, Earlier, or an image\'s subfolder of before')
        elif RUN.match(n):
            study.left.append(f'{label}: a batch run\'s record, not read')
        elif n.endswith('.needs_gt'):
            study.left.append(f'{label}: a Needs GT marker')
        elif OLDER.match(n):
            study.left.append(f'{label}: a person\'s file of before, not read')
        elif not MODEL.match(n):
            study.left.append(f'{label}: not a model, not read')
        else:
            stem_, sha8 = MODEL.match(n).groups()
            same = [i for i in images if i['sha'].lower().startswith(sha8)]
            near = [i for i in same if stem(i['name']) == stem_] or same
            if not near:
                study.apart.append(f'{label}: no image of the index has a SHA-256 starting {sha8}')
            elif len(near) > 1:
                study.apart.append(f'{label}: more than one image fits it ({", ".join(sorted(where(i) + "/" + i["name"] for i in near))})')
            elif not near[0]['held']:
                study.apart.append(f'{label}: its image, {where(near[0])}/{near[0]["name"]}, is in the index but not in its folder\'s listing')
            elif near[0]['id'] in repeats:
                study.apart.append(f'{label}: its image\'s name repeats in {where(near[0])}, so the model would be shared; rename the images first')
            else:
                found.setdefault(near[0]['id'], []).append((label, near[0]))
    for found_for, rows in sorted(found.items()):
        image = rows[0][1]
        dest = tree.get(image.get('folder'))
        new = model_name(image['name'])
        if len(rows) > 1:
            study.apart.append(f'{", ".join(r[0] for r in rows)}: models of one image ({where(image)}/{image["name"]}), the owner picks which to move')
        elif dest and any(e['name'] == new for e in dest[1]):
            study.apart.append(f'{rows[0][0]}: {where(image)} already holds {new}')
        else:
            study.moves.append(f'{rows[0][0]}: move to {where(image)}, rename {new}')


def propose_previews(transport, study, tree):
    folder, entries = study.child('previews'), []
    if folder:
        try:
            entries = transport.listing(folder)
        except Exception as e:
            study.cannot.append((PREVIEWS_FOLDER, f'{e if isinstance(e, fetch.CannotList) else type(e).__name__}; so no previews file could be proposed'))
    replaced = set()
    for e in sorted(entries, key=lambda e: e['name']):
        study.note(e['id'])
        base = stem(e['name'])
        if e.get('folder') or base not in tree:
            study.left.append(f'{PREVIEWS_FOLDER}/: a {"folder" if e.get("folder") else "file"} named for no data folder of this study, not read')
            continue
        path, held = tree[base]
        place = '/'.join(path)
        if any(h['name'] == NEW_PREVIEWS for h in held):
            study.apart.append(f'{PREVIEWS_FOLDER}: the file for {place}: {place} already holds {NEW_PREVIEWS}')
        else:
            replaced.add(base)
            before = f', in place of the {OLD_PREVIEWS} there, the previews of before that the page stopped reading' if any(h['name'] == OLD_PREVIEWS for h in held) else ''
            study.moves.append(f'{PREVIEWS_FOLDER}: the file for {place}: move to {place}, rename {NEW_PREVIEWS}{before}')
    for fid, (path, held) in sorted(tree.items(), key=lambda kv: kv[1][0]):
        if fid not in replaced and any(h['name'] == OLD_PREVIEWS for h in held):
            study.apart.append(f'{"/".join(path)}/{OLD_PREVIEWS}: the previews of before that the page stopped reading, with none in {PREVIEWS_FOLDER} to take its place')


def read_root(transport, study, root):
    """The root's own listing, where the folders the settings file does not name are found by name. A root that cannot be
    listed is named in study.cannot with what it stops."""
    found = ROOT_ID.search(root) if isinstance(root, str) else None
    study.note(found and found.group(1))
    try:
        study.root = transport.listing(found.group(1))
    except Exception as e:
        why = 'the study.json names no folder' if not found else str(e) if isinstance(e, fetch.CannotList) else type(e).__name__
        study.cannot.append(('the root', f'{why}; so no previews file could be proposed, nor anything from a folder the settings file does not name'))
        return
    for e in study.root:
        study.note(e['id'])


def read_study(name, transport, fid, raw, root):
    study = Study(name)
    study.note(fid)
    sf = fetch.StudyFile(transport, fid, raw)
    read_root(transport, study, root)
    tree = data_tree(transport, study, sf)
    images = held_images(sf, tree, study)
    for (_, s), rows in sorted(repeated([i for i in images if i['held']]).items(), key=lambda kv: kv[0][1]):
        study.rename_first += [f'{where(i)}/{i["name"]}{apart_by(i)}' for i in sorted(rows, key=lambda i: (i.get('modified') or '', i['sha']))]
    propose_models(transport, study, sf, images, tree)
    propose_previews(transport, study, tree)
    return study


def section(title, lines):
    return [f'## {title}', ''] + [f'- {l}' for l in lines] + [''] if lines else []


def show(study):
    out = [f'# {study.name}', '']
    out += section('Rename first', study.rename_first)
    out += section('Move', study.moves)
    out += section('Give write access', [f'{n} (and the folders in it): every tagger of the study' for n in study.write])
    out += section('Listed apart', study.apart)
    out += section('Left behind', study.left)
    out += section('Could not list', [f"{'/'.join(p) if isinstance(p, list) else p}: {why}" for p, why in study.cannot])
    return out


def studies_of(studies_dir):
    for name in sorted(os.listdir(studies_dir)):
        path = os.path.join(studies_dir, name, 'study.json')
        if os.path.isfile(path):
            with open(path) as f:
                yield name, json.load(f).get('root')


def render(studies_dir, transport, env, only=None):
    """The list, as text, for every study under studies_dir with a root (or the ones in only)."""
    out, ids = [], set()
    with tempfile.TemporaryDirectory() as raw:
        for name, root in studies_of(studies_dir):
            if only and name not in only:
                continue
            var = fetch.env_name(name)
            if not root:
                out += [f'# {name}: no root, so no Drive storage to read', '']
            elif not env.get(var):
                out += [f'# {name}: skipped, {var} is not set', '']
            else:
                ids.add(env[var])
                try:
                    study = read_study(name, transport, env[var], os.path.join(raw, name), root)
                except SystemExit as e:
                    out += [f'# {name}: the settings file could not be read: {e.code}', '']
                except Exception as e:
                    out += [f'# {name}: the settings file could not be read ({type(e).__name__})', '']
                else:
                    ids |= study.ids
                    out += show(study)
    text = '\n'.join(out)
    for i in sorted((i for i in ids if len(i) >= MIN_ID), key=len, reverse=True):
        text = text.replace(i, '<id>')
    return EMAIL.sub('<email>', text)


def main(argv=None, transport=None, env=None, studies_dir=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    ap.add_argument('study', nargs='*')
    a = ap.parse_args(argv)
    print(render(studies_dir or fetch.STUDIES, transport or fetch.GoogleDrive(), os.environ if env is None else env, set(a.study)))
    return 0


if __name__ == '__main__':
    sys.exit(main())
