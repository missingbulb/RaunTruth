"""req/shell/study/settings: the check that a study's settings file holds every value its study.json may stop holding,
against a stand-in Drive of drawn files. No network, no real id."""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, '..', '..', '..', 'lab'))
import check_settings

SETTINGS = 'SETTINGSID-private'
EMAIL = 'person@example.org'


class StandInDrive:
    def __init__(self, files):
        self.files = files

    def download(self, fid, out):
        if fid not in self.files:
            raise RuntimeError('refused')
        os.makedirs(os.path.dirname(out), exist_ok=True)
        open(out, 'wb').write(json.dumps(self.files[fid]).encode())


def complete():
    return dict(format='rauntruth-study/3', title='Acme', stage='Develop', set_by=EMAIL,
                channels=[dict(name='Dim', colour='#00ff00', shown=True)],
                truth=dict(areas=4, ring='#00ff00'), measures=dict(books='Books'))


def manifest():
    """A study.json still holding every key that is to leave it, bar a description and an article."""
    return dict(root='https://example.org/root', title='Acme', stage='Develop', channels=[dict(name='Dim')],
                groundTruth=dict(areas=4, ring='#00ff00'), results=dict(measures=[dict(key='books', title='Books', count=['books'])]))


def studies(tmp_path, *names, held=None):
    out = tmp_path / 'studies'
    for n in names:
        (out / n).mkdir(parents=True, exist_ok=True)
        (out / n / 'study.json').write_text(json.dumps(manifest() if held is None else held))
    return str(out)


def check(tmp_path, doc, names=('acme',), env=None, held=None):
    files = {SETTINGS: doc}
    return check_settings.run(studies(tmp_path, *names, held=held), StandInDrive(files),
                              {'RAUNTRUTH_STUDY_ACME': SETTINGS} if env is None else env)


def test_a_settings_file_holding_every_value_passes(tmp_path):
    text, code = check(tmp_path, complete())
    assert code == 0 and 'acme' in text and 'ok' in text


def test_a_file_lacking_a_value_is_named_with_the_keys_it_lacks_and_exits_1(tmp_path):
    for key, shown in (('title', 'title'), ('channels', 'channels'), ('stage', 'stage'), ('measures', 'measures'),
                       ('truth.areas', 'truth.areas'), ('truth.ring', 'truth.ring')):
        doc = complete()
        if '.' in key:
            del doc['truth'][key.split('.')[1]]
        else:
            del doc[key]
        text, code = check(tmp_path, doc)
        assert code == 1, key
        assert shown in text.split('lacks')[1], (key, text)
        assert 'title' not in text.split('lacks')[1] or key == 'title'


def test_a_file_lacking_several_names_them_all(tmp_path):
    doc = complete()
    del doc['title'], doc['stage']
    text, code = check(tmp_path, doc)
    assert code == 1 and 'title' in text and 'stage' in text


def test_a_measure_without_a_label_is_a_value_lacking_and_so_is_a_stage_that_is_none_of_the_five(tmp_path):
    doc = complete()
    doc['measures'] = dict(books='')
    assert 'measures' in check(tmp_path, doc)[0].split('lacks')[1]
    # a label under the measure's title, not its key, is tied to nothing once the title leaves study.json
    doc['measures'] = dict(Books='Books')
    assert 'measures' in check(tmp_path, doc)[0].split('lacks')[1]
    doc = complete()
    doc['stage'] = 'Elsewhere'
    assert 'stage' in check(tmp_path, doc)[0].split('lacks')[1]


def test_a_description_and_an_article_the_study_json_holds_are_values_the_file_must_hold_too(tmp_path):
    held = dict(manifest(), description='What it is.', article='https://example.org/a')
    text, code = check(tmp_path, complete(), held=held)
    assert code == 1 and 'description' in text.split('lacks')[1] and 'article' in text.split('lacks')[1]
    text, code = check(tmp_path, dict(complete(), description='What it is.', article='https://example.org/a'), held=held)
    assert code == 0, text


def test_a_value_the_study_json_never_held_is_none_the_file_lacks(tmp_path):
    held = manifest()
    del held['channels'], held['groundTruth']['areas'], held['results']
    doc = complete()
    del doc['channels'], doc['truth']['areas'], doc['measures']
    text, code = check(tmp_path, doc, held=held)
    assert code == 0, text


def test_a_file_that_is_not_a_settings_file_or_cannot_be_read_fails_the_check(tmp_path):
    text, code = check(tmp_path, ['not', 'a', 'settings', 'file'])
    assert code == 1 and 'acme' in text
    text, code = check(tmp_path, complete(), env={'RAUNTRUTH_STUDY_ACME': 'GONE-private'})
    assert code == 1 and 'could not be read' in text


def test_a_study_with_no_variable_fails_the_check_naming_the_variable(tmp_path):
    text, code = check(tmp_path, complete(), env={})
    assert code == 1 and 'RAUNTRUTH_STUDY_ACME' in text and 'not set' in text


def test_a_study_with_no_root_has_no_settings_file_and_is_left_out(tmp_path):
    out = tmp_path / 'studies'
    (out / 'viewer').mkdir(parents=True)
    (out / 'viewer' / 'study.json').write_text('{}')
    text, code = check_settings.run(str(out), StandInDrive({}), {})
    assert code == 0 and 'viewer' in text


def test_the_output_holds_no_id_and_no_email(tmp_path):
    for env in (None, {}, {'RAUNTRUTH_STUDY_ACME': 'GONE-private'}):
        text, _ = check(tmp_path, complete(), env=env)
        assert 'private' not in text and EMAIL not in text and 'example.org' not in text and '@' not in text


def test_main_prints_the_check_and_exits_with_its_code(tmp_path, capsys):
    doc = complete()
    del doc['title']
    code = check_settings.main([], StandInDrive({SETTINGS: doc}), {'RAUNTRUTH_STUDY_ACME': SETTINGS}, studies(tmp_path, 'acme'))
    assert code == 1 and 'title' in capsys.readouterr().out
