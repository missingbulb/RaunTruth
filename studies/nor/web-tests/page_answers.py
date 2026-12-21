"""The fixtures nor's page tests share: a drawn NoR image, and what a stand-in worker answers about it, computed here
from the real finders."""
import json
import os
import sys

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'algorithm'))
import controls
import nor_finder
from synthetic_nor import nor_image
from drivers import run_driver

# a drawn 200-pixel image that holds spots, passing and failing, for every finder
SIDE = 200


@pytest.fixture(scope='module')
def crop(tmp_path_factory):
    """A drawn NoR image as its own ImageJ TIFF, channels, colours and scale as the slides have them."""
    return nor_image(str(tmp_path_factory.mktemp('crop') / 'corner.tif'), side=SIDE, n=20)


def run(driver, *args):
    return run_driver(os.path.join(HERE, driver), *args)


def page_meta(answer):
    """An answer's meta as the page's bridge sends it, its arrays named by where their bytes are (one array here)."""
    seg = answer['segments']
    return json.loads(json.dumps(dict(answer, segments={'$bytes': [0, seg.nbytes], 'dtype': str(seg.dtype), 'shape': list(seg.shape)})))


@pytest.fixture(scope='module')
def page_answers(crop, tmp_path_factory):
    """What the worker would answer about the corner: the finders, the image, and for two finders their answer as the
    page runs it."""
    d = tmp_path_factory.mktemp('answers')
    image = nor_finder.read(crop)
    H, W = image['caspr'].shape
    out = dict(finders=list(controls.FINDERS), H=H, W=W, um=image['um'], detected={})
    for f in ('tl', 'rf'):
        found = nor_finder.VERSIONS[f](image)
        (d / f'seg_{f}.bin').write_bytes(found['segments'].tobytes())
        out['detected'][f] = page_meta(found)
    (d / 'answers.json').write_text(json.dumps(out))
    return str(d)
