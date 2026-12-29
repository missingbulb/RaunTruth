"""Numpy re-statements of ImageJ 1.54u semantics, read from its Java, that the ImageJ dictionary's `python` fields name."""
import math

import numpy as np
from scipy import ndimage as ndi
from skimage import measure

def ij_gauss_kernel(sigma, accuracy, max_radius=1000):
    kr = int(math.ceil(sigma*math.sqrt(-2*math.log(accuracy))))+1
    max_radius = max(max_radius, 50)
    kr = min(kr, max_radius)
    k = np.exp(-0.5*np.arange(kr)**2/sigma**2).astype(np.float32).astype(float)
    if kr < max_radius and kr > 3:
        sqrt_slope = float('inf'); r = kr
        while r > kr//2:
            r -= 1
            a = math.sqrt(k[r])/(kr-r)
            if a < sqrt_slope: sqrt_slope = a
            else: break
        for r1 in range(r+2, kr):
            k[r1] = (kr-r1)**2*sqrt_slope**2
    s = k[0]+2*k[1:].sum() if kr < max_radius else sigma*math.sqrt(2*math.pi)
    return k/s

def ij_gauss(img, sigma, accuracy):
    """no-downscale path (sigma <= 8.5); edge pixels replicated."""
    k = ij_gauss_kernel(sigma, accuracy)
    full = np.concatenate([k[:0:-1], k])
    out = ndi.correlate1d(img.astype(float), full, axis=1, mode='nearest')
    return ndi.correlate1d(out, full, axis=0, mode='nearest')

def ij_rank_kernel(radius):
    if 1.5 <= radius < 1.75: radius = 1.75
    elif 2.5 <= radius < 2.85: radius = 2.85
    r2 = int(radius*radius)+1
    kr = int(math.sqrt(r2+1e-10))
    fp = np.zeros((2*kr+1, 2*kr+1), bool)
    for y in range(-kr, kr+1):
        dx = int(math.sqrt(r2-y*y+1e-10))
        fp[y+kr, kr-dx:kr+dx+1] = True
    return fp

def ij_isodata(hist):
    data = np.array(hist, dtype=float).copy(); maxv = len(data)-1
    data[0] = 0; data[maxv] = 0
    mn = 0
    while data[mn] == 0 and mn < maxv: mn += 1
    mx = maxv
    while data[mx] == 0 and mx > 0: mx -= 1
    if mn >= mx: return len(data)//2
    mi = mn; idx = np.arange(len(data))
    while True:
        s1 = (idx[mn:mi+1]*data[mn:mi+1]).sum(); s2 = data[mn:mi+1].sum()
        s3 = (idx[mi+1:mx+1]*data[mi+1:mx+1]).sum(); s4 = data[mi+1:mx+1].sum()
        with np.errstate(all='ignore'):
            result = (s1/s2 + s3/s4)/2.0
        mi += 1
        if not ((mi+1) <= result and mi < mx-1): break
    return int(math.floor(result+0.5)) if result == result else 0

def ij_default(hist):
    data = np.array(hist).copy()
    mode = int(np.argmax(data)); maxc = data[mode]
    other = data.copy(); other[mode] = 0; max2 = other.max()
    if maxc > max2*2 and max2 != 0:
        data[mode] = int(max2*1.5)
    return ij_isodata(data)

def ij_find_maxima(img, tol, strict=False, exclude_edges=False):
    """Non-EDM MaximumFinder: returns list of (y,x) single points."""
    h, w = img.shape; v = img.astype(float)
    gmin, gmax = v.min(), v.max()
    if not (gmax > gmin) or (strict and gmax-gmin <= tol): return []
    pad = np.pad(v, 1, constant_values=-np.inf)
    nb = np.stack([pad[1+dy:1+dy+h, 1+dx:1+dx+w] for dy in (-1,0,1) for dx in (-1,0,1) if (dy,dx)!=(0,0)])
    ismax = (v >= nb.max(0)) & (v > gmin)
    ys, xs = np.nonzero(ismax)
    if exclude_edges:
        keep = (ys>0)&(ys<h-1)&(xs>0)&(xs<w-1); ys, xs = ys[keep], xs[keep]
    order = np.argsort(v[ys, xs], kind='stable')[::-1]
    processed = np.zeros((h,w), bool); out = []
    for i in order:
        y0, x0 = int(ys[i]), int(xs[i])
        if processed[y0, x0]: continue
        v0 = v[y0, x0]
        listed = {(y0,x0)}; plist = [(y0,x0)]; equal = [(y0,x0)]
        ok = True; edge = y0 in (0,h-1) or x0 in (0,w-1); li = 0
        while li < len(plist) and ok:
            y, x = plist[li]; li += 1
            for dy in (-1,0,1):
                for dx in (-1,0,1):
                    y2, x2 = y+dy, x+dx
                    if (dy,dx)==(0,0) or not (0<=y2<h and 0<=x2<w) or (y2,x2) in listed: continue
                    if processed[y2,x2]: ok = False; break
                    v2 = v[y2,x2]
                    if v2 > v0: ok = False; break
                    if v2 >= v0-tol:
                        plist.append((y2,x2)); listed.add((y2,x2))
                        if (y2 in (0,h-1) or x2 in (0,w-1)) and (strict or v2 >= v0):
                            edge = True
                            if exclude_edges: ok = False; break
                        if v2 == v0: equal.append((y2,x2))
                if not ok: break
        for p in plist: processed[p] = True
        if ok:
            ey = np.mean([p[0] for p in equal]); ex = np.mean([p[1] for p in equal])
            out.append(min(equal, key=lambda p: (p[0]-ey)**2+(p[1]-ex)**2))
    return out

def ij_traced_perimeter(mask):
    """Perimeter of one 8-connected filled object as IJ's traced-polygon formula."""
    m = np.pad(mask.astype(np.uint8), 1)
    # boundary of pixel-edge polygon: walk contour at level 0.5 on a 2x upsampled nearest image is overkill;
    # count edges and corners directly.
    horiz = (m[1:, :] != m[:-1, :]).sum(); vert = (m[:, 1:] != m[:, :-1]).sum()
    # trace outer polygon vertices in order
    c = measure.find_contours(np.kron(m, np.ones((2,2))).astype(float), 0.5, fully_connected='high')
    c = max(c, key=len)
    # reduce to lattice corner points of the pixel-edge polygon
    p = [tuple(q) for q in np.round((c+0.5)/2).astype(int)]
    poly = [p[0]]
    for q in p[1:]:
        if q != poly[-1]: poly.append(q)
    if poly[0] == poly[-1]: poly.pop()
    # keep only direction-change vertices
    n = len(poly); verts = []
    for i in range(n):
        a, b, cc = poly[i-1], poly[i], poly[(i+1) % n]
        if (b[0]-a[0], b[1]-a[1]) != (cc[0]-b[0], cc[1]-b[1]): verts.append(b)
    n = len(verts); sumd = 0; ncorn = 0; corner = False
    side1 = abs(verts[0][0]-verts[-1][0])+abs(verts[0][1]-verts[-1][1])
    for i in range(n):
        nx = verts[(i+1) % n]
        side2 = abs(nx[0]-verts[i][0])+abs(nx[1]-verts[i][1])
        sumd += side1
        if side1 > 1 or not corner: corner = True; ncorn += 1
        else: corner = False
        side1 = side2
    return sumd - ncorn*(2-math.sqrt(2)), horiz+vert

# BinaryProcessor's two thinning tables, indexed by a pixel's 8 neighbours: 1, 2 or 3 names the passes that remove it.
THIN_TABLE = np.array([int(c) for c in (
    '0000001300311013000000000020303300000000300000000000000020003022'
    '0000000000000000000000000000000020000000200020003000000030003020'
    '0031001300000001000000000000000131000000000000002000000000000000'
    '2313001300000001000000000000000023010001000000003301000022002000')])
STUCK_TABLE = np.array([int(c) for c in (
    '0001000000000000000000002022000000000000000000202000000000200000'
    '0000000000000000000000000000000000000000000000000000000000000000'
    '0100000000000000000000000020000000000000000000000000000020000000'
    '0000000000000000000000000000000000100000000000000000000000000000')])

def ij_skeletonize(mask):
    m = np.pad(mask.astype(bool), 1)
    def thin(m, p, table):
        n = m.astype(int)
        idx = (np.roll(np.roll(n,1,0),1,1)*1 + np.roll(n,1,0)*2 + np.roll(np.roll(n,1,0),-1,1)*4 + np.roll(n,-1,1)*8 +
               np.roll(np.roll(n,-1,0),-1,1)*16 + np.roll(n,-1,0)*32 + np.roll(np.roll(n,-1,0),1,1)*64 + np.roll(n,1,1)*128)
        code = table[idx]
        rm = m & (((code==2)|(code==3)) if p & 1 else ((code==1)|(code==3)))
        rm[0,:]=rm[-1,:]=False; rm[:,0]=rm[:,-1]=False
        return m & ~rm, int(rm.sum())
    for table in (THIN_TABLE, STUCK_TABLE):
        p = 0
        while True:
            m, a = thin(m, p, table); p += 1
            m, b = thin(m, p, table); p += 1
            if a+b == 0: break
    return m[1:-1, 1:-1]
