"""The store matrix's census (req/checks/store-matrix): every place the page settles a store answer (store_sites.mjs), each
outcome past ok it handles a cell, and each cell claimed by a test driving a held thing, a change behind the page and the
place's request (covering(), web-tests/instruments/store_cells.mjs), or recorded as unsupported (unsupportedCell()). Table 1,
web-tests/store_matrix.json, says which outcome a held thing and a change meet. Fails, listing each, on whatever leaves a
cell unproven or the table undecided. A save says in its onEdited what it does with a file edited elsewhere, and owes that its own
proof, apart from a file renamed: refused, its changed handler; reapplied or rebuilt, its ok and what the file then holds;
overridden, the owner's decision under "overrides" in Table 1. Prints the line to say the cells by.

    python3 dev/tools/build/store_census.py            exit 1 where it fails
    python3 dev/tools/build/store_census.py --write    dev/requirements/store-matrix.GENERATED.md written anew first
"""
import json
import os
import re
import subprocess
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
LISTER = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'store_sites.mjs')
MATRIX = os.path.join('web-tests', 'store_matrix.json')
DOC = os.path.join('dev', 'requirements', 'store-matrix.GENERATED.md')
# what a save does with a file edited elsewhere since the page read it (web/formats/save_policy.js), and the change that is
POLICIES = ('refuse', 'reapply', 'rebuild', 'override')
EDITED = 'edited'
KINDS = ('missing', 'denied', 'changed', 'unknown')
# where an answer is reached with no handler per outcome, outside the layer's own modules
ESCAPE = 'reaches a store answer with .{call}() outside the storage layer: settle() it'

STRING = r'"((?:[^"\\\n]|\\.)*)"|\'((?:[^\'\\\n]|\\.)*)\''
# covering(<anything>, "<site>", "<held>", "<change>"  and  unsupportedCell("<site>", "<kind>", <issue>, "<why>")
CALL = re.compile(r'(?<![\w.$])(covering|unsupportedCell)\s*\(')
COVERING = re.compile(r'[^,]*?,\s*(?:%s)\s*,\s*(?:%s)\s*,\s*(?:%s)\s*[,)]' % (STRING, STRING, STRING), re.S)
UNSUPPORTED = re.compile(r'\s*(?:%s)\s*,\s*(?:%s)\s*,\s*(\d+)\s*,\s*(?:%s)\s*[,)]' % (STRING, STRING, STRING), re.S)


def code(text):
    """A script's text with its comments blanked, line for line, strings and templates kept: a call a comment shows is no
    claim. The pass Claudinite's stripComments makes (engine/checks/helpers/code-scanning.mjs), which a Python scan cannot import."""
    out, i, n = [], 0, len(text)
    while i < n:
        c = text[i]
        if c in '"\'`':
            j = i + 1
            while j < n and text[j] != c and (c == '`' or text[j] != '\n'):
                j += 2 if text[j] == '\\' else 1
            out.append(text[i:j + 1])
            i = j + 1
        elif text.startswith('//', i):
            j = text.find('\n', i)
            i = n if j < 0 else j
        elif text.startswith('/*', i):
            j = text.find('*/', i)
            j = n if j < 0 else j + 2
            out.append(re.sub(r'[^\n]', ' ', text[i:j]))
            i = j
        else:
            out.append(c)
            i += 1
    return ''.join(out)


def test_scripts(root):
    """The tests' scripts: web-tests/**/*.mjs and each study's web-tests/**/*.mjs, by path from root."""
    tops = [os.path.join(root, 'web-tests')]
    studies = os.path.join(root, 'studies')
    if os.path.isdir(studies):
        tops += [os.path.join(studies, s, 'web-tests') for s in sorted(os.listdir(studies))]
    found = []
    for top in tops:
        for d, dirs, files in os.walk(top):
            dirs[:] = sorted(x for x in dirs if x != 'node_modules')
            found += [os.path.relpath(os.path.join(d, f), root).replace(os.sep, '/') for f in sorted(files) if f.endswith('.mjs')]
    return found


def claims(root):
    """What the tests' scripts claim: (covering, unsupported, unread), covering each {site, held, change, file, line},
    unsupported each {site, kind, issue, why, file, line}, unread each call that names its cell other than outright."""
    covering, unsupported, unread = [], [], []
    for rel in test_scripts(root):
        with open(os.path.join(root, rel), encoding='utf-8') as f:
            text = code(f.read())
        for m in CALL.finditer(text):
            # the helper's own declaration, and its export or import by name, are no calls
            if re.search(r'function\s*$', text[:m.start()]):
                continue
            at = {'file': rel, 'line': text.count('\n', 0, m.start()) + 1}
            said = lambda g, k: next(x for x in g[k:k + 2] if x is not None)
            if m.group(1) == 'covering':
                a = COVERING.match(text, m.end())
                if a:
                    g = a.groups()
                    covering.append({'site': said(g, 0), 'held': said(g, 2), 'change': said(g, 4), **at})
            else:
                a = UNSUPPORTED.match(text, m.end())
                if a:
                    g = a.groups()
                    unsupported.append({'site': said(g, 0), 'kind': said(g, 2), 'issue': int(g[4]), 'why': said(g, 5), **at})
            if not a:
                unread.append({'call': m.group(1), **at})
    return covering, unsupported, unread


def listed(root):
    """The page's settle sites and its escapes, as store_sites.mjs lists them."""
    r = subprocess.run(['node', LISTER, '--root', root], capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError('the sites could not be listed:\n' + r.stdout + r.stderr)
    return json.loads(r.stdout)


def silents(cell):
    """Every silent case a cell of Table 1 holds, wherever in it."""
    if not isinstance(cell, dict):
        return []
    return ([cell] if 'silent' in cell else []) + [s for v in cell.values() for s in silents(v)]


# an operation's marks, each naming the cell it reads in place of its door's, first mark first
MARKS = (('downloads', 'download'), ('each', 'each'), ('gates', 'gate'), ('made', 'made'), ('bare', 'bare'), ('past', 'past'))


def met(matrix, held, change, op):
    """What a request of operation op ({door: "read" | "write", downloads}) meets for a held thing after a change, by
    Table 1, a save by its policy: an outcome's kind, or "ok", "absorbed", "n/a", or "silent" for a case that reaches no request and that no
    decision gives an outcome."""
    cell = matrix['cells'].get(held, {}).get(change, 'n/a')
    if isinstance(cell, dict) and 'silent' not in cell:
        picked = [cell[key] for flag, key in MARKS if op.get(flag) and cell.get(key)]
        cell = picked[0] if picked else cell.get(op['door'], 'n/a')
    if isinstance(cell, dict) and POLICIES[0] in cell:
        return cell.get(op.get('policy'), 'by-policy')
    if isinstance(cell, dict):
        return cell.get('now', 'silent')
    return cell


def census(root=ROOT, sites=None):
    """The census of the tree at root: {fails: [(rule, what)], cells, claimed, unsupported, summary, doc}."""
    with open(os.path.join(root, MATRIX), encoding='utf-8') as f:
        matrix = json.load(f)
    found = sites if sites is not None else listed(root)
    covering, unsupported, unread = claims(root)
    fails = []
    fail = lambda rule, what: fails.append((rule, what))
    # the layer's own operations, which the contract plays, and those it composes of them, which it does not
    held, changes, operations = matrix['held'], matrix['changes'], {**matrix['operations'], **matrix.get('composed', {})}

    for h in sorted(set(matrix['cells']) | set(held)):
        for c in changes:
            cell = matrix['cells'].get(h, {}).get(c)
            if cell is None:
                fail('table', f'Table 1 has no cell for {h} x {c}')
            for s in silents(cell):
                if not matrix.get('silent', {}).get(s['silent'], {}).get('decision'):
                    fail('silent', f'the silent case {s["silent"]} ({h} x {c}) has no decision under "silent"')

    for e in found['escapes']:
        fail('escape', f'{e["file"]}:{e["line"]}: ' + ESCAPE.format(call=e['call']))

    by_name, rows = {}, []
    for s in found['sites']:
        where = f'{s["file"]}:{s["line"]}'
        if not s['literal']:
            fail('literal', f'{where}: settle() names its site with {s["site"]}, not a string written there')
            continue
        name = s['site']
        if name in by_name:
            fail('duplicate', f'{where}: the site "{name}" is also at {by_name[name]["file"]}:{by_name[name]["line"]}')
            continue
        by_name[name] = s
        if not s['inline']:
            fail('inline', f'{where}: "{name}" hands settle() something other than one arrow function per outcome, written there')
        op = operations.get(s['op'] or '')
        holds = s['holds'] if s['holds'] is not None else (op or {}).get('holds')
        unknown = [h for h in holds or [] if h not in held]
        unresolved = not holds or not op or bool(unknown)
        if unresolved:
            fail('holds', f'{where}: "{name}" (op {s["op"]}): ' + (
                f'holds {", ".join(unknown)}, which Table 1 does not name' if unknown
                else 'its operation is none of store_matrix.json\'s: say it in a "// op:" line above the statement' + ('' if holds else ', and what it holds in a "// holds:" line')))
            holds = [h for h in holds or [] if h in held]
        door = (op or {}).get('door')
        cells, cannot = [], []
        saves, policies = bool((op or {}).get('saves')), s.get('policies') or []
        if saves and not policies:
            fail('policy', f'{where}: "{name}" does not say what it does with a file edited elsewhere: write one of {", ".join(POLICIES)} in its onEdited, there')
        elif op and policies and not saves:
            fail('policy', f'{where}: "{name}" gives a policy, and store_matrix.json does not say its operation {s["op"]} saves')
        for kind in [k for k in s['kinds'] if k != 'ok']:
            by = [(h, c) for h in holds for c in changes if op and not (saves and c == EDITED) and met(matrix, h, c, op) == kind]
            # an outcome no change of Table 1 gives for what the site holds is no cell: its handler is there for the type alone
            if not by and not unresolved:
                cannot.append(kind)
                continue
            whys = sorted({changes[c]['why'] for _, c in by if changes[c].get('why')}) if s['readsWhy'].get(kind) else []
            for why in whys or [None]:
                cells.append({'site': name, 'kind': kind, 'why': why, 'by': [(h, c) for h, c in by if why is None or changes[c].get('why') == why],
                              'policy': None, 'claims': [], 'unsupported': [], 'kept': None})
        for policy in policies if saves and EDITED in changes else []:
            if policy == 'override':
                continue
            kind = 'changed' if policy == 'refuse' else 'ok'
            if kind not in s['kinds']:
                fail('policy', f'{where}: "{name}" refuses, and handles no changed')
                continue
            by = [(h, EDITED) for h in holds if met(matrix, h, EDITED, {**op, 'policy': policy}) == kind]
            cells.append({'site': name, 'kind': kind, 'why': EDITED, 'by': by, 'policy': policy, 'claims': [], 'unsupported': [], 'kept': None})
        for k in s.get('keptAway', []):
            x = next((x for x in cells if said_cell(x) == k['cell']), None)
            if not x:
                fail('kept', f'{where}: "{name}" keeps away {k["cell"]}, which is no cell of "{name}"')
            elif not k['why'].strip():
                fail('kept', f'{where}: "{name}" keeps away {k["cell"]} and gives no reason')
            else:
                x['kept'] = k['why']
        rows.append({'site': name, 'file': s['file'], 'op': s['op'], 'door': door, 'operation': op, 'holds': holds, 'cells': cells, 'cannot': cannot, 'policies': policies if saves else [],
                     'unresolved': unresolved})

    row_of = {r['site']: r for r in rows}
    for c in covering:
        where, row = f'{c["file"]}:{c["line"]}', row_of.get(c['site'])
        said = f'covering("{c["site"]}", "{c["held"]}", "{c["change"]}")'
        if not row:
            fail('claim', f'{where}: {said} names no site of the page\'s')
            continue
        change, _, policy = c['change'].partition(':')
        if c['held'] not in held or change not in changes:
            fail('claim', f'{where}: {said} names ' + ('no held thing' if c['held'] not in held else 'no change') + ' of Table 1\'s')
        elif c['held'] not in row['holds']:
            fail('claim', f'{where}: {said}: the site holds {", ".join(row["holds"]) or "nothing"}, not {c["held"]}')
        else:
            kind = met(matrix, c['held'], change, row['operation']) if row['operation'] else None
            hit = [x for x in row['cells'] if (c['held'], change) in x['by']]
            ruled = [x for x in hit if x['policy']]
            if policy or len(ruled) > 1:
                hit = [x for x in ruled if x['policy'] == policy]
            if not hit and (policy or ruled):
                fail('claim', f'{where}: {said} says none of its policies: {", ".join(row["policies"])}')
            elif not hit:
                fail('claim', f'{where}: {said}: Table 1 gives a {row["door"]} of it {kind}, which is no outcome the site handles past ok')
            for x in hit:
                x['claims'].append(c['file'])
    for u in unsupported:
        where, row = f'{u["file"]}:{u["line"]}', row_of.get(u['site'])
        hit = [x for x in (row or {}).get('cells', []) if x['kind'] == u['kind']]
        if not row:
            fail('claim', f'{where}: unsupportedCell("{u["site"]}", "{u["kind"]}") names no site of the page\'s')
        elif not hit and u['kind'] in row['cannot']:
            fail('claim', f'{where}: unsupportedCell("{u["site"]}", "{u["kind"]}") names an outcome that cannot arise there: no change of Table 1 gives it')
        elif not hit:
            fail('claim', f'{where}: unsupportedCell("{u["site"]}", "{u["kind"]}") names no outcome the site handles past ok')
        elif not u['issue'] or not u['why'].strip():
            fail('claim', f'{where}: unsupportedCell("{u["site"]}", "{u["kind"]}") names no issue, or no reason')
        for x in hit:
            x['unsupported'].append(f'#{u["issue"]} ({u["file"]})')
    for u in unread:
        fail('claim', f'{u["file"]}:{u["line"]}: {u["call"]}() does not name its cell with strings written there')

    decided = matrix.get('overrides', {})
    for p in found.get('policies', []):
        if p['policy'] != 'refuse' and not (p['why'] or '').strip():
            fail('policy', f'{p["file"]}: {p["policy"]}() gives no reason, written there')
        elif p['policy'] == 'override' and not decided.get(p['file'], {}).get('says'):
            fail('policy', f'{p["file"]} overrides, which no decision of the owner under "overrides" allows')
    for f in sorted(set(decided) - {p['file'] for p in found.get('policies', []) if p['policy'] == 'override'}):
        fail('policy', f'"overrides" decides on {f}, where nothing overrides')

    cells = [x for r in rows for x in r['cells']]
    for x in cells:
        if x['kept'] and x['unsupported']:
            fail('kept', f'{x["site"]} / {said_cell(x)} is kept away, and recorded unsupported too')
        if x['kept'] and x['claims']:
            fail('kept', f'{x["site"]} / {said_cell(x)} is kept away, and claimed by a test too')
        # a site whose holds are not resolved has said so already: its cells cannot be claimed until they are
        if not x['claims'] and not x['unsupported'] and not x['kept'] and not row_of[x['site']]['unresolved']:
            ways = ', '.join(f'{h} x {c}' for h, c in x['by'])
            fail('uncovered', f'{x["site"]} / {said_cell(x)}: no test claims it (by {ways}); where the page never lets it happen, say why '
                 'in a "// kept away: <outcome>: <why>" line above the site')
    claimed = sum(1 for x in cells if x['claims'])
    recorded = sum(1 for x in cells if x['unsupported'] and not x['claims'])
    kept = sum(1 for x in cells if x['kept'])
    impossible = sum(len(r['cannot']) for r in rows)
    doc = rendered(matrix, rows, found.get('policies', []))
    try:
        with open(os.path.join(root, DOC), encoding='utf-8') as f:
            now = f.read()
    except FileNotFoundError:
        now = None
    if now != doc:
        fail('doc', f'{DOC.replace(os.sep, "/")} is ' + ('missing' if now is None else 'stale') + ': python3 dev/tools/build/store_census.py --write')
    return {'fails': fails, 'cells': len(cells), 'claimed': claimed, 'unsupported': recorded, 'doc': doc,
            'kept': kept, 'cannot': impossible,
            'summary': f'store matrix: {len(cells)} cells, {claimed} claimed, {recorded} unsupported, {kept} kept away; {impossible} cannot arise'}


def said_cell(x):
    return x['kind'] + (f'({x["why"]})' if x['why'] else '')


def shown(cell):
    """A cell of Table 1 as the document shows it."""
    if isinstance(cell, dict) and 'silent' in cell:
        return (f'{cell["now"]} ' if cell.get('now') else '') + f'silent {cell["silent"]}: {cell.get("decision", "undecided")}'
    if isinstance(cell, dict) and POLICIES[0] in cell:
        return '(' + ', '.join(f'{k}: {v}' for k, v in cell.items()) + ')'
    if isinstance(cell, dict):
        return '; '.join(f'{k} {shown(v)}' for k, v in cell.items() if k != 'note')
    return str(cell)


def rendered(matrix, rows, policies):
    changes = list(matrix['changes'])
    out = ['# The store matrix', '',
           'Generated by `dev/tools/build/store_census.py --write` from `web-tests/store_matrix.json`, the page\'s code and the',
           'tests\' claims (`req/checks/store-matrix`); never edited by hand.', '',
           '## Table 1: what a request meets, by what the page holds and what changed behind it', '',
           '| Held | ' + ' | '.join(changes) + ' |', '|---|' + '---|' * len(changes)]
    out += ['| ' + ' | '.join([f'**{h}**'] + [shown(matrix['cells'].get(h, {}).get(c, '')) for c in changes]) + ' |' for h in matrix['held']]
    silent = matrix.get('silent', {})
    out += ['', 'Silent cases, each with the owner\'s decision:', ''] + [f'- {k}: {v.get("decision", "undecided")}' + (f' ({v["says"]})' if v.get('says') else '') for k, v in sorted(silent.items())]
    out += ['', '## Table 2: each place the page settles a store answer, and what claims each of its cells', '',
            '| Site | File | Operation | Holds | Cell | Met by | Claimed by |', '|---|---|---|---|---|---|---|']
    for r in sorted(rows, key=lambda r: r['site']):
        for x in r['cells'] or ([] if r.get('cannot') else [None]):
            claim = '' if x is None else ', '.join(sorted(set(x['claims'])) + [f'unsupported {u}' for u in sorted(set(x['unsupported']))]
                                                  + ([f'kept away: {x["kept"]}'] if x['kept'] else [])) or '**none**'
            out.append('| ' + ' | '.join([f'`{r["site"]}`', f'`{r["file"]}`', f'{r["op"]} ({r["door"]})', ', '.join(r['holds']),
                                         'ok alone' if x is None else said_cell(x), '' if x is None else ', '.join(f'{h} x {c}' for h, c in x['by']), claim]) + ' |')
        for kind in r.get('cannot', []):
            out.append('| ' + ' | '.join([f'`{r["site"]}`', f'`{r["file"]}`', f'{r["op"]} ({r["door"]})', ', '.join(r['holds']), kind, '', 'cannot arise']) + ' |')
    out += ['', '## Table 3: what each save does with a file edited elsewhere since the page read it', '',
            'The store writes over whatever is there, so a save is as safe as its policy (`web/formats/save_policy.js`), which',
            'Table 2 proves for each place the page settles a save.', '',
            '| File | Policy | Why, as the code says it | The owner\'s decision |', '|---|---|---|---|']
    for file, policy, why in sorted({(p['file'], p['policy'], p['why'] or '') for p in policies}):
        d = matrix.get('overrides', {}).get(file) if policy == 'override' else None
        out.append(f'| `{file}` | {policy} | {why or "what the person saw is no longer there"} | ' + (f'{d["says"]} ({d["by"]}, {d["on"]})' if d else '') + ' |')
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
