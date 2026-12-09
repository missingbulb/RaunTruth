"""req/shell/extractions/migration: the list of what the owner moves by hand in Drive to reach the storage of 2026-12-09,
built from a stand-in Drive that holds drawn settings files and listings. No network, no real id, no real name."""
import copy
import json
import os
import sys

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, '..', '..', '..', 'lab'))
import fetch
import propose

SHA_A = '1234abcd' + '0' * 56
SHA_R1, SHA_R2, SHA_B = 'aaaa1111' + '0' * 56, 'bbbb2222' + '0' * 56, 'cccc3333' + '0' * 56
EMAIL = 'person@example.org'
SETTINGS = 'SETTINGSID'
ROOT = 'ROOTID-of-acme'


class StandInDrive:
    """Files by id and folders by id, as a link-shared Drive answers; an id it holds nothing for is refused."""

    def __init__(self, files, folders):
        self.files, self.folders = files, folders

    def download(self, fid, out):
        if fid not in self.files:
            raise RuntimeError('refused')
        os.makedirs(os.path.dirname(out), exist_ok=True)
        open(out, 'wb').write(json.dumps(self.files[fid]).encode())

    def listing(self, fid):
        if fid not in self.folders:
            raise fetch.CannotList('Drive refused the listing')
        return self.folders[fid]


def entry(fid, name, folder=False):
    return dict(id=fid, name=name, folder=folder)


def world():
    """Study acme: a root holding Data, Analysis and Previews; Data holds x, where a.tif and two r_4.tif are; one model, one
    previews file, and what of before is to be left behind. Ids and an email are in it to be kept out of the list."""
    image = lambda i, name, sha: dict(id=i, name=name, folder='XID', path=['Data', 'x'], sha=sha)
    index = dict(format='rauntruth-images/1', folders=[dict(id='DATAID', name='Data')],
                 images=[image('IMGA', 'a.tif', SHA_A), image('IMGR1', 'r_4.tif', SHA_R1), image('IMGR2', 'r_4.tif', SHA_R2),
                         image('IMGB', 'b.tif', SHA_B)])
    settings = dict(format='rauntruth-study/3', data='DATAID', folders=['DATAID'], extractions='ANALYSISID',
                    index_file='INDEXID', set_by=EMAIL)
    folders = {
        ROOT: [entry('DATAID', 'Data', True), entry('ANALYSISID', 'Analysis', True), entry('PREVIEWSID', 'Previews', True),
               entry(SETTINGS, 'rauntruth-study.json')],
        'DATAID': [entry('XID', 'x', True)],
        'XID': [entry('IMGA', 'a.tif'), entry('IMGR1', 'r_4.tif'), entry('IMGR2', 'r_4.tif'), entry('IMGB', 'b.tif')],
        'ANALYSISID': [entry('M1', 'a__1234abcd.json'), entry('M2', 'r_4__aaaa1111.json'), entry('M3', 'zz__99999999.json'),
                       entry('RUNS', 'Runs', True), entry('EARLIER', 'Earlier', True), entry('OLD', 'a.tif', True),
                       entry('F1', 'run_blobs__v2.json'), entry('F2', 'a__1234abcd.needs_gt'), entry('F3', f'gt_{EMAIL}.json')],
        'PREVIEWSID': [entry('P1', 'XID.tiff')],
    }
    return dict(settings=settings, index=index, folders=folders)


def study_dirs(tmp_path, *names, root=True):
    out = tmp_path / 'studies'
    for n in names:
        (out / n).mkdir(parents=True, exist_ok=True)
        (out / n / 'study.json').write_text(json.dumps(dict(root=f'https://drive.example.org/drive/folders/{ROOT}?usp=sharing') if root else {}))
    return str(out)


def build(tmp_path, w=None, names=('acme',), drop=(), env=None):
    w = copy.deepcopy(w or world())
    files = {SETTINGS: w['settings'], 'INDEXID': w['index']}
    folders = {k: v for k, v in w['folders'].items() if k not in drop}
    text = propose.render(study_dirs(tmp_path, *names), StandInDrive(files, folders),
                          {'RAUNTRUTH_STUDY_ACME': SETTINGS} if env is None else env)
    return text


def lines_with(text, *parts):
    return [l for l in text.splitlines() if all(p in l for p in parts)]


def test_a_model_of_before_is_proposed_to_move_beside_its_image_and_be_renamed(tmp_path):
    text = build(tmp_path)
    assert lines_with(text, 'Analysis/a__1234abcd.json', 'move to Data/x, rename a_model.json')


def test_a_previews_file_is_proposed_to_move_to_the_data_folder_it_is_named_for(tmp_path):
    text = build(tmp_path)
    got = lines_with(text, 'Previews', 'move to Data/x, rename RaunTruth-previews.tiff')
    assert got and 'XID' not in got[0]


def test_a_previews_file_of_before_inside_the_data_folder_is_replaced_by_the_one_in_previews(tmp_path):
    w = world()
    w['folders']['XID'].append(entry('OLDP', 'rauntruth-previews.tiff'))
    text = build(tmp_path, w)
    got = lines_with(text.split('## Move')[1].split('## ')[0], 'Previews', 'move to Data/x, rename RaunTruth-previews.tiff')
    assert got and 'in place of the rauntruth-previews.tiff there' in got[0]


def test_a_data_folder_already_holding_the_new_previews_file_is_proposed_no_move(tmp_path):
    w = world()
    w['folders']['XID'].append(entry('NEWP', 'RaunTruth-previews.tiff'))
    text = build(tmp_path, w)
    assert not lines_with(text, 'rename RaunTruth-previews.tiff')
    assert lines_with(text.split('## Listed apart')[1].split('## ')[0], 'Previews', 'Data/x already holds')


def test_a_previews_file_of_before_with_none_in_previews_for_its_folder_is_listed_apart(tmp_path):
    w = world()
    w['folders']['DATAID'].append(entry('OLDP', 'rauntruth-previews.tiff'))
    apart = build(tmp_path, w).split('## Listed apart')[1].split('## ')[0]
    assert lines_with(apart, 'Data/rauntruth-previews.tiff', 'none in Previews')
    assert not lines_with(apart, 'Data/x/rauntruth-previews.tiff')


def test_two_images_named_alike_in_a_folder_are_listed_to_rename_first_and_their_models_get_no_move(tmp_path):
    text = build(tmp_path)
    first = text.split('## Rename first')[1].split('## ')[0]
    assert first.count('Data/x/r_4.tif') == 2
    assert not lines_with(text, 'r_4__aaaa1111.json', 'move to')
    apart = text.split('## Listed apart')[1].split('## ')[0]
    assert 'r_4__aaaa1111.json' in apart and 'repeat' in apart


def test_the_names_that_repeat_are_those_with_one_stem_whatever_the_extension(tmp_path):
    w = world()
    w['index']['images'][2]['name'] = 'r_4.png'
    assert build(tmp_path, w).split('## Rename first')[1].split('## ')[0].count('Data/x/r_4') == 2


def test_a_model_whose_image_the_listing_lacks_is_listed_apart_with_why_and_gets_no_move(tmp_path):
    text = build(tmp_path)
    apart = text.split('## Listed apart')[1].split('## ')[0]
    assert 'zz__99999999.json' in apart and 'no image' in apart
    assert not lines_with(text, 'zz__99999999.json', 'move to')


def test_an_image_the_index_names_but_its_folder_s_listing_lacks_is_no_image_to_move_a_model_to(tmp_path):
    w = world()
    w['folders']['XID'] = [e for e in w['folders']['XID'] if e['id'] != 'IMGA']
    text = build(tmp_path, w)
    assert not lines_with(text, 'a__1234abcd.json', 'move to')
    assert 'a__1234abcd.json' in text.split('## Listed apart')[1].split('## ')[0]


def test_runs_earlier_subfolders_and_needs_gt_markers_are_listed_as_left_behind(tmp_path):
    left = build(tmp_path).split('## Left behind')[1].split('## ')[0]
    for name in ('Runs', 'Earlier', 'a.tif', 'run_blobs__v2.json', 'a__1234abcd.needs_gt'):
        assert name in left, name


def test_the_data_folders_taggers_must_be_given_write_access_to_are_named(tmp_path):
    text = build(tmp_path)
    assert 'Data' in text.split('## Give write access')[1].split('## ')[0]


def test_a_folder_the_transport_cannot_list_is_named_with_what_could_not_be_proposed_for_want_of_it(tmp_path):
    text = build(tmp_path, drop=('ANALYSISID',))
    could = text.split('## Could not list')[1].split('## ')[0]
    assert 'Analysis' in could and 'model' in could
    assert not lines_with(text, 'move to Data/x, rename a_model.json')
    text = build(tmp_path, drop=('PREVIEWSID',))
    assert 'Previews' in text.split('## Could not list')[1].split('## ')[0]
    assert lines_with(text, 'rename a_model.json')


def test_a_root_that_cannot_be_listed_is_named_with_the_previews_it_stops_and_the_models_go_on(tmp_path):
    text = build(tmp_path, drop=(ROOT,))
    could = text.split('## Could not list')[1].split('## ')[0]
    assert 'root' in could and 'previews' in could
    assert not lines_with(text, 'rename RaunTruth-previews.tiff')
    assert lines_with(text, 'rename a_model.json')


def test_a_settings_file_naming_no_folder_has_its_folders_found_by_name_in_the_root(tmp_path):
    w = world()
    for k in ('data', 'folders', 'extractions'):
        del w['settings'][k]
    w['folders'][ROOT][1]['name'] = 'Extractions'
    text = build(tmp_path, w)
    assert 'Data' in text.split('## Give write access')[1].split('## ')[0]
    assert lines_with(text, 'a__1234abcd.json', 'move to Data/x, rename a_model.json')
    assert lines_with(text, 'Previews', 'move to Data/x, rename RaunTruth-previews.tiff')
    assert '## Could not list' not in text


def test_a_root_with_no_analysis_and_no_previews_folder_has_nothing_to_move_and_nothing_unlisted(tmp_path):
    w = world()
    for k in ('data', 'folders', 'extractions'):
        del w['settings'][k]
    w['folders'][ROOT] = [entry('DATAID', 'Data', True), entry('GTID', 'GT', True)]
    text = build(tmp_path, w)
    assert 'Data' in text.split('## Give write access')[1].split('## ')[0]
    assert '## Move' not in text and '## Could not list' not in text


def test_a_study_with_no_variable_in_the_environment_is_named_and_skipped(tmp_path):
    text = build(tmp_path, names=('acme', 'other'), env={'RAUNTRUTH_STUDY_ACME': SETTINGS})
    assert lines_with(text, 'other', 'RAUNTRUTH_STUDY_OTHER', 'not set')
    assert lines_with(text, 'rename a_model.json')


def test_a_study_with_no_root_has_no_storage_to_list(tmp_path):
    out = study_dirs(tmp_path, 'viewer', root=False)
    text = propose.render(out, StandInDrive({}, {}), {})
    assert 'viewer' in text and 'RAUNTRUTH_STUDY_VIEWER' not in text


def test_a_settings_file_that_cannot_be_read_is_named_and_the_rest_go_on(tmp_path):
    env = {'RAUNTRUTH_STUDY_ACME': SETTINGS, 'RAUNTRUTH_STUDY_OTHER': 'MISSINGID'}
    text = build(tmp_path, names=('acme', 'other'), env=env)
    assert lines_with(text, 'other', 'could not be read') and 'MISSINGID' not in text
    assert lines_with(text, 'rename a_model.json')


def test_a_study_whose_settings_file_still_holds_its_index_is_proposed_from_that_index(tmp_path):
    w = world()
    w['settings'].update(format='rauntruth-study/2', index=w['index'])
    del w['settings']['index_file']
    assert lines_with(build(tmp_path, w), 'rename a_model.json')


def test_the_list_holds_no_email_address_and_no_drive_id(tmp_path):
    text = build(tmp_path)
    assert 'example.org' not in text and '@' not in text
    for secret in (ROOT, 'SETTINGSID', 'INDEXID', 'DATAID', 'XID', 'ANALYSISID', 'PREVIEWSID', 'IMGA', 'M1'):
        assert secret not in text, secret


def test_main_prints_the_list_and_exits_clean(tmp_path, capsys):
    w = world()
    assert propose.main([], StandInDrive({SETTINGS: w['settings'], 'INDEXID': w['index']}, w['folders']),
                        {'RAUNTRUTH_STUDY_ACME': SETTINGS}, study_dirs(tmp_path, 'acme')) == 0
    assert 'rename a_model.json' in capsys.readouterr().out
