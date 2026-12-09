"""req/shell/drive/dialog, req/shell/account/sign-in — the deploy's repository variables reach the page through web/config.js.

Run: python3 web-tests/test_site_config.py
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
sys.path.insert(0, os.path.join(HERE, '..', 'dev', 'tools', 'build'))
import build


def settings(text):
    return json.loads(text.split('window.NOR_CONFIG = ', 1)[1].rstrip().rstrip(';'))


def test_the_deploy_variables_become_the_page_settings():
    got = settings(build.config_js({'GOOGLE_API_KEY': 'AIza"x'}))
    assert got == {'google': {'apiKey': 'AIza"x', 'clientId': ''}}
    got = settings(build.config_js({'GOOGLE_API_KEY': 'AIza"x', 'GOOGLE_CLIENT_ID': 'acme.apps.googleusercontent.com'}))
    assert got == {'google': {'apiKey': 'AIza"x', 'clientId': 'acme.apps.googleusercontent.com'}}


def test_a_local_preview_keeps_the_committed_settings():
    assert build.config_js({}) is None
    assert build.config_js({'GOOGLE_API_KEY': ''}) is None


class Served:
    """A transport that downloads drawn settings files by id, as the lab's does, never the network."""

    def __init__(self, files):
        self.files, self.asked = files, []

    def download(self, drive_id, out):
        self.asked.append(drive_id)
        got = self.files[drive_id]
        if isinstance(got, Exception):
            raise got
        with open(out, 'w') as f:
            f.write(got if isinstance(got, str) else json.dumps(got))


def drawn_studies(tmp_path):
    """studies/<id>/study.json for three rooted studies with a stage, and one with no root."""
    made = {'alpha': dict(title='Alpha (study.json)', stage='Develop', root='https://drive.google.com/drive/folders/ROOTALPHA0001'),
            'beta': dict(title='Beta (study.json)', stage='Develop', root='https://drive.google.com/drive/folders/ROOTBETA00002'),
            'gamma': dict(title='Gamma (study.json)', stage='Develop', root='https://drive.google.com/drive/folders/ROOTGAMMA0003'),
            'viewer': dict(title='Viewer (study.json)', stage=None, description='Any image, no store.')}
    for sid, m in made.items():
        os.makedirs(tmp_path / 'studies' / sid)
        (tmp_path / 'studies' / sid / 'study.json').write_text(json.dumps(m))
    return str(tmp_path)


def test_the_directory_names_each_study_by_its_settings_file_read_at_the_release(tmp_path):
    """req/shell/study/directory: the title, stage and description are the settings file's, read by the id the environment holds."""
    root = drawn_studies(tmp_path)
    transport = Served({'FILEALPHA': {'format': 'rauntruth-study/3', 'title': 'Alpha renamed', 'stage': 'Analyze', 'description': 'What alpha is.'}})
    got = {s['id']: s for s in build.studies(root, transport, {'RAUNTRUTH_STUDY_ALPHA': 'FILEALPHA'})}
    assert (got['alpha']['title'], got['alpha']['stage'], got['alpha']['description'], got['alpha']['settings']) == \
        ('Alpha renamed', 'Analyze', 'What alpha is.', 'FILEALPHA')
    assert got['alpha']['root'] == 'ROOTALPHA0001'


def test_a_study_the_build_cannot_read_is_listed_by_its_id_in_setup_and_the_release_goes_on(tmp_path, capsys):
    """req/shell/study/directory: no variable, or a download that raises, lists the study by its id with no description and no settings."""
    root = drawn_studies(tmp_path)
    transport = Served({'FILEBETA': RuntimeError('Drive refused the file')})
    got = {s['id']: s for s in build.studies(root, transport, {'RAUNTRUTH_STUDY_BETA': 'FILEBETA'})}
    for sid in ('beta', 'gamma'):
        assert (got[sid]['title'], got[sid]['stage']) == (sid, 'Setup'), got[sid]
        assert 'description' not in got[sid] and 'settings' not in got[sid]
        assert got[sid]['root']
    said = capsys.readouterr().err
    assert 'beta' in said and 'gamma' in said, said
    assert 'FILEBETA' not in said


def test_a_study_with_no_root_is_listed_from_its_study_json(tmp_path):
    """req/shell/study/directory (Tentative): the Image Viewer has no settings file."""
    got = {s['id']: s for s in build.studies(drawn_studies(tmp_path), Served({}), {})}
    assert got['viewer']['title'] == 'Viewer (study.json)' and got['viewer']['description'] == 'Any image, no store.'
    assert 'root' not in got['viewer'] and 'settings' not in got['viewer']


def test_a_key_the_settings_file_lacks_is_the_study_jsons(tmp_path):
    """req/shell/study/settings: the study's study.json stands in for what the file does not say."""
    root = drawn_studies(tmp_path)
    transport = Served({'FILEALPHA': {'format': 'rauntruth-study/3', 'stage': 'Nonsense'}})
    got = {s['id']: s for s in build.studies(root, transport, {'RAUNTRUTH_STUDY_ALPHA': 'FILEALPHA'})}
    assert (got['alpha']['title'], got['alpha']['stage']) == ('Alpha (study.json)', 'Develop')
    assert got['alpha']['settings'] == 'FILEALPHA'


def test_the_directory_holds_no_id_but_the_settings_files_and_the_roots(tmp_path):
    """req/shell/study/directory: of the environment, only a settings file's id reaches the text."""
    root = drawn_studies(tmp_path)
    transport = Served({'FILEALPHA': {'title': 'A'}, 'SECRETBETA': {'title': 'B'}})
    text = json.dumps(build.studies(root, transport, {'RAUNTRUTH_STUDY_ALPHA': 'FILEALPHA', 'RAUNTRUTH_STUDY_BETA': 'SECRETBETA', 'HOME': '/home/someone'}))
    assert '/home/someone' not in text
    assert 'FILEALPHA' in text and 'ROOTALPHA0001' in text


def test_a_study_page_carries_the_directorys_title_and_description_not_study_jsons(tmp_path):
    """req/shell/site/icons: og:title, og:description and <title> of app/<id>.html are what the directory holds."""
    transport = Served({'FILENOR': {'format': 'rauntruth-study/3', 'title': 'Directory title', 'description': 'Directory description.'}})
    build.assemble(ROOT, str(tmp_path), {'RAUNTRUTH_STUDY_NOR': 'FILENOR'}, transport)
    page = (tmp_path / 'app' / 'nor.html').read_text()
    assert '<title>Directory title</title>' in page
    assert re.search(r'og:title" content="Directory title"', page) and re.search(r'og:description" content="Directory description\."', page)
    assert re.search(r'name="description" content="Directory description\."', page)


def main():
    test_the_deploy_variables_become_the_page_settings()
    test_a_local_preview_keeps_the_committed_settings()
    print('ok')


if __name__ == '__main__':
    main()


def test_the_release_reads_a_settings_file_with_the_standard_library_alone(tmp_path, monkeypatch):
    """req/shell/study/directory: the release's runner has no gdown, so the build's own read of a settings file needs none."""
    import io
    import urllib.request
    root = drawn_studies(tmp_path)
    monkeypatch.setitem(sys.modules, 'gdown', None)
    asked = []

    def served(url, timeout=None):
        asked.append(url)
        return io.BytesIO(json.dumps({'format': 'rauntruth-study/3', 'title': 'Alpha from Drive', 'stage': 'Analyze'}).encode())
    monkeypatch.setattr(urllib.request, 'urlopen', served)
    got = {s['id']: s for s in build.studies(root, env={'RAUNTRUTH_STUDY_ALPHA': 'FILEALPHA'})}
    assert (got['alpha']['title'], got['alpha']['stage']) == ('Alpha from Drive', 'Analyze'), got['alpha']
    assert len(asked) == 1 and 'FILEALPHA' in asked[0]
