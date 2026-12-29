"""The image's damaged areas (req/shell/data/damaged) kept out of every step: the pixels they cover, the planes with those
pixels at the level of the others, so that no blur or connection reads what they held, and the pixels a statistic of
the whole plane is taken of.
"""
import numpy as np


def mask(damaged, shape):
    """The pixels whose centres lie in a damaged area ([[x, y], ...] in the image's pixels, even-odd): [H, W] bools, or
    None where there are none."""
    H, W = shape
    bad, xs = np.zeros(shape, bool), np.arange(W) + 0.5
    for poly in damaged or ():
        x, y = np.asarray(poly, float).T
        xn, yn = np.roll(x, -1), np.roll(y, -1)
        for row in range(max(0, int(np.floor(y.min()))), min(H, int(np.ceil(y.max())))):
            c = (y > row + 0.5) != (yn > row + 0.5)
            at = np.sort(x[c] + (row + 0.5 - y[c]) * (xn[c] - x[c]) / (yn[c] - y[c]))
            for a, b in zip(at[::2], at[1::2]):
                bad[row] |= (xs >= a) & (xs <= b)
    return bad if bad.any() else None


def levelled(image, bad):
    """The image with each plane's damaged pixels at the median of its others."""
    if bad is None:
        return image
    planes = {}
    for k in ('dapi', 'iba1', 'cd68'):
        planes[k] = image[k].copy()
        planes[k][bad] = 0 if bad.all() else np.median(image[k][~bad])
    return dict(image, **planes)


def sound(a, bad):
    """The values of a outside the damaged pixels; every value where the whole image is damaged, all level by then."""
    return a if bad is None or bad.all() else a[~bad]
