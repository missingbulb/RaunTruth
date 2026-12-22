"""Compares two recordings of how the pages look, exactly: each view's computed styles (styles.json, web-tests/instruments/page_styles.mjs)
and DOM (dom.txt, web-tests/instruments/page_snapshot.mjs), as web-tests/test_style_sweep_page.py and test_shell_states_page.py write
them under STYLE_SNAPSHOT and SHELL_STATES_STYLES. A difference is printed as the view, the element's path, the property,
before and after; the run exits 1 on any. A time the page says something took reads the same whatever it took. What
differs between two recordings of the same code is noise, the mask.

  python3 dev/tools/build/style_diff.py BEFORE AFTER                       every difference
  python3 dev/tools/build/style_diff.py A B --write-mask MASK              the differences of two runs of the same code, kept as
                                                                           the mask; its size per view is printed
  python3 dev/tools/build/style_diff.py BEFORE AFTER --mask MASK           every difference the mask does not hold; a mask's
                                                                           view may be a pattern, `*~hover`
  python3 dev/tools/build/style_diff.py --pixels BEFORE AFTER              the pictures of two folders, pixel for pixel

How it works: it walks two folders of screenshots and compares each pair of PNGs pixel by pixel.
"""
import argparse
import fnmatch
import json
import os
import re
import sys
from collections import Counter

MISSING = '(none)'
# the test's own server, on a port of its run's: an address on it is the same address whatever the port
SERVER = re.compile(r'http://127\.0\.0\.1:\d+')
# a time the page says something took, which the machine's load decides: the same time whatever it was
TAKEN = re.compile(r'(?<![\w.])\d+(?:\.\d+)?(?= ?(?:ms|s|min)\b)')


def views(top):
    """{view: folder}: every folder under top holding a styles.json, by its path from top."""
    out = {}
    for d, _, files in os.walk(top):
        if 'styles.json' in files:
            out[os.path.relpath(d, top)] = d
    return out


def tag(path):
    return re.match(r'[^#\[]+', path.rsplit('/', 1)[-1]).group(0)


def looks(folder):
    """{(element, pseudo): {property: value}}, each property the element computes, those its tag computes with no
    stylesheet among them."""
    with open(os.path.join(folder, 'styles.json'), encoding='utf-8') as f:
        rec = json.loads(SERVER.sub('http://127.0.0.1', f.read()))
    plain = {t: dict(l.split(':', 1) for l in lines) for t, lines in rec['plain'].items()}
    out = {}
    for element, read in rec['elements'].items():
        for pseudo, lines in read.items():
            out[(element, pseudo)] = {**plain.get(tag(element), {}), **dict(l.split(':', 1) for l in lines)}
    return out


def dom(folder):
    """{(element, what): [values]} of the DOM recording: an attribute, the text, a value, each by the element's path."""
    out = {}
    with open(os.path.join(folder, 'dom.txt'), encoding='utf-8') as f:
        for line in TAKEN.sub('#', SERVER.sub('http://127.0.0.1', f.read())).splitlines():
            path, _, rest = line.partition(' ')
            what = rest.split('=', 1)[0] if '=' in rest else rest
            out.setdefault((path, what), []).append(rest)
    # which sheets a page links, and in what order, is what the shared-markup and study-contract guards check; the
    # looks those sheets give are what this compares, so a sheet split or moved differs only where it draws
    sheets = {path for path, what in out if what == '@rel' and out[(path, what)] == ['@rel=stylesheet']}
    return {k: v for k, v in out.items() if k[0] not in sheets}


def differences(a, b):
    """[(view, element, property, before, after)] between the recordings a and b, folders."""
    va, vb = views(a), views(b)
    out = []
    for v in sorted(set(va) | set(vb)):
        if v not in va or v not in vb:
            out.append((v, '', 'view', 'recorded' if v in va else MISSING, 'recorded' if v in vb else MISSING))
            continue
        la, lb = looks(va[v]), looks(vb[v])
        for key in sorted(set(la) | set(lb)):
            element = key[0] + key[1]
            if key not in la or key not in lb:
                out.append((v, element, 'element', 'drawn' if key in la else MISSING, 'drawn' if key in lb else MISSING))
                continue
            pa, pb = la[key], lb[key]
            for prop in sorted(set(pa) | set(pb)):
                if pa.get(prop) != pb.get(prop):
                    out.append((v, element, prop, pa.get(prop, MISSING), pb.get(prop, MISSING)))
        da, db = dom(va[v]), dom(vb[v])
        for key in sorted(set(da) | set(db)):
            x, y = Counter(da.get(key, [])), Counter(db.get(key, []))
            if x != y:
                out.append((v, key[0], 'dom ' + key[1], ' | '.join(sorted((x - y).elements())) or MISSING,
                            ' | '.join(sorted((y - x).elements())) or MISSING))
    return out


def masked(d, mask):
    """Whether the mask holds d, under its view's name or under a pattern of view names (`*~hover`): noise a forced state
    brings can show in any view that forces it, not only those two runs happened to catch it in."""
    view, element, prop = d[:3]
    return any(prop in elements.get(element, []) for pattern, elements in mask.items() if fnmatch.fnmatchcase(view, pattern))


def pixels(a, b):
    """[(picture, what)] where two folders' PNGs are not the same, pixel for pixel."""
    from PIL import Image, ImageChops
    names = lambda d: {n for n in os.listdir(d) if n.endswith('.png')}
    out = []
    for n in sorted(names(a) | names(b)):
        if n not in names(a) or n not in names(b):
            out.append((n, 'only in ' + (a if n in names(a) else b)))
            continue
        x, y = Image.open(os.path.join(a, n)).convert('RGBA'), Image.open(os.path.join(b, n)).convert('RGBA')
        if x.size != y.size:
            out.append((n, f'size {x.size} -> {y.size}'))
        elif x.tobytes() != y.tobytes():
            out.append((n, f'pixels differ within {ImageChops.difference(x, y).getbbox(alpha_only=False)}'))
    return out


def main(argv):
    p = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    p.add_argument('before')
    p.add_argument('after')
    p.add_argument('--mask')
    p.add_argument('--write-mask')
    p.add_argument('--pixels', action='store_true')
    o = p.parse_args(argv)
    if o.pixels:
        found = pixels(o.before, o.after)
        for n, what in found:
            print(f'{n}: {what}')
        print(f'{len(found)} differences')
        return 1 if found else 0
    found = differences(o.before, o.after)
    if o.write_mask:
        mask = {}
        for view, element, prop, *_ in found:
            mask.setdefault(view, {}).setdefault(element, [])
            if prop not in mask[view][element]:
                mask[view][element].append(prop)
        with open(o.write_mask, 'w', encoding='utf-8') as f:
            json.dump(mask, f, indent=1, sort_keys=True)
        # how much of each view the mask leaves out: its elements, of those the view draws
        worst = 0
        for v, folder in sorted(views(o.before).items()):
            with open(os.path.join(folder, 'styles.json'), encoding='utf-8') as f:
                total = sum(len(r) for r in json.load(f)['elements'].values())
            share = len(mask.get(v, {})) / total
            worst = max(worst, share)
            print(f'mask {v}: {len(mask.get(v, {}))} of {total} elements ({share:.2%})')
        print(f'mask: {sum(len(e) for e in mask.values())} elements in {len(mask)} of {len(views(o.before))} views; the most of one view {worst:.2%}')
        return 0
    if o.mask:
        with open(o.mask, encoding='utf-8') as f:
            mask = json.load(f)
        found = [d for d in found if not masked(d, mask)]
    for view, element, prop, before, after in found:
        print(f'{view} {element} {prop}: {before} -> {after}')
    print('stylesheet links are not compared')
    print(f'{len(found)} differences')
    return 1 if found else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
