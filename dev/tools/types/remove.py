"""Takes the page's types out whole (req/checks/types/rollback): every JSDoc type tag and checker pragma in the page's
files, the .d.ts files, the TypeScript configs, the types' tests and requirements, TypeScript's pin, and this folder.
It deletes comments only, so every token of code stays as it is. It finds them with the TypeScript it removes, so run it
before TypeScript's pin is gone from the setup. Run from the repo root, then commit what it leaves:

  python3 dev/tools/types/remove.py

How it works: it lists tracked files with git and scans them with TypeScript under Node, both in a process, then
rewrites the files and removes the type tools' folder.
"""
import json
import os
import re
import shutil
import subprocess
import sys

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
TAG = re.compile(r'@(?:type|param|arg|argument|returns?|property|prop|typedef|template|callback|satisfies|this|'
                 r'enum|import|overload)\b')
PRAGMA = re.compile(r'//\s*@ts-(?:ignore|nocheck|expect-error|check)\b')
CONFIGS = ('tsconfig.json', 'tsconfig.workers.json')
TESTS = ('web-tests/test_types.py',)
REQUIREMENTS = 'dev/requirements/requirements.md'
LIBRARIES = 'web-tests/page_libraries.py'


def tracked(root):
    return subprocess.run(['git', '-C', root, 'ls-files', '-z'], capture_output=True, check=True).stdout.decode().split('\0')


def page_file(rel):
    parts = rel.split('/')
    return rel.endswith('.js') and (parts[0] == 'web' or (parts[0] == 'studies' and parts[2:3] == ['web']))


# every comment and token of each text, by TypeScript's own parser, which tells a regex or a template's ${} from a string
SCAN = r'''
const ts = require(process.argv[1]);
const { createHash } = require("crypto");
const texts = JSON.parse(require("fs").readFileSync(0, "utf8"));
process.stdout.write(JSON.stringify(texts.map((text) => {
  const file = ts.createSourceFile("page.js", text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const comments = new Map(), tokens = [];
  const visit = (node) => {
    const kids = node.kind === ts.SyntaxKind.JSDoc ? [] : node.getChildren(file);
    if (kids.length) return kids.forEach(visit);
    for (const r of [...(ts.getLeadingCommentRanges(text, node.pos) || []), ...(ts.getTrailingCommentRanges(text, node.end) || [])]) comments.set(r.pos, r.end);
    if (node.kind !== ts.SyntaxKind.JSDoc && node.kind !== ts.SyntaxKind.EndOfFileToken) tokens.push(node.getText(file));
  };
  visit(file);
  const code = createHash("sha256").update(JSON.stringify(tokens)).digest("hex");
  return { comments: [...comments].sort((a, b) => a[0] - b[0]), code };
})));
'''
TYPESCRIPT = os.path.join(ROOT, 'web-tests', 'node_modules', 'typescript')


def scanned(texts):
    """For each text, its comments as (start, end) and a hash of its tokens of code, comments and spacing left out."""
    run = subprocess.run(['node', '-e', SCAN, TYPESCRIPT], input=json.dumps(texts), capture_output=True, text=True, check=True)
    return [{'comments': [tuple(c) for c in f['comments']], 'code': f['code']} for f in json.loads(run.stdout)]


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


def untyped(text, comments=None):
    """The text of a page file with its types taken out; comments, its comments' (start, end), where already scanned."""
    if comments is None:
        comments = scanned([text])[0]['comments']
    out, last = [], 0
    for start, end in comments:
        comment = text[start:end]
        if comment.startswith('/**') and comment != '/**/':
            kept = untyped_block(comment)
        elif comment.startswith('//') and PRAGMA.match(comment):
            kept = ''
        else:
            continue
        out.append(text[last:start])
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
    return ''.join(out)


def without_requirements(text):
    """The requirements without req/checks/types and its parts, each a bullet to the blank line after its details."""
    return re.sub(r'\n- `req/checks/types(?:/[\w-]+)?` .*?\n  </details>\n', '\n', text, flags=re.S)


def remove(root=ROOT, files=None):
    """Takes the types out of the repo at root; files, the repo's files, where root is not itself a checkout. Returns
    each page file's scan from before, by its path."""
    files = tracked(root) if files is None else files
    present = [rel for rel in files if os.path.isfile(os.path.join(root, rel))]
    page = [rel for rel in present if page_file(rel)]
    texts = [open(os.path.join(root, rel), encoding='utf-8').read() for rel in page]
    scans = scanned(texts)
    for rel, text, scan in zip(page, texts, scans):
        new = untyped(text, scan['comments'])
        if new != text:
            open(os.path.join(root, rel), 'w', encoding='utf-8').write(new)
    for rel in present:
        if rel.endswith('.d.ts') and rel.split('/')[0] in ('web', 'studies'):
            os.remove(os.path.join(root, rel))
    for rel in CONFIGS + TESTS:
        if os.path.exists(os.path.join(root, rel)):
            os.remove(os.path.join(root, rel))
    req = os.path.join(root, REQUIREMENTS)
    open(req, 'w', encoding='utf-8').write(without_requirements(open(req, encoding='utf-8').read()))
    lib = os.path.join(root, LIBRARIES)
    text = open(lib, encoding='utf-8').read()
    open(lib, 'w', encoding='utf-8').write(re.sub(r"\('typescript', '[^']*'\),?\s*", '', text))
    shutil.rmtree(os.path.join(root, 'dev', 'tools', 'types'), ignore_errors=True)
    return dict(zip(page, scans))


if __name__ == '__main__':
    remove(sys.argv[1] if len(sys.argv) > 1 else ROOT)
