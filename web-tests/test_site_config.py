"""req/shell/drive/dialog, req/shell/account/sign-in — the deploy's repository variables reach the page through web/config.js.

Run: python3 web-tests/test_site_config.py

How it works: the build's config_js runs in process on drawn variables; one case globs the studies for one to build a
page of.
"""
import glob
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
sys.path.insert(0, os.path.join(HERE, '..', 'dev', 'tools', 'build'))
import build


def settings(text):
    return json.loads(text.split('window.RAUNTRUTH_CONFIG = ', 1)[1].rstrip().rstrip(';'))


def test_the_deploy_variables_become_the_page_settings():
    got = settings(build.config_js({'GOOGLE_API_KEY': 'AIza"x'}))
    assert got == {'google': {'apiKey': 'AIza"x', 'clientId': ''}, 'dropbox': {'appKey': ''}, 'microsoft': {'clientId': ''}}
    got = settings(build.config_js({'GOOGLE_API_KEY': 'AIza"x', 'GOOGLE_CLIENT_ID': 'acme.apps.googleusercontent.com', 'DROPBOX_APP_KEY': 'acme-key', 'MICROSOFT_CLIENT_ID': 'acme-app'}))
    assert got == {'google': {'apiKey': 'AIza"x', 'clientId': 'acme.apps.googleusercontent.com'}, 'dropbox': {'appKey': 'acme-key'}, 'microsoft': {'clientId': 'acme-app'}}


def test_a_local_preview_keeps_the_committed_settings():
    assert build.config_js({}) is None
    assert build.config_js({'GOOGLE_API_KEY': ''}) is None


def drawn_studies(tmp_path):
    """studies/<id>/study.json for three rooted studies, one of them with no stage, and one with no root."""
    made = {'alpha': dict(title='Alpha (study.json)', stage='Develop', description='What alpha is.', icon='icon.svg', root='https://drive.google.com/drive/folders/ROOTALPHA0001'),
            'beta': dict(stage='Review', root='https://drive.google.com/drive/folders/ROOTBETA00002'),
            'gamma': dict(title='Gamma (study.json)', root='https://drive.google.com/drive/folders/ROOTGAMMA0003'),
            'viewer': dict(title='Viewer (study.json)', stage=None, description='Any image, no store.')}
    for sid, m in made.items():
        os.makedirs(tmp_path / 'studies' / sid)
        (tmp_path / 'studies' / sid / 'study.json').write_text(json.dumps(m))
    return str(tmp_path)


def test_the_directory_is_written_from_the_study_jsons_alone(tmp_path, monkeypatch):
    """req/shell/study/directory: no environment variable is read and no settings file is, so the release holds no secret for it."""
    import urllib.request
    root = drawn_studies(tmp_path)
    for name in ('RAUNTRUTH_STUDY_ALPHA', 'RAUNTRUTH_STUDY_BETA'):
        monkeypatch.setenv(name, 'SECRETFILEID')

    def refused(*a, **k):
        raise AssertionError('the directory reached for the network')
    monkeypatch.setattr(urllib.request, 'urlopen', refused)
    listing = build.studies(root)
    got = {s['id']: s for s in listing}
    assert (got['alpha']['title'], got['alpha']['stage'], got['alpha']['description'], got['alpha']['icon'], got['alpha']['root']) == \
        ('Alpha (study.json)', 'Develop', 'What alpha is.', 'web/icon.svg', 'https://drive.google.com/drive/folders/ROOTALPHA0001')
    assert 'SECRETFILEID' not in json.dumps(listing)
    assert all('settings' not in s for s in listing)


def test_a_rooted_study_without_a_title_is_listed_by_its_id_and_one_without_a_stage_in_setup(tmp_path):
    """req/shell/study/directory: what the study.json lacks is the id for a title and Setup for a stage."""
    got = {s['id']: s for s in build.studies(drawn_studies(tmp_path))}
    assert (got['beta']['title'], got['beta']['stage']) == ('beta', 'Review') and 'description' not in got['beta']
    assert (got['gamma']['title'], got['gamma']['stage']) == ('Gamma (study.json)', 'Setup')
    assert got['gamma']['root'] == 'https://drive.google.com/drive/folders/ROOTGAMMA0003'


def test_a_study_with_no_root_is_listed_from_its_study_json(tmp_path):
    """req/shell/study/directory (Tentative): the Image Viewer has no settings file."""
    got = {s['id']: s for s in build.studies(drawn_studies(tmp_path))}
    assert got['viewer']['title'] == 'Viewer (study.json)' and got['viewer']['description'] == 'Any image, no store.'
    assert 'root' not in got['viewer'] and 'settings' not in got['viewer']


def test_the_directory_is_ordered_by_title(tmp_path):
    """req/shell/study/directory: by title, case apart."""
    titles = [s['title'] for s in build.studies(drawn_studies(tmp_path))]
    assert titles == sorted(titles, key=str.lower)


def test_a_study_page_carries_the_study_jsons_title_and_description(tmp_path):
    """req/shell/site/icons: og:title, og:description and <title> of app/<id>.html are the study.json's, which a link preview can read."""
    first = sorted(glob.glob(os.path.join(ROOT, 'studies', '*', 'study.json')))[0]
    meta = json.load(open(first))
    build.assemble(ROOT, str(tmp_path), {})
    page = (tmp_path / 'app' / (os.path.basename(os.path.dirname(first)) + '.html')).read_text()
    assert f"<title>{meta['title']}</title>" in page
    assert re.search(r'og:title" content="' + re.escape(meta['title']) + '"', page)
    assert re.search(r'og:description" content="' + re.escape(meta['description']), page)


def main():
    test_the_deploy_variables_become_the_page_settings()
    test_a_local_preview_keeps_the_committed_settings()
    print('ok')


if __name__ == '__main__':
    main()
