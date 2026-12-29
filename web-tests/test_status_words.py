"""req/shell/status-bar/short: a message of the page's own on the status line is at most LONGEST characters: what is said of each
outcome of the storage layer (status_words_driver.mjs), and every message written in the page's code and the studies'. The page
tests' harness holds what the page builds as it runs to the same."""
import glob
import json
import os
import re
import subprocess

import pytest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# what a value put into a message counts for: a file's name, a number, a tag
VALUE = 8

pytestmark = pytest.mark.full


@pytest.fixture(scope='module')
def words():
    return json.loads(subprocess.run(['node', os.path.join(ROOT, 'web-tests', 'status_words_driver.mjs')], check=True, capture_output=True, text=True, timeout=60).stdout)


def test_each_outcome_is_said_shortly_and_its_help_keeps_the_store_s_own_words(words):
    for page in ('study', 'setup'):
        assert len(words[page]) == 12
        for kind, told in words[page].items():
            assert told['text'].startswith('Not saved: ') and len(told['text']) <= words['longest'], (page, kind, told)
            assert "the store's own words" in told['full'], (page, kind, told)


def test_only_what_a_click_puts_right_has_a_button(words):
    assert {k: t['fix'] for k, t in words['study'].items() if 'fix' in t} == {'signed-out': 'sign-in', 'unpermitted': 'allow'}


def test_only_study_setup_says_what_is_wrong_with_the_study_s_own_file(words):
    study, setup = words['study'], words['setup']
    assert study['changed']['text'] == study['not-ours']['text'] and 'Study Setup' in study['changed']['text']
    assert setup['changed']['text'] != setup['not-ours']['text'] and 'Study Setup' not in setup['changed']['text'] + setup['not-ours']['text']


def test_a_request_dropped_while_the_browser_is_online_is_not_said_to_be_offline(words):
    assert words['dropped']['text'] == words['study']['failed']['text'] != words['study']['offline']['text']


def test_a_reason_that_does_not_fit_is_left_to_the_help(words):
    assert words['cramped']['text'] == 'Common model not read' and words['other']['text'] == 'Not saved: no room'


def test_a_long_file_name_is_shortened_so_that_what_is_said_of_it_shows(words):
    long = words['names']['long']
    assert words['names']['short'] == 'acme.png could not be opened'
    assert len(long) == words['longest'] and long.endswith('_7.png not uploaded: the study owner locked its model')


def first_argument(text, at):
    """The first argument of the call whose bracket opens at `at`, a string's own brackets and commas no part of the code."""
    depth, quote, i = 0, [], at + 1
    while i < len(text):
        c = text[i]
        if quote and quote[-1] != '{':
            if c == '\\':
                i += 1
            elif quote[-1] == '`' and text.startswith('${', i):
                quote.append('{')
                i += 1
            elif c == quote[-1]:
                quote.pop()
        elif c in '"\'`':
            quote.append(c)
        elif c == '{' and quote:
            quote.append('{')
        elif c == '}' and quote:
            quote.pop()
        elif c in '([{':
            depth += 1
        elif c in ')]}':
            if not depth:
                break
            depth -= 1
        elif c == ',' and not depth and not quote:
            break
        i += 1
    return text[at + 1:i]


def said(text):
    """Each message a source hands status(), as long as it is with every value in it VALUE characters."""
    for call in re.finditer(r'(?<!function )(?<![\w$])status\(', text):
        arg = first_argument(text, call.end() - 1)
        for m in re.finditer(r'"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`', arg):
            yield text.count('\n', 0, call.start()) + 1, re.sub(r'\$\{(?:[^{}]|\{[^{}]*\})*\}', '#' * VALUE, m.group(1) or m.group(2) or '')


def test_a_message_too_long_is_found():
    assert [m for _, m in said('status(`${a.b} is ${f({ c })} here, now`, true, { full: "what is longer" }); function status("no") {}')] == [f'{"#" * VALUE} is {"#" * VALUE} here, now']


def test_no_message_in_the_code_is_longer_than_the_status_line_takes(words):
    files = [f for at in ('web/**/*.js', 'studies/*/web/**/*.js') for f in glob.glob(os.path.join(ROOT, at), recursive=True) if '/vendor/' not in f]
    found = [(os.path.relpath(f, ROOT), line, m) for f in files for line, m in said(open(f, encoding='utf-8').read())]
    assert len(found) >= 50, len(found)
    assert [x for x in found if len(x[2]) > words['longest']] == []
