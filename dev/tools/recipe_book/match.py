"""Search the recipe book: the published pipelines of a problem class, the recipes nearest a study's
own pseudocode with the ops they have that it lacks, every recipe using an op, and a census.

  python3 dev/tools/recipe_book/match.py --class vessel-network [--modality 3d] [--top 20]
  python3 dev/tools/recipe_book/match.py --pseudocode studies/vascular/lab/pseudocode.yaml [--class C] [--top 20]
  python3 dev/tools/recipe_book/match.py --op frangi-vesselness
  python3 dev/tools/recipe_book/match.py --census
"""
import argparse
import collections
import glob
import os
import sys

import yaml

HERE = os.path.dirname(os.path.abspath(__file__))
CLASS_BONUS = 0.1


def lcs(a, b):
    row = [0] * (len(b) + 1)
    for x in a:
        prev = 0
        for j, y in enumerate(b):
            cur = row[j + 1]
            row[j + 1] = prev + 1 if x == y else max(row[j + 1], row[j])
            prev = cur
    return row[-1]


def similarity(mine, theirs):
    """Half the overlap of the op sets, half how much of the order the two share."""
    a, b = set(mine), set(theirs)
    if not a or not b:
        return 0.0
    return 0.5 * len(a & b) / len(a | b) + 0.5 * lcs(mine, theirs) / max(len(mine), len(theirs))


def classes(r):
    return [r['problem_class']] + list(r.get('also') or [])


class Book:
    def __init__(self, root=HERE):
        self.ops = {o['id']: o for o in yaml.safe_load(open(os.path.join(root, 'ops.yaml'), encoding='utf-8'))}
        pool = os.path.join(root, '..', 'trick_pool', 'pool.yaml')
        self.tricks = {e['id']: e for e in yaml.safe_load(open(pool, encoding='utf-8'))} if os.path.exists(pool) else {}
        self.recipes = []
        for f in sorted(glob.glob(os.path.join(root, 'recipes', '*.yaml'))):
            for r in yaml.safe_load(open(f, encoding='utf-8')) or []:
                r['_source_file'] = os.path.basename(f)[:-5]
                self.recipes.append(r)

    @staticmethod
    def chain(r):
        return [s['op'] for s in r['steps']]

    def by_class(self, cls, modality=None):
        """The class's recipes: code-read first, then those whose chain most others of the class share."""
        rs = [r for r in self.recipes if cls in classes(r) and (not modality or modality in r.get('modality', []))]

        def consensus(r):
            return sum(similarity(self.chain(r), self.chain(o)) >= 0.5 for o in rs if o is not r)
        return sorted(rs, key=lambda r: (r['verified'] != 'code', -consensus(r), r['id']))

    def rank(self, ops, cls=None):
        """(score, recipe) for every recipe, nearest first; a recipe of the class gets a small bonus."""
        out = [(similarity(ops, self.chain(r)) + (CLASS_BONUS if cls and cls in classes(r) else 0), r)
               for r in self.recipes]
        return sorted(out, key=lambda x: (-x[0], x[1]['id']))

    def borrowable(self, ops, r):
        """The ops r has and ours lacks, each placed between the nearest ops the two share."""
        mine, out, seen = set(ops), [], set()
        chain = self.chain(r)
        for i, s in enumerate(r['steps']):
            if s['op'] in mine or s['op'] in seen:
                continue
            seen.add(s['op'])
            after = next((o for o in reversed(chain[:i]) if o in mine), None)
            before = next((o for o in chain[i + 1:] if o in mine), None)
            trick = self.tricks.get((self.ops.get(s['op']) or {}).get('trick'))
            out.append({'op': s['op'], 'after': after, 'before': before, 'params': s.get('params') or {},
                        'runnable': bool(trick and trick.get('runnable')) if trick else None})
        return out

    def tally(self, ops, cls):
        """Ops ours lacks, by how many recipes of the class use them."""
        c = collections.Counter(o for r in self.recipes if cls in classes(r)
                                for o in set(self.chain(r)) - set(ops))
        return c.most_common()


def line(r):
    return f"{r['id']}  [{r['problem_class']}, {r['verified']}]  {r['name']}\n    " + ' > '.join(Book.chain(r))


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--class', dest='cls')
    ap.add_argument('--modality')
    ap.add_argument('--pseudocode')
    ap.add_argument('--op')
    ap.add_argument('--census', action='store_true')
    ap.add_argument('--top', type=int, default=20)
    a = ap.parse_args(argv)
    book = Book()

    if a.census:
        by = collections.Counter((r['problem_class'], r['verified']) for r in book.recipes)
        print(f'{len(book.recipes)} recipes from {len({r["_source_file"] for r in book.recipes})} sources, '
              f'{len(book.ops)} ops')
        for cls in sorted({c for c, _ in by}):
            print(f'  {cls:36} code {by[(cls, "code")]:4}  docs {by[(cls, "docs")]:4}')
        uses = collections.Counter(o for r in book.recipes for o in set(book.chain(r)))
        print('most used ops: ' + ', '.join(f'{o} {n}' for o, n in uses.most_common(25)))
        return

    if a.op:
        for r in book.recipes:
            ch = book.chain(r)
            if a.op in ch:
                i = ch.index(a.op)
                print(f"{r['id']}  [{r['problem_class']}]  {' > '.join(ch[max(0, i - 2):i + 3])}")
        return

    if a.pseudocode:
        doc = yaml.safe_load(open(a.pseudocode, encoding='utf-8'))
        ops = [s['op'] for s in doc['steps']]
        cls = a.cls or doc.get('problem_class')
        unknown = [o for o in ops if o not in book.ops]
        if unknown:
            print('not in ops.yaml (add them first): ' + ', '.join(unknown))
        ranked = book.rank(ops, cls)
        same = [x for x in ranked if cls in classes(x[1])][:a.top]
        other = [x for x in ranked if cls not in classes(x[1])][:a.top]
        for title, rows in ((f'Nearest recipes of {cls}', same), ('Nearest recipes of other classes', other)):
            print(f'## {title}')
            for score, r in rows:
                print(f'{score:.2f}  ' + line(r))
                for b in book.borrowable(ops, r):
                    where = f"after {b['after'] or 'start'}, before {b['before'] or 'end'}"
                    run = {True: 'runnable', False: 'catalog-only', None: 'vocabulary'}[b['runnable']]
                    print(f"      borrow {b['op']} ({where}; {run}) {b['params'] or ''}")
                lacking = [o for o in dict.fromkeys(ops) if o not in book.chain(r)]
                if lacking:
                    print('      ours only: ' + ', '.join(lacking))
            print()
        print(f'## Ops ours lacks, by how many {cls} recipes use them')
        print(', '.join(f'{o} {n}' for o, n in book.tally(ops, cls)[:a.top]))
        return

    if a.cls:
        for r in book.by_class(a.cls, a.modality)[:a.top]:
            print(line(r))
            print(f"    assumes: {'; '.join(r.get('assumptions') or [])}")
            print(f"    borrow: {r.get('borrow', '')}\n    {r['source']}")
        return
    ap.print_help()


if __name__ == '__main__':
    sys.exit(main())
