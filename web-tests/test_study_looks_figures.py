"""req/setup/settings/looks: every colour and width a study draws over the image is shown in Study Setup beside a picture of
what it changes. Each part's pictures are one file of the study's, at the place the layout fixes for that part, each picture a
nested <svg>; the shell's own looks have theirs beside Setup's looks panel. A look no picture draws, or a picture drawing a look
nobody declares, fails here."""
import json
import os
import re
import xml.etree.ElementTree as ET

import pytest

from test_study_contract import STUDIES, own, ROOT

LAYOUT = json.load(open(os.path.join(ROOT, 'web', 'storage', 'study_layout.json')))
SHELL = json.load(open(os.path.join(ROOT, 'web', 'formats', 'shell_looks.json')))
SHELL_PICTURES = os.path.join(ROOT, 'web', 'study-management', 'panels', 'looks_areas.svg')
USED = re.compile(r'var\(--look-([a-z0-9-]+?)(?:-w)?\)')
SVG = '{http://www.w3.org/2000/svg}svg'


def pictures(path):
    """the file's pictures, each its own nested <svg> with a viewBox, as text"""
    root = ET.parse(path).getroot()
    assert root.tag == SVG, f'{path}: not an SVG'
    kids = [k for k in root if k.tag == SVG]
    assert kids and all(k.get('viewBox') for k in kids), f'{path}: each picture is a nested <svg> with its viewBox'
    return [ET.tostring(k, encoding='unicode') for k in kids]


def part_file(study_dir, part):
    return os.path.join(study_dir, LAYOUT['looks'].replace('{part}', part))


@pytest.mark.parametrize('path', [p for p in STUDIES if own(p).get('looks')], ids=lambda p: os.path.basename(os.path.dirname(p)))
def test_each_look_a_study_declares_is_drawn_in_a_picture_of_its_part(path):
    looks, d = own(path)['looks'], os.path.dirname(path)
    keys = {l['key'] for l in looks} | {l['key'] for l in SHELL}
    for part in sorted({l['part'] for l in looks}):
        f = part_file(d, part)
        assert os.path.exists(f), f'{os.path.relpath(f, ROOT)}: the pictures of the study\'s {part} looks'
        drawn = set(USED.findall(''.join(pictures(f))))
        missing = sorted(l['key'] for l in looks if l['part'] == part and l['key'] not in drawn)
        assert not missing, f'{os.path.relpath(f, ROOT)} draws none of {missing}'
        unknown = sorted(drawn - keys)
        assert not unknown, f'{os.path.relpath(f, ROOT)} draws {unknown}, which the study does not declare'


def test_the_shells_own_looks_are_drawn_in_its_picture():
    drawn = set(USED.findall(''.join(pictures(SHELL_PICTURES))))
    assert {l['key'] for l in SHELL} <= drawn and drawn <= {l['key'] for l in SHELL}


def test_a_shell_look_and_a_studys_never_share_a_key():
    shell = {l['key'] for l in SHELL}
    for path in STUDIES:
        assert not shell & {l['key'] for l in own(path).get('looks', [])}, path


def viewing_toggles(items):
    """the Model menu's toggles shown while viewing, in groups too"""
    for x in items:
        if x.get('shows') == 'annotating':
            continue
        if x['kind'] == 'group':
            yield from viewing_toggles(x['items'])
        elif x['kind'] == 'toggle':
            yield x['key']


WITH_MODEL_MENU = [p for p in STUDIES if own(p).get('modelMenu')]


def test_the_model_menu_picture_sweep_covers_the_studies_with_a_model_menu():
    assert len(WITH_MODEL_MENU) >= 5, [os.path.relpath(p, ROOT) for p in WITH_MODEL_MENU]


@pytest.mark.parametrize('path', WITH_MODEL_MENU, ids=lambda p: os.path.basename(os.path.dirname(p)))
def test_each_model_toggle_shown_while_viewing_governs_part_of_the_studys_sample_picture(path):
    """req/shell/image/model-preview: the Model menu's picture is the first of the study's view pictures, and each toggle the
    menu shows while viewing hides or shows some element of it, named by data-control (each toggle that must be on)
    or data-off"""
    f = part_file(os.path.dirname(path), 'view')
    assert os.path.exists(f), f'{os.path.relpath(f, ROOT)}: the picture of the study\'s model the Model menu shows'
    first = ET.fromstring(pictures(f)[0])
    marked = {k for e in first.iter() for a in ('data-control', 'data-off') for k in (e.get(a) or '').split()}
    keys = set(viewing_toggles(own(path)['modelMenu']))
    assert keys, 'the Model menu shows no toggle while viewing'
    assert keys <= marked, f'{os.path.relpath(f, ROOT)} has nothing governed by {sorted(keys - marked)}'
    assert marked <= keys, f'{os.path.relpath(f, ROOT)} marks {sorted(marked - keys)}, no toggle the Model menu shows while viewing'
