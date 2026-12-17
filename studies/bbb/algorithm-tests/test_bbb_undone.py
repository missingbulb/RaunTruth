"""req/bbb/truth/actions: a ground-truth file whose tagging was left undone, a fragment with no verdict or part of the
image not checked for missed vessels, is said so (`undone`), from the file and the work its history says was done, so the
lab leaves it out whole."""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..', 'algorithm')]
import bbb  # noqa: E402  (found once its folder is on the path)

DOC = dict(format='bbb-model/2', image=dict(width=200, height=100), um=0.2, added=[dict(id='u1', x=5, y=5)],
           fragments=[dict(id='f1', x=20, y=20, vessel=True), dict(id='f2', x=150, y=30, vessel=False)])
WHOLE = [dict(type='checked', kind='missed', box=[0, 0, 100, 100]), dict(type='checked', kind='missed', box=[100, 0, 200, 100])]


def test_every_fragment_decided_and_the_image_checked_is_done():
    assert bbb.undone(DOC, [dict(type='approve', id='f1'), *WHOLE]) is None


def test_a_fragment_neither_approved_nor_said_to_be_no_vessel_is_undone():
    assert bbb.undone(DOC, WHOLE)
    assert bbb.undone(DOC, [dict(type='approve', id='f1'), dict(type='unapprove', id='f1'), *WHOLE])


def test_part_of_the_image_not_checked_is_undone():
    assert bbb.undone(DOC, [dict(type='approve', id='f1'), WHOLE[0]])
    assert bbb.undone(DOC, [dict(type='approve', id='f1'), *WHOLE, dict(type='unchecked', kind='missed', box=[150, 0, 160, 10])])


def test_an_image_with_no_size_cannot_be_said_done():
    assert bbb.undone(dict(DOC, image={}), [dict(type='approve', id='f1'), *WHOLE])
