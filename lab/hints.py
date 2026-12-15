"""A run's output (req/shell/study/model-schema): {model, hints}, the model of the study's schema and, by an element's id
as the study's `approve` names it, the algorithm's editing helpers for the tagger: a probability between 0 and 1 and a
study's reason, either absent. The page checks the same (web/models/hints.js); nothing scores by them."""

FIELDS = ('probability', 'reason')


def is_run_output(output):
    """Whether output is a model with its hints beside it, and not a study's output of before."""
    return isinstance(output, dict) and isinstance(output.get('model'), dict) and isinstance(output.get('hints', {}), dict)


def problems(output, ids):
    """What is wrong with a run's output's hints, one line each; none where nothing is. ids: the ids of the model's
    elements."""
    if not is_run_output(output):
        return ['it is not {model, hints}']
    known, out = set(ids), []
    for i, h in (output.get('hints') or {}).items():
        if i not in known:
            out.append(f'hint {i} names no element of the model')
        if not isinstance(h, dict):
            out.append(f'hint {i} is not an object')
            continue
        out += [f'hint {i} has the unknown field "{k}"' for k in h if k not in FIELDS]
        p = h.get('probability')
        if p is not None and not (isinstance(p, (int, float)) and not isinstance(p, bool) and 0 <= p <= 1):
            out.append(f"hint {i}'s probability is not between 0 and 1")
        if h.get('reason') is not None and not isinstance(h['reason'], str):
            out.append(f"hint {i}'s reason is not text")
    return out


def split(output, ids_of=None):
    """(model, hints) of a study's model(answer): a run output's two parts, checked where the study names its ids
    (ids_of); a study's plain model of before, with no hints. A run output whose hints are wrong raises."""
    if not is_run_output(output):
        return output, {}
    if ids_of is not None:
        wrong = problems(output, ids_of(output['model']))
        if wrong:
            raise ValueError("the run's hints are wrong: " + '; '.join(wrong[:3]))
    return output['model'], dict(output.get('hints') or {})
