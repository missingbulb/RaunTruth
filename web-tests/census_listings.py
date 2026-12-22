"""A census's listing of a drawn tree's sites, made once a run whichever worker asks for it first, by a hash of all
the listing reads: the lister and the tree's page files.

How it works: the tree's page files are walked to hash them, and the listing kept once a run through once_a_run's file
lock.
"""
import hashlib
import os

from once_a_run import once_a_run


def listed_once(tmp_path_factory, census, root):
    """census.listed(root), listed by the first case of the run that asks for this tree."""
    h = hashlib.sha256()
    with open(census.LISTER, 'rb') as f:
        h.update(f.read())
    for top in ('web', 'studies'):
        for d, dirs, files in os.walk(os.path.join(root, top)):
            dirs.sort()
            for name in sorted(files):
                path = os.path.join(d, name)
                with open(path, 'rb') as f:
                    h.update(os.path.relpath(path, root).encode() + b'\0' + f.read() + b'\0')
    return once_a_run(tmp_path_factory, f'{os.path.basename(census.LISTER)}-{h.hexdigest()}', lambda: census.listed(root))
