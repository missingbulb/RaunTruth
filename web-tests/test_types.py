"""req/checks/types, req/checks/types/signatures: the page's files type-check under strict, and the signatures
TypeScript declares from them hold no any. The page runs in a window and its two workers in a worker's scope, so each
is its own program."""
import json
import os
import re
import shutil
import subprocess
import sys

import pytest

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
TSC = os.path.join(ROOT, 'web-tests', 'node_modules', '.bin', 'tsc')
PROGRAMS = {'page': 'tsconfig.json', 'workers': 'tsconfig.workers.json'}
ANY = re.compile(r'\bany\b')
# the prose TypeScript carries over from JSDoc, where "any" is a word
COMMENT = re.compile(r'/\*.*?\*/|//[^\n]*', re.S)
# what a failure prints of each: enough to start on, not the whole list
SHOWN = 40
# fewer page files than this, and a sweep below has lost its way rather than found the page clean (179 on 2026-12-13)
PAGE_FILES = 150

pytestmark = [pytest.mark.full, pytest.mark.every_loop]


@pytest.fixture(scope='module')
def checked():
    """Each program's errors, and the declarations it wrote, by file."""
    out = {}
    for name, config in PROGRAMS.items():
        run = subprocess.run([TSC, '-p', config, '--pretty', 'false'], cwd=ROOT, capture_output=True, text=True)
        errors = [line for line in run.stdout.splitlines() if ': error TS' in line]
        assert run.returncode == 0 or errors, run.stdout + run.stderr
        folder = os.path.join(ROOT, '.pytest_cache', 'types', name)
        declared = {}
        for d, _, fs in os.walk(folder):
            for f in fs:
                if f.endswith('.d.ts'):
                    path = os.path.join(d, f)
                    declared[os.path.relpath(path, folder)] = open(path, encoding='utf-8').read()
        out[name] = errors, declared
    return out


@pytest.mark.parametrize('program', PROGRAMS)
def test_the_page_type_checks_under_strict(checked, program):
    errors, _ = checked[program]
    assert not errors, f'{len(errors)} type errors:\n' + '\n'.join(errors[:SHOWN])


@pytest.mark.parametrize('program', PROGRAMS)
def test_no_signature_the_page_declares_holds_any(checked, program):
    _, declared = checked[program]
    assert len(declared) >= (PAGE_FILES if program == 'page' else 2), f'{len(declared)} files declared'
    found = [f'{path}:{n}: {line.strip()}' for path, text in sorted(declared.items())
             for n, line in enumerate(COMMENT.sub(lambda m: '\n' * m.group().count('\n'), text).splitlines(), 1)
             if ANY.search(line)]
    assert not found, f'{len(found)} declared lines hold any:\n' + '\n'.join(found[:SHOWN])



# req/checks/types/signatures: a type's words reach its declaration only from a block of its own: TypeScript hands the
# prose among several @typedefs of one block to the wrong ones
BLOCK = re.compile(r'/\*\*.*?\*/', re.S)
TYPEDEF = re.compile(r'@typedef\s*(\{)?')


def crowded(text):
    """The line of each JSDoc block holding several @typedefs with words of its own among them."""
    found = []
    for m in BLOCK.finditer(text):
        block = m.group()
        if len(TYPEDEF.findall(block)) < 2:
            continue
        rest, i = '', 0
        for t in TYPEDEF.finditer(block):
            if t.group(1):
                rest += block[i:t.start()]
                i = t.end() + len(_braced(block, t.end() - 1)) + 1
                i = block.find('\n', i) % (len(block) + 1)  # the type's name, on the line its braces close
        rest += block[i:]
        words = [ln for ln in (re.sub(r'^\s*(/\*\*|\*/|\*)?\s*', '', ln).removesuffix('*/').strip() for ln in rest.splitlines())
                 if ln and not ln.startswith('@')]
        if words:
            found.append(text.count('\n', 0, m.start()) + 1)
    return found


@pytest.mark.parametrize('text, expected', [
    ('/**\n * A cat\n * @typedef {{ name: string }} Cat\n * A dog\n * @typedef {{ bark(): void }} Dog\n */', [1]),
    ('/**\n * A cat\n * @typedef {{ name: string }} Cat\n */\n/**\n * A dog\n * @typedef {{ bark(): void }} Dog\n */', []),
    ('/**\n * @typedef {{\n *   name: string,\n * }} Cat\n * @typedef {{ bark(): void }} Dog\n */', []),
])
def test_words_among_several_typedefs_of_one_block_are_found_and_a_block_each_is_not(text, expected):
    assert crowded(text) == expected


def test_each_described_type_has_a_block_of_its_own():
    tracked = subprocess.run(['git', 'ls-files', 'web', 'studies'], cwd=ROOT, capture_output=True, text=True, check=True).stdout.split()
    page = [f for f in tracked if f.endswith('.js') and (f.startswith('web/') or f.split('/')[2:3] == ['web']) and '/vendor/' not in f]
    assert len(page) >= PAGE_FILES, f'{len(page)} page files swept'
    found = [f'{f}:{n}' for f in page for n in crowded(open(os.path.join(ROOT, f), encoding='utf-8').read())]
    assert not found, 'blocks whose words TypeScript gives to the wrong @typedef:\n' + '\n'.join(found[:SHOWN])

# req/checks/types/no-escape: what silences the checker. A pragma; any, or JSDoc's * for it, in a type; the untyped
# Function and Object; a cast through unknown, which drops what the checker knew
PRAGMA = re.compile(r'@ts-(?:ignore|nocheck|expect-error)\b')
JSDOC_TYPE = re.compile(r'@(?:type|param|returns?|property|prop|typedef|template|satisfies|this|callback|enum)\s*\{')
LOOSE = re.compile(r'\bany\b|(?<![\w.$])\*(?![\w*])|\bFunction\b|\bObject\b')
# a declaration file's code is TypeScript, where * is never a type
LOOSE_DECLARED = re.compile(r'\bany\b|\bFunction\b|\bObject\b')
THROUGH_UNKNOWN = re.compile(r'@type\s*\{[^}]*\}\s*\*/\s*\(\s*/\*\*\s*@type\s*\{\s*unknown\s*\}')
# an escape kept on purpose names why on its line: "types: <why>"
REASON = re.compile(r'types:\s*\S')
# the most escapes the page may keep, each with its reason
ESCAPES_ALLOWED = 20


def _braced(text, start):
    """The text inside the braces opening at start, nested braces and all."""
    depth, i = 0, start
    while i < len(text):
        depth += {'{': 1, '}': -1}.get(text[i], 0)
        if depth == 0:
            return text[start + 1:i]
        i += 1
    return text[start + 1:]


def escapes(text, declaration=False):
    """Each escape in a file's text: (line, what, kept), kept where its line names why."""
    found = []
    lines = text.splitlines()

    def note(at, what):
        n = text.count('\n', 0, at)
        found.append((n + 1, what, bool(REASON.search(lines[n]))))
    for m in PRAGMA.finditer(text):
        note(m.start(), m.group())
    for m in JSDOC_TYPE.finditer(text):
        inner = _braced(text, m.end() - 1)
        # a type running over several lines carries each line's leading * of the comment, which is no type
        loose = LOOSE.search(re.sub(r'\n[ \t]*\*', '\n', inner))
        if loose:
            note(m.end(), f'{{{inner.strip()}}}')
    for m in THROUGH_UNKNOWN.finditer(text):
        note(m.start(), 'a cast through unknown')
    if declaration:
        code = COMMENT.sub(lambda c: '\n' * c.group().count('\n'), text)
        for m in LOOSE_DECLARED.finditer(code):
            note(m.start(), m.group())
    return found


@pytest.mark.parametrize('text, expected', [
    ('// @ts-ignore\nx()', [(1, '@ts-ignore', False)]),
    ('/** @param {any} a */', [(1, '{any}', False)]),
    ('/** @param {*} a */', [(1, '{*}', False)]),
    ('/** @type {Record<string, {a: any}>} */', [(1, '{Record<string, {a: any}>}', False)]),
    ('/** @returns {Function} */', [(1, '{Function}', False)]),
    ('const v = /** @type {unknown} */ (x);', []),
    ('const v = /** @type {Box} */ (/** @type {unknown} */ (x));', [(1, 'a cast through unknown', False)]),
    ('/** @param {any} a types: Pyodide hands back whatever Python made */', [(1, '{any}', True)]),
    ('/** @param {Many} many  @param {number} n of any kind */', []),
    ('/** @param {Promise<number>} p */ // matches * in 2 * 3', []),
    ('/**\n * @typedef {{\n *   a: number,\n *   b: string[]\n * }} AB\n */', []),
    ('/**\n * @typedef {{\n *   a: *\n * }} AB\n */', [(2, '{{\n *   a: *\n * }}', False)]),
])
def test_an_escape_is_found_and_a_close_miss_is_not(text, expected):
    assert escapes(text) == expected


def test_a_declaration_file_using_any_in_code_escapes_and_in_prose_does_not():
    assert escapes('/** any study */\nexport type A = { a: any };', declaration=True) == [(2, 'any', False)]


def test_a_declaration_files_namespace_import_is_no_escape():
    assert escapes('import type * as M from "./m.js";\nexport * from "./n.js";\nexport type A = M.B;', declaration=True) == []


def test_no_page_file_silences_the_checker_but_a_few_that_say_why():
    tracked = subprocess.run(['git', 'ls-files', 'web', 'studies'], cwd=ROOT, capture_output=True, text=True, check=True).stdout.split()
    page = [f for f in tracked if f.endswith('.js') and (f.startswith('web/') or f.split('/')[2:3] == ['web'])]
    page += [f for f in tracked if f.endswith('.d.ts')]
    assert len(page) >= PAGE_FILES, f'{len(page)} page files swept'
    found = [(f, *e) for f in page for e in escapes(open(os.path.join(ROOT, f), encoding='utf-8').read(), f.endswith('.d.ts'))]
    unsaid = [f'{f}:{n}: {what}' for f, n, what, kept in found if not kept]
    assert not unsaid, 'escapes with no "types: <why>" on their line:\n' + '\n'.join(unsaid[:SHOWN])
    assert len(found) <= ESCAPES_ALLOWED, f'{len(found)} escapes kept, past {ESCAPES_ALLOWED}:\n' + '\n'.join(f'{f}:{n}' for f, n, _, _ in found)


# req/checks/types/rollback: the script that takes the types out whole
sys.path.insert(0, os.path.join(ROOT, 'dev', 'tools', 'types'))
import remove  # noqa: E402 - found in its folder, once that is on the path

def test_the_rollback_keeps_a_blocks_prose_and_takes_its_tags_casts_and_pragmas():
    before = ('/**\n * Draws the box.\n * @param {Box} b the box\n *   on two lines\n * @returns {void}\n */\n'
              'export function draw(b) {\n  /** @type {number[]} */\n  const xs = [];\n'
              '  const e = /** @type {HTMLElement} */ (b.el); // @ts-ignore types: why\n'
              '  const s = "/** @type {X} */";\n  go(); /** @type {T} */\n}\n')
    assert remove.untyped(before) == ('/**\n * Draws the box.\n */\nexport function draw(b) {\n  const xs = [];\n'
                                      '  const e = (b.el);\n  const s = "/** @type {X} */";\n  go();\n}\n')


def test_the_rollback_reads_past_a_quote_in_a_regex_and_into_a_templates_substitution():
    before = ('const q = /[",\n]/g;\n/** @param {string} s */\nconst f = (s) => `${/** @type {number} */ (s.length)} chars`;\n')
    assert remove.untyped(before) == 'const q = /[",\n]/g;\nconst f = (s) => `${(s.length)} chars`;\n'


def test_the_rollback_leaves_every_token_of_code_and_nothing_of_the_types(tmp_path):
    files = subprocess.run(['git', 'ls-files'], cwd=ROOT, capture_output=True, text=True, check=True).stdout.split()
    for rel in files:
        if remove.page_file(rel) or rel.endswith('.d.ts') or rel in remove.CONFIGS + remove.TESTS or rel in (
                remove.REQUIREMENTS, remove.LIBRARIES) or rel.startswith('dev/tools/types/'):
            os.makedirs(tmp_path / os.path.dirname(rel), exist_ok=True)
            shutil.copy2(os.path.join(ROOT, rel), tmp_path / rel)
    page = [rel for rel in files if remove.page_file(rel)]
    assert len(page) >= PAGE_FILES, f'{len(page)} page files swept'
    before = remove.scanned([open(os.path.join(ROOT, rel), encoding='utf-8').read() for rel in page])
    remove.remove(str(tmp_path), files)
    texts = [(tmp_path / rel).read_text(encoding='utf-8') for rel in page]
    after = remove.scanned(texts)
    changed = [rel for rel, b, a in zip(page, before, after) if b['tokens'] != a['tokens']]
    assert not changed, 'the rollback changed code in:\n' + '\n'.join(changed[:SHOWN])
    left = [f'{rel}: {text[s:e][:60]}' for rel, text, a in zip(page, texts, after) for s, e in a['comments']
            if remove.TAG.search(text[s:e]) and text[s:e].startswith('/**') or remove.PRAGMA.match(text[s:e])]
    assert not left, 'types left:\n' + '\n'.join(left[:SHOWN])
    assert not [p for p in tmp_path.rglob('*.d.ts')] and not (tmp_path / 'tsconfig.json').exists()
    assert not (tmp_path / 'web-tests' / 'test_types.py').exists() and not (tmp_path / 'dev' / 'tools' / 'types').exists()
    assert 'req/checks/types' not in (tmp_path / remove.REQUIREMENTS).read_text()
    assert 'typescript' not in (tmp_path / remove.LIBRARIES).read_text().split('TOOLS = ')[1].split('\n')[0]
