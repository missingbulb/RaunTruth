"""A small CD31 + IgG + DAPI stack drawn in numpy for the study's tests, never a real one: a vessel running through the
planes (a CD31 ring in each, IgG in its lumen), a vessel lying across them (a CD31 tube along x), a speck of CD31, and
an IgG blob in the tissue away from every vessel."""
import numpy as np

Z, H, W = 12, 128, 128
UM = 0.35
# the vessel through the planes: its centre and its lumen's radius, in pixels
UPRIGHT = (40, 40, 5)
# the vessel across: its row, its plane and its radius
ACROSS = (96, 6, 3)
# the CD31 speck and the IgG blob outside every vessel, (x, y, z)
SPECK = (100, 30, 3)
LEAK = (96, 60, 6)


def stack(seed=0):
    """{dapi, cd31, igg, um, spacing, name}, as bbb.read gives a file's."""
    rng = np.random.default_rng(seed)
    zz, yy, xx = np.mgrid[:Z, :H, :W]
    noise = lambda: rng.normal(100, 5, (Z, H, W))
    cd31 = noise()
    cx, cy, r = UPRIGHT
    ring = np.abs(np.hypot(xx - cx, yy - cy) - r) <= 1.0
    cd31[ring] += 300
    row, plane, rr = ACROSS
    tube = (np.abs(np.hypot(yy - row, (zz - plane) * 2.0) - rr) <= 1.0) & (xx > 10) & (xx < 118)
    cd31[tube] += 300
    sx, sy, sz = SPECK
    cd31[sz, sy, sx] += 900
    igg = noise()
    igg[np.hypot(xx - cx, yy - cy) <= r - 2] += 200
    lx, ly, lz = LEAK
    igg[(np.hypot(xx - lx, yy - ly) <= 4) & (np.abs(zz - lz) <= 2)] += 200
    dapi = noise()
    for x, y in [(20, 100), (70, 20), (110, 110), (60, 80)]:
        dapi[:, (xx[0] - x) ** 2 + (yy[0] - y) ** 2 <= 16] += 400
    u16 = lambda a: np.clip(a, 0, 4000).astype(np.uint16)
    return dict(dapi=u16(dapi), cd31=u16(cd31), igg=u16(igg), um=UM, spacing=0.5, name='drawn.tif')
