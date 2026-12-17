"""The per-stack numbers (docs/BRIEF.md, section 5): the four primary endpoints, IgG-positive volume fraction and mean
raw IgG inside V and outside it, and the secondary ones, each with its denominator. A compartment with no voxels gives
None and a QC flag, never 0; a volume is None while the z-step is unknown, and the fractions and means, which do not
depend on it, are still given."""
import numpy as np

# the IgG camera's ceiling: 12-bit data stored in 16 bits (the file's ImageJ range tops at 4095)
SATURATED = 4095


def _compartment(name, mask, g, igg, voxel_um3, qc):
    n = int(mask.sum())
    pos = int((g & mask).sum())
    if not n:
        qc.append(f'{name}: empty compartment')
        return dict(voxels=0, volume_um3=None, positive_voxels=0, positive_volume_um3=None, positive_pct=None,
                    mean=None, positive_mean=None, integrated=None, saturated_voxels=0)
    vals = igg[mask]
    sat = int((vals >= SATURATED).sum())
    if sat:
        qc.append(f'{name}: {sat} saturated IgG voxels')
    return dict(
        voxels=n,
        volume_um3=round(n * voxel_um3, 1) if voxel_um3 else None,
        positive_voxels=pos,
        positive_volume_um3=round(pos * voxel_um3, 1) if voxel_um3 else None,
        positive_pct=round(100.0 * pos / n, 3),
        mean=round(float(vals.mean()), 2),
        positive_mean=round(float(igg[g & mask].mean()), 2) if pos else None,
        integrated=float(vals.sum(dtype=np.float64)),
        saturated_voxels=sat,
    )


def measure(t, e, v, g, igg, um, z_step):
    """The stack's metrics over tissue t, CD31 mask e, vascular compartment v, IgG mask g, from raw IgG (all [Z, Y, X])."""
    qc = []
    if not z_step:
        qc.append('z-step unknown: volumes are not given; fractions and means are')
    voxel_um3 = um * um * z_step if z_step else None
    x = t & ~v
    comp = {name: _compartment(name, m, g, igg, voxel_um3, qc)
            for name, m in (('vascular', t & v), ('extravascular', x), ('endothelial', t & e), ('luminal', t & v & ~e),
                            ('tissue', t))}
    tv = comp['tissue']['voxels']
    inside, outside = comp['vascular'], comp['extravascular']
    ratio = None
    if inside['mean'] and outside['mean'] is not None:
        ratio = round(outside['mean'] / inside['mean'], 4)
    primary = dict(
        igg_positive_pct_inside=inside['positive_pct'],
        igg_positive_pct_outside=outside['positive_pct'],
        igg_mean_inside=inside['mean'],
        igg_mean_outside=outside['mean'],
    )
    secondary = dict(
        cd31_pct=round(100.0 * comp['endothelial']['voxels'] / tv, 3) if tv else None,
        vascular_pct=round(100.0 * inside['voxels'] / tv, 3) if tv else None,
        leakage_burden_pct=round(100.0 * outside['positive_voxels'] / tv, 4) if tv else None,
        outside_inside_ratio=ratio,
    )
    return dict(primary=primary, secondary=secondary, compartments=comp, qc=qc)
