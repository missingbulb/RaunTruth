"""req/checks/quick-loop/reads: the files of the repo each test reads, recorded from its own Python, the Pythons and
the Nodes it starts, and folded into a map."""
import io
import json
import os
import subprocess
import sys
import zipfile

import pytest

import reads

sys.path.insert(0, os.path.join(reads.ROOT, 'dev', 'tools', 'build'))
from drivers import run_driver  # noqa: E402 - the build's, once its folder is on the path

HERE = 'dev/tools/test-image'
ME = f'{HERE}/test_reads_map.py'


def at(path):
    return os.path.join(reads.ROOT, path)


def test_a_path_is_named_as_the_repo_names_it_and_a_compiled_module_as_its_source():
    assert reads.within(at('web/index.html')) == 'web/index.html'
    assert reads.within(at('lab/__pycache__/score.cpython-312.pyc')) == 'lab/score.py'
    assert reads.within(reads.ROOT) == '.'
    assert reads.within(os.path.dirname(reads.ROOT)) is None
    assert reads.within(reads.ROOT + '-other/file') is None
    assert reads.within(at('web-tests/node_modules/pyodide/pyodide.mjs')) is None
    assert reads.within(7) is None


def recorded(tmp_path, own, events, test=None):
    recorder = reads.Recorder(str(tmp_path), test=test, own=own)
    for event, args in events:
        recorder.audit(event, args)
    recorder.flush()
    found = [json.loads(line) for name in sorted(os.listdir(tmp_path)) for line in open(tmp_path / name)]
    return {r['test']: r['events'] for r in found}


def test_what_a_python_opens_writes_and_lists_is_recorded_in_order(tmp_path):
    events = [('open', (at('web/a.json'), 'r', os.O_RDONLY)), ('open', (at('web/out.json.1.tmp'), 'w', os.O_WRONLY | os.O_CREAT)),
              ('os.rename', (at('web/out.json.1.tmp'), at('web/out.json'), -1, -1)), ('os.scandir', (at('studies'),)),
              ('subprocess.Popen', ('git', ['git', 'ls-files', '-z'], None, None)), ('subprocess.Popen', ('git', ['git', 'log'], None, None)),
              ('open', ('/etc/hosts', 'r', os.O_RDONLY)), ('open', (3, 'r', os.O_RDONLY)), ('open', (str(tmp_path / 'own.jsonl'), 'r', os.O_RDONLY))]
    assert recorded(tmp_path, False, events, test='t.py::test_x (call)') == {
        't.py::test_x (call)': [['r', 'web/a.json'], ['w', 'web/out.json'], ['l', 'studies'], ['l', '**']]}


def test_pytests_own_python_records_under_the_test_running_then_and_nothing_while_collecting(tmp_path, monkeypatch):
    recorder = reads.Recorder(str(tmp_path), own=True)
    recorder.collecting = True
    recorder.audit('open', (at('web/collected.py'), 'r', os.O_RDONLY))
    recorder.collecting = False
    monkeypatch.setenv('PYTEST_CURRENT_TEST', 't.py::test_one (setup)')
    recorder.audit('open', (at('web/a.json'), 'r', os.O_RDONLY))
    monkeypatch.setenv('PYTEST_CURRENT_TEST', 't.py::test_one (call)')
    recorder.audit('open', (at('web/b.json'), 'r', os.O_RDONLY))
    recorder.flush()
    found = {json.loads(line)['test']: json.loads(line)['events'] for name in os.listdir(tmp_path) for line in open(tmp_path / name)}
    assert found == {'t.py::test_one (setup)': [['r', 'web/a.json']], 't.py::test_one (call)': [['r', 'web/b.json']]}


def test_a_python_a_test_starts_records_under_that_test(tmp_path):
    env = {**os.environ, 'TEST_READS': str(tmp_path), 'PYTHONPATH': reads.CHILD, 'PYTEST_CURRENT_TEST': 't.py::test_outer (call)'}
    code = f'import os; os.environ["PYTEST_CURRENT_TEST"] = "inner"; open({at(ME)!r}).close()'
    subprocess.run([sys.executable, '-c', code], env=env, check=True)
    found = [r for r in reads.records(str(tmp_path)) if r['by'] == 'python']
    assert [(r['test'], ['r', ME] in r['events']) for r in found] == [('t.py::test_outer (call)', True)]


@pytest.mark.full
def test_a_node_run_driver_starts_records_what_it_reads_imports_and_lists(tmp_path, monkeypatch):
    out = tmp_path / 'out'
    out.mkdir()
    monkeypatch.setenv('TEST_READS', str(out))
    script = tmp_path / 'reader.mjs'
    script.write_text(f'''import fs from "node:fs";
import {{ readFile }} from "node:fs/promises";
fs.readFileSync({at(ME)!r});
await readFile({at(HERE + "/shard.py")!r});
fs.readdirSync({at(HERE)!r});
''')
    run_driver(str(script), env={'PATH': os.environ['PATH']})
    found = [r for r in reads.records(str(out)) if r['by'] == 'node']
    assert len(found) == 1 and found[0]['test'] == os.environ['PYTEST_CURRENT_TEST']
    assert [e for e in found[0]['events'] if e[1].startswith(HERE)] == [
        ['r', f'{HERE}/shard.py'], ['r', ME], ['l', HERE]]


def test_run_driver_preloads_no_recorder_where_nothing_records(tmp_path, monkeypatch):
    monkeypatch.delenv('TEST_READS', raising=False)
    script = tmp_path / 'plain.mjs'
    script.write_text('console.log(process.execArgv.length);')
    assert run_driver(str(script), check=False).stdout.strip() == '0'


FILES = ['t/conftest.py', 't/test_a.py', 't/test_b.py', 't/helper.py', 'tools/build.py', 'tools/layout.py', 'app/a.js', 'app/b.js',
         'app/shared.js', 'studies/one/study.json', 'studies/two/study.json', 'web/index.html', 'docs/notes.md']
EDGES = {'t/test_a.py': {'t/helper.py'}, 't/conftest.py': set()}


def fold(*records):
    found = reads.fold([{'test': t, 'by': by, 'events': es} for t, by, es in records], FILES, EDGES)
    return {t: sorted(f for n in ns for f in found['sets'][n]) for t, ns in found['tests'].items()}, found


def test_a_test_takes_what_was_read_while_it_ran_and_its_files_imports():
    tests, _ = fold(('t/test_a.py::test_one (call)', 'node', [['r', 'app/a.js'], ['r', 'app/shared.js'], ['r', 'web-tests/node_modules/x.js']]),
                    ('t/test_a.py::test_one (call)', 'pytest', [['r', 'web/index.html']]),
                    ('t/test_b.py::test_two (call)', 'pytest', []))
    assert tests == {'t/test_a.py::test_one': ['app/a.js', 'app/shared.js', 't/conftest.py', 't/helper.py', 't/test_a.py', 'web/index.html'],
                     't/test_b.py::test_two': ['t/conftest.py', 't/test_b.py']}


def test_what_a_tests_setup_or_teardown_read_goes_to_every_test_of_its_file():
    tests, _ = fold(('t/test_a.py::test_one (setup)', 'node', [['r', 'app/a.js']]),
                    ('t/test_a.py::test_one (call)', 'pytest', []), ('t/test_a.py::test_two (call)', 'pytest', []),
                    ('t/test_a.py::test_two (teardown)', 'pytest', [['r', 'app/b.js']]), ('t/test_b.py::test_three (call)', 'pytest', []))
    assert [f for f in tests['t/test_a.py::test_one'] if f.startswith('app/')] == ['app/a.js', 'app/b.js']
    assert tests['t/test_a.py::test_one'] == tests['t/test_a.py::test_two']
    assert [f for f in tests['t/test_b.py::test_three'] if f.startswith('app/')] == []


def test_what_was_read_under_no_test_is_read_by_all_and_kept_out_of_each():
    tests, found = fold((None, 'python', [['r', 'tools/layout.py']]),
                        ('t/test_a.py::test_one (call)', 'pytest', [['r', 'tools/layout.py'], ['r', 'app/a.js']]))
    assert found['all'] == ['tools/layout.py']
    assert 'tools/layout.py' not in tests['t/test_a.py::test_one'] and 'app/a.js' in tests['t/test_a.py::test_one']


def test_a_file_the_build_wrote_gives_its_readers_what_the_build_read_to_write_it():
    build = (None, 'python', [['i', 'tools/layout.py'], ['l', 'studies'], ['r', 'studies/one/study.json'], ['r', 'studies/two/study.json'],
                              ['w', 'web/studies.json'], ['r', 'web/index.html'], ['w', 'site/index.html'], ['r', 'docs/notes.md'], ['w', 'web/notes.json'],
                              ['r', 'site/index.html'], ['w', 'site/one.html'], ['w', 'site/two.html']])
    tests, found = fold(build,
                        ('t/test_a.py::test_one (call)', 'node', [['r', 'web/studies.json']]),
                        ('t/test_b.py::test_two (call)', 'node', [['r', 'site/two.html']]),
                        ('t/test_b.py::test_three (call)', 'pytest', []))
    # the build's own modules are under every test; what it copied is only its outputs' readers'
    assert found['all'] == ['tools/layout.py']
    assert [f for f in tests['t/test_a.py::test_one'] if not f.startswith('t/')] == ['studies/', 'studies/one/study.json', 'studies/two/study.json']
    # a file made from one the build made, and one written with nothing read since the last
    assert [f for f in tests['t/test_b.py::test_two'] if not f.startswith('t/')] == ['web/index.html']
    assert [f for f in tests['t/test_b.py::test_three'] if not f.startswith('t/')] == []


def test_a_file_a_test_wrote_itself_gives_it_nothing_of_the_builds():
    tests, _ = fold((None, 'python', [['r', 'docs/notes.md'], ['w', 'web/notes.json']]),
                    ('t/test_a.py::test_one (call)', 'python', [['r', 'app/a.js'], ['w', 'web/notes.json'], ['r', 'web/notes.json']]))
    assert 'docs/notes.md' not in tests['t/test_a.py::test_one'] and 'app/a.js' in tests['t/test_a.py::test_one']


def test_a_listing_is_kept_for_a_folder_of_the_repo_and_for_the_whole_of_it():
    tests, _ = fold(('t/test_a.py::test_one (call)', 'pytest', [['l', 'studies'], ['l', 'studies/one'], ['l', 'dev/build/tmp1'], ['l', '**'], ['l', '.']]))
    assert [f for f in tests['t/test_a.py::test_one'] if not f.startswith('t/')] == ['**', './', 'studies/', 'studies/one/']


def test_files_the_same_tests_read_share_a_set():
    _, found = fold(('t/test_a.py::test_one (call)', 'node', [['r', 'app/a.js'], ['r', 'app/shared.js']]),
                    ('t/test_b.py::test_two (call)', 'node', [['r', 'app/b.js'], ['r', 'app/shared.js'], ['r', 'web/index.html']]))
    assert ['app/b.js', 't/test_b.py', 'web/index.html'] in found['sets'] and ['app/shared.js', 't/conftest.py'] in found['sets']
    assert sorted(f for s in found['sets'] for f in s) == sorted(set(f for s in found['sets'] for f in s))


def test_the_map_cut_to_some_tests_keeps_what_they_read_and_no_more():
    _, found = fold((None, 'python', [['r', 'tools/layout.py']]),
                    ('t/test_a.py::test_one (call)', 'node', [['r', 'app/a.js'], ['r', 'app/shared.js']]),
                    ('t/test_b.py::test_two (call)', 'node', [['r', 'app/b.js'], ['r', 'app/shared.js']]))
    cut = reads.only(found, {'t/test_a.py::test_one', 't/test_gone.py::test_never_recorded'})
    assert list(cut['tests']) == ['t/test_a.py::test_one'] and cut['all'] == ['tools/layout.py']
    assert sorted(f for s in cut['sets'] for f in s) == ['app/a.js', 'app/shared.js', 't/conftest.py', 't/helper.py', 't/test_a.py']


def test_a_files_imports_are_a_relative_one_by_its_place_and_a_python_module_by_its_name_anywhere():
    text = {'app/a.js': 'import { x } from "./shared.js";\nexport * from "../lib/deep.js?v=2";\nconst later = await import("./lazy.mjs");\nimport fs from "node:fs";',
            'app/shared.js': '', 'lib/deep.js': '', 'app/lazy.mjs': '',
            't/test_a.py': 'import os\nimport helper\nfrom pkg.layout import place\n\ndef test_x():\n    from model import fit\n',
            't/helper.py': 'def broken(:', 'pkg/layout.py': '', 'one/model.py': '', 'two/model.py': '', 'docs/notes.md': 'import helper'}
    edges = reads.graph(list(text), text.__getitem__)
    assert edges['app/a.js'] == {'app/shared.js', 'lib/deep.js', 'app/lazy.mjs'}
    assert edges['t/test_a.py'] == {'t/helper.py', 'pkg/layout.py', 'one/model.py', 'two/model.py'}
    assert edges['t/helper.py'] == set() and 'docs/notes.md' not in edges
    assert reads.closure({'t/test_a.py'}, {**edges, 'pkg/layout.py': {'app/a.js'}}) >= {'pkg/layout.py', 'app/a.js', 'app/shared.js'}


def test_a_test_file_takes_the_conftest_of_each_folder_above_it():
    files = {'conftest.py', 'a/conftest.py', 'a/b/test_x.py', 'a/c/conftest.py'}
    assert reads.conftests('a/b/test_x.py', files) == {'conftest.py', 'a/conftest.py'}


def test_the_map_reads_back_as_it_was_written(tmp_path, monkeypatch):
    in_tmp(tmp_path, monkeypatch)
    _, found = fold(('t/test_a.py::test_one (call)', 'node', [['r', 'app/a.js']]), ('t/test_b.py::test_two (call)', 'pytest', []))
    recorded_at = {'commit': 'c0', 'at': '2026-12-01', 'run': None}
    reads.write(found, recorded_at)
    assert reads.load() == {**found, 'recorded': recorded_at}


def in_tmp(tmp_path, monkeypatch):
    import by_study
    monkeypatch.setattr(by_study, 'ROOT', str(tmp_path))
    monkeypatch.setattr(reads, 'MAP', str(tmp_path / 'test_reads.GENERATED.json'))


def gh_answering(monkeypatch, artifacts, held):
    import shard
    monkeypatch.setattr(shard, 'gh', lambda *a: json.dumps({'artifacts': artifacts}))
    packed = io.BytesIO()
    with zipfile.ZipFile(packed, 'w') as z:
        z.writestr(os.path.basename(reads.MAP), json.dumps(held))
    asked = []
    monkeypatch.setattr(subprocess, 'run', lambda args, **k: asked.append(args) or subprocess.CompletedProcess(args, 0, packed.getvalue(), b''))
    return asked


def test_the_map_is_taken_from_the_newest_run_on_main_that_uploaded_one(tmp_path, monkeypatch, capsys):
    in_tmp(tmp_path, monkeypatch)
    held = {'recorded': {'commit': 'c' * 40, 'at': '2026-12-10', 'run': 'https://example.test/runs/7'}, 'all': [], 'sets': [], 'tests': {}}
    run = {'head_branch': 'main'}
    asked = gh_answering(monkeypatch, [{'id': 3, 'expired': False, 'workflow_run': {'head_branch': 'a-branch'}},
                                       {'id': 2, 'expired': True, 'workflow_run': run}, {'id': 1, 'expired': False, 'workflow_run': run}], held)
    reads.measure('acme/repo')
    assert asked[0][-1] == 'repos/acme/repo/actions/artifacts/1/zip'
    assert reads.load() == held and 'runs/7' in capsys.readouterr().out


def test_with_no_recorded_run_on_main_the_map_is_left_as_it_is(tmp_path, monkeypatch):
    in_tmp(tmp_path, monkeypatch)
    asked = gh_answering(monkeypatch, [{'id': 3, 'expired': False, 'workflow_run': {'head_branch': 'a-branch'}}], {})
    reads.measure('acme/repo')
    assert asked == [] and not os.path.exists(reads.MAP)


def test_a_download_github_refuses_fails_saying_what_it_answered(tmp_path, monkeypatch):
    in_tmp(tmp_path, monkeypatch)
    gh_answering(monkeypatch, [{'id': 5, 'expired': False, 'workflow_run': {'head_branch': 'main'}}], {})
    monkeypatch.setattr(subprocess, 'run', lambda args, **k: subprocess.CompletedProcess(args, 1, b'', b'HTTP 410: Artifact has expired'))
    with pytest.raises(SystemExit) as failed:
        reads.measure('acme/repo')
    assert 'artifacts/5/zip' in str(failed.value) and 'HTTP 410' in str(failed.value)


def test_a_file_gone_from_the_tree_leaves_the_map_and_a_test_whose_file_went_leaves_with_it():
    found = reads._sets({'web-tests/test_kept.py::t': {'web/kept.js', 'web/gone.js', 'web/folder/', '**'},
                         'web-tests/test_gone.py::t': {'web/kept.js'}}, ['lab/gone.py', 'lab/kept.py'])
    tree = ['web-tests/test_kept.py', 'web/kept.js', 'web/folder/a.js', 'lab/kept.py']
    pruned = reads.pruned(found, tree)
    assert list(pruned['tests']) == ['web-tests/test_kept.py::t']
    assert {f for n in pruned['tests']['web-tests/test_kept.py::t'] for f in pruned['sets'][n]} == {'web/kept.js', 'web/folder/', '**'}
    assert pruned['all'] == ['lab/kept.py']
    # a folder emptied of what the tree tracks goes too
    assert 'web/folder/' not in {f for s in reads.pruned(found, ['web-tests/test_kept.py'])['sets'] for f in s}


def test_the_map_says_at_its_top_how_it_is_made_again(tmp_path, monkeypatch):
    in_tmp(tmp_path, monkeypatch)
    reads.write(reads._sets({'web-tests/test_a.py::t': {'web/a.js'}}, []), {'commit': 'c', 'at': 'd', 'run': None})
    first = (tmp_path / 'test_reads.GENERATED.json').read_text().splitlines()[1]
    assert 'reads.py prune' in first and json.loads((tmp_path / 'test_reads.GENERATED.json').read_text())['tests'] == {'web-tests/test_a.py::t': [0]}
