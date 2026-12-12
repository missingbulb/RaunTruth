"""req/shell/load/from in every real study: a visitor not signed in opens a drawn sample of each format the study accepts
(study_samples.py) from the Open Image dialog's folder listing, from its index row once Study Setup has built the index, from the
recently opened with no copy kept, from an address naming it, and offline from the copy kept, in headless Chromium against a
stand-in Google (study_conformance_driver.mjs), the studies side by side, a case each. It catches a study that cannot open its own formats one of those ways; not a real
file unlike the drawn ones, Drive behaviour the fake lacks, or the real worker and CDNs, which the live check after a release does."""
import json
import os

import pytest

import study_samples
from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full
STUDIES_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'studies')


def with_a_drive_root():
    """Every real study that keeps its images in a Drive folder, as the driver takes them when asked for none."""
    found = []
    for i in sorted(os.listdir(STUDIES_DIR)):
        path = os.path.join(STUDIES_DIR, i, 'study.json')
        if os.path.exists(path):
            with open(path, encoding='utf-8') as f:
                if json.load(f).get('root'):
                    found.append(i)
    return found


STUDIES = with_a_drive_root()
assert len(STUDIES) >= 4, f'every real study with a Drive root is driven, each a case of its own: {STUDIES}'


@pytest.mark.parametrize('study', STUDIES)
def test_every_study_opens_each_format_it_accepts_every_way_a_visitor_reaches_it(tmp_path, answers, study):  # noqa: F811  (pytest passes the imported fixture by its name)
    root = tmp_path / 'drive'
    root.mkdir()
    samples = {e: study_samples.draw(str(root), e) for e in study_samples.FORMATS}
    (tmp_path / 'samples.json').write_text(json.dumps(samples), encoding='utf-8')
    run('study_conformance_driver.mjs', answers[0], answers[1], str(root), str(tmp_path / 'samples.json'), study, timeout=600)
