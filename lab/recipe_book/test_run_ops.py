"""The book's ops run: every op in run_ops.OPS is a vocabulary op, runs on a drawn image and writes the
values it declares, and run_chain runs a recipe of the book end to end while naming every step that
did not run.

How it works: each op runs on a drawn image in process; run_ops.py and match.py's command lines are also run in a
process, and the PNGs they write globbed from the scratch folder.
"""
import os
import subprocess
import sys

import numpy as np
import pytest
import yaml
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import match as M
import run_ops as R

U = 5.0
DISCS = [(20, 20), (20, 60), (55, 25), (60, 70)]


def drawn(seed=0, discs=DISCS, line=True):
    rng = np.random.default_rng(seed)
    img = rng.normal(10.0, 2.0, (96, 96))
    yy, xx = np.mgrid[:96, :96]
    for cy, cx in discs:
        img[(yy - cy) ** 2 + (xx - cx) ** 2 <= U * U] += 60
    if line:
        img[84:86, 8:88] += 40
    return img


def full_state():
    img = drawn()
    mask = img > 35
    return {'img': img, 'channels': [img, drawn(1)], 'previous_img': ndi.gaussian_filter(img, 8),
            'mask': mask, 'previous_mask': ndi.binary_dilation(mask, iterations=2),
            'labels': ndi.label(mask)[0], 'points': np.array(DISCS, float), 'table': {}}


BOOK = M.Book(HERE)


def test_every_runnable_op_is_a_vocabulary_op():
    assert len(R.OPS) >= 35
    assert set(R.OPS) <= set(BOOK.ops), sorted(set(R.OPS) - set(BOOK.ops))


def check_type(key, value, shape):
    if key == 'img':
        assert value.dtype.kind == 'f' and value.shape == shape
    elif key == 'mask':
        assert value.dtype == bool and value.shape == shape
    elif key == 'labels':
        assert value.dtype.kind in 'iu' and value.shape == shape
    elif key == 'points':
        assert value.ndim == 2 and value.shape[1] == 2
    elif key == 'table':
        assert isinstance(value, dict) and value
        assert len({len(np.asarray(c)) for c in value.values()}) == 1
    else:
        raise AssertionError(f'undeclared value type {key}')


@pytest.mark.parametrize('op', sorted(R.OPS))
def test_each_op_runs_on_a_drawn_image_and_writes_what_it_declares(op):
    state = full_state()
    out = R.OPS[op](dict(state), U)
    assert R.WRITES[op], op
    for key in R.WRITES[op]:
        check_type(key, out[key], state['img'].shape)


def objects(state):
    return int(state['labels'].max())


def test_a_smoothing_a_threshold_and_a_label_find_the_drawn_objects():
    s = R.OPS['gaussian-denoise']({'img': drawn(), 'channels': [drawn()]}, U)
    s = R.OPS['threshold-otsu'](s, U)
    s = R.OPS['connected-components-label'](s, U)
    assert objects(s) == len(DISCS) + 1


def test_the_distance_watershed_splits_two_touching_discs():
    img = drawn(discs=[(48, 40), (48, 49)], line=False)
    s = R.OPS['threshold-otsu']({'img': img, 'channels': [img]}, U)
    assert ndi.label(s['mask'])[1] == 1
    s = R.OPS['marker-watershed-distance'](s, U)
    assert objects(s) == 2
    assert ndi.label(s['mask'])[1] == 2


def test_size_filter_drops_specks_by_object_scale():
    img = drawn(line=False)
    img[90, 90] += 200
    s = R.OPS['threshold-otsu']({'img': img, 'channels': [img]}, U)
    s = R.OPS['filter-objects-by-size'](R.OPS['connected-components-label'](s, U), U)
    assert objects(s) == len(DISCS)


def test_a_size_written_in_u_scales_and_a_source_pixel_size_falls_back_to_the_default():
    img = drawn()
    wide = R.OPS['gaussian-denoise']({'img': img, 'channels': [img]}, U, sigma='2u')
    narrow = R.OPS['gaussian-denoise']({'img': img, 'channels': [img]}, U, sigma='unscaled')
    assert wide['img'].std() < narrow['img'].std()
    assert any('sigma' in n for n in narrow['notes'])


def recipe_of(rid):
    return next(r for r in BOOK.recipes if r['id'] == rid)


def test_a_book_recipe_runs_end_to_end_and_finds_the_drawn_discs():
    r = recipe_of('biaflows-nuclei-imagej-nuclei-log-threshold')
    state, log, whole = R.run_chain(r, drawn(), U)
    assert whole, log
    assert len(log) == len(r['steps'])
    assert all(line.startswith(f'{i + 1}. ') and ' ran' in line for i, line in enumerate(log))
    assert len(DISCS) <= objects(state) <= len(DISCS) + 2


def test_a_recipe_with_a_manual_step_reports_it_and_is_not_whole():
    r = next(r for r in BOOK.recipes if 'manual-step' in BOOK.chain(r))
    state, log, whole = R.run_chain(r, drawn(), U)
    assert not whole
    assert len(log) == len(r['steps'])
    assert sum('skipped-manual' in line for line in log) == BOOK.chain(r).count('manual-step')


def test_unknown_learned_and_failing_steps_are_each_named():
    r = {'id': 'acme', 'steps': [{'op': 'acme-op'}, {'op': 'learned-model'}, {'op': 'mask-logic'},
                                 {'op': 'threshold-otsu'}]}
    state, log, whole = R.run_chain(r, drawn(), U)
    assert not whole
    assert 'skipped-not-runnable' in log[0]
    assert 'skipped-learned' in log[1]
    assert 'failed' in log[2]
    assert ' ran' in log[3] and state['mask'].any()


def test_the_cli_runs_a_recipe_on_an_image_file_and_writes_an_overlay(tmp_path):
    import tifffile
    p = tmp_path / 'acme.tif'
    tifffile.imwrite(p, drawn().astype(np.float32))
    out = subprocess.run([sys.executable, os.path.join(HERE, 'run_ops.py'),
                          'biaflows-nuclei-imagej-nuclei-log-threshold', str(p), '--u', str(U),
                          '--out', str(tmp_path)], capture_output=True, text=True, check=True).stdout
    assert 'objects' in out and 'mask fraction' in out
    assert list(tmp_path.glob('*.png'))


def test_the_overlay_colour_avoids_the_image_own_colours():
    red = np.zeros((32, 32, 3))
    red[..., 0] = np.linspace(0, 1, 32)
    colour = R.overlay_colour(red)
    assert colour[0] < max(colour[1], colour[2])


def test_the_census_counts_steps_and_recipes_runnable_through_run_ops():
    out = subprocess.run([sys.executable, os.path.join(HERE, 'match.py'), '--census'],
                         capture_output=True, text=True, check=True).stdout
    runnable = [l for l in out.splitlines() if 'run_ops' in l]
    assert runnable, out
    steps = sum(len(r['steps']) for r in BOOK.recipes)
    whole = sum(all(s['op'] in R.OPS for s in r['steps']) for r in BOOK.recipes)
    assert f'of {steps} steps' in runnable[0] and f'{whole} of {len(BOOK.recipes)} recipes' in runnable[0]


def test_a_binary_input_is_already_a_mask_and_regions_default_to_the_whole_image():
    img = (drawn() > 35).astype(float)
    r = {'id': 'acme', 'steps': [{'op': 'connected-components-label'}, {'op': 'measure-regions'}]}
    state, log, whole = R.run_chain(r, img, U)
    assert whole, log
    assert objects(state) == len(DISCS) + 1
    state = R.OPS['measure-regions']({'img': drawn(), 'channels': [drawn()]}, U)
    assert len(state['table']['label']) == 1
