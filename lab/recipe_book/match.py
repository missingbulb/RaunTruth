"""Search the recipe book: the published pipelines of a problem class, the recipes nearest a study's
own pseudocode with the ops they have that it lacks, every recipe using an op, and a census.

  python3 lab/recipe_book/match.py --class vessel-network [--modality 3d] [--top 20]
  python3 lab/recipe_book/match.py --pseudocode studies/<id>/lab/pseudocode.yaml [--class C] [--top 20]
  python3 lab/recipe_book/match.py --op frangi-vesselness
  python3 lab/recipe_book/match.py --census

How it works: it globs the recipe book's YAML files and matches a study's needs against them in plain code.
"""
import argparse
import collections
import glob
import math
import os
import sys

import yaml

HERE = os.path.dirname(os.path.abspath(__file__))
CLASS_BONUS = 0.1


# what a recipe does to the image is what can be borrowed; measuring, copying and handing over are not
SKIP_KINDS = {'measure', 'io', 'control', 'manual'}


def wlcs(a, b, w):
    """The heaviest common subsequence of two op chains, each op weighing w(op)."""
    row = [0.0] * (len(b) + 1)
    for x in a:
        prev = 0.0
        for j, y in enumerate(b):
            cur = row[j + 1]
            row[j + 1] = prev + w(x) if x == y else max(row[j + 1], row[j])
            prev = cur
    return row[-1]


def similarity(mine, theirs, w=lambda o: 1.0):
    """Half the weighted overlap of the op sets, half how much of the weighted order the two share."""
    a, b = set(mine), set(theirs)
    if not a or not b:
        return 0.0
    overlap = sum(map(w, a & b)) / sum(map(w, a | b))
    order = wlcs(mine, theirs, w) / max(sum(map(w, mine)), sum(map(w, theirs)))
    return 0.5 * overlap + 0.5 * order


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

    def weight(self, op):
        """How much sharing an op says: rare ops much, ops nearly every recipe runs little (inverse document frequency)."""
        if getattr(self, '_df_of', None) is not self.recipes:
            self._df = collections.Counter(o for r in self.recipes for o in set(self.chain(r)))
            self._df_of = self.recipes
        return math.log((len(self.recipes) + 1) / (self._df.get(op, 0) + 1)) + 0.05

    def borrowable_op(self, op):
        return (self.ops.get(op) or {}).get('kind') not in SKIP_KINDS

    @staticmethod
    def chain(r):
        return [s['op'] for s in r['steps']]

    def by_class(self, cls, modality=None):
        """The class's recipes: code-read first, then those whose chain most others of the class share."""
        rs = [r for r in self.recipes if cls in classes(r) and (not modality or modality in r.get('modality', []))]

        def consensus(r):
            return sum(similarity(self.chain(r), self.chain(o), self.weight) >= 0.5 for o in rs if o is not r)
        return sorted(rs, key=lambda r: (r['verified'] != 'code', -consensus(r), r['id']))

    def rank(self, ops, cls=None):
        """(score, recipe) for every recipe, nearest first; a recipe of the class gets a small bonus."""
        out = [(similarity(ops, self.chain(r), self.weight) + (CLASS_BONUS if cls and cls in classes(r) else 0), r)
               for r in self.recipes]
        return sorted(out, key=lambda x: (-x[0], x[1]['id']))

    def borrowable(self, ops, r):
        """What r does that ours does not: each run of consecutive steps ours lacks as one borrow (a sub-chain when
        it holds more than one op), placed between the nearest ops the two share."""
        mine, out, seen, run = set(ops), [], set(), []
        chain = self.chain(r)

        def close(end):
            if run:
                group = tuple(s['op'] for _, s in run)
                if group not in seen:
                    seen.add(group)
                    first = run[0][0]
                    after = next((o for o in reversed(chain[:first]) if o in mine), None)
                    before = next((o for o in chain[end:] if o in mine), None)
                    tricks = [self.tricks.get((self.ops.get(o) or {}).get('trick')) for o in group]
                    out.append({'ops': list(group), 'after': after, 'before': before,
                                'params': [s.get('params') or {} for _, s in run],
                                'runnable': [bool(t and t.get('runnable')) if t else None for t in tricks]})
                run.clear()

        for i, s in enumerate(r['steps']):
            if s['op'] in mine:
                close(i)
            elif self.borrowable_op(s['op']):
                run.append((i, s))
        close(len(chain))
        return out

    def tally(self, ops, cls):
        """Ops ours lacks, by how many recipes of the class use them."""
        c = collections.Counter(o for r in self.recipes if cls in classes(r)
                                for o in set(self.chain(r)) - set(ops) if self.borrowable_op(o))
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
        import run_ops
        steps = [s['op'] for r in book.recipes for s in r['steps']]
        trick = {o for o in book.ops if (book.tricks.get(book.ops[o].get('trick')) or {}).get('runnable')}
        for name, ok in (('a runnable trick alone', trick), ('run_ops', set(run_ops.OPS))):
            whole = sum(all(s['op'] in ok for s in r['steps']) for r in book.recipes)
            print(f'runnable through {name}: {sum(o in ok for o in steps)} of {len(steps)} steps, '
                  f'{whole} of {len(book.recipes)} recipes end to end')
        missing = collections.Counter(o for o in steps if o not in run_ops.OPS)
        print('most used ops run_ops lacks: ' + ', '.join(f'{o} {n}' for o, n in missing.most_common(15)))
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
                print(f"      idea: {r.get('borrow', '')}")
                for b in book.borrowable(ops, r):
                    where = (f"around {b['after']}" if b['after'] and b['after'] == b['before'] else
                             f"after {b['after'] or 'start'}, before {b['before'] or 'end'}")
                    run = '/'.join({True: 'runnable', False: 'catalog-only', None: 'vocabulary'}[x] for x in b['runnable'])
                    kind = 'sub-chain' if len(b['ops']) > 1 else 'op'
                    print(f"      borrow {kind} {' > '.join(b['ops'])} ({where}; {run})")
                for fm in (r.get('failure_modes') or [])[:2]:
                    print(f'      fails when: {fm}')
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
