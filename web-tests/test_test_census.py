"""The count of every test there is, by where it runs (dev/tools/build/test_census.py), on a drawn tree of tests."""
import glob
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dev', 'tools', 'build'))
import test_census

CONFTEST = '''
def pytest_configure(config):
    for m in ('full', 'chromium_only', 'flaky(issue, engines)', 'unsupported(issue, why)'):
        config.addinivalue_line('markers', m)
'''
TESTS = '''
import pytest

def test_plain(): pass

@pytest.mark.full
def test_page(): pass

@pytest.mark.full
@pytest.mark.parametrize('n', [1, 2])
def test_page_twice(n): pass

@pytest.mark.full
@pytest.mark.chromium_only
def test_devtools(): pass

@pytest.mark.full
@pytest.mark.flaky(issue=7, engines=['webkit'])
def test_now_and_then(): pass

@pytest.mark.full
@pytest.mark.chromium_only
def test_render_cost(): pass

def test_counts(): pass

@pytest.mark.unsupported(issue=9, why='two devices at once')
def test_two_devices(): pass

@pytest.mark.full
def test_page_counts(): pass
'''


def drawn(tmp_path):
    (tmp_path / 'acme').mkdir()
    (tmp_path / 'acme' / 'conftest.py').write_text(CONFTEST)
    (tmp_path / 'acme' / 'test_acme.py').write_text(TESTS)
    return test_census.census(str(tmp_path), ['acme'])


def test_every_test_is_counted_once_on_chromium_and_the_full_ones_again_on_each_other_engine(tmp_path):
    c = drawn(tmp_path)
    assert c['chromium'] == 10
    assert c['postponed'] == {'firefox': 5, 'webkit': 5}
    assert c['all'] == 20


def test_a_test_ignored_under_a_flaky_mark_is_counted_where_it_is_ignored_with_its_issue(tmp_path):
    assert drawn(tmp_path)['ignored'] == [{'test': 'acme/test_acme.py::test_now_and_then', 'issue': 7, 'engines': ['webkit']}]


def test_every_unsupported_case_is_listed_with_its_issue_and_why(tmp_path):
    assert drawn(tmp_path)['unsupported'] == [{'test': 'acme/test_acme.py::test_two_devices', 'issue': 9, 'why': 'two devices at once'}]


def test_the_line_says_all_of_them(tmp_path):
    line = test_census.said(drawn(tmp_path))
    assert '20 tests' in line and '10 run on Chromium' in line and '10 postponed' in line and '#7' in line, line
    assert 'unsupported, as recorded: test_two_devices (#9)' in line, line


def test_the_line_ends_with_the_store_matrixs_cells_where_they_were_counted(tmp_path):
    c = drawn(tmp_path)
    assert 'store matrix' not in test_census.said(c)
    assert test_census.said({**c, 'store_matrix': 'store matrix: 6 cells, 3 claimed, 3 unsupported'}).endswith('. The store matrix: 6 cells, 3 claimed, 3 unsupported.')


def test_the_paths_chromium_runs_are_read_off_the_test_image_as_folders_there_are():
    # the test image may name its paths outright or by a command that prints them: either way the census gets the folders
    paths = test_census.chromium_paths()
    assert 'web-tests' in paths
    assert all(os.path.isdir(os.path.join(test_census.ROOT, p)) for p in paths), paths


def test_no_test_is_collected_outside_the_set():
    """The tests of a study under unsupported-studies/ are neither run nor counted."""
    out = glob.glob('unsupported-studies/**/test_*.py', root_dir=test_census.ROOT, recursive=True)
    assert len(out) >= 1, 'found no test of an unsupported study: the sweep is not looking at them'
    collected = [os.path.normpath(p) + os.sep for p in test_census.chromium_paths()]
    assert not [f for f in out if f.startswith(tuple(collected))], collected
