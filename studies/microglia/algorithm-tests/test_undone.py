"""req/microglia/truth/actions: a ground-truth file whose tagging was left undone, a cell the finder proposed with no
verdict or part of the image not checked for missed cells, is said so (`undone`), from the file and the work its history
says was done, so the lab leaves it out whole."""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..', 'algorithm')]
import microglia_finder as mf  # noqa: E402  (found once its folder is on the path)

DOC = dict(format='microglia-model/2', image=dict(width=200, height=100),
           cells=[dict(id='c1', x=20, y=20), dict(id='c3', x=150, y=30), dict(id='u1', x=5, y=5)])
WHOLE = [dict(type='checked', kind='missed', box=[0, 0, 100, 100]), dict(type='checked', kind='missed', box=[100, 0, 200, 100])]
YES = [dict(type='approve', id='c1'), dict(type='approve', id='c3')]


def test_every_cell_approved_and_the_image_checked_is_done():
    assert mf.undone(DOC, [*YES, *WHOLE]) is None


def test_a_cell_the_finder_proposed_not_approved_is_undone_a_cell_added_needs_none():
    assert mf.undone(DOC, [YES[0], *WHOLE])
    assert mf.undone(DOC, [*YES, dict(type='unapprove', id='c3'), *WHOLE])


def test_part_of_the_image_not_checked_is_undone():
    assert mf.undone(DOC, [*YES, WHOLE[0]])
    assert mf.undone(DOC, [*YES, *WHOLE, dict(type='unchecked', kind='missed', box=[150, 0, 160, 10])])


def test_an_image_with_no_size_cannot_be_said_done():
    assert mf.undone(dict(DOC, image={}), [*YES, *WHOLE])
