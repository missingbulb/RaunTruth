"""The page's version history, read into the list the page shows.

Each pull request tells its change for the page's users in a line of one of its commit messages,
`Version-history: <at most 20 words>`, or `Version-history: none`; the squash merge carries it onto
main, and the line goes under the release that first carried the pull request, read from main's
release commits. The releases up to the newest one web/version_history.md keeps are told by that file alone,
and a line their pull requests carried is not read. A line ends with the tips of the empty viewer that teach its
change, `(tip 34)` or `(tips 6, 34)`, and web/version_history_tips.md names those of a change told before, by its
pull request; such a change is {text, tips}. Run from the repo root:

  python3 dev/tools/build/version_history.py json    writes web/version_history.json, which the page reads

How it works: it reads the commit messages' Version-history lines with git log in a process.
"""
import json, os, re, subprocess, sys

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
SOURCE = os.path.join(ROOT, 'web', 'version_history.md')
OUT = os.path.join(ROOT, 'web', 'version_history.json')
TIPS = os.path.join(ROOT, 'web', 'version_history_tips.md')
TIPS_AT_END = re.compile(r'\s*\(tips? (\d+(?:,\s*\d+)*)\)\s*$')
TIPS_OF_PR = re.compile(r'^- #(\d+): (\d+(?:,\s*\d+)*)\s*$', re.M)
RELEASE = re.compile(r'^Release site version (\S+)$')
PR_IN_SUBJECT = re.compile(r'\(#(\d+)\)$|^Merge pull request #(\d+) ')
PRS_AT_END = re.compile(r'\s*\((#\d+(?:,\s*#\d+)*)\)\s*$')
# a squash merge lists each commit's subject as "* <subject>"
LINE = re.compile(r'^(?:\* )?Version-history:\s*(.*?)\s*$', re.M)
NONE = 'none'
UNIT, RECORD = '\x1f', '\x1e'


def parse(text):
    """[(heading, [paragraph])] in the file's order: each "## " heading with its blank-line-separated paragraphs."""
    sections, lines = [], []

    def close():
        if lines and sections:
            sections[-1][1].append(' '.join(lines))
        lines.clear()
    for raw in text.splitlines():
        if raw.startswith('## '):
            close()
            sections.append((raw[3:].strip(), []))
        elif not raw.strip():
            close()
        elif sections:
            lines.append(raw.strip())
    close()
    return sections


def parse_tips(text):
    """{pull request: [tip]} from the tips file's "- #<pull request>: <tip>, <tip>" lines."""
    return {int(pr): [int(n) for n in re.findall(r'\d+', ns)] for pr, ns in TIPS_OF_PR.findall(text)}


def change(text, tips):
    """A change as the page reads it: its words, or {text, tips} where tips teach it, those its words end with first."""
    m = TIPS_AT_END.search(text)
    named = [int(n) for n in re.findall(r'\d+', m.group(1))] if m else []
    text = TIPS_AT_END.sub('', text)
    every = list(dict.fromkeys(named + list(tips)))
    return {'text': text, 'tips': every} if every else text


def pull_requests(paragraph):
    m = PRS_AT_END.search(paragraph)
    return [int(n) for n in re.findall(r'\d+', m.group(1))] if m else []


def pull_request(subject):
    m = PR_IN_SUBJECT.search(subject)
    return int(m.group(1) or m.group(2)) if m else None


def line(message):
    """The last Version-history line of a commit message: its words, '' for none, or None when it has none."""
    found = LINE.findall(message)
    if not found:
        return None
    return '' if found[-1].lower() == NONE else found[-1]


def releases(log):
    """{pull request: the version that first carried it}, from main's first-parent (subject, body), newest first."""
    found, pending = {}, []
    for subject, _ in reversed(log):
        m = RELEASE.match(subject)
        if m:
            found.update((pr, m.group(1)) for pr in pending)
            pending = []
        elif pull_request(subject):
            pending.append(pull_request(subject))
    return found


def told(log):
    """{pull request: the change it told}, leaving out those that told none."""
    out = {}
    for subject, body in log:
        pr, text = pull_request(subject), line(body)
        if pr and text:
            out[pr] = text
    return out


def build_number(version):
    """The release counter, which orders versions even across a change of major."""
    return int(version.split('.')[-1])


def resolve(sections, log, current, tips=None):
    """[{version, changes}] newest first: the file's releases, and each told change under the release that
    carried its pull request, or under `current` (the version being built) while it is unreleased; a change
    released at or before the file's newest release is the file's to tell. tips: {pull request: [tip]}."""
    tips = tips or {}
    taught = lambda prs: [n for pr in prs for n in tips.get(pr, [])]
    by_version = {}
    for heading, paragraphs in sections:
        by_version.setdefault(heading, []).extend(change(PRS_AT_END.sub('', p), taught(pull_requests(p))) for p in paragraphs)
    kept = max((build_number(h) for h, _ in sections), default=-1)
    found = releases(log)
    for pr, text in reversed(list(told(log).items())):
        version = found.get(pr, current)
        if build_number(version) > kept:
            by_version.setdefault(version, []).append(change(text, taught([pr])))
    return [{'version': v, 'changes': by_version[v]} for v in sorted(by_version, key=build_number, reverse=True)]


def git(root, *args):
    return subprocess.run(['git', '-C', root, *args], capture_output=True, text=True)


def git_log(root):
    """main's first-parent (subject, body), newest first; fetches the history a shallow checkout lacks."""
    if git(root, 'rev-parse', '--is-shallow-repository').stdout.strip() == 'true':
        git(root, 'fetch', '--quiet', '--unshallow', 'origin')
    out = git(root, 'log', '--first-parent', f'--format=%s{UNIT}%b{RECORD}', 'HEAD')
    if out.returncode:
        return []
    return [tuple(r.lstrip('\n').split(UNIT, 1)) for r in out.stdout.split(RECORD) if UNIT in r]


def current_version(root):
    return json.load(open(os.path.join(root, 'package.json')))['version']


def history(root):
    log = git_log(root)
    print(f'version history: {len(told(log))} pull requests told, placed by '
          f'{sum(bool(RELEASE.match(s)) for s, _ in log)} releases', file=sys.stderr)
    return resolve(parse(open(SOURCE).read()), log, current_version(root), parse_tips(open(TIPS).read()))


if __name__ == '__main__':
    if sys.argv[1:] == ['json']:
        json.dump(history(ROOT), open(OUT, 'w'), indent=1)
    else:
        sys.exit(__doc__)
