"""req/shell/data/hidden-files, req/shell/extractions/unique-names, req/shell/extractions/model, req/shell/data/areas-file: the name
rules of a study's data folders (web/formats/image_names.js, under Node by image_names_driver.mjs): which files the page keeps beside
the images, a model's and an areas file's name, and which names repeat once the extension is dropped."""
import json
import os

import pytest

pytestmark = pytest.mark.full
HERE = os.path.dirname(os.path.abspath(__file__))
from drivers import run_driver


@pytest.fixture(scope='module')
def out():
    r = run_driver(os.path.join(HERE, 'image_names_driver.mjs'), check=False)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def test_a_file_the_page_keeps_beside_the_images_is_one_named_raun_truth_in_any_case_or_ending_model_json_or_areas_json(out):
    """req/shell/data/hidden-files"""
    assert out['kept'] == {'RaunTruth-previews.tiff': True, 'rauntruth-previews.tiff': True, 'RAUNTRUTH-x.json': True, 'a_model.json': True,
                           'a.tif': False, 'model.json': False, 'my_model.json.tif': False, 'xRaunTruth-a.json': False,
                           'a_areas.json': True, 'areas.json': False, 'my_areas.json.tif': False}


def test_the_loaders_hide_by_the_same_rule_not_a_copy_of_it(out):
    """req/shell/data/hidden-files"""
    assert out['oneRule'] is True


def test_a_model_is_named_for_its_image_without_the_extension(out):
    """req/shell/extractions/model"""
    assert out['model'] == 'r_4_model.json' and out['dotted'] == 'a.b_model.json' and out['bare'] == 'noext_model.json'


def test_an_areas_file_is_named_for_its_image_without_the_extension(out):
    """req/shell/data/areas-file"""
    assert out['areas'] == ['r_4_areas.json', 'a.b_areas.json', 'noext_areas.json']


def test_two_names_repeat_when_they_are_equal_once_the_extension_is_dropped_letter_case_kept(out):
    """req/shell/extractions/unique-names"""
    r = out['repeated']
    assert r['stem'] == ['r_4.tif', 'r_4.png'] and r['same'] == ['r_4.tif', 'r_4.tif'] and r['none'] == []
    assert r['cased'] == [] and r['kept'] == [] and r['areas'] == []
