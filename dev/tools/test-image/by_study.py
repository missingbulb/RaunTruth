"""A record the test tools keep holds the shell's part at its own path and each study's part in that study's
test-records/ folder, by the same file name, so a study leaves with its records (req/checks/study-records).

How it works: it globs the studies' folders for each study's own copy of a shared test file.
"""
import glob
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..', '..'))
FOLDER = 'test-records'
OWNED = re.compile(r'^studies/([^/]+)/')


def owner(path):
    """The study a repo path or a test id lies in, or None for the shell's."""
    m = OWNED.match(path)
    return m.group(1) if m else None


def home(shared, study):
    """Where a study's part of the record kept at shared lives; a study with no folder here (the test study) keeps
    its part in the shared record."""
    if study is None or not os.path.isdir(os.path.join(ROOT, 'studies', study)):
        return shared
    return os.path.join(ROOT, 'studies', study, FOLDER, os.path.basename(shared))


def parts(shared):
    """Each study's part of the record kept at shared, by study."""
    found = glob.glob(os.path.join(ROOT, 'studies', '*', FOLDER, os.path.basename(shared)))
    return {os.path.basename(os.path.dirname(os.path.dirname(p))): p for p in sorted(found)}


def split(items, owner_of):
    """items, a dict, as one dict per owner, None the shell's."""
    out = {}
    for k, v in items.items():
        out.setdefault(owner_of(k, v), {})[k] = v
    return out


def write(shared, by_owner, dump):
    """Each owner's part written where it lives, and a study's part no owner holds now removed."""
    for study, p in parts(shared).items():
        if study not in by_owner:
            os.remove(p)
            if not os.listdir(os.path.dirname(p)):
                os.rmdir(os.path.dirname(p))
    for study, part in sorted(by_owner.items(), key=lambda kv: kv[0] or ''):
        path = home(shared, study)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        dump(part, path)
    if None not in by_owner:
        dump({}, shared)


def read_json(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def read(shared):
    """The shared part and every study's, by study, None the shell's."""
    out = {None: read_json(shared)} if os.path.exists(shared) else {}
    out.update({study: read_json(p) for study, p in parts(shared).items()})
    return out
