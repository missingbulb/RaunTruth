"""The migration of a study's extractions folder to one model per image (req/shell/extractions/migration), as a proposal and
never a write: given a listing of the folder, it says for each image's subfolder which file of before becomes its
`model.json` and what happens to the others, for the owner to decide image by image. It reaches no store.

The listing is JSON, as the page's store lists a folder (web/drive.js `all`: [{id, name, folder, modified}]):

    {"folder": [<the extractions folder's entries>], "subfolders": {"<a subfolder's id>": [<its entries>]}}

    python3 dev/tools/extractions/propose_models.py LISTING.json [--json]
"""
import argparse
import json
import re
import sys

MODEL = 'model.json'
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
    """[{image, model, becomes, earlier}] per image subfolder, sorted by name: model the model.json there already, or None;
    becomes the file proposed to become model.json (the newest person's, else the newest batch run's), or None; earlier
    the others, kept as they are and read as earlier files."""
    out = []
    subs = listing.get('subfolders', {})
    for sub in sorted((f for f in listing.get('folder', []) if f.get('folder')), key=lambda f: f['name']):
        files = [f for f in subs.get(sub['id'], []) if not f.get('folder') and kind(f['name'])]
        model = next((f for f in files if kind(f['name']) == 'model'), None)
        becomes = None if model else newest([f for f in files if kind(f['name']) == 'person']) or newest([f for f in files if kind(f['name']) == 'run'])
        earlier = sorted((f for f in files if f is not model and f is not becomes), key=lambda f: f.get('modified') or '', reverse=True)
        out.append({'image': sub['name'], 'model': model, 'becomes': becomes, 'earlier': earlier})
    return out


def what(f):
    k = kind(f['name'])
    how = 'by hand' if k == 'person' else 'run of {} {}'.format(*RUN.match(f['name']).groups()) if k == 'run' else 'model'
    return f"{f['name']} ({how}, {f.get('modified') or 'time unknown'})"


def said(p):
    lines = [p['image']]
    if p['model']:
        lines.append(f"  has its model already: {what(p['model'])}. Nothing to do.")
    elif p['becomes']:
        lines.append(f"  rename {what(p['becomes'])} to {MODEL}.")
    else:
        lines.append('  holds no extraction: nothing to do.')
    lines += [f'  keep {what(f)} as an earlier file.' for f in p['earlier']]
    return '\n'.join(lines)


def main(argv=None):
    a = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    a.add_argument('listing', help="the extractions folder's listing, as JSON")
    a.add_argument('--json', action='store_true', help='the proposal as JSON, not as text')
    args = a.parse_args(argv)
    with open(args.listing) as f:
        proposal = propose(json.load(f))
    if args.json:
        json.dump(proposal, sys.stdout, indent=1)
        print()
    else:
        print('\n\n'.join(said(p) for p in proposal))
    return 0


if __name__ == '__main__':
    sys.exit(main())
