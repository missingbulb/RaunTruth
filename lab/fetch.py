"""A study's images and its ground truth, read through the study file on Google Drive into studies/STUDY/data/raw/,
which git never holds; the repository keeps no list of the images: the study file is it.

    python3 lab/fetch.py STUDY            # the ground truth, and its images: fetch what is missing, verify each SHA-256

The study file (rauntruth-study.json, format rauntruth-study/3) is the lab's one interface to a study's Drive store
(lab/study-file): its id is the environment variable RAUNTRUTH_STUDY_<STUDY>'s where that is set, else the one the study's root
holds by that name (the root its study.json names, listed by link), and never kept in the repo or printed. It names the marks and the stage, and the index file (`index_file`) that names the images (id, SHA-256) and
the folders they are in. Beyond the root, the lab lists by link only the data folders holding an image it scores, once
each, to find each such image's areas file (`<stem>_areas.json`, its damaged areas) and download it; every other file
it downloads by the id the study file names. The ground truth is the model file each lock names (the owner's, req/shell/extractions/lock), its latest
content (lab/gt-marks), kept in its model-only form (lab/dataset-sha). Reading needs the study file and the files it
names shared as "Anyone with the link"; nothing here signs in.
"""
import argparse
import hashlib
import html
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from study import STUDIES
import model_file
import study_layout

# the stages from which a study's ground truth and scores are frozen
FROZEN_STAGES = ('review', 'public')
# what an extraction file carries beyond the model the scorer reads
NOT_MODEL = ('history', 'tagger', 'created', 'base')
NOT_MODEL_ANYWHERE = ('tagger', 'email')
NOT_MODEL_IN_IMAGE = ('drive_id',)


# the end of an image's areas file's name, beside it in its folder (web/formats/image_names.js)
AREAS_SUFFIX = '_areas.json'


def areas_name(image_name):
    """The name of an image's areas file: the image's name without its extension, then `_areas.json`."""
    return re.sub(r'\.[^.]*$', '', image_name) + AREAS_SUFFIX


def usable_outline(o):
    """Whether an area's outline is one the page reads: at least three [x, y] number pairs."""
    point = lambda p: isinstance(p, list) and len(p) == 2 and all(isinstance(v, (int, float)) and not isinstance(v, bool) for v in p)
    return isinstance(o, list) and len(o) >= 3 and all(point(p) for p in o)


class ChecksumMismatch(Exception):
    pass


class CannotList(Exception):
    """A link-shared folder's listing could not be read, or came in a shape this reader does not know. Its message never holds the folder's id."""


# a listing page's entries: each one's id and the rest of its block up to the next entry, and its title
ENTRY = re.compile(r'<div class="flip-entry" id="(?:entry-)?([^"]+)"(.*?)(?=<div class="flip-entry" id="|</div></div></body>|\Z)', re.S)
TITLE = re.compile(r'<div class="flip-entry-title">(.*?)</div>', re.S)


class GoogleDrive:
    """The real transport: public files, read with no key."""

    def listing_page(self, folder_id):
        import requests
        got = requests.get('https://drive.google.com/embeddedfolderview', params={'id': folder_id}, timeout=60)
        if got.status_code != 200:
            raise CannotList(f'Drive answered {got.status_code} for the folder: is it shared as "Anyone with the link"?')
        return got.text

    def listing(self, folder_id):
        """[{'id', 'name', 'folder'}] of a link-shared folder's entries, from Drive's public listing page. A page that
        is not that listing, or whose entries this reader cannot all parse, raises CannotList: the page's shape is not ours."""
        page = self.listing_page(folder_id)
        if 'class="flip-entries"' not in page:
            raise CannotList('the answer is not a folder listing: is the folder shared as "Anyone with the link"?')
        out = []
        for fid, rest in ENTRY.findall(page):
            title = TITLE.search(rest)
            if not title:
                raise CannotList("a listing entry has no title: the listing page's shape is not the one this reader knows")
            out.append(dict(id=fid, name=html.unescape(title.group(1)).strip(), folder='aria-label="Folder"' in rest))
        if page.count('class="flip-entry"') != len(out):
            raise CannotList("the listing's entries could not all be read: the listing page's shape is not the one this reader knows")
        return out

    def download(self, drive_id, out):
        import gdown
        os.makedirs(os.path.dirname(out), exist_ok=True)
        if gdown.download(id=drive_id, output=out + '.part', quiet=True) is None:
            raise RuntimeError('Drive refused a file the study file names: is it shared as "Anyone with the link"?')
        os.replace(out + '.part', out)


def sha256_of(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for block in iter(lambda: f.read(1 << 20), b''):
            h.update(block)
    return h.hexdigest()


STUDY_FILE_NAME = 'rauntruth-study.json'


def env_name(sid):
    return 'RAUNTRUTH_STUDY_' + re.sub(r'[^A-Za-z0-9]', '_', sid).upper()


def _without_emails(x):
    if isinstance(x, dict):
        return {k: _without_emails(v) for k, v in x.items() if k not in NOT_MODEL_ANYWHERE}
    if isinstance(x, list):
        return [_without_emails(v) for v in x]
    return x


def model_only(doc):
    """An extraction file as the model alone: without its action history, tagger, creation time and base, any email, and
    the image's Drive id. The one definition of what the scorer, the dataset SHA and the freeze keep."""
    out = _without_emails({k: v for k, v in model_file.flat(doc).items() if k not in NOT_MODEL})
    if isinstance(out.get('image'), dict):
        out['image'] = {k: v for k, v in out['image'].items() if k not in NOT_MODEL_IN_IMAGE}
    return out


def undone(module, doc):
    """The tagging task a ground-truth file left undone, or None. Of the study's own lab/truth/ files, only those with
    every task done are scored; a locked model is scored whatever it left undone. A study's module names the elements of
    a model that await a person's verdict (its `awaits(model)`), and the file's history says what was done; what else a
    study wants done before a file is ground truth, its `undone(model)` words."""
    model = model_file.flat(doc)
    if hasattr(module, 'awaits'):
        left = model_file.undone(model, module.awaits(model), model_file.work(doc))
        if left:
            return left
    return module.undone(model) if hasattr(module, 'undone') else None


def model_sha256(doc):
    """The SHA-256 of a model-only form, over its canonical JSON."""
    return hashlib.sha256(json.dumps(model_only(doc), sort_keys=True, separators=(',', ':'), ensure_ascii=False)
                          .encode()).hexdigest()


class StudyFile:
    """A study's study file, read afresh by the id its environment variable gives."""

    def __init__(self, transport, fid, raw):
        self.transport, self.raw = transport, raw
        out = os.path.join(raw, 'study-file.json')
        transport.download(fid, out)
        try:
            doc = json.load(open(out))
        except ValueError:
            doc = None
        if not isinstance(doc, dict):
            raise SystemExit("the study file is not JSON: is the id in the environment variable the study file's?")
        self.doc = doc
        self.index_doc = self._index_file(os.path.join(raw, 'index-file.json'))

    def _index_file(self, out):
        """The index file the study file names under `index_file`, or None where it names none."""
        fid = self.doc.get('index_file')
        if not isinstance(fid, str) or not fid:
            return None
        try:
            self.transport.download(fid, out)
            doc = json.load(open(out))
        except Exception:
            doc = None
        if not isinstance(doc, dict):
            raise SystemExit("the study file's `index_file` names a file this reader cannot fetch or read as JSON: "
                             'is it shared as "Anyone with the link"?')
        return doc

    @property
    def stage(self):
        """The study's stage, lower case, or None while the file names none: unknown, never a default."""
        s = self.doc.get('stage')
        return s.strip().lower() if isinstance(s, str) and s.strip() else None

    @property
    def frozen(self):
        return self.stage in FROZEN_STAGES

    def stage_line(self):
        return f'stage: {self.stage}' if self.stage else 'stage: unknown (the study file names none)'

    def frozen_message(self, what):
        return f'{what} stops: the study is in {self.stage.capitalize()}, so its ground truth and scores are frozen'

    @property
    def index(self):
        """The study index, {folders, images, ...}: the index file's, empty where the study file names none."""
        return self.index_doc if isinstance(self.index_doc, dict) else {}

    def index_images(self):
        index = self.index
        return [i for i in index.get('images') or [] if isinstance(i, dict) and i.get('id') and i.get('name')]

    def image_ids(self):
        """{image SHA-256: Drive id} of the images the study file's index names whose hash it holds."""
        return {i['sha']: i['id'] for i in self.index_images() if i.get('sha')}

    def damaged(self, only=None):
        """{image SHA-256: damaged areas, [[[x, y], ...], ...] in its pixels}: each image's areas file, found by listing by link
        the data folder the index puts it in, each folder once; with only (a set of SHA-256), just those images' folders and
        files. An image whose name another of its folder's shares once the extension is dropped has none. A folder that cannot
        be listed stops the lab: scoring without its areas would be wrong."""
        wanted = [i for i in self.index_images() if i.get('sha') and isinstance(i.get('folder'), str)
                  and (only is None or i['sha'] in only)]
        stems = {}
        for i in self.index_images():
            key = (i.get('folder'), areas_name(i['name']))
            stems[key] = stems.get(key, 0) + 1
        listed, out = {}, {}
        for i in wanted:
            folder, name = i['folder'], areas_name(i['name'])
            if stems[(folder, name)] > 1:
                continue
            if folder not in listed:
                try:
                    listed[folder] = self.transport.listing(folder)
                except CannotList as e:
                    raise SystemExit(f"a data folder of the study could not be listed to find its images' areas files: {e}")
            found = sorted((e for e in listed[folder] if e['name'] == name and not e['folder']), key=lambda e: e['id'])
            if not found:
                continue
            path = os.path.join(self.raw, 'areas', i['sha'] + '.json')
            self.transport.download(found[-1]['id'], path)
            try:
                doc = json.load(open(path))
            except ValueError:
                doc = None
            areas = doc.get('damaged') if isinstance(doc, dict) else None
            outlines = [a['outline'] for a in areas or [] if isinstance(a, dict) and usable_outline(a.get('outline'))]
            if outlines:
                out[i['sha']] = outlines
        return out

    def marks(self, kind):
        """{image SHA-256: file id} of the marks of that kind: 'locked', the model its owner locked (req/shell/extractions/lock)."""
        return {sha: m['file'] for sha, m in self.mark_records(kind).items()}

    def mark_records(self, kind):
        """{image SHA-256: mark} of the marks of that kind, each {'file', 'by', and 'sha256' where the lock recorded the file's}."""
        marks = self.doc.get('marks') if isinstance(self.doc.get('marks'), dict) else {}
        return {sha: m[kind] for sha, m in sorted(marks.items())
                if isinstance(m, dict) and isinstance(m.get(kind), dict) and isinstance(m[kind].get('file'), str)}


def listed_study_file(sid, transport):
    """The id of the study file in the study's root, found by listing the root its study.json names by link, or None where the
    study has no root, the listing cannot be read, or the root holds no such file."""
    root = re.search(r'/folders/([\w-]+)', study_layout.read(os.path.join(STUDIES, sid)).get('root') or '')
    if not root:
        return None
    try:
        entries = transport.listing(root.group(1))
    except CannotList as e:
        print(f'the study {sid} root could not be listed: {e}', file=sys.stderr)
        return None
    return next((e['id'] for e in entries if e['name'] == STUDY_FILE_NAME and not e['folder']), None)


def study_file(sid, transport=None):
    """The study's study file: by the id its environment variable holds, else the one its root holds; exit 2 naming the
    environment variable while neither gives one."""
    var = env_name(sid)
    transport = transport or GoogleDrive()
    fid = os.environ.get(var) or listed_study_file(sid, transport)
    if not fid:
        print(f'the lab reads study {sid} through its study file, whose Drive id the environment variable {var} holds '
              f'or its root, listed by link, shows, and neither gave one', file=sys.stderr)
        raise SystemExit(2)
    return StudyFile(transport, fid, os.path.join(STUDIES, sid, 'data', 'raw'))


def image_path(raw, entry):
    """Where an image is kept: by its SHA-256, since two images may share a name."""
    return os.path.join(raw, 'images', entry['sha256'][:16] + '__' + os.path.basename(entry['path']))


def images(sid, transport=None, only=None, sf=None):
    """Every image the study file's index names with its SHA-256, fetched by its id and verified; with only (a set of
    SHA-256), just those images. The repository records no list of them: the study file is the list."""
    raw = os.path.join(STUDIES, sid, 'data', 'raw')
    sf = sf or study_file(sid, transport)
    entries, seen = [], set()
    for i in sorted(sf.index_images(), key=lambda i: (i.get('path') or [], i['name'])):
        sha = i.get('sha')
        if not sha or sha in seen or (only is not None and sha not in only):
            continue
        seen.add(sha)
        entries.append(dict(path='/'.join(list(i.get('path') or [])[1:] + [i['name']]), sha256=sha, id=i['id']))
    out = []
    for e in entries:
        local = image_path(raw, e)
        if not os.path.exists(local):
            sf.transport.download(e['id'], local)
        got = sha256_of(local)
        if got != e['sha256']:
            raise ChecksumMismatch(f'{local}: sha256 {got}, the study file says {e["sha256"]}')
        out.append(dict(path=e['path'], sha256=e['sha256'], local=local))
    return out


def truth(sid, transport=None, sf=None):
    """The study's ground truth: for each locked model in the study file, the file its lock names, read afresh, as its
    model-only form: [{'subfolder', 'path', 'doc', 'sha256'}], whatever tagging tasks it left undone, since the owner's lock
    says it is right to use, and {label: why} for the marks refused (the file is not JSON, names another image than the mark's, or no
    longer has the SHA-256 its lock recorded, req/lab/gt-marks). sha256 is that of the model-only
    form, which is what the dataset SHA covers."""
    sf = sf or study_file(sid, transport)
    raw = os.path.join(STUDIES, sid, 'data', 'raw')
    kept, refused = [], {}
    for sha, mark in sf.mark_records('locked').items():
        label = f'gt/{sha[:8]}'
        out = os.path.join(raw, 'truth', sha + '.json')
        sf.transport.download(mark['file'], out)
        if isinstance(mark.get('sha256'), str) and sha256_of(out) != mark['sha256']:
            refused[label] = 'the model changed since it was locked'
            continue
        try:
            doc = json.load(open(out))
        except ValueError as e:
            refused[label] = f'not JSON ({e})'
            continue
        if not isinstance(doc, dict) or (doc.get('image') or {}).get('sha256') != sha:
            refused[label] = 'the file names another image than the mark'
            continue
        form = model_only(doc)
        kept.append(dict(subfolder=label, path=out, doc=form, sha256=model_sha256(form)))
    return kept, refused


def corpus(sid, transport=None, sf=None):
    """[(image entry, truth)] for every locked model whose image the study's data holds, and the labels of the marks whose
    image it does not."""
    sf = sf or study_file(sid, transport)
    found, _ = truth(sid, sf=sf)
    imgs = {e['sha256']: e for e in images(sid, sf=sf, only={t['doc']['image']['sha256'] for t in found})}
    pairs = [(imgs[t['doc']['image']['sha256']], t) for t in found if t['doc']['image']['sha256'] in imgs]
    lost = [t['subfolder'] for t in found if t['doc']['image']['sha256'] not in imgs]
    return pairs, lost


def main(argv=None, transport=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument('study')
    a = ap.parse_args(argv)
    sf = study_file(a.study, transport)
    print(sf.stage_line())
    kept, refused = truth(a.study, sf=sf)
    for e in images(a.study, sf=sf, only={t['doc']['image']['sha256'] for t in kept}):
        print('ok  ', e['path'])
    for t in kept:
        print('gt  ', t['subfolder'])
    for label, why in refused.items():
        print('skip', label, '-', why)


if __name__ == '__main__':
    main()
