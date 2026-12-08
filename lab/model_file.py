"""A model's file as the page writes it (req/shell/extractions/file): the shell's envelope around a study's model, and the
history beside it, read here for the lab. A file of before the envelope holds the study's keys and the shell's side by
side, and is read as it is."""
import base64
import json
import zlib

FAMILY, MAJOR = 'rauntruth-model', '2'
HISTORY_V1, HISTORY_V2 = 'rauntruth-gt-history/1', 'rauntruth-gt-history/2'


def flat(doc):
    """The document a parsed file holds: the study's model with the file's `image` beside it, and its history where it
    has one. A file of a later major is refused."""
    family, _, major = str(doc.get('format') or '').partition('/')
    if family != FAMILY:
        return doc
    if major != MAJOR:
        raise ValueError('this file was written by a newer version of the page (%s)' % doc['format'])
    out = dict(doc.get('model') or {})
    if 'image' in doc:
        out['image'] = doc['image']
    out['history'] = dict(lines=doc.get('history') or [], snapshots=doc.get('snapshots') or {})
    return out


def _inflated(text):
    return json.loads(zlib.decompress(base64.b64decode(text)))


def actions(doc):
    """The actions of a file's history, in order, as [{'type', ...fields}]: a run's `algorithm` is {'key', 'params'} and
    it has its `version`; what a run output and what a base stood for are left out. An action written by position has its
    values as `args`, the study's columns not being known here. None of an action's time or author is given: the lab reads
    neither."""
    history = flat(doc).get('history')
    if not isinstance(history, dict):
        return []
    if isinstance(history.get('lines'), list):
        out = []
        for line in history['lines']:
            if not isinstance(line, list) or len(line) < 2 or isinstance(line[0], str):
                continue
            kind = line[1]
            if kind == 'run':
                key, params, version = (line[2:5] + [None] * 3)[:3]
                rest = line[6] if len(line) > 6 and isinstance(line[6], dict) else {}
                a = dict(rest, type='run')
                if key is not None:
                    a['algorithm'] = dict(key=key, **({'params': params} if params is not None else {}))
                if version is not None:
                    a['version'] = version
            elif kind == 'base':
                a = dict(line[3] if len(line) > 3 and isinstance(line[3], dict) else {}, type='base')
            else:
                rest = line[2:]
                a = dict(rest[0] if len(rest) == 1 and isinstance(rest[0], dict) else dict(args=rest) if rest else {}, type=kind)
            out.append(a)
        return out
    if history.get('format') == HISTORY_V2 and isinstance(history.get('deflate'), str):
        sessions = _inflated(history['deflate']).get('sessions') or []
        found = [dict(a[2] if len(a) > 2 and isinstance(a[2], dict) else {}, type=a[1]) for s in sessions for a in s.get('actions') or []]
    else:
        found = [dict(a) for a in history.get('actions') or [] if isinstance(a, dict)]
    return [{k: v for k, v in a.items() if k not in ('output', 'model')} for a in found]


def work(doc):
    """What a file's history says a person did on its model with the shell's own actions, in order, each
    {'type': 'approve' | 'unapprove', 'id'} or {'type': 'checked' | 'unchecked', 'kind', 'box'}: what a study reads to say
    whether a file's tagging was finished, the model itself holding none of it. A base starts it anew, with the work its
    model was handed with. A history written before the plain lines gives none."""
    history = flat(doc).get('history')
    if not isinstance(history, dict) or not isinstance(history.get('lines'), list):
        return []
    out = []
    for line in history['lines']:
        if not isinstance(line, list) or len(line) < 2 or isinstance(line[0], str):
            continue
        kind, rest = line[1], list(line[2:])
        if kind == 'base':
            held = (history.get('snapshots') or {}).get(rest[0] if rest else None)
            was = (_inflated(held).get('work') or {}) if held else {}
            out = [dict(type='approve', id=i) for i in was.get('approved') or []]
            out += [dict(type='checked', kind=c.get('kind'), box=list(c.get('box') or [])) for c in was.get('checked') or []]
        elif kind in ('approve', 'unapprove', 'checked', 'unchecked'):
            if rest and isinstance(rest[-1], dict):
                rest.pop()
            if kind in ('approve', 'unapprove') and rest:
                out.append(dict(type=kind, id=rest[0]))
            elif rest:
                out.append(dict(type=kind, kind=rest[0], box=rest[1:]))
    return out
