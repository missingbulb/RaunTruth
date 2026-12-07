"""How the fixture study scores one model against a ground-truth model (req/shell/study/scorer)."""

SCORING = """- The answer's count against the ground truth's count, each pixel counted once
- tp: the pixels both count
- fp: the pixels the answer counts beyond the ground truth's
- fn: the pixels the ground truth counts beyond the answer's"""


def score(model, truth):
    """tp, fp and fn of the model's count against the ground truth's."""
    want, got = truth['labels'][0]['count'], model['labels'][0]['count']
    return dict(tp=min(want, got), fp=max(0, got - want), fn=max(0, want - got))
