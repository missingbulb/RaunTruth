"""req/shell/version-history: the page's version history. Each pull request tells its change in a
`Version-history:` line of one of its commit messages, which the squash merge carries onto main; the
site build files each line under the release that carried its pull request, beside the releases
web/version_history.md keeps from before (dev/tools/build/version_history.py).

How it works: the history's rules run in process on a drawn log and file; one case globs the page's scripts for
the tips each told change names.
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dev', 'tools', 'build'))
import version_history as vh  # noqa: E402  (dev/tools/build/ is not a package)

# main's first-parent commits, newest first, as (subject, body)
LOG = [('Fix the bubble (#381)', 'Version-history: none\n'),
       ('Release site version 0.11008.23', ''),
       ('Fix the bubble (#371)', '* Fix it\n\nVersion-history: The bubble no longer hides the version.\n'),
       ('Release site version 0.11008.22', ''),
       ('Merge pull request #369 from missingbulb/claude/x', 'Version-history: An early wording.\n\n'
        '* Reword\n\nVersion-history: The popup grows with its text.\n'),
       ('Version history popup (#365)', ''),
       ('Release site version 0.11007.21', ''),
       ('A ruler (#390)', 'Version-history: A ruler on the image.')]
DOC = """# Version history

Prose.

## 0.11007.21
Memory in the status bar,
wrapped over two lines. (#358)

## 1.10928.1
The first page. (#225)
"""


def test_each_pull_request_goes_under_the_release_that_first_carried_it():
    assert vh.releases(LOG) == {365: '0.11008.22', 369: '0.11008.22', 371: '0.11008.23', 390: '0.11007.21'}


def test_a_pull_request_tells_its_change_in_the_last_version_history_line_of_its_commits():
    assert vh.told(LOG) == {371: 'The bubble no longer hides the version.', 369: 'The popup grows with its text.',
                            390: 'A ruler on the image.'}


def test_a_paragraph_is_its_lines_joined_up_to_a_blank_line():
    assert vh.parse(DOC)[0] == ('0.11007.21', ['Memory in the status bar, wrapped over two lines. (#358)'])


def test_each_told_change_goes_under_the_release_that_carried_its_pull_request():
    got = vh.resolve(vh.parse(DOC), LOG, '0.11008.24')
    assert got == [{'version': '0.11008.23', 'changes': ['The bubble no longer hides the version.']},
                   {'version': '0.11008.22', 'changes': ['The popup grows with its text.']},
                   {'version': '0.11007.21', 'changes': ['Memory in the status bar, wrapped over two lines.']},
                   {'version': '1.10928.1', 'changes': ['The first page.']}]


def test_a_change_released_by_a_kept_release_is_told_by_the_file_alone():
    # #390 shipped in 0.11007.21, a release the file keeps: the file holds what that release told
    assert 'A ruler on the image.' not in str(vh.resolve(vh.parse(DOC), LOG, '0.11008.24'))


def test_an_unreleased_change_goes_under_the_version_being_built():
    log = [('Tasks (#400)', 'Version-history: Tasks in the left bar.')] + LOG[1:]
    assert vh.resolve(vh.parse(DOC), log, '0.11008.24')[0] == {'version': '0.11008.24', 'changes': ['Tasks in the left bar.']}


def test_the_kept_releases_each_name_their_pull_requests():
    sections = vh.parse(open(vh.SOURCE).read())
    assert len(sections) > 30
    for heading, paragraphs in sections:
        assert vh.build_number(heading) and paragraphs, heading
        for p in paragraphs:
            assert vh.pull_requests(p), (heading, p)


def test_a_change_names_the_tips_that_teach_it_at_its_lines_end():
    log = [('Roll (#400)', 'Version-history: A sideways scroll rolls the 3D view. (tip 34)'),
           ('Turn (#401)', 'Version-history: Drag to turn, Shift to slide. (tips 6, 34)')] + LOG[1:]
    got = vh.resolve(vh.parse(DOC), log, '0.11008.24')[0]['changes']
    assert got == [{'text': 'Drag to turn, Shift to slide.', 'tips': [6, 34]}, {'text': 'A sideways scroll rolls the 3D view.', 'tips': [34]}]


def test_a_change_told_before_names_its_tips_by_its_pull_request():
    tips = vh.parse_tips('# Tips\n\nProse.\n\n- #358: 1\n- #371: 2, 7\n')
    assert tips == {358: [1], 371: [2, 7]}
    got = vh.resolve(vh.parse(DOC), LOG, '0.11008.24', tips)
    assert got[0]['changes'] == [{'text': 'The bubble no longer hides the version.', 'tips': [2, 7]}]
    assert got[2]['changes'] == [{'text': 'Memory in the status bar, wrapped over two lines.', 'tips': [1]}]
    # a change no tip teaches stays its words
    assert got[1]['changes'] == ['The popup grows with its text.']


def test_each_tip_the_history_names_is_a_tip_of_the_page():
    import glob
    import re
    page = {int(n) for f in glob.glob(os.path.join(vh.ROOT, 'web', '**', '*.js'), recursive=True)
            for n in re.findall(r'\{ n: (\d+),', open(f, encoding='utf-8').read())}
    named = vh.parse_tips(open(vh.TIPS).read())
    assert named and all(n in page for ns in named.values() for n in ns), (named, sorted(page))
