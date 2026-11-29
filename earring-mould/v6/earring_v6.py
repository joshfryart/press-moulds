"""Flowing-strands earring: open-face press mould generator.
Strands = raised domed ridges with over/under weave at crossings, flat back.
Outputs heightmap (earring positive) and mould block (cavity = negative)."""
import sys, json, numpy as np
from scipy.interpolate import splprep, splev
from scipy.spatial import cKDTree
from shapely.geometry import LineString
sys.path.insert(0, '.')
from strands import STRANDS

P = dict(
  height_mm = 40.0,   # sketch top->bottom tip, mm (GUESS)
  r_mid  = 0.90,      # strand half-width mid-length (1.8 mm wide)  [v2: was 0.70]
  r_end  = 0.50,      # [v2: was 0.38]
  h_min  = 0.9,       # floor on strand thickness [v2: was 0.6]
  close_r = 0.0,      # v5: no fill at all
  web_h  = 0.9,       # fill height of those slits
  ring_h = 1.5, ring_lift = 1.0,  # loop thickness; loop centre above midpoint of S3/S2 tips [v2]
       # half-width at free ends
  h_base = 1.2,       # strand thickness, mm
  h_end  = 1.1,       # thickness at free ends
  weave_up = 0.30,    # over-strand rise at crossing
  weave_dn = 0.30,    # under-strand dip at crossing
  weave_sig = 0.6,    # [v3: was 1.3; close crossings cancelled]
     # bump length (sigma, mm along strand)
  draft  = 20.0,      # min side-wall draft, deg
  ring_od = 5.0, ring_id = 1.8,  # hanging loop (GUESS)
  px = 0.035,         # grid = Mars 5 XY pixel
  wall = 3.0,         # resin below deepest cavity point
  margin = 4.0, gap = 1.0,       # block edge / between cavity tiles (tile already has pad)
  pad = 4.0,          # space around earring inside its tile (holds gutter)
  # --- excess-clay shunt ---
  land = 0.8,         # flat cut-off land around strands; lid bottoms out here
  gutter_w = 1.6, gutter_d = 0.8,  # outer flash gutter
  pocket_land = 0.6,  # [v3: was 0.4]
  pocket_w = 0.6,     # min pocket width; narrower parts removed [v3]
  chamfer = 0.5,      # bottom edge chamfer for scraper [v3]
   # land inside enclosed openwork gaps; rest of gap = relief pocket
  pocket_min = 0.3,   # mm^2: smaller pockets skipped (e.g. loop hole)
  vent_w = 1.2,       # vents: gutter -> block edge, 4 per cavity
  # --- press lid ---
  lid_t = 5.0,        # plain flat lid, no pins [v2]
)
for a in sys.argv[1:]:
    k, v = a.split('='); P[k] = float(v)

src_px = [p for s in STRANDS.values() for p in s]
ys = [p[1] for p in src_px]; S = P['height_mm'] / (max(ys) - min(ys))
def to_mm(pts):  # y up, origin at sketch top-left of bbox
    return np.array([(x * S, (min(ys) - y) * S) for x, y in pts])

def smooth(pts, n_per_mm=100):
    tck, _ = splprep(pts.T, s=len(pts) * 0.02, k=3)
    L = np.sum(np.linalg.norm(np.diff(pts, axis=0), axis=1))
    u = np.linspace(0, 1, max(50, int(L * n_per_mm)))
    return np.array(splev(u, tck)).T

curves = {k: smooth(to_mm(v)) for k, v in STRANDS.items()}
# S7 is the return stroke of S3's bottom tip: join so the tip stays sharp
del curves['S7']   # v5: return stroke at bottom-left removed (user markup); S3 now ends in a free tip
def arclen(c): return np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))])

# --- crossings & over/under ---
names = list(curves); cross = []
for i, a in enumerate(names):
    for b in names[i+1:]:
        la, lb = LineString(curves[a]), LineString(curves[b])
        g = la.intersection(lb)
        pts = [g] if g.geom_type == 'Point' else list(getattr(g, 'geoms', []))
        for p in pts:
            if p.geom_type != 'Point': continue
            sa, sb = la.project(p), lb.project(p)
            # skip tip-merges (ends converge at bottom)
            if min(sa, la.length - sa, sb, lb.length - sb) < 1.5: continue
            cross.append([a, b, sa, sb, p.y])
cross.sort(key=lambda c: -c[4])  # top to bottom
last = {n: None for n in names}; bumps = {n: [] for n in names}
for a, b, sa, sb, y in cross:
    # alternate: strand that went under last time goes over now
    a_over = (last[a] != 'over') if last[a] is not None else (last[b] == 'over' if last[b] is not None else True)
    over, under = (a, b) if a_over else (b, a)
    so, su = (sa, sb) if a_over else (sb, sa)
    bumps[over].append((so, +P['weave_up'])); bumps[under].append((su, -P['weave_dn']))
    last[over], last[under] = 'over', 'under'
print('crossings', len(cross))

def strand_profile(c, nm):
    s = arclen(c); L = s[-1]; t = s / L
    te = (1 - t) if nm in ('S3', 'S6') else np.minimum(t, 1 - t)   # v3: no taper at loop end (S3) / stem end (S6)
    taper = np.minimum(1, te / 0.18) ** 0.6  # ends taper over 18% length
    r = P['r_end'] + (P['r_mid'] - P['r_end']) * taper
    h = P['h_end'] + (P['h_base'] - P['h_end']) * taper
    for sc, dh in bumps[nm]:
        h = h + dh * np.exp(-0.5 * ((s - sc) / P['weave_sig']) ** 2)
    return r, np.maximum(h, P['h_min'])

# hanging ring above S3 top tip
c3 = curves['S3']; tip = c3[0]
rc = (P['ring_od'] + P['ring_id']) / 4; rw = (P['ring_od'] - P['ring_id']) / 4
RING = {}
def place_ring(xc):
    """v3: loop centre at x = xc, resting on S3 (S3 centreline tangent to loop centreline); stem down to S6 tip."""
    seg = c3[:int(len(c3) * 0.3)]; clr = P['ring_id'] / 2 + P['r_mid']   # strand edge just touches the hole edge, never enters it
    f = lambda y: np.min(np.hypot(seg[:, 0] - xc, seg[:, 1] - y)) - clr
    lo_, hi_ = np.interp(xc, seg[:, 0], seg[:, 1]) if xc > seg[0, 0] else seg[0, 1], seg[:, 1].max() + 6
    for _ in range(60):
        mid = (lo_ + hi_) / 2
        if f(mid) < 0: lo_ = mid
        else: hi_ = mid
    ctr = np.array([xc, hi_])
    th = np.linspace(0, 2*np.pi, 2000)
    RING['ctr'] = ctr; RING['ring'] = ctr + rc * np.c_[np.cos(th), np.sin(th)]
    # v6: smooth joint. S3 starts at its tangent point on the loop (old tip nub trimmed);
    # S6 is extended by a Bezier curve that leaves along S6's own direction and merges tangentially into the loop wall.
    RING['s3_i0'] = int(np.argmin(np.hypot(seg[:, 0] - xc, seg[:, 1] - ctr[1])))
    c6 = curves['S6']; p0 = c6[0]; t0 = c6[0] - c6[40]; t0 /= np.linalg.norm(t0)
    best = None; u = np.linspace(0, 1, 400)[:, None]
    for phi in np.radians(np.arange(120, 261, 2.0)):
        for sgn in (1, -1):                       # clockwise / counter-clockwise arrival
            p3 = ctr + clr * np.array([np.cos(phi), np.sin(phi)]); t3 = sgn * np.array([np.sin(phi), -np.cos(phi)])
            L = np.linalg.norm(p3 - p0)
            for k in (0.3, 0.4, 0.5):
                p1 = p0 + k * L * t0; p2 = p3 - k * L * t3
                B = (1-u)**3 * p0 + 3*(1-u)**2*u * p1 + 3*(1-u)*u**2 * p2 + u**3 * p3
                d1 = np.gradient(B, axis=0); d2 = np.gradient(d1, axis=0)
                sp = np.linalg.norm(d1, axis=1)
                kappa = np.abs(d1[:, 0]*d2[:, 1] - d1[:, 1]*d2[:, 0]) / np.maximum(sp, 1e-9)**3
                if np.linalg.norm(B - ctr, axis=1).min() < clr - 0.02: continue      # never enter the hole
                s3c = c3[RING['s3_i0']:RING['s3_i0'] + 800]
                if np.min(np.linalg.norm(B[:300, None, :] - s3c[None, ::20, :], axis=2)) < 0.3: continue   # do not run over S3
                cost = kappa[5:-5].max()
                if best is None or cost < best[0]: best = (cost, B, np.degrees(phi), sgn, k)
    RING['stem'] = best[1]; RING['stem_info'] = (1 / best[0], best[2], best[3], best[4], float(np.sum(np.linalg.norm(np.diff(best[1], axis=0), axis=1))))
place_ring(tip[0])

def heightmap(mirror=False):
    ring = RING['ring']; stem = RING['stem']
    allp = np.vstack(list(curves.values()) + [ring])
    RING['lo'] = allp.min(0) - P['pad']
    lo = allp.min(0) - P['pad']; hi = allp.max(0) + P['pad']
    xs = np.arange(lo[0], hi[0], P['px']); yv = np.arange(lo[1], hi[1], P['px'])
    X, Y = np.meshgrid(xs, yv); Q = np.c_[X.ravel(), Y.ravel()]
    H = np.zeros(len(Q)); tanw = np.tan(np.radians(90 - P['draft']))
    items = [(curves[n], *strand_profile(curves[n], n)) for n in names]
    i0 = RING['s3_i0']; items = [((c[i0:], r[i0:], h[i0:]) if n == 'S3' else (c, r, h)) for n, (c, r, h) in zip(names, items)]   # v6
    items.append((ring, np.full(len(ring), rw), np.full(len(ring), P['ring_h'])))
    # v6: both strands thin to (loop outer radius - their centreline radius) where they sit in the loop wall, so the loop outline stays round
    r_in = P['ring_od'] / 2 - (P['ring_id'] / 2 + P['r_mid'])
    def blend(c, r):
        s_ = arclen(c); w = np.clip(s_ / 1.5, 0, 1); w = w * w * (3 - 2 * w); return r_in + (r - r_in) * w
    items = [((c, blend(c, r), h) if n == 'S3' else (c, r, h)) for n, (c, r, h) in zip(names, items)] + items[len(names):]
    rs = blend(stem[::-1], np.full(len(stem), P['r_mid']))[::-1]
    items.append((stem, rs, np.full(len(stem), P['h_base'])))
    for c, r, h in items:
        d, idx = cKDTree(c).query(Q, distance_upper_bound=max(P['r_mid'], rw) + 0.05)
        ok = np.isfinite(d); d = d[ok]; rr = r[idx[ok]]; hh = h[idx[ok]]
        q = np.clip(d / rr, 0, 1)
        z = np.minimum(hh * np.sqrt(1 - q**2), (rr - d) * tanw)
        z = np.where(d < rr, z, 0)
        H[ok] = np.maximum(H[ok], z)
    H = H.reshape(X.shape)
    # v2: fuse narrow gaps (< 2*close_r) into a drafted web
    from scipy import ndimage
    k = int(round(P['close_r'] / P['px']))
    if k < 1: return H[:, ::-1] if mirror else H
    yy, xx = np.mgrid[-k:k+1, -k:k+1]; disk = xx*xx + yy*yy <= k*k
    Mp = np.pad(H > 0, k + 2)
    C = ndimage.binary_erosion(ndimage.binary_dilation(Mp, disk), disk)[k+2:-k-2, k+2:-k-2]
    dC = ndimage.distance_transform_edt(C) * P['px']
    H = np.maximum(H, np.where(C, np.minimum(P['web_h'], dC * tanw), 0))
    if mirror: H = H[:, ::-1]
    return H

def grid_solid(Z, px, z0=0.0):
    """Closed mesh: top surface Z (ny,nx) over grid, flat bottom at z0, bottom edge chamfered (v3)."""
    ny, nx = Z.shape; ch = P['chamfer']
    xs = np.arange(nx) * px; ys = np.arange(ny) * px
    X, Y = np.meshgrid(xs, ys)
    top = np.c_[X.ravel(), Y.ravel(), Z.ravel()]; N = nx*ny
    id_ = np.arange(N).reshape(ny, nx)
    a, b, c, d = id_[:-1,:-1].ravel(), id_[:-1,1:].ravel(), id_[1:,1:].ravel(), id_[1:,:-1].ravel()
    F = [np.c_[a,b,c], np.c_[a,c,d]]
    border = [id_[0,:], id_[:,-1], id_[-1,::-1], id_[::-1,0]]
    rt = np.concatenate([e[:-1] for e in border]); K = len(rt)       # closed top-edge ring
    mid = top[rt].copy(); mid[:, 2] = z0 + ch                         # ring at chamfer height
    low = top[rt].copy(); low[:, 2] = z0
    low[:, 0] = ch + low[:, 0] * (xs[-1] - 2*ch) / xs[-1]; low[:, 1] = ch + low[:, 1] * (ys[-1] - 2*ch) / ys[-1]
    V = np.vstack([top, mid, low, [[xs[-1]/2, ys[-1]/2, z0]]])
    im = N + np.arange(K); il = N + K + np.arange(K); ic = N + 2*K
    nx_ = lambda v: np.roll(v, -1)
    F += [np.c_[nx_(rt), rt, im], np.c_[nx_(rt), im, nx_(im)]]       # side walls
    F += [np.c_[nx_(im), im, il], np.c_[nx_(im), il, nx_(il)]]       # chamfer
    F.append(np.c_[nx_(il), il, np.full(K, ic)])                      # bottom fan
    return V, np.vstack(F)


def shunt(H):
    """Relief depth map for one cavity tile: outer gutter + vents + pockets in enclosed gaps."""
    from scipy import ndimage
    px = P['px']; M = H > 0
    dist = ndimage.distance_transform_edt(~M) * px
    lab, n = ndimage.label(~M)
    outside = set(np.unique(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]])) - {0}
    R = np.zeros_like(H)
    hc = (RING['ctr'] - RING['lo']) / px; hole_rc = (int(hc[1]), int(hc[0]))
    out = np.isin(lab, list(outside))
    R[out & (dist > P['land']) & (dist <= P['land'] + P['gutter_w'])] = P['gutter_d']
    npk = 0; pvol = 0
    for i in range(1, n + 1):
        if i in outside: continue
        if lab[hole_rc] == i: continue          # v3: loop hole = solid post, no pocket
        pk = (lab == i) & (dist > P['pocket_land'])
        kk = max(1, int(round(P['pocket_w'] / 2 / px))); yy, xx = np.mgrid[-kk:kk+1, -kk:kk+1]; dk = xx*xx + yy*yy <= kk*kk
        pk = ndimage.binary_dilation(ndimage.binary_erosion(pk, dk), dk) & pk   # v3: drop slivers
        if pk.sum() * px * px < P['pocket_min']: continue
        R[pk] = P['gutter_d']; npk += 1
    # vents from gutter to tile edge on centre lines
    ny, nx = H.shape; hw = int(P['vent_w'] / px / 2)
    cy, cx = ny // 2, nx // 2
    V = np.zeros_like(M)
    V[cy-hw:cy+hw, :] = True; V[:, cx-hw:cx+hw] = True
    R[V & out & (dist > P['land'] + P['gutter_w'] * 0.5)] = P['gutter_d']
    return R, npk

if __name__ == '__main__':
    import trimesh, fast_simplification
    # v3: put loop over the balance line (centre of mass) so the earring hangs straight
    px_full = P['px']; P['px'] = 0.1; xc = tip[0]
    for _ in range(6):
        place_ring(xc); Hc = heightmap(False)
        xc = RING['lo'][0] + float((Hc.sum(0) * np.arange(Hc.shape[1])).sum() / Hc.sum()) * P['px']
    P['px'] = px_full; place_ring(xc)
    HL = heightmap(False); HR = heightmap(True)
    RL, npk = shunt(HL); RR = RL[:, ::-1]
    dep = HL.max(); T = dep + P['wall']; px = P['px']
    m = int(P['margin'] / px); g = int(P['gap'] / px)
    ny, nx = HL.shape
    Zb = np.full((ny + 2*m, 2*nx + g + 2*m), T)
    Zb[m:m+ny, m:m+nx] -= HL + RL; Zb[m:m+ny, m+nx+g:m+2*nx+g] -= HR + RR
    # vents: carry centre-line vents across the margins / gap to the block edge
    hw = int(P['vent_w'] / px / 2); cy = m + ny // 2
    for x0, x1 in [(0, m), (m+nx, m+nx+g), (m+2*nx+g, Zb.shape[1])]:
        Zb[cy-hw:cy+hw, x0:x1] = T - P['gutter_d']
    for cx in [m + nx//2, m + nx + g + nx//2]:
        Zb[:m, cx-hw:cx+hw] = T - P['gutter_d']; Zb[m+ny:, cx-hw:cx+hw] = T - P['gutter_d']
    BY, BX = Zb.shape; W, Hh = BX*px, BY*px
    def save(V, F, fn, target):
        target = min(target, len(F))
        V2, F2 = fast_simplification.simplify(V.astype(np.float32), F.astype(np.int32), target_reduction=1 - target/len(F))
        key = np.sort(F2, axis=1); _, inv, cnt = np.unique(key, axis=0, return_inverse=True, return_counts=True)
        F2 = F2[cnt[inv.ravel()] == 1]
        tm = trimesh.Trimesh(V2, F2, process=True)
        if tm.volume < 0: tm.invert()
        tm.export(fn); return tm
    mould = save(*grid_solid(Zb, px), 'earring_v6_mould_pair.stl', 700_000)
    lid = trimesh.creation.box([W, Hh, P['lid_t']]); lid.export('earring_v6_lid.stl')
    print('loop joint: S6 extension min bend radius %.1f mm, meets loop at %.0f deg, length %.1f mm; S3 trimmed %d pts' % (RING['stem_info'][0], RING['stem_info'][1], RING['stem_info'][4], RING['s3_i0']))
    np.save('HL.npy', HL); np.save('Zb.npy', Zb); 
    vol = float(HL.sum()) * px**2 / 1000; rvol = float(RL.sum()) * px**2 / 1000
    info = dict(params=P, crossings=len(cross), pockets=npk, earring_bbox_mm=None,
                max_thick_mm=round(float(dep),2), block_mm=[round(W,1), round(Hh,1), round(T,2)],
                mould_watertight=mould.is_watertight, lid_watertight=lid.is_watertight,
                resin_ml_mould=round(mould.volume/1000,1), resin_ml_lid=round(lid.volume/1000,1),
                clay_cm3_each=round(vol,3), relief_cm3_each=round(rvol,3))
    print(json.dumps({k:v for k,v in info.items() if k!='params'}, indent=1)); json.dump(info, open('info.json','w'), indent=1)
