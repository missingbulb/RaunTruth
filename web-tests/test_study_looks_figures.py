"""req/setup/settings/looks: every colour and width a study draws over the image is shown in Study Setup beside a picture of
what it changes. Each part's pictures are one file of the study's, at the place the layout fixes for that part, each picture a
nested <svg>; the shell's own looks have theirs beside Setup's looks panel. A look no picture draws, or a picture drawing a look
nobody declares, fails here."""
import json
import os
import re
import xml.etree.ElementTree as ET

import pytest

from test_study_contract import STUDIES, own, ROOT, build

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


LOOKING = [p for p in STUDIES if own(p).get('looks')]


def test_the_looks_sweep_covers_the_studies_with_looks():
    assert len(LOOKING) >= 6, [os.path.basename(os.path.dirname(p)) for p in LOOKING]


@pytest.mark.parametrize('path', LOOKING, ids=lambda p: os.path.basename(os.path.dirname(p)))
def test_each_look_a_study_declares_is_its_own_in_exactly_one_parts_picture(path):
    """Its part is the one whose picture draws it as its own, which the build publishes (req/setup/settings/looks); a
    picture drawing another part's look around its own marks that drawing data-context."""
    looks, d = own(path)['looks'], os.path.dirname(path)
    owners = build.study_layout.look_owners(d)
    wrong = {l['key']: owners.get(l['key'], []) for l in looks if len(owners.get(l['key'], [])) != 1}
    assert not wrong, f'looks not drawn as their own in exactly one part\'s picture: {wrong}'
    stated = {l['key']: (l['part'], owners[l['key']]) for l in looks if 'part' in l and owners[l['key']] != [l['part']]}
    assert not stated, f'a part stated against its picture: {stated}'
    published = build.published_study(d)['looks']
    assert all(l.get('part') == owners[l['key']][0] for l in published), published
    keys = {l['key'] for l in looks} | {l['key'] for l in SHELL}
    for part in sorted({owners[l['key']][0] for l in looks}):
        f = part_file(d, part)
        unknown = sorted(set(USED.findall(''.join(pictures(f)))) - keys)
        assert not unknown, f'{os.path.relpath(f, ROOT)} draws {unknown}, which the study does not declare'


def test_a_look_drawn_around_another_parts_belongs_to_the_part_drawing_it_as_its_own(tmp_path):
    os.makedirs(tmp_path / 'web' / 'looks')
    pic = '<svg xmlns="http://www.w3.org/2000/svg"><svg viewBox="0 0 9 9">{}</svg></svg>'
    (tmp_path / 'web' / 'looks' / 'view.svg').write_text(pic.format('<path stroke="var(--look-a)"/><path stroke="var(--look-b)"/>'))
    (tmp_path / 'web' / 'looks' / 'edit.svg').write_text(pic.format(
        '<g data-context=""><path stroke="var(--look-a)"/></g><path stroke="var(--look-b)" style="stroke-width:var(--look-c-w)"/>'))
    (tmp_path / 'web' / 'looks' / 'ring.svg').write_text(pic.format('<path stroke="var(--look-d)"/>'))
    looks = [{'key': k, 'label': k} for k in 'abcd']
    assert build.study_layout.look_owners(str(tmp_path)) == {'a': ['view'], 'b': ['edit', 'view'], 'c': ['edit']}
    (tmp_path / 'study.json').write_text(json.dumps({'title': 'X', 'looks': looks}))
    assert [l.get('part') for l in build.published_study(str(tmp_path))['looks']] == ['view', None, 'edit', None]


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
