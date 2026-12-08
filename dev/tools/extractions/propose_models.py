"""The migration of a study's extractions folder to its layout of one model per image (req/shell/extractions/migration,
req/shell/extractions/layout), as a proposal and never a write: given a listing of the folder, it says for each image's
subfolder of before which file moves up into the folder as the image's model, which run files move to `Runs/`, which other
files move to `Earlier/`, each under its new name, and that the emptied subfolder can then be deleted, for the owner to do by
hand, image by image. It reaches no store.

The listing is JSON, as the page's store lists a folder (web/shared/drive.js `all`: [{id, name, folder, modified}]):

    {"folder": [<the extractions folder's entries>], "subfolders": {"<a subfolder's id>": [<its entries>]}}

    python3 dev/tools/extractions/propose_models.py LISTING.json [--json]
"""
import argparse
import json
import re
import sys

MODEL = 'model.json'
RUNS, EARLIER = 'Runs', 'Earlier'
# where a file goes: the extractions folder itself, as the image's model, or one of its two folders
UP = 'Analysis'
PERSON = re.compile(r'^x_[0-9a-f]{16}\.json$')
OLDER = re.compile(r'^gt_.+@.+\.json$')
RUN = re.compile(r'^run_(.+?)__(.+)\.json$')


def kind(name):
    """What a file of an image's subfolder is: 'model', 'person', 'run', or None for one that is no extraction."""
    if name == MODEL:
        return 'model'
    if PERSON.match(name) or OLDER.match(name):
        return 'person'
    if RUN.match(name):
        return 'run'
    return None


def newest(files):
    # Drive's modifiedTime is ISO 8601 in UTC, so its text sorts as its time; one with none is the oldest
    return max(files, key=lambda f: f.get('modified') or '') if files else None


def propose(listing):
    """[{image, moves, left}] per image subfolder, sorted by name. moves: [{id, name, kind, modified, to, as}], to UP, RUNS or
    EARLIER and as the file's new name there: the model.json there, else the newest person's file, else the newest run's, moves
    up as <image>.json, unless the folder holds that already; each other run file moves to Runs as <image>.<alg>__<version>.json;
    every other file of before moves to Earlier as <image>.<its name>. left: the names of what is no extraction, which keeps
    the subfolder from being empty. The subfolder can be deleted once its moves are made and nothing is left."""
    out = []
    subs = listing.get('subfolders', {})
    top = {f['name'] for f in listing.get('folder', []) if not f.get('folder')}
    for sub in sorted((f for f in listing.get('folder', []) if f.get('folder') and f['name'] not in (RUNS, EARLIER)), key=lambda f: f['name']):
        image = sub['name']
        inside = subs.get(sub['id'], [])
        files = [f for f in inside if not f.get('folder') and kind(f['name'])]
        by = {k: [f for f in files if kind(f['name']) == k] for k in ('model', 'person', 'run')}
        up = None if image + '.json' in top else (newest(by['model']) or newest(by['person']) or newest(by['run']))
        moves = []
        # the one moving up first, then the runs, then the rest, each oldest first
        for f in sorted(files, key=lambda f: (f is not up, kind(f['name']) != 'run', f.get('modified') or '')):
            if f is up:
                to, new = UP, image + '.json'
            elif kind(f['name']) == 'run':
                to, new = RUNS, '{}.{}__{}.json'.format(image, *RUN.match(f['name']).groups())
            else:
                to, new = EARLIER, f"{image}.{f['name']}"
            moves.append({'id': f['id'], 'name': f['name'], 'kind': kind(f['name']), 'modified': f.get('modified'), 'to': to, 'as': new})
        left = sorted(f['name'] for f in inside if f not in files)
        out.append({'image': image, 'moves': moves, 'left': left})
    return out


def table(proposal):
    """The proposal as a text table, one row per file to move and one per subfolder to delete, in the order to do them."""
    rows = [('Subfolder', 'File', 'What it is', 'Move to', 'Rename to')]
    for p in proposal:
        for m in p['moves']:
            k = m['kind']
            what = 'model' if k == 'model' else 'by hand' if k == 'person' else 'run of {} {}'.format(*RUN.match(m['name']).groups())
            rows.append((p['image'], m['name'], f"{what}, {m['modified'] or 'time unknown'}", m['to'] + ('/' if m['to'] != UP else ''), m['as']))
        rows.append((p['image'], '(the subfolder)', 'still holds ' + ', '.join(p['left']) if p['left'] else 'empty once moved', 'delete' if not p['left'] else 'keep', ''))
    width = [max(len(r[k]) for r in rows) for k in range(len(rows[0]))]
    lines = [rows[0], tuple('-' * w for w in width)] + rows[1:]
    return '\n'.join('  '.join(c.ljust(w) for c, w in zip(r, width)).rstrip() for r in lines)


def main(argv=None):
    a = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    a.add_argument('listing', help="the extractions folder's listing, as JSON")
    a.add_argument('--json', action='store_true', help='the proposal as JSON, not as a table')
    args = a.parse_args(argv)
    with open(args.listing) as f:
        proposal = propose(json.load(f))
    if args.json:
        json.dump(proposal, sys.stdout, indent=1)
        print()
    else:
        print(table(proposal))
    return 0


if __name__ == '__main__':
    sys.exit(main())
