"""The package host's census (req/checks/host-matrix): every place the shell loads from the package host
(host_sites.mjs), each pair of what the service worker holds and a change to the host's reach that the table says a
load fails on a cell of each site, and each cell claimed by a test driving the change and the site's load
(hostCovering(), web-tests/instruments/host_cells.mjs), kept away (a `// kept away: <held> x <change>: <why>` line above the site), or
recorded as unsupported (unsupportedHostCell()). The table, web-tests/host_matrix.json, says what a load meets for each
pair. Fails, listing each, on whatever leaves a cell unproven or the table undecided; prints the line to say the cells by.

    python3 dev/tools/build/host_census.py            exit 1 where it fails
    python3 dev/tools/build/host_census.py --write    dev/requirements/host-matrix.GENERATED.md written anew first

How it works: the places come from a lister run in Node in a process over the page's source; the census is plain code
over them, which its tests call on drawn trees.
"""
import json
import os
import re
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from store_census import STRING, code, test_scripts  # noqa: E402 - found in its folder, once that is on the path

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
LISTER = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'host_sites.mjs')
MATRIX = os.path.join('web-tests', 'host_matrix.json')
DOC = os.path.join('dev', 'requirements', 'host-matrix.GENERATED.md')
OUTCOMES = ('ok', 'fails')

# hostCovering(<anything>, "<site>", "<held>", "<change>"  and  unsupportedHostCell("<site>", "<held>", "<change>", <issue>, "<why>")
CALL = re.compile(r'(?<![\w.$])(hostCovering|unsupportedHostCell)\s*\(')
COVERING = re.compile(r'[^,]*?,\s*(?:%s)\s*,\s*(?:%s)\s*,\s*(?:%s)\s*[,)]' % (STRING, STRING, STRING), re.S)
UNSUPPORTED = re.compile(r'\s*(?:%s)\s*,\s*(?:%s)\s*,\s*(?:%s)\s*,\s*(\d+)\s*,\s*(?:%s)\s*[,)]' % (STRING, STRING, STRING, STRING), re.S)


def claims(root):
    """What the tests' scripts claim: (covering, unsupported, unread), covering each {site, held, change, file, line},
    unsupported each {site, held, change, issue, why, file, line}, unread each call that names its cell other than outright."""
    covering, unsupported, unread = [], [], []
    for rel in test_scripts(root):
        with open(os.path.join(root, rel), encoding='utf-8') as f:
            text = code(f.read())
        for m in CALL.finditer(text):
            if re.search(r'function\s*$', text[:m.start()]):
                continue
            at = {'file': rel, 'line': text.count('\n', 0, m.start()) + 1}
            said = lambda g, k: next(x for x in g[k:k + 2] if x is not None)
            if m.group(1) == 'hostCovering':
                a = COVERING.match(text, m.end())
                if a:
                    g = a.groups()
                    covering.append({'site': said(g, 0), 'held': said(g, 2), 'change': said(g, 4), **at})
            else:
                a = UNSUPPORTED.match(text, m.end())
                if a:
                    g = a.groups()
                    unsupported.append({'site': said(g, 0), 'held': said(g, 2), 'change': said(g, 4), 'issue': int(g[6]), 'why': said(g, 7), **at})
            if not a:
                unread.append({'call': m.group(1), **at})
    return covering, unsupported, unread


def listed(root):
    """The shell's host sites and its escapes, as host_sites.mjs lists them."""
    r = subprocess.run(['node', LISTER, '--root', root], capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError('the sites could not be listed:\n' + r.stdout + r.stderr)
    return json.loads(r.stdout)


def census(root=ROOT, sites=None):
    """The census of the tree at root: {fails: [(rule, what)], cells, claimed, unsupported, kept, summary, doc}."""
    with open(os.path.join(root, MATRIX), encoding='utf-8') as f:
        matrix = json.load(f)
    found = sites if sites is not None else listed(root)
    covering, unsupported, unread = claims(root)
    fails = []
    fail = lambda rule, what: fails.append((rule, what))
    held, changes = matrix['held'], matrix['changes']

    failing = []
    for h in held:
        for c in changes:
            cell = matrix['cells'].get(h, {}).get(c)
            if cell not in OUTCOMES:
                fail('table', f'Table 1 gives {h} x {c} ' + ('nothing' if cell is None else repr(cell)) + f', not one of {", ".join(OUTCOMES)}')
            elif cell == 'fails':
                failing.append((h, c))

    for e in found['escapes']:
        fail('escape', f'{e["file"]}:{e["line"]}: loads from the package host with {e["call"]}() outside a hostLoad(): name its site')

    places, rows = {}, {}
    for s in found['sites']:
        where = f'{s["file"]}:{s["line"]}'
        if not s['literal']:
            fail('literal', f'{where}: hostLoad() names its site with {s["site"]}, not a string written there')
            continue
        places.setdefault(s['site'], []).append(s)
    for name, at in sorted(places.items()):
        if len({s['file'] for s in at}) > 1:
            fail('duplicate', f'the site "{name}" is named in more than one file: ' + ', '.join(f'{s["file"]}:{s["line"]}' for s in at))
        cells = {(h, c): {'claims': [], 'unsupported': [], 'kept': None} for h, c in failing}
        for s in at:
            for k in s['keptAway']:
                h, c = k['cell'].split(' x ')
                if (h, c) not in cells:
                    fail('kept', f'{s["file"]}:{s["line"]}: "{name}" keeps away {k["cell"]}, on which Table 1 says no load fails')
                elif not k['why'].strip():
                    fail('kept', f'{s["file"]}:{s["line"]}: "{name}" keeps away {k["cell"]} and gives no reason')
                else:
                    cells[(h, c)]['kept'] = k['why']
        rows[name] = {'site': name, 'places': at, 'cells': cells}

    for c in covering:
        where, row, said = f'{c["file"]}:{c["line"]}', rows.get(c['site']), f'hostCovering("{c["site"]}", "{c["held"]}", "{c["change"]}")'
        if not row:
            fail('claim', f'{where}: {said} names no site of the shell\'s')
        elif c['held'] not in held or c['change'] not in changes:
            fail('claim', f'{where}: {said} names ' + ('no held thing' if c['held'] not in held else 'no change') + ' of Table 1\'s')
        elif (c['held'], c['change']) not in row['cells']:
            fail('claim', f'{where}: {said}: Table 1 says the load is {matrix["cells"][c["held"]][c["change"]]} there, no failure to prove')
        else:
            row['cells'][(c['held'], c['change'])]['claims'].append(c['file'])
    for u in unsupported:
        where, row, said = f'{u["file"]}:{u["line"]}', rows.get(u['site']), f'unsupportedHostCell("{u["site"]}", "{u["held"]}", "{u["change"]}")'
        if not row or (u['held'], u['change']) not in row['cells']:
            fail('claim', f'{where}: {said} names no cell of a site\'s')
        elif not u['issue'] or not u['why'].strip():
            fail('claim', f'{where}: {said} names no issue, or no reason')
        else:
            row['cells'][(u['held'], u['change'])]['unsupported'].append(f'#{u["issue"]} ({u["file"]})')
    for u in unread:
        fail('claim', f'{u["file"]}:{u["line"]}: {u["call"]}() does not name its cell with strings written there')

    all_cells = [(r['site'], hc, x) for r in rows.values() for hc, x in r['cells'].items()]
    for site, (h, c), x in all_cells:
        if x['kept'] and (x['claims'] or x['unsupported']):
            fail('kept', f'{site} / {h} x {c} is kept away, and claimed or recorded unsupported too')
        if not x['claims'] and not x['unsupported'] and not x['kept']:
            fail('uncovered', f'{site} / {h} x {c}: no test claims it; where the page never lets it happen, say why in a '
                 f'"// kept away: {h} x {c}: <why>" line above the site')
    claimed = sum(1 for *_, x in all_cells if x['claims'])
    recorded = sum(1 for *_, x in all_cells if x['unsupported'] and not x['claims'])
    kept = sum(1 for *_, x in all_cells if x['kept'])
    doc = rendered(matrix, rows)
    try:
        with open(os.path.join(root, DOC), encoding='utf-8') as f:
            now = f.read()
    except FileNotFoundError:
        now = None
    if now != doc:
        fail('doc', f'{DOC.replace(os.sep, "/")} is ' + ('missing' if now is None else 'stale') + ': python3 dev/tools/build/host_census.py --write')
    return {'fails': fails, 'cells': len(all_cells), 'claimed': claimed, 'unsupported': recorded, 'kept': kept, 'doc': doc,
            'summary': f'host matrix: {len(rows)} sites, {len(all_cells)} cells, {claimed} claimed, {recorded} unsupported, {kept} kept away'}


def rendered(matrix, rows):
    changes = list(matrix['changes'])
    out = ['# The package host\'s matrix', '',
           'Generated by `dev/tools/build/host_census.py --write` from `web-tests/host_matrix.json`, the shell\'s code and the',
           'tests\' claims (`req/checks/host-matrix`); never edited by hand.', '',
           '## Table 1: what a load from the package host meets, by what the service worker holds and what changed', '',
           '| Held | ' + ' | '.join(changes) + ' |', '|---|' + '---|' * len(changes)]
    out += ['| ' + ' | '.join([f'**{h}**'] + [matrix['cells'].get(h, {}).get(c, '') for c in changes]) + ' |' for h in matrix['held']]
    out += ['', '## Table 2: each place the shell loads from the host, and what claims each cell it fails on', '',
            '| Site | Where | Cell | Claimed by |', '|---|---|---|---|']
    for name, r in sorted(rows.items()):
        where = ', '.join(f'`{s["file"]}`' for s in sorted({s['file']: s for s in r['places']}.values(), key=lambda s: s['file']))
        for (h, c), x in r['cells'].items():
            claim = ', '.join(sorted(set(x['claims'])) + [f'unsupported {u}' for u in sorted(set(x['unsupported']))]
                              + ([f'kept away: {x["kept"]}'] if x['kept'] else [])) or '**none**'
            out.append(f'| `{name}` | {where} | {h} x {c} | {claim} |')
    return '\n'.join(out) + '\n'


def main(argv, sites=None):
    """The census run as its command line asks; sites, the tree's listing where already listed."""
    root = os.path.abspath(argv[argv.index('--root') + 1]) if '--root' in argv else ROOT
    c = census(root, sites=sites)
    if '--write' in argv:
        os.makedirs(os.path.dirname(os.path.join(root, DOC)), exist_ok=True)
        with open(os.path.join(root, DOC), 'w', encoding='utf-8') as f:
            f.write(c['doc'])
        c['fails'] = [f for f in c['fails'] if f[0] != 'doc']
    for rule, what in c['fails']:
        print(f'{rule}: {what}')
    print(c['summary'])
    return 1 if c['fails'] else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
