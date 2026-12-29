"""A model's file as the page writes it (req/shell/extractions/file): the shell's envelope around a study's model, and the
history beside it, read here for the lab. A document that is no envelope, as a study's own lab/truth/ files are, is read
as it is."""
import base64
import json
import zlib

FAMILY, MAJOR = 'rauntruth-model', '2'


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
    neither. A history in any form but its plain lines gives none."""
    history = flat(doc).get('history')
    if not isinstance(history, dict) or not isinstance(history.get('lines'), list):
        return []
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


def work(doc):
    """What a file's history says a person did on its model with the shell's own actions, in order, each
    {'type': 'approve' | 'unapprove', 'id'} or {'type': 'checked' | 'unchecked', 'kind', 'box'}: what a study reads to say
    whether a file's tagging was finished, the model itself holding none of it. A base starts it anew, with the work its
    model was handed with. A history in any form but its plain lines gives none."""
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


def _covered(boxes, W, H):
    """Whether the boxes [x0, y0, x1, y1] (x1, y1 not included) cover every pixel of a W x H image."""
    xs = sorted({0, W, *(min(max(v, 0), W) for b in boxes for v in (b[0], b[2]))})
    ys = sorted({0, H, *(min(max(v, 0), H) for b in boxes for v in (b[1], b[3]))})
    for xa, xb in zip(xs, xs[1:]):
        for ya, yb in zip(ys, ys[1:]):
            if not any(b[0] <= xa and xb <= b[2] and b[1] <= ya and yb <= b[3] for b in boxes):
                return False
    return True


def _take_out(boxes, b):
    """The boxes with box b's pixels taken out of them."""
    out = []
    for x0, y0, x1, y1 in boxes:
        if not (x0 < b[2] and b[0] < x1 and y0 < b[3] and b[1] < y1):
            out.append([x0, y0, x1, y1])
            continue
        cx0, cx1, cy0, cy1 = max(x0, b[0]), min(x1, b[2]), max(y0, b[1]), min(y1, b[3])
        out += [p for p in ([x0, y0, x1, cy0], [x0, cy1, x1, y1], [x0, cy0, cx0, cy1], [cx1, cy0, x1, cy1]) if p[2] > p[0] and p[3] > p[1]]
    return out


def undone(model, awaits, work):
    """The tagging task a model's file left undone, in words, or None when every one is done: each element of `awaits`,
    the ids of those a person is to give a verdict, is approved, and the whole image is checked for missed ones. work is
    what the file's history says was done (`work`)."""
    approved, boxes = set(), []
    for a in work:
        if a['type'] in ('approve', 'unapprove'):
            ids = a['id'] if isinstance(a['id'], list) else [a['id']]
            (approved.update if a['type'] == 'approve' else approved.difference_update)(ids)
        elif a['kind'] == 'missed' and len(a['box']) == 4:
            boxes = boxes + [a['box']] if a['type'] == 'checked' else _take_out(boxes, a['box'])
    left = [i for i in awaits if i not in approved]
    if left:
        return f'{left[0]} has no verdict'
    image = model.get('image') or {}
    if not (image.get('width') and image.get('height')):
        return 'the image has no size to check it against'
    return None if _covered(boxes, image['width'], image['height']) else 'part of the image is not checked for missed ones'
