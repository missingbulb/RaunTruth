"""An Olympus cellSens image as the study's Python reads it, in numpy alone, as the page's Python must: the `.vsi`
(its tag tree, which records the pixel size) and the `_<name>_/stack1/frame_t_0.ets` beside it (the pixels, a tile
per channel). The page hands Python the pair as one stored zip, the `.vsi` first; the lab and a person's machine
hand it the `.vsi`'s path, with its folder beside it. The layout read here is the one the page's own reader reads
(req/shell/image/cellsens).

    read(path) -> (pixels [Y, X, C] uint16, µm per pixel or None)

Only what the study's images are is read: one focal plane, uncompressed 16-bit tiles. Anything else raises
ValueError saying what it is.
"""
import os
import struct
import zipfile

import numpy as np

# tag numbers of the .vsi's tree: the image, its stack, the stack's pixel size
IMAGE, STACK, PIXEL = 2001, 2005, 2019
NESTED, EXTRA = 0x10000000, 0x08000000


def _tree(b, at=8, depth=0):
    """The .vsi's tag tree from its volume at `at`: [(tag, data bytes or None, kids or None)]."""
    if depth > 64 or at + 24 > len(b) or struct.unpack_from('<H', b, at + 2)[0] != 0x5349:
        return []
    first, = struct.unpack_from('<Q', b, at + 8)
    count = struct.unpack_from('<I', b, at + 16)[0] & 0xfffffff
    nodes, fp = [], at + first
    for _ in range(count):
        if fp + 16 > len(b):
            break
        ftype, tag, nxt, size = struct.unpack_from('<IIII', b, fp)
        p = fp + 16 + (4 if ftype & EXTRA else 0)
        if ftype & NESTED:
            nodes.append((tag, None, _tree(b, p, depth + 1)))
        else:
            nodes.append((tag, b[p:p + size], None))
        if not nxt:
            break
        fp = at + nxt
    return nodes


def _find(nodes, tag):
    for t, data, kids in nodes:
        if t == tag:
            return data, kids
        if kids:
            f = _find(kids, tag)
            if f:
                return f
    return None


def pixel_size(vsi):
    """µm per pixel, as the .vsi records it; None where it records none."""
    image = _find(_tree(vsi), IMAGE)
    stack = image and _find(image[1] or [], STACK)
    pixel = stack and _find(stack[1] or [], PIXEL)
    if not pixel or not pixel[0] or len(pixel[0]) < 8:
        return None
    um, = struct.unpack_from('<d', pixel[0])
    return um if um > 0 else None


def pixels(ets):
    """The .ets's one plane, every channel: [Y, X, C] uint16."""
    if ets[:3] != b'SIS':
        raise ValueError('The .ets file is not a cellSens pixel file.')
    dims, head = struct.unpack_from('<II', ets, 12)
    table, n = struct.unpack_from('<QI', ets, 32)
    if ets[head:head + 3] != b'ETS':
        raise ValueError('The .ets file is not a cellSens pixel file.')
    ptype, = struct.unpack_from('<I', ets, head + 8)
    compression, = struct.unpack_from('<I', ets, head + 20)
    tw, th = struct.unpack_from('<II', ets, head + 28)
    if ptype != 4 or compression != 0:
        raise ValueError(f'This cellSens image stores its pixels in a way this study does not read yet '
                         f'(pixel type {ptype}, compression {compression}): it reads uncompressed 16-bit images.')
    rec = 4 + 4 * dims + 16
    tiles = []
    for i in range(n):
        r = table + i * rec
        c = struct.unpack_from(f'<{dims}I', ets, r + 4)
        at, size = struct.unpack_from('<QI', ets, r + 4 + 4 * dims)
        tiles.append((c, at, size))
    if any(c[2] or (len(c) > 5 and c[5]) for c, _, _ in tiles):
        raise ValueError('This cellSens image is a tiled pyramid, which this study does not read.')
    if any(c[3] for c, _, _ in tiles):
        raise ValueError('This cellSens image is a z-stack; this study reads one focal plane.')
    across, down = max(c[0] for c, _, _ in tiles) + 1, max(c[1] for c, _, _ in tiles) + 1
    C = max(c[4] for c, _, _ in tiles) + 1
    out = np.zeros((down * th, across * tw, C), np.uint16)
    for c, at, size in tiles:
        if size < tw * th * 2:
            raise ValueError('A tile of this cellSens image is cut short.')
        tile = np.frombuffer(ets, '<u2', count=tw * th, offset=at).reshape(th, tw)
        out[c[1] * th:(c[1] + 1) * th, c[0] * tw:(c[0] + 1) * tw, c[4]] = tile
    return out


def _files(path):
    """(the .vsi's bytes, the .ets's bytes) from the page's stored zip or from a .vsi with its folder beside it."""
    if zipfile.is_zipfile(path):
        with zipfile.ZipFile(path) as z:
            names = z.namelist()
            ets = next((m for m in names if m.lower().endswith('.ets')), None)
            if not names or not names[0].lower().endswith('.vsi') or ets is None:
                raise ValueError('This cellSens image came without its pixels (its _name_ folder\'s .ets file).')
            return z.read(names[0]), z.read(ets)
    base = os.path.splitext(os.path.basename(path))[0]
    ets = os.path.join(os.path.dirname(path), f'_{base}_', 'stack1', 'frame_t_0.ets')
    if not os.path.isfile(ets):
        raise ValueError('A cellSens .vsi opens only together with its _name_ folder, which holds its pixels.')
    with open(path, 'rb') as f, open(ets, 'rb') as g:
        return f.read(), g.read()


def read(path):
    vsi, ets = _files(path)
    return pixels(ets), pixel_size(vsi)
