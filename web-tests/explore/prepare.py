"""What an exploration's world needs on disk before its browser opens (explore.mjs): the world's Drive tree as a
folder, each file drawn here from the sample it names, and what the stand-in worker answers for every study the
shell-states paths walk (test_shell_states_page.own_answers). Prints {answers, studies, rootDir, files}, files the
samples a person loads from their computer.
    python3 web-tests/explore/prepare.py WORLD.json OUT_DIR
With EXPLORE_PREPARED naming a folder, it is made there in place of OUT_DIR, once for every world of the same Drive
tree, and each later call prints what the first made, which nothing may write to. The folder is the caller's to
give anew whenever anything read here may have changed (the studies, the shell-states paths, this file): a test
run's own temporary folder, never one kept between runs.
"""
import fcntl
import hashlib
import json
import os
import pathlib
import sys
import tempfile
import zlib

import numpy as np
import tifffile
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), os.path.join(HERE, '..', '..', 'dev', 'tools', 'build')]


def squares(path):
    """A grey PNG with two bright squares, and a small third, which TestStudy counts, all where they are in
    every such image, since the stand-in worker answers each with one image's count; and a dim square placed by the file's
    name, which it does not count: two images are one to the page only where they share their bytes, as two of a name in
    two folders do."""
    a = np.zeros((60, 80), np.uint8)
    a[10:20, 10:20] = 200
    a[30:45, 50:70] = 250
    a[52:57, 57:62] = 220
    at = zlib.crc32(os.path.basename(path).encode()) % 60
    a[2:7, 5 + at:10 + at] = 60
    Image.fromarray(a).save(path, format='PNG')


def exported(axes, um, slices):
    """What ImageJ writes of a two-channel image of its microscope's: its pixels' µm, its colours and its series' name."""
    labels = [f'c:{c}/2 z:{z}/{slices} - CD31_488_IGG_555' for z in range(1, slices + 1) for c in (1, 2)]
    ramp = np.arange(256, dtype=np.uint8)
    lut = lambda *on: np.stack([ramp * k for k in on])
    return dict(imagej=True, resolution=(1 / um, 1 / um),
                metadata={'axes': axes, 'unit': 'micron', 'Labels': labels, 'LUTs': [lut(1, 0, 0), lut(0, 1, 0)]})


def two_channels(path):
    y, x = np.mgrid[0:60, 0:80]
    tifffile.imwrite(path, np.stack([(x * 3).astype(np.uint8), (y * 4).astype(np.uint8)]), **exported('CYX', 0.2, 1))


def stack(path):
    z, y, x = np.mgrid[0:6, 0:40, 0:50]
    tifffile.imwrite(path, np.stack([(x * 5 + z * 10).astype(np.uint8), (y * 6).astype(np.uint8)], axis=1), **exported('ZCYX', 0.55, 6))


def photo(path):
    y, x = np.mgrid[0:90, 0:120]
    Image.fromarray(np.stack([x * 2, y * 2, x + y], -1).astype(np.uint8)).save(path, format='JPEG')


def large(path):
    """Wider and taller than the view: it opens below 100%."""
    Image.fromarray((np.indices((1500, 2400)).sum(0) % 256).astype(np.uint8)).save(path, format='PNG')


def broken(path):
    """Named as an image, holding none: a file cut short in its upload."""
    pathlib.Path(path).write_bytes(b'\x89PNG\r\n\x1a\n' + b'\0' * 40)


SAMPLES = {'png': squares, 'tif': two_channels, 'stack': stack, 'photo': photo, 'large': large, 'broken': broken}


def tree(entries, at):
    os.makedirs(at, exist_ok=True)
    for e in entries:
        p = os.path.join(at, e['name'])
        if 'children' in e:
            tree(e['children'], p)
        else:
            SAMPLES[e['sample']](p)


def drive_tree(world_path):
    """All that is read of a world."""
    with open(world_path, encoding='utf-8') as f:
        return json.load(f)['drive']['tree']


def prepare(world_path, out):
    out = pathlib.Path(out)
    root = out / 'drive'
    tree(drive_tree(world_path), root)
    own = out / 'samples'
    own.mkdir(parents=True, exist_ok=True)
    files = {}
    for kind in ('png', 'tif', 'stack', 'photo', 'large', 'broken'):
        files[kind] = str(own / {'png': 'squares.png', 'tif': 'two channels.tif', 'stack': 'stack.tif', 'photo': 'photo.jpg',
                                 'large': 'large.png', 'broken': 'broken.png'}[kind])
        SAMPLES[kind](files[kind])
    from test_study_runs import write_answers
    from test_shell_states_page import own_answers
    answers, studies = write_answers(files['png'], own)
    answers = own_answers(answers, files['png'], files['tif'], files['stack'], own / 'answers-all.json')
    return {'answers': answers, 'studies': studies, 'rootDir': str(root), 'files': files}


def built(web, build):
    """Has the build write what the page reads and a checkout does not carry, where it is not there yet: without it
    every world finds the same missing file."""
    if not all(os.path.exists(os.path.join(web, f)) for f in ('version_history.json', 'studies.json', 'literature.json')):
        build()


def build_lists():
    import build
    import version_history
    build.write_json(version_history.OUT, version_history.history(build.ROOT), indent=1)
    build.write_json(os.path.join(build.WEB, 'studies.json'), build.studies(build.ROOT), indent=1)
    build.write_json(os.path.join(build.WEB, 'literature.json'), build.literature(build.ROOT), indent=1)


def kept(world_path, folder):
    """What prepare gives for the world, made in folder by the first to ask for its Drive tree and given as made to
    each one after, those asking meanwhile waiting for it."""
    at = pathlib.Path(folder) / hashlib.sha256(json.dumps(drive_tree(world_path), sort_keys=True).encode()).hexdigest()[:16]
    at.mkdir(parents=True, exist_ok=True)
    done = at / 'prepared.json'
    with open(at / 'making', 'w') as making:
        fcntl.flock(making, fcntl.LOCK_EX)
        if not done.exists():
            # under another name until whole: one cut short is made again, not read
            (at / 'prepared.part').write_text(json.dumps(prepare(world_path, at)), encoding='utf-8')
            os.replace(at / 'prepared.part', done)
        return json.loads(done.read_text(encoding='utf-8'))


if __name__ == '__main__':
    world_path, out = sys.argv[1:3]
    folder = os.environ.get('EXPLORE_PREPARED')
    # walks start side by side: one builds, the others wait for it
    with open(os.path.join(tempfile.gettempdir(), 'explore-building'), 'w') as building:
        fcntl.flock(building, fcntl.LOCK_EX)
        built(os.path.join(HERE, '..', '..', 'web'), build_lists)
    print(json.dumps(kept(world_path, folder) if folder else prepare(world_path, out)))
