"""Hand press v5 / v5b: turn an equation into a captive FACE PLATE (and, if wanted, the die + post) for the one-push
handheld cut-and-eject press (stamp-cutter v5 / v5b). The handle, plunger and die are the same for every design; only
the face plate carries the pattern. Geometry is copied from stamp-cutter/v5b/build_v5.py (face_plate, die, post) and
stamp-cutter/print/build_print.py (helpers), so a face from here fits a printed v5 or v5b disc die.

All mm. USE FRAME: z = 0 is the tile, tool axis x = y = 0, bail tab toward +y. Parts are turned to print orientation
(180 deg about x, a rotation, never a mirror) only when exported.

Pendant top height map H (same convention as math-pendants H.npy): field 2.9, relief up to +0.8, rim bead 3.8, bail 3.5.
The face plate underside is z = H + DZ, so the pendant is T_RIM = 7.0 thick at the rim (sheet ~6.9).
"""
from __future__ import annotations

import io
import json
import math
import pathlib
from dataclasses import dataclass

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

import manifold3d as m3
from manifold3d import CrossSection, Manifold, Mesh, OpType

try:                                  # manifold3d < 4 needs the fill rule; 4.x always uses Positive
    from manifold3d import FillRule
except ImportError:
    FillRule = None
from shapely.geometry import Polygon, Point
from shapely.geometry import polygon as _shp_polygon
from shapely import affinity

HERE = pathlib.Path(__file__).resolve().parent

# =============================================================== v5b constants (build_v5.py, do not change unless the die changes)
T_RIM, H_RIM = 7.0, 3.8
DZ = T_RIM - H_RIM                    # face z = H + DZ
TIP = 0.25                            # v5b knife tip above the tile (v5: 0.4, same bore)
BORE_OFF, WALL, TIPW = 0.11, 2.6, 0.28
BEV = round((WALL - TIPW) / math.tan(math.radians(30)), 2)
CLR_FACE = 0.20                       # v5b face gap per side (v5: 0.30). Bore is the same, so v5b faces fit v5 dies.
CLR_POST, CLR_PINF, CLR_THR = 0.15, 0.20, 0.20
ZB, RC0 = 14.5, 13.2
LAND, RELIEF = 1.2, 0.3
ROOF_GAP, STROKE = 0.2, 7.8
POST_R, HEAD_R, HEAD_T = 6.0, 7.5, 3.0
THR_R, THR_D, THR_P, THR_L = 3.3, 0.75, 1.5, 4.1
THR_HOLE, THR_TIP_R = 4.5, 0.8
SLOT_W, SLOT_D = 1.6, 1.8
PIN_R, PIN_RT, PIN_Z1, PIN_Z2 = 1.25, 1.6, 8.3, 9.6
PIN_F0, PIN_F1, PIN_RF = ZB - 3.6, ZB - 3.0, 2.2
PINH_UP, PINH_CSK0, PINH_CSK_R = 1.8, ZB - 3.9, 3.4
LEG_R0, LEG_R, LEG_ANG = 18.6, 1.4, (30, 150, 270)
NECK_R = 13.0
ZN = ZB + 3.0
LUG_R, LUG_HALF = 15.2, 30.0
CLR_BAY, PLAY = 0.20, 0.30
LIP_RI = 13.6
ZR = ZN + 0.2
ZLIP = ZR + 1.5
ZLC = ZLIP + PLAY
ZDT = ZN + 6.5
RIDGE_A, RIDGE_H = -24.0, 0.35
CH = 0.4                              # 45 deg chamfer at the pendant top edge (build_print.CH)
RIMW_EDGE, LIPF = 0.9, 0.3            # build_print.edge_mod
ERO = 0.2
NSEG = 96

# pendant design (math-pendants concepts.py + EX 1.5)
R_DISC = 14.0
FIELD = 2.9                           # field level (H units)
RIM_W, RIM_H = 1.5, 3.8               # rim bead width / top
A_MAX = 0.8                           # max relief above the field (face thread hole keeps >= 1 mm skin)
RI = R_DISC - RIM_W                   # pattern area radius
BAIL_C, BAIL_R, BAIL_H = (0.0, 15.6), 3.3, 3.5
PX_DEFAULT = 0.05

# =============================================================== small geometry helpers (from build_print.py)
if hasattr(m3, "set_circular_segments"):        # manifold3d < 4 (4.x: every call below passes its segment count)
    m3.set_circular_segments(NSEG)


def cs(g):
    if g.is_empty:
        return CrossSection()
    polys = list(g.geoms) if hasattr(g, "geoms") else [g]
    rings = []
    for p in polys:
        p = _shp_polygon.orient(Polygon(p.exterior.coords, [i.coords for i in p.interiors]), 1.0)
        rings.append(np.asarray(p.exterior.coords)[:-1])
        rings += [np.asarray(i.coords)[:-1] for i in p.interiors]
    return CrossSection(rings, FillRule.Positive) if FillRule is not None else CrossSection(rings)


def ext(g, z0, z1):
    return Manifold.extrude(cs(g), z1 - z0).translate([0, 0, z0])


def rev(prof, seg=NSEG):
    p = Polygon(prof).buffer(0)
    assert p.area > 0
    return Manifold.revolve(cs(p), seg)


def cyl(r, z0, z1, x=0, y=0, seg=NSEG):
    return Manifold.cylinder(z1 - z0, r, r, seg).translate([x, y, z0])


def bx(x0, x1, y0, y1, z0, z1):
    return Manifold.cube([x1 - x0, y1 - y0, z1 - z0]).translate([x0, y0, z0])


def U(*a):
    a = [q for q in (a[0] if len(a) == 1 and isinstance(a[0], (list, tuple)) else a) if q is not None]
    return Manifold.batch_boolean(list(a), OpType.Add)


def rotz(s, deg):
    return s.rotate([0, 0, deg])


_circ = {}


def band(outline, zr, n=32, ext_ends=0.0):
    """outline swept with a body of revolution r(z) (Minkowski); see build_print.band"""
    if n not in _circ:
        a = np.arange(n) * 2 * np.pi / n
        _circ[n] = np.c_[np.cos(a), np.sin(a)]
    c = _circ[n]
    zr = [(float(z), float(r)) for z, r in zr]
    sl = [(zr[i + 1][1] - zr[i][1]) / (zr[i + 1][0] - zr[i][0]) for i in range(len(zr) - 1)]
    runs, cur = [], [0]
    for i in range(1, len(zr) - 1):
        if sl[i] > sl[i - 1] + 1e-9:
            runs.append(cur + [i]); cur = [i]
        else:
            cur.append(i)
    runs.append(cur + [len(zr) - 1])
    out = []
    polys = list(outline.geoms) if hasattr(outline, "geoms") else [outline]
    for run in runs:
        pts = [zr[i] for i in run]
        d0 = 0.05 if run[0] > 0 else ext_ends
        d1 = 0.05 if run[-1] < len(zr) - 1 else ext_ends
        if d0:
            pts = [(pts[0][0] - d0, max(pts[0][1] - d0 * sl[run[0]], 0.0))] + pts
        if d1:
            pts = pts + [(pts[-1][0] + d1, max(pts[-1][1] + d1 * sl[run[-1] - 1], 0.0))]

        def tool(p):
            return np.vstack([np.c_[p[0] + r * c[:, 0], p[1] + r * c[:, 1], np.full(n, z)] if r > 1e-9
                              else np.array([[p[0], p[1], z]]) for z, r in pts])
        for p in polys:
            for ring in [p.exterior] + list(p.interiors):
                P = np.asarray(ring.coords)
                T = [tool(q) for q in P[:-1]]
                T.append(T[0])
                out += [Manifold.hull_points(np.vstack([T[i], T[i + 1]])) for i in range(len(T) - 1)]
    return U(out)


def erode_cut(outline, zr):
    return band(outline.buffer(ERO, quad_segs=32), [(z, r + ERO) for z, r in zr], ext_ends=0.1)


def offset_solid(outline, zr):
    return ext(outline, zr[0][0], zr[-1][0]) + band(outline, zr)


def under_cone(z_at_r0, r0, zlow=-2.0, R=45.0):
    return rev([(0, zlow), (R, zlow), (R, z_at_r0 - (R - r0)), (r0, z_at_r0), (0, z_at_r0)])


def sector(a0, a1, z0, z1, R=40.0):
    a = np.radians(np.linspace(a0, a1, max(3, int(abs(a1 - a0) / 3) + 2)))
    return ext(Polygon([(0, 0)] + [(R * math.cos(t), R * math.sin(t)) for t in a]), z0, z1)


def thread(rmin, rmax, z0, L, pitch=THR_P):
    n = 96
    th = np.arange(n) * 2 * np.pi / n
    r = rmin + (rmax - rmin) * (1 - np.abs(th / np.pi - 1))
    c = CrossSection([np.c_[r * np.cos(th), r * np.sin(th)]])
    return Manifold.extrude(c, L, int(L / pitch * 48), 360.0 * L / pitch).rotate([0, 0, 360.0 * z0 / pitch]).translate([0, 0, z0])


def clean(part):
    d = sorted(part.decompose(), key=lambda q: -abs(q.volume()))
    return d[0]


def flip(part, ztop):
    return part.rotate([180, 0, 0]).translate([0, 0, ztop])


def heightfield_solid(Hx, px, cx, cy, ztop):
    """solid between z = Hx(x, y) and z = ztop over the grid rectangle (watertight by construction)"""
    Hs = Hx.astype(np.float32)
    ny, nx = Hs.shape
    X = np.arange(nx) * px - cx
    Y = np.arange(ny) * px - cy
    gx, gy = np.meshgrid(X, Y)
    V = np.c_[gx.ravel(), gy.ravel(), Hs.ravel()]
    i = np.arange(ny * nx).reshape(ny, nx)
    a, b, c, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, 1:].ravel(), i[1:, :-1].ravel()
    F = [np.c_[a, c, b], np.c_[a, d, c]]
    loop = np.r_[i[0, :-1], i[:-1, -1], i[-1, :0:-1], i[:0:-1, 0]]
    T = V[loop].copy()
    T[:, 2] = ztop
    n0 = len(V)
    V = np.vstack([V, T, [[X.mean(), Y.mean(), ztop]]])
    k = len(loop)
    j = np.arange(k)
    jn = (j + 1) % k
    F.append(np.c_[loop[j], loop[jn], n0 + jn])
    F.append(np.c_[loop[j], n0 + jn, n0 + j])
    F.append(np.c_[n0 + j, n0 + jn, np.full(k, n0 + k)])
    s = Manifold(Mesh(vert_properties=V.astype(np.float32), tri_verts=np.vstack(F).astype(np.uint32)))
    if s.status() != m3.Error.NoError or s.volume() <= 0:
        raise ValueError(f"face height field is not a valid solid ({s.status()})")
    return s


def to_trimesh(part):
    """STL-safe mesh (float32 grid). Same idea as build_print.weld, simplified: merge, then check closed."""
    import trimesh
    me = part.to_mesh()
    V = np.asarray(me.vert_properties)[:, :3].astype(np.float64)
    F = np.asarray(me.tri_verts).astype(np.int64)
    return trimesh.Trimesh(V, F, process=True)


def stl_bytes(part):
    buf = io.BytesIO()
    to_trimesh(part).export(buf, file_type="stl")
    return buf.getvalue()


# =============================================================== outline
def load_outline():
    d = json.loads((HERE / "hand_press_disc.json").read_text())
    return Polygon(d["xy"]).buffer(0), tuple(d["pin"])


# =============================================================== pattern from an equation
@dataclass
class PatternOptions:
    style: str = "raised"        # raised | carved (pattern lower than the field)
    amp_mm: float = 0.6          # relief height, 0.2 .. 0.8
    line_mm: float = 0.8         # curve line width (curve kinds)
    fill_pct: float = 92.0       # pattern size as % of the pattern area (RI = 12.5)
    rotate_deg: float = 0.0
    mirror: bool = False
    px: float = PX_DEFAULT


def _grid(px):
    """tool-frame grid covering the outline + 1 mm. Returns X, Y, cx, cy (sample [row, col] at x = col*px - cx, y = row*px - cy)."""
    x0, y0, x1, y1 = -15.5, -15.5, 15.5, 20.5
    nx = int(round((x1 - x0) / px)) + 1
    ny = int(round((y1 - y0) / px)) + 1
    cx, cy = -x0, -y0
    X, Y = np.meshgrid(np.arange(nx) * px - cx, np.arange(ny) * px - cy)
    return X, Y, cx, cy


def _to_pattern_frame(X, Y, opt):
    """tool-frame points -> unit pattern frame (|u|, |v| <= 1 fills the pattern area), rotation + mirror applied"""
    s = RI * opt.fill_pct / 100.0
    a = math.radians(-opt.rotate_deg)
    u = (X * math.cos(a) - Y * math.sin(a)) / s
    v = (X * math.sin(a) + Y * math.cos(a)) / s
    if opt.mirror:
        u = -u
    return u, v


def relief_from_result(res, X, Y, opt):
    """0..1 relief map on the tool grid from a core.Result (any kind)"""
    u, v = _to_pattern_frame(X, Y, opt)
    inside = np.hypot(X, Y) < RI + 0.5
    r = np.zeros(X.shape)
    if res.kind == "surface":
        Xs, Ys, Z = np.asarray(res.X, float), np.asarray(res.Y, float), np.asarray(res.Z, float)
        fin = np.isfinite(Z)
        if not fin.any():
            raise ValueError("surface has no real values in this range")
        xa, ya = Xs[0, :], Ys[:, 0]
        mx, my = (xa[0] + xa[-1]) / 2, (ya[0] + ya[-1]) / 2
        half = max(abs(xa[-1] - xa[0]), abs(ya[-1] - ya[0])) / 2 or 1.0
        idx = ndimage.distance_transform_edt(~fin, return_distances=False, return_indices=True)
        Zf = Z[tuple(idx)]
        fj = (mx + u * half - xa[0]) / ((xa[-1] - xa[0]) / (len(xa) - 1))
        fi = (my + v * half - ya[0]) / ((ya[-1] - ya[0]) / (len(ya) - 1))
        z = ndimage.map_coordinates(Zf, [fi[inside], fj[inside]], order=1, mode="nearest")
        lo, hi = np.percentile(z, [1, 99])
        r[inside] = np.clip((z - lo) / (hi - lo), 0, 1) if hi > lo else 0.5
    else:
        lines = [np.asarray(L, float) for L in res.polylines if len(L) >= 2]
        lines = [L[np.isfinite(L).all(1)] for L in lines]
        lines = [L for L in lines if len(L) >= 2]
        if not lines:
            raise ValueError("nothing to draw in this range")
        P = np.vstack(lines)
        c = (P.min(0) + P.max(0)) / 2
        half = np.abs(P - c).max() or 1.0
        s = RI * opt.fill_pct / 100.0
        w = opt.line_mm / s                                   # line width in pattern units
        k = (1 - w / 2) / half                                # fit lines inside the unit disc incl. half the line width
        pts = []
        step = opt.px / s / 2
        for L in lines:
            Q = (L - c) * k
            seg = np.diff(Q, axis=0)
            n = np.maximum(1, np.ceil(np.hypot(*seg.T) / step).astype(int))
            for q0, d_, m in zip(Q[:-1], seg, n):
                t = np.arange(m)[:, None] / m
                pts.append(q0 + t * d_)
            pts.append(Q[-1:])
        tree = cKDTree(np.vstack(pts))
        d, _ = tree.query(np.c_[u[inside], v[inside]], distance_upper_bound=w)
        d = np.where(np.isfinite(d), d, w)
        r[inside] = np.sqrt(np.clip(1 - (d / (w / 2)) ** 2, 0, 1))
    if opt.style == "carved":
        r = np.where(inside, 1 - r, 0)
    return r


def pendant_H(relief, X, Y, opt):
    """pendant top height map (H units) from a 0..1 relief map: field + relief, rim bead, flat bail (concepts.rim_bail)"""
    px = opt.px
    amp = float(np.clip(opt.amp_mm, 0.1, A_MAX))
    h = FIELD + amp * relief
    h = ndimage.gaussian_filter(h, 0.09 / px)
    Rr = np.hypot(X, Y)
    d = R_DISC - Rr
    t = np.clip(d / RIM_W, 0, 1)
    bead = np.where(d > 0, FIELD - 0.2 + (RIM_H - FIELD + 0.2) * np.sqrt(np.clip(1 - (2 * t - 1) ** 2, 0, 1)), 0)
    h = np.where(d > RIM_W * 0.85, h, 0)
    h = np.maximum(h, np.where((d > 0) & (d < RIM_W), bead, 0))
    rb = np.hypot(X - BAIL_C[0], Y - BAIL_C[1])
    bail = np.where(rb < BAIL_R, BAIL_H * np.clip((BAIL_R - rb) / 0.5, 0, 1) ** 0.5, 0)
    return np.maximum(h, bail)


def edge_mod(H, px):
    """build_print.edge_mod: vertical side, LIPF flat + CH x 45 deg chamfer at the edge"""
    M = H > 0
    d = ndimage.distance_transform_edt(M) * px
    inner = d >= RIMW_EDGE
    idx = ndimage.distance_transform_edt(~inner, return_distances=False, return_indices=True)
    He = H[idx[0], idx[1]]
    He = np.where(M, He - np.clip(CH + LIPF - d, 0, CH), 0)
    return np.where(M, np.maximum(He, H), 0), M


def face_field(res, opt: PatternOptions):
    """-> dict(Hx, M, px, cx, cy, H) ready for face_plate (same tuple as build_print.load_face)"""
    X, Y, cx, cy = _grid(opt.px)
    H = pendant_H(relief_from_result(res, X, Y, opt), X, Y, opt)
    H2, M = edge_mod(H, opt.px)
    idx = ndimage.distance_transform_edt(~M, return_distances=False, return_indices=True)
    Hx = H2[idx[0], idx[1]]
    return dict(Hx=Hx, M=M, px=opt.px, cx=cx, cy=cy, H=H, X=X, Y=Y)


# =============================================================== parts (build_v5.py)
def face_plate(p, pin, Hx, px, cx, cy, simplify=0.004):
    F0 = p.buffer(BORE_OFF - CLR_FACE)
    zlip = T_RIM - CH
    s = heightfield_solid(Hx + DZ, px, cx, cy, ZB) ^ ext(F0, 0, ZB)
    s -= erode_cut(F0, [(zlip + LAND, 0), (zlip + LAND + RELIEF, RELIEF), (ZB + 0.01, RELIEF)])
    s ^= under_cone(ZB, RC0)
    zf = float(Hx[int(round((pin[1] + cy) / px)), int(round((pin[0] + cx) / px))]) + DZ
    rf = PIN_R + CLR_PINF
    z1 = zf + 1.2
    ph = rev([(0, 0), (rf, 0), (rf, z1), (PINH_UP, z1 + PINH_UP - rf), (PINH_UP, PINH_CSK0),
              (PINH_CSK_R, PINH_CSK0 + PINH_CSK_R - PINH_UP), (PINH_CSK_R, ZB + 1), (0, ZB + 1)], 64).translate([pin[0], pin[1], 0])
    rmin = THR_R - THR_D + CLR_THR
    rcrest = rmin + 0.15
    zt = ZB - THR_HOLE
    zend = zt - (rcrest - THR_TIP_R)
    rmaj = THR_R + CLR_THR
    th = U(thread(rmin, rmaj, zt, THR_HOLE + 0.2), cyl(rcrest, zend, ZB + 0.2)) ^ \
        rev([(0, zend), (THR_TIP_R, zend), (rmaj + 1, zend + rmaj + 1 - THR_TIP_R), (rmaj + 1, ZB + 1), (0, ZB + 1)])
    th += rev([(0, ZB - (rmaj + 0.2 - rcrest) - 0.01), (rcrest, ZB - (rmaj + 0.2 - rcrest)), (rmaj + 0.2, ZB), (rmaj + 0.2, ZB + 1), (0, ZB + 1)])
    s = s - ph - th
    if simplify:
        s = s.simplify(simplify)
    return clean(s), dict(hole_end_z=round(zend, 2), pin_face_z=round(zf, 2))


def die(p, pin):
    B = p.buffer(BORE_OFF)
    tube = offset_solid(B, [(TIP, TIPW), (TIP + BEV, WALL), (ZN, WALL)])
    legs = []
    for a in LEG_ANG:
        leg = U(Manifold.cylinder(0.4, LEG_R - 0.4, LEG_R, 48), cyl(LEG_R, 0.4, ZN, seg=48)).translate([LEG_R0, 0, 0])
        legs.append(rotz(U(leg, bx(LEG_R0 - 3.0, LEG_R0, -0.8, 0.8, TIP + BEV + 0.7, ZN)), a))
    outer = U(tube, *legs) ^ under_cone(ZN, NECK_R)
    cav = ext(B, -1, ZB) ^ under_cone(ZB, RC0 + ROOF_GAP)
    neck = rev([(0, ZN - 1.5), (NECK_R, ZN - 1.5), (NECK_R, ZDT - 0.5), (NECK_R - 0.5, ZDT), (0, ZDT)])
    lug = rev([(NECK_R - 1, ZLC - (LIP_RI - NECK_R + 1)), (LUG_R, ZLC + LUG_R - LIP_RI), (LUG_R, ZDT - 0.5), (LUG_R - 0.5, ZDT), (NECK_R - 1, ZDT)])
    rd = ext(Polygon([(NECK_R - 0.5, -0.55), (NECK_R, -0.55), (NECK_R + RIDGE_H, -0.15), (NECK_R + RIDGE_H, 0.15),
                      (NECK_R, 0.55), (NECK_R - 0.5, 0.55)]), ZN - 0.4, ZLC + 0.1)
    lugs = U([rotz(U(lug ^ sector(-LUG_HALF, LUG_HALF, 0, 40), rotz(rd, RIDGE_A)), k) for k in (0, 180)])
    pn = rev([(0, 0), (PIN_R - 0.3, 0), (PIN_R, 0.3), (PIN_R, PIN_Z1), (PIN_RT, PIN_Z2), (PIN_RT, PIN_F0), (PIN_RF, PIN_F1),
              (PIN_RF, ZN), (0, ZN)], 64).translate([pin[0], pin[1], 0]) ^ under_cone(ZN, NECK_R)
    hole = rev([(0, ZB - 1), (POST_R + CLR_POST, ZB - 1), (POST_R + CLR_POST, ZDT - 0.5), (POST_R + CLR_POST + 0.5, ZDT),
                (POST_R + CLR_POST + 0.5, ZDT + 1), (0, ZDT + 1)])
    return clean((outer - cav) + neck + lugs + pn - hole)


def post():
    zh0 = ZDT + STROKE
    zh1 = zh0 + HEAD_T
    body = rev([(0, ZB), (THR_R + 0.3, ZB), (POST_R - 0.2, ZB), (POST_R, ZB + 0.2), (POST_R, zh0), (HEAD_R, zh0),
                (HEAD_R, zh1 - 0.5), (HEAD_R - 0.5, zh1), (0, zh1)])
    z0 = ZB - THR_L
    th = thread(THR_R - THR_D, THR_R, z0, THR_L + 0.3) ^ rev([(0, z0), (THR_R - THR_D - 0.1, z0), (THR_R - 0.15, z0 + THR_D - 0.05),
                                                             (THR_R - 0.15, ZB + 0.3), (0, ZB + 0.3)])
    slot = Manifold.hull_points(np.array([(x, y, z) for x in (-HEAD_R - 1, HEAD_R + 1) for y, z in
                                          ((-SLOT_W / 2, zh1 + 1), (SLOT_W / 2, zh1 + 1), (SLOT_W / 2, zh1 - SLOT_D + SLOT_W / 2),
                                           (0, zh1 - SLOT_D), (-SLOT_W / 2, zh1 - SLOT_D + SLOT_W / 2))]))
    return clean(body + th - slot)


# =============================================================== checks + build
def _opening_loss(mask, w, px):
    """largest patch (mm2) lost when `mask` is opened with a w-wide disc (features narrower than w)"""
    k = max(1, int(round(w / 2 / px)))
    yy, xx = np.mgrid[-k:k + 1, -k:k + 1]
    rem = mask & ~ndimage.binary_opening(mask, structure=xx * xx + yy * yy <= k * k)
    lab, n = ndimage.label(rem)
    return float(ndimage.sum(rem, lab, range(1, n + 1)).max() * px * px) if n else 0.0


def check_field(f, opt):
    H, M, px, X, Y = f["H"], f["M"], f["px"], f["X"], f["Y"]
    inner = np.hypot(X, Y) < RI - 0.3
    mean_t = float((H * M).sum() / M.sum() + DZ)
    gy, gx = np.gradient(H, px)
    slope = float(np.degrees(np.arctan(np.hypot(gx, gy)[inner].max()))) if inner.any() else 0.0
    lvl = FIELD + min(opt.amp_mm, A_MAX) / 2
    hi = (H > lvl) & inner
    lo = (H <= lvl) & inner
    thin_hi = _opening_loss(hi, 0.5, px)
    thin_lo = _opening_loss(lo, 0.5, px)
    rr = np.hypot(X, Y)
    out = dict(
        pendant_mm=[28.0, 32.8], rim_thick_mm=T_RIM, mean_thick_mm=round(mean_t, 2),
        sheet_mm=round(mean_t * 1.05, 2), clay_cm3=round(float((H[M] + DZ).sum()) * px * px / 1000, 2),
        max_slope_deg=round(slope, 1), raised_lines_under_0p5_mm2=round(thin_hi, 2), grooves_under_0p5_mm2=round(thin_lo, 2),
        face_max_z_at_thread=round(float((f["Hx"] + DZ)[rr < THR_R + 1].max()), 2),
    )
    warn = []
    if slope > 70:
        warn.append(f"Steepest wall {slope:.0f} deg (over 70): clay may stick in the face. Lower the relief or widen lines.")
    if thin_hi > 0.5:
        warn.append(f"Raised lines thinner than 0.5 mm ({thin_hi:.1f} mm2): they will tear or not fill. Widen lines or zoom in.")
    if thin_lo > 0.5:
        warn.append(f"Grooves thinner than 0.5 mm ({thin_lo:.1f} mm2): the face ridge there will be fragile. Widen lines.")
    if out["sheet_mm"] > 7.1:
        warn.append(f"Wants a {out['sheet_mm']} mm sheet: thicker than the 6.9 rails.")
    return out, warn


def build_face(res, opt: PatternOptions, name="custom"):
    """-> dict(face=Manifold use frame, face_print=Manifold print frame, stl=bytes, info=dict, warnings=list, field=dict)"""
    p, pin = load_outline()
    f = face_field(res, opt)
    face, fi = face_plate(p, pin, f["Hx"], f["px"], f["cx"], f["cy"])
    info, warn = check_field(f, opt)
    fi["skin_over_thread_hole"] = round(fi["hole_end_z"] - info["face_max_z_at_thread"], 2)
    tm = to_trimesh(face)
    info.update(fi, name=name, ml=round(float(face.volume()) / 1000, 2), watertight=bool(tm.is_watertight),
                bodies=len([d for d in face.decompose() if abs(d.volume()) > 1e-6]),
                bbox=[round(float(v), 2) for v in face.bounding_box()], fits="v5 / v5b disc die (face gap 0.20)")
    if fi["skin_over_thread_hole"] < 0.8:
        warn.append(f"Only {fi['skin_over_thread_hole']} mm of resin over the thread hole. Lower the relief.")
    if not info["watertight"] or info["bodies"] != 1:
        warn.append("Face mesh is not one closed body. Try another pixel size.")
    fp = flip(face, ZB)
    return dict(face=face, face_print=fp, stl=stl_bytes(fp), info=info, warnings=warn, field=f)


def build_die_post():
    """the shared parts (same for every design): die + post, print orientation STL bytes"""
    p, pin = load_outline()
    D = die(p, pin)
    PO = post()
    return dict(die_stl=stl_bytes(flip(D, ZDT)), post_stl=stl_bytes(flip(PO, ZDT + STROKE + HEAD_T)), die=D, post=PO)


USE_TEXT = """**Hand press v5 / v5b: print and fit**

- Print `face_<name>.stl` back down, design up. Mars 5, no supports, 0.05 layers, about 4.5 ml.
- Flush the blind thread hole in the back with IPA (syringe or brush) BEFORE curing.
- Face plate into the knife tube from below, tab to the pin. It must drop in and fall out by its own weight.
- Hold it up, post in from the top of the die, screw it in with a coin (clockwise), snug.
- Push the post head: the face slides down 7.8 and falls back when you turn the die over.
- Swap a design: unscrew the post, swap the face. The die, post, handle and plunger stay the same.
- Clay: roll between the 6.9 rails (or to the sheet size shown), cornstarch on face, knife and pin.
"""
