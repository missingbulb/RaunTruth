"""req/shell/report/action-log: every code the page's code writes to the log is one the shell's table declares, and the
table only ever grows.

How it works: it walks the page's scripts and reads their text for each code they write to the log, held to the
shell's table.
"""
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..'))
# the codes shipped so far: a code once on users' devices keeps its name, for the counts kept under it
SHIPPED = os.path.join(HERE, 'log_codes_shipped.json')


def shell_codes():
    text = open(os.path.join(ROOT, 'web', 'base', 'log_codes.js')).read()
    return set(re.findall(r'^\s*"([\w.-]+)":', text, re.M))


def test_every_code_written_is_declared_and_none_is_taken_back():
    codes = shell_codes()
    assert len(codes) >= 30, f'the table read {len(codes)} codes: its form changed under this sweep'
    written, loose = {}, []
    for d, _, files in os.walk(os.path.join(ROOT, 'web')):
        for f in files:
            if f.endswith('.js'):
                path = os.path.join(d, f)
                text = open(path).read()
                # a code is written as a literal, a choice of two literals, or one of a table of literals named *_CODES
                for arg in re.findall(r'\blog\??\.(?:add|count)\(([^,)]*)', text):
                    arg = arg.strip()
                    if not (re.fullmatch(r'"[\w.-]+"', arg) or re.fullmatch(r'[^?]+\? "[\w.-]+" : "[\w.-]+"', arg) or re.fullmatch(r'[A-Z_]+_CODES\[.*\]', arg)):
                        loose.append(f'{os.path.relpath(path, ROOT)}: {arg}')
                for table in re.findall(r'const [A-Z_]+_CODES = \{([^}]*)\}', text):
                    for c in re.findall(r'"([\w.-]+)"', table):
                        written.setdefault(c, path)
                for c in re.findall(r'\blog\??\.(?:add|count)\(\s*"([\w.-]+)"', text):
                    written.setdefault(c, path)
                for a, b in re.findall(r'\blog\??\.(?:add|count)\([^,)]*\? "([\w.-]+)" : "([\w.-]+)"', text):
                    written.setdefault(a, path); written.setdefault(b, path)
    assert not loose, f'written to the log as something other than a declared code: {loose}'
    assert len(written) >= 10, f'only {len(written)} codes found written: the sweep lost its way'
    undeclared = {c: os.path.relpath(p, ROOT) for c, p in written.items() if c not in codes}
    assert not undeclared, f'written to the log but not in log_codes.js: {undeclared}'
    shipped = set(json.load(open(SHIPPED)))
    assert not shipped - codes, f'codes taken out of log_codes.js once shipped: {sorted(shipped - codes)}'
    assert not codes - shipped, f'new codes: append them to {os.path.relpath(SHIPPED, ROOT)}: {sorted(codes - shipped)}'
