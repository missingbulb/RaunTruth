"""The Bookshelf Reader's scorer (req/shell/study/scorer): one model against a ground-truth model, both of the study's
model schema (model.schema.json), and how it scores, in words.

    read(doc) -> model                                     any file the study has saved, as a model of the schema
    score(model, truth, damaged=()) -> {tp, fp, fn, ...}   SCORING: the same, as the page shows it

Every book of a model is there: the truth is all of its books. Only a file of before the model's second version says
of a book whether a person checked it, and one it says was not is undecided. A book's corners and its fields are all
that is read of it; a book without fields has its text as its title field. Neither reads the shell's fields.
"""
import unicodedata
from collections import Counter

import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'algorithm'))
from shapes import area, clip, overlap  # noqa: E402,F401  (the geometry the finder shares)

# What the box and the title each weigh in a book that has a title: the algorithm returns both results in one go,
# and neither is the lesser one. Stated, the owner's to change.
BOX, TITLE = 0.5, 0.5
# Two titles "match" from this share of letter pairs up. Measured on the six photos, three finders and the lines
# reader: of 11,014 pairs of a read title and the true title of a book elsewhere in the photo, 99 in 100 share less
# than 0.21, and half the pairs of a read title and its own book's share more than 0.38. It only orders the pairing;
# credit is never cut at it.
TITLE_MATCH = 0.3
# The credit a field's text keeps when it is read in another field: a publisher read as the title is a light error,
# the owner's choice of 2026-11-19
SLIP = 0.9
# An unpaired box is not counted at all when more than this share of it lies on books marked undecided: the majority
# of the box, as panoptic quality drops a segment lying mostly on unlabelled ground.
UNDECIDED = 0.5


def new_cover(box, book, covered):
    """The area of the book the box covers that `covered` (its pair's box, or None) does not."""
    on = clip(box, book)
    if len(on) < 3:
        return 0.0
    if covered is None:
        return area(on)
    both = clip(on, covered)
    return area(on) - (area(both) if len(both) >= 3 else 0.0)


def letters(title):
    """A title as it is compared: its letters and digits alone, case folded."""
    return ''.join(ch for ch in unicodedata.normalize('NFKC', title or '').casefold() if ch.isalnum())


def fields_of(book, key):
    """A book's fields, each a non-empty str; a book without them has `key` (its title or its text) as its title."""
    f = book.get('fields')
    if f is None:
        f = {'title': book.get(key)}
    return {k: v for k, v in f.items() if v}


def pairs_of(title):
    """The letter pairs of a title, its spaces closed up: what two titles share whatever order their words were read
    in, but for the pair at each join. A title of one letter is that letter."""
    s = letters(title)
    return Counter(zip(s, s[1:])) if len(s) > 1 else Counter(s)


def part(shared, true, said):
    """(tp, fp, fn) of one result of one paired book, each 0 to 1: the share of the union both hold, the share of
    what was said that the truth does not hold, the share of the truth that was not said."""
    if shared <= 0:
        return 0.0, 1.0 if said > 0 else 0.0, 1.0 if true > 0 else 0.0
    return shared / (true + said - shared), max(0.0, 1 - shared / said), max(0.0, 1 - shared / true)


# the fields the ground-truth task always shows: one left empty there says the spine has none
SHOWN = {'title', 'author'}
FIELDS = ('title', 'author', 'publisher', 'volume', 'library')


def known(book):
    """The fields a true book says something of, empty or not: those it holds and those always shown; in a file from
    before the fields, whose one box held the whole spine's text, every one."""
    return set(FIELDS) if book.get('fields') is None else SHOWN | {k for k, v in book['fields'].items() if v}


def text_part(truth, said, said_of=None):
    """(tp, fp, fn) of a paired book's text, field by field: letter pairs read in the truth's own field count whole,
    those read in another field SLIP. A field the truth says nothing of (`said_of`, the fields it knows) costs
    nothing; only its text the truth holds in another field counts, as a slip."""
    said_of = set(truth) | SHOWN if said_of is None else said_of
    T = {k: pairs_of(v) for k, v in truth.items()}
    A = {k: pairs_of(v) for k, v in said.items()}
    right = {k: T[k] & A.get(k, Counter()) for k in T}
    rest_t = sum((T[k] - right[k] for k in T), Counter())
    held = sum((A[k] - right.get(k, Counter()) for k in A if k in said_of), Counter())
    moved = rest_t & held
    loose = (rest_t - moved) & sum((A[k] for k in A if k not in said_of), Counter())
    n = sum(sum(t.values()) for t in T.values())
    m = sum(sum(A[k].values()) for k in A if k in said_of) + sum(loose.values())
    return part(sum(sum(r.values()) for r in right.values()) + SLIP * (sum(moved.values()) + sum(loose.values())), n, m)


def inside(poly, x, y):
    """Whether x, y lies inside the polygon [[x, y], ...]: a ray from it crosses the border an odd number of times."""
    k = False
    for (x0, y0), (x1, y1) in zip(poly, list(poly[1:]) + [poly[0]]):
        if (y0 > y) != (y1 > y) and x < x0 + (y - y0) * (x1 - x0) / (y1 - y0):
            k = not k
    return k


def turned(box, k):
    """A share of a book's picture, (x0, y0, x1, y1), as the same share of it turned k quarter turns clockwise."""
    to = [lambda x, y: (x, y), lambda x, y: (1 - y, x), lambda x, y: (1 - x, 1 - y), lambda x, y: (y, 1 - x)][k % 4]
    (xa, ya), (xb, yb) = to(box[0], box[1]), to(box[2], box[3])
    return [min(xa, xb), min(ya, yb), max(xa, xb), max(ya, yb)]


def as_read(book):
    """A book of a file of before, which says its `turn` (the quarter turns clockwise that set its picture upright), as a
    model says it: its corners from the one at its text's top left, its regions shares of it as it reads, no turn."""
    if book.get('turn') is None:
        return {k: v for k, v in book.items() if k != 'turn'}
    k = book['turn'] % 4
    out = dict(book, corners=[book['corners'][(i - k) % 4] for i in range(4)])
    del out['turn']
    if 'regions' in out:
        out['regions'] = {f: turned(r, k) for f, r in out['regions'].items()}
    return out


def read(doc):
    """A saved file as a model: its books alone. A file of the model's first version says of each book whether it was
    `checked`, which is kept, and its turn, which its corners' order says now; one from before that marked each book
    right, wrong or undecided (null): a wrong book is no book, and a right one is checked."""
    keep = ('id', 'corners', 'turn', 'text', 'fields', 'regions', 'checked')
    books = [as_read(dict({k: b[k] for k in keep if k in b}, **({'checked': b['verdict'] == 'right'} if 'verdict' in b else {})))
             for b in doc.get('books') or [] if b.get('verdict') != 'wrong']
    return dict(books=books)


def score(model, truth, damaged=()):
    """The model against the truth, every book of either whose box centre lies in a damaged area (outlines in the
    photo's pixels) left out."""
    model, truth = read(model), read(truth)

    def kept(b):
        x, y = np.asarray(b['corners'], float).mean(axis=0)
        return not any(inside(p, x, y) for p in damaged or ())
    books = [b for b in truth['books'] if kept(b)]
    right = [b for b in books if b.get('checked', True)]
    undecided = [b['corners'] for b in books if not b.get('checked', True)]
    found = [b for b in model['books'] if kept(b)]
    T, A = [b['corners'] for b in right], [b['corners'] for b in found]
    t_area, a_area = [area(c) for c in T], [area(c) for c in A]
    t_fields, a_fields = [fields_of(b, 'text') for b in right], [fields_of(b, 'text') for b in found]
    t_known = [known(b) for b in right]
    # pairing reads every field's text together
    t_name, a_name = [pairs_of(' '.join(f.values())) for f in t_fields], [pairs_of(' '.join(f.values())) for f in a_fields]

    def pair(i, j):
        """What book i of the truth and box j of the answer are worth as one book."""
        box = part(overlap(T[i], A[j]), t_area[i], a_area[j])
        if not t_name[i]:
            # a true book with no text says nothing of the reading: its box is all it is scored on
            return dict(iou=box[0], title=None, tp=box[0], fp=box[1], fn=box[2])
        name = text_part(t_fields[i], a_fields[j], t_known[i])
        tp, fp, fn = (BOX * b + TITLE * t for b, t in zip(box, name))
        return dict(iou=box[0], title=name[0], tp=tp, fp=fp, fn=fn)

    every = {(i, j): pair(i, j) for i in range(len(T)) for j in range(len(A))}
    done_t, done_a, pairs = set(), set(), []

    def take(candidates, stage):
        # the best first; a tie goes to the same pair whatever order the books came in
        for _, _, i, j in sorted(candidates, key=lambda c: (-c[0], T[c[2]], A[c[3]])):
            if i not in done_t and j not in done_a:
                done_t.add(i), done_a.add(j)
                pairs.append(dict(truth=i, answer=j, stage=stage, **every[i, j]))

    take([(p['tp'], 0, i, j) for (i, j), p in every.items() if p['title'] is not None and p['title'] >= TITLE_MATCH], 'title')
    take([(p['iou'], 0, i, j) for (i, j), p in every.items() if p['iou'] > 0], 'box')

    missed = [i for i in range(len(T)) if i not in done_t]
    loose = [j for j in range(len(A)) if j not in done_a]
    ignored = [j for j in loose if a_area[j] > 0 and sum(overlap(A[j], u) for u in undecided) / a_area[j] > UNDECIDED]
    invented = [j for j in loose if j not in ignored]
    # a box left over costs the share of it that covers no part of a true book its pair left uncovered: the spare
    # half of a split book costs little, a box on bare shelf or a second box on a book already covered costs 1
    paired = {p['truth']: p['answer'] for p in pairs}
    spare = {j: 1 - min(1.0, sum(new_cover(A[j], T[i], A[paired[i]] if i in paired else None) for i in range(len(T)))
                         / a_area[j]) if a_area[j] > 0 else 1.0 for j in invented}
    return dict(tp=float(sum(p['tp'] for p in pairs)),
                fp=float(sum(p['fp'] for p in pairs) + sum(spare.values())),
                fn=float(sum(p['fn'] for p in pairs) + len(missed)),
                truth=len(T), found=len(A), pairs=pairs, missed=missed, invented=invented, ignored=ignored)


SCORING = f"""- **A book** is a box and its text. Truth is every book marked right; its box and its fields are all that count.
- **Compare two boxes** by area: `overlap` = area both cover.
  - right = `overlap / union`, overshot = share of the found box off the book, missed = share of the book not covered
- **Compare two texts** field by field (title, author, publisher, volume, library), by letter pairs (letters and digits
  only, any word order): the same three shares, each field weighed by its letters
  - text read in another field than the truth's keeps {SLIP:g} of its credit
  - a publisher, volume or library mark the truth lacks costs nothing; title and author, always shown to the tagger,
    are known even when empty; a file with no fields has its text as its title, and its one box held every field
- **Pair** found books with true books, each used once:
  1. texts that match, all fields together (share {TITLE_MATCH:g} of their letter pairs or more), the best box-and-title first
  2. then the rest by box alone, the largest `overlap / union` first, any overlap at all
- **Each pair adds** to tp, fp, fn:
  - the true book has text: `{BOX:g} × box + {TITLE:g} × text` (nothing read: the text half is all fn)
  - the true book has no text: the box alone, whatever was read, so a perfect box is a perfect book
- **A true book left unpaired** adds 1 to fn
- **A found box left unpaired** adds to fp the share of it that covers no part of a true book its pair left uncovered
  - the spare half of a split book costs little; a box on bare shelf, or a second box on a covered book, costs 1
  - not counted at all when more than {UNDECIDED:g} of it lies on books marked undecided
- **A damaged area**: a book of either side whose box centre lies in one is left out
- precision = `tp / (tp + fp)`, recall = `tp / (tp + fn)`, summed over the photos
"""
