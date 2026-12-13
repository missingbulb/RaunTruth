"""Takes the page's types out whole (req/checks/types/rollback): every JSDoc type tag and checker pragma in the page's
files, the .d.ts files, the TypeScript configs, the types' tests and requirements, TypeScript's pin, and this folder.
It deletes comments only, so every token of code stays as it is. Run from the repo root, then commit what it leaves:

  python3 dev/tools/types/remove.py
"""
import os
import re
import shutil
import subprocess
import sys

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
TAG = re.compile(r'@(?:type|param|arg|argument|returns?|property|prop|typedef|template|callback|satisfies|this|'
                 r'enum|import|overload)\b')
PRAGMA = re.compile(r'//\s*@ts-(?:ignore|nocheck|expect-error|check)\b[^\n]*')
CONFIGS = ('tsconfig.json', 'tsconfig.workers.json')
TESTS = ('web-tests/test_types.py',)
REQUIREMENTS = 'dev/requirements/requirements.md'
LIBRARIES = 'web-tests/page_libraries.py'


def tracked(root):
    return subprocess.run(['git', '-C', root, 'ls-files', '-z'], capture_output=True, check=True).stdout.decode().split('\0')


def page_file(rel):
    parts = rel.split('/')
    return rel.endswith('.js') and (parts[0] == 'web' or (parts[0] == 'studies' and parts[2:3] == ['web']))


def comments(text):
    """(start, end) of each block comment opening /**, outside strings, template literals and line comments."""
    out, i, n = [], 0, len(text)
    while i < n:
        c = text[i]
        if c in '"\'`':
            i += 1
            while i < n and text[i] != c:
                i += 2 if text[i] == '\\' else 1
            i += 1
        elif text.startswith('//', i):
            i = text.find('\n', i)
            i = n if i < 0 else i
        elif text.startswith('/*', i):
            end = text.find('*/', i + 2)
            end = n if end < 0 else end + 2
            if text.startswith('/**', i) and not text.startswith('/**/', i):
                out.append((i, end))
            i = end
        else:
            i += 1
    return out


def untyped_block(block):
    """A JSDoc block without its type tags, each running to the next tag or the block's end; '' when nothing else is
    left in it."""
    lines = block[3:-2].split('\n')
    kept, dropping = [], False
    for line in lines:
        said = re.sub(r'^\s*\*?\s*', '', line)
        if said.startswith('@'):
            dropping = bool(TAG.match(said))
        if not dropping:
            kept.append(line)
    if not any(re.sub(r'^\s*\*?', '', l).strip() for l in kept):
        return ''
    if kept[-1] is not lines[-1]:
        kept.append(lines[-1])
    return '/**' + '\n'.join(kept) + '*/'


def untyped(text):
    """The text of a page file with its types taken out."""
    out, last = [], 0
    for start, end in comments(text):
        out.append(text[last:start])
        kept = untyped_block(text[start:end])
        if kept:
            out.append(kept)
        else:
            line_start = text.rfind('\n', 0, start) + 1
            line_end = text.find('\n', end)
            line_end = len(text) if line_end < 0 else line_end
            if not text[line_start:start].strip() and not text[end:line_end].strip():
                # the comment had its own lines: they go with it
                out[-1] = out[-1][:len(out[-1]) - (start - line_start)]
                end = line_end + 1
            elif not text[end:line_end].strip():
                # it ended a line of code: the spaces before it go with it
                out[-1] = out[-1].rstrip(' \t')
            else:
                while end < len(text) and text[end] == ' ':
                    end += 1
        last = end
    out.append(text[last:])
    text = ''.join(out)
    text = re.sub(r'^[ \t]*' + PRAGMA.pattern + r'\n', '', text, flags=re.M)
    return re.sub(r'[ \t]*' + PRAGMA.pattern, '', text)


def without_requirements(text):
    """The requirements without req/checks/types and its parts, each a bullet to the blank line after its details."""
    return re.sub(r'\n- `req/checks/types(?:/[\w-]+)?` .*?\n  </details>\n', '\n', text, flags=re.S)


def remove(root=ROOT, files=None):
    """Takes the types out of the repo at root; files, the repo's files, where root is not itself a checkout."""
    files = tracked(root) if files is None else files
    for rel in files:
        path = os.path.join(root, rel)
        if not os.path.isfile(path):
            continue
        if page_file(rel):
            text = open(path, encoding='utf-8').read()
            new = untyped(text)
            if new != text:
                open(path, 'w', encoding='utf-8').write(new)
        elif rel.endswith('.d.ts') and rel.split('/')[0] in ('web', 'studies'):
            os.remove(path)
    for rel in CONFIGS + TESTS:
        if os.path.exists(os.path.join(root, rel)):
            os.remove(os.path.join(root, rel))
    req = os.path.join(root, REQUIREMENTS)
    open(req, 'w', encoding='utf-8').write(without_requirements(open(req, encoding='utf-8').read()))
    lib = os.path.join(root, LIBRARIES)
    text = open(lib, encoding='utf-8').read()
    open(lib, 'w', encoding='utf-8').write(re.sub(r"\('typescript', '[^']*'\),?\s*", '', text))
    shutil.rmtree(os.path.join(root, 'dev', 'tools', 'types'), ignore_errors=True)


if __name__ == '__main__':
    remove(sys.argv[1] if len(sys.argv) > 1 else ROOT)
