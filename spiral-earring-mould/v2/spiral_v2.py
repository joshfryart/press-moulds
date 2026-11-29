"""Bouncy spiral earring v2 (whirlpool): open-face press mould generator (approach from earring v6).
Irregular oval frame + spiral hanging from frame top (single tangent joint), free centre tip.
Strands = domed ridges, flat back. Outputs L/R mirrored mould pair + plain lid."""
import sys, json, numpy as np
from scipy.interpolate import splprep, splev
from scipy.spatial import cKDTree
from scipy import ndimage

P = dict(
  oval_h = 40.0,      # frame outer-centreline height, mm (GUESS from sketch proportions)
  turns = 4.25,       # v2 whirlpool turns = max at 40 mm frame with 0.6 mm resin walls
  end_deg = 60.0,     # angle where the spiral proper ends (0 = right, 90 = top)
  join_max = 12.0,    # max straight-line length of the joint curve, mm
  join_deg = 20.0,    # angle the joint meets the frame at (0 = tangent merge)
  r0 = 1.3,           # radius of innermost curl, mm
  pitch = 2.45,       # radial step per turn = 1.8 strand + 0.6 resin wall
  blend = 2.0,        # how late the outer turns take the frame's oval shape
  r_mid = 0.90,       # strand half-width (1.8 mm)
  r_tip = 0.55,       # spiral free-tip half-width (1.1 mm)
  h_base = 1.2, h_tip = 1.1,
  frame_r = 0.90, frame_h = 1.2,
  draft = 20.0,
  ring_od = 5.0, ring_id = 1.8, ring_h = 1.5,
  px = 0.035, wall = 3.0, margin = 4.0, gap = 1.0, pad = 4.0,
  land = 0.8, gutter_w = 1.6, gutter_d = 0.8,
  pocket_land = 0.6, pocket_w = 0.6, pocket_min = 0.3,
  chamfer = 0.5, vent_w = 1.2, lid_t = 5.0,
)
for a in sys.argv[1:]:
    k, v = a.split('='); P[k] = float(v)

# frame outline traced from sketch (px, 933x2000 view, y down)
OVAL = [(400,655),(460,665),(500,690),(520,740),(528,830),(515,900),(490,960),(455,1010),
        (420,1028),(370,1033),(320,1025),(290,990),(255,940),(248,850),(258,760),(295,695),(350,662)]
SPIRAL_CTR = (410, 815)     # sketch spiral centre

o = np.array(OVAL, float); S = P['oval_h'] / (o[:,1].max() - o[:,1].min())
o = np.c_[o[:,0] * S, -o[:,1] * S]
tck, _ = splprep(np.r_[o, o[:1]].T, s=len(o) * 2.0 * S * S, per=1)
frame = np.array(splev(np.linspace(0, 1, 6000, endpoint=False), tck)).T
C0 = frame.mean(0); sc = np.array([SPIRAL_CTR[0] * S, -SPIRAL_CTR[1] * S])

# frame radius about C0 as function of angle
ang = np.arctan2(*(frame - C0)[:, ::-1].T); rad = np.hypot(*(frame - C0).T)
order = np.argsort(ang); ang, rad = ang[order], rad[order]
Rf = lambda th: np.interp(np.mod(th + np.pi, 2*np.pi) - np.pi, ang, rad, period=2*np.pi)

def spiral():
    """v2 whirlpool: round inner turns about frame centre, outer turns ease into the frame shape.
    Constant radial step per turn = pitch (strand width + resin wall)."""
    th_end = np.radians(P['end_deg'])
    th = np.linspace(th_end - 2*np.pi * P['turns'], th_end, 40000)
    t = (th - th[0]) / (th[-1] - th[0])
    b = t ** P['blend']                                     # 0 = circle, 1 = frame shape
    Rmin = rad.min()
    shape = (1 - b) + b * Rf(th) / Rmin                     # radius multiplier vs circle
    r = (P['r0'] + P['pitch'] * P['turns'] * t) * shape
    return C0 + r[:, None] * np.c_[np.cos(th), np.sin(th)]

def joint(c):
    """Cubic Bezier from spiral end into the frame: leaves along the spiral, meets the frame
    at join_deg off tangent (a Y-joint, not a long tangent wedge). Picks lowest max curvature."""
    p0 = c[-1]; t0 = c[-1] - c[-40]; t0 /= np.linalg.norm(t0)
    u = np.linspace(0, 1, 600)[:, None]; best = None; a = np.radians(P['join_deg'])
    for j in range(0, len(frame), 20):
        p3 = frame[j]; tf = frame[(j+5) % len(frame)] - frame[j-5]; tf /= np.linalg.norm(tf)
        if np.dot(tf, t0) < 0: tf = -tf
        nin = (C0 - p3); nin /= np.linalg.norm(nin)
        t3 = np.cos(a) * tf - np.sin(a) * nin          # arrive heading outward into the frame
        L = np.linalg.norm(p3 - p0)
        if L < 3 or L > P['join_max']: continue
        for k in (0.3, 0.4, 0.5):
            p1 = p0 + k*L*t0; p2 = p3 - k*L*t3
            B = (1-u)**3*p0 + 3*(1-u)**2*u*p1 + 3*(1-u)*u**2*p2 + u**3*p3
            if np.min(cKDTree(c[:-400]).query(B)[0]) < 2*P['r_mid'] + 0.9: continue   # keep clear of inner turn
            if cKDTree(frame).query(B[:-60])[0].min() < 2*P['r_mid'] + 0.0 and False: continue
            d1 = np.gradient(B, axis=0); d2 = np.gradient(d1, axis=0); sp_ = np.linalg.norm(d1, axis=1)
            ks = (d1[:,0]*d2[:,1] - d1[:,1]*d2[:,0]) / np.maximum(sp_, 1e-9)**3; kap = np.abs(ks)
            if ks[5:-5].min() < -1/25: continue     # no S-bend: keep turning the spiral's way (CCW)
            cost = kap[5:-5].max()
            if best is None or cost < best[0]: best = (cost, B, L)
    print('joint: min bend radius %.1f mm, length %.1f mm' % (1/best[0], best[2]))
    return np.vstack([c, best[1][1:]])
sp = joint(spiral())
def arclen(c): return np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]

rc = (P['ring_od'] + P['ring_id']) / 4; rw = (P['ring_od'] - P['ring_id']) / 4
def ring_at(xc):
    top = frame[frame[:,1] > C0[1]]; i = np.argmin(np.abs(top[:,0] - xc)); p = top[i]
    j = np.argmin(np.linalg.norm(frame - p, axis=1)); tg = frame[(j+5) % len(frame)] - frame[j-5]
    n = np.array([-tg[1], tg[0]]); n /= np.linalg.norm(n)
    if n[1] < 0: n = -n
    ctr = p + n * (P['ring_id']/2 + P['frame_r'])    # strand edge touches hole edge (v6 rule)
    th = np.linspace(0, 2*np.pi, 2000)
    return ctr, ctr + rc * np.c_[np.cos(th), np.sin(th)]

def heightmap(ctr, ring, mirror=False):
    allp = np.vstack([frame, ring]); lo = allp.min(0) - P['pad']; hi = allp.max(0) + P['pad']
    xs = np.arange(lo[0], hi[0], P['px']); yv = np.arange(lo[1], hi[1], P['px'])
    X, Y = np.meshgrid(xs, yv); Q = np.c_[X.ravel(), Y.ravel()]
    H = np.zeros(len(Q)); tanw = np.tan(np.radians(90 - P['draft']))
    s = arclen(sp); w = np.clip(s / 6.0, 0, 1) ** 0.7       # taper over first 6 mm from free tip
    items = [(sp, P['r_tip'] + (P['r_mid'] - P['r_tip']) * w, P['h_tip'] + (P['h_base'] - P['h_tip']) * w),
             (frame, np.full(len(frame), P['frame_r']), np.full(len(frame), P['frame_h'])),
             (ring, np.full(len(ring), rw), np.full(len(ring), P['ring_h']))]
    for c, r, h in items:
        d, idx = cKDTree(c).query(Q, distance_upper_bound=max(r.max(), rw) + 0.05)
        ok = np.isfinite(d); d = d[ok]; rr = r[idx[ok]]; hh = h[idx[ok]]
        q = np.clip(d / rr, 0, 1)
        z = np.where(d < rr, np.minimum(hh * np.sqrt(1 - q**2), (rr - d) * tanw), 0)
        H[ok] = np.maximum(H[ok], z)
    # spiral tip: round cap is given by point-distance; centre tip end is at sp[0]
    H = H.reshape(X.shape)
    return (H[:, ::-1] if mirror else H), lo

def grid_solid(Z, px, z0=0.0):
    ny, nx = Z.shape; ch = P['chamfer']
    xs = np.arange(nx) * px; ys = np.arange(ny) * px
    X, Y = np.meshgrid(xs, ys)
    top = np.c_[X.ravel(), Y.ravel(), Z.ravel()]; N = nx*ny
    id_ = np.arange(N).reshape(ny, nx)
    a, b, c, d = id_[:-1,:-1].ravel(), id_[:-1,1:].ravel(), id_[1:,1:].ravel(), id_[1:,:-1].ravel()
    F = [np.c_[a,b,c], np.c_[a,c,d]]
    border = [id_[0,:], id_[:,-1], id_[-1,::-1], id_[::-1,0]]
    rt = np.concatenate([e[:-1] for e in border]); K = len(rt)
    mid = top[rt].copy(); mid[:, 2] = z0 + ch
    low = top[rt].copy(); low[:, 2] = z0
    low[:, 0] = ch + low[:, 0] * (xs[-1] - 2*ch) / xs[-1]; low[:, 1] = ch + low[:, 1] * (ys[-1] - 2*ch) / ys[-1]
    V = np.vstack([top, mid, low, [[xs[-1]/2, ys[-1]/2, z0]]])
    im = N + np.arange(K); il = N + K + np.arange(K); ic = N + 2*K
    nx_ = lambda v: np.roll(v, -1)
    F += [np.c_[nx_(rt), rt, im], np.c_[nx_(rt), im, nx_(im)]]
    F += [np.c_[nx_(im), im, il], np.c_[nx_(im), il, nx_(il)]]
    F.append(np.c_[nx_(il), il, np.full(K, ic)])
    return V, np.vstack(F)

def shunt(H, hole_rc):
    px = P['px']; M = H > 0
    dist = ndimage.distance_transform_edt(~M) * px
    lab, n = ndimage.label(~M)
    outside = set(np.unique(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]])) - {0}
    out = np.isin(lab, list(outside)); R = np.zeros_like(H)
    R[out & (dist > P['land']) & (dist <= P['land'] + P['gutter_w'])] = P['gutter_d']
    npk = 0; nin = 0
    for i in range(1, n + 1):
        if i in outside or lab[hole_rc] == i: continue      # loop hole = solid post
        nin += 1
        pk = (lab == i) & (dist > P['pocket_land'])
        kk = max(1, int(round(P['pocket_w'] / 2 / px))); yy, xx = np.mgrid[-kk:kk+1, -kk:kk+1]; dk = xx*xx + yy*yy <= kk*kk
        pk = ndimage.binary_dilation(ndimage.binary_erosion(pk, dk), dk) & pk
        if pk.sum() * px * px < P['pocket_min']: continue
        R[pk] = P['gutter_d']; npk += 1
    ny, nx = H.shape; hw = int(P['vent_w'] / px / 2); cy, cx = ny // 2, nx // 2
    V = np.zeros_like(M); V[cy-hw:cy+hw, :] = True; V[:, cx-hw:cx+hw] = True
    R[V & out & (dist > P['land'] + P['gutter_w'] * 0.5)] = P['gutter_d']
    return R, npk, nin, dist

if __name__ == '__main__':
    import trimesh, fast_simplification
    out = sys.argv[0].rsplit('/', 1)[0] + '/' if '/' in sys.argv[0] else ''
    # loop over centre of mass so it hangs straight
    pxf = P['px']; P['px'] = 0.1; xc = C0[0]
    for _ in range(6):
        ctr, ring = ring_at(xc); Hc, lo = heightmap(ctr, ring)
        xc = lo[0] + float((Hc.sum(0) * np.arange(Hc.shape[1])).sum() / Hc.sum()) * P['px']
    P['px'] = pxf; ctr, ring = ring_at(xc)
    HL, lo = heightmap(ctr, ring); HR = HL[:, ::-1]; px = P['px']
    hole_rc = (int((ctr[1] - lo[1]) / px), int((ctr[0] - lo[0]) / px))
    RL, npk, nin, dist = shunt(HL, hole_rc); RR = RL[:, ::-1]
    # checks
    gaps = []   # spiral turn-to-turn and spiral-to-frame clear gap (resin wall width at top face)
    tree_f = cKDTree(frame); s = arclen(sp)
    dfr = tree_f.query(sp)[0] - 2 * P['r_mid']
    inner = s < s[-1] - 12      # ignore the merge zone
    min_frame_gap = float(dfr[inner].min())
    dturn = []
    for k in range(0, len(sp), 50):
        dd = np.linalg.norm(sp - sp[k], axis=1); far = np.abs(s - s[k]) > 3
        if far.any(): dturn.append((dd[far].min() - 2 * P['r_mid'], round(float(s[k]),1)))
    min_turn_gap = float(min(dturn)[0]); print('turn gaps (gap, s):', sorted(dturn)[:6], 'len', s[-1])
    hy = Hc  # tilt check: COM x vs loop x
    com_x = lo[0] + float((HL.sum(0) * np.arange(HL.shape[1])).sum() / HL.sum()) * px
    com_y = lo[1] + float((HL.sum(1) * np.arange(HL.shape[0])).sum() / HL.sum()) * px
    tilt = np.degrees(np.arctan2(com_x - ctr[0], ctr[1] - com_y))
    dep = HL.max(); T = dep + P['wall']
    m = int(P['margin'] / px); g = int(P['gap'] / px); ny, nx = HL.shape
    Zb = np.full((ny + 2*m, 2*nx + g + 2*m), T)
    Zb[m:m+ny, m:m+nx] -= HL + RL; Zb[m:m+ny, m+nx+g:m+2*nx+g] -= HR + RR
    hw = int(P['vent_w'] / px / 2); cy = m + ny // 2
    for x0, x1 in [(0, m), (m+nx, m+nx+g), (m+2*nx+g, Zb.shape[1])]:
        Zb[cy-hw:cy+hw, x0:x1] = T - P['gutter_d']
    for cx in [m + nx//2, m + nx + g + nx//2]:
        Zb[:m, cx-hw:cx+hw] = T - P['gutter_d']; Zb[m+ny:, cx-hw:cx+hw] = T - P['gutter_d']
    BY, BX = Zb.shape; W, Hh = BX*px, BY*px
    def save(V, F, fn, target):
        V2, F2 = fast_simplification.simplify(V.astype(np.float32), F.astype(np.int32), target_reduction=1 - target/len(F))
        key = np.sort(F2, axis=1); _, inv, cnt = np.unique(key, axis=0, return_inverse=True, return_counts=True)
        F2 = F2[cnt[inv.ravel()] == 1]
        tm = trimesh.Trimesh(V2, F2, process=True)
        if tm.volume < 0: tm.invert()
        tm.export(fn); return tm
    mould = save(*grid_solid(Zb, px), out + 'spiral_v2_mould_pair.stl', 700_000)
    lid = trimesh.creation.box([W, Hh, P['lid_t']]); lid.export(out + 'spiral_v2_lid.stl')
    M = HL > 0; ys_, xs_ = np.nonzero(M)
    vol = float(HL.sum()) * px**2 / 1000
    lab, nb = ndimage.label(M)
    info = dict(params=P, earring_mm=[round((xs_.max()-xs_.min())*px,1), round((ys_.max()-ys_.min())*px,1)],
                spiral_len_mm=round(float(s[-1]),1), min_gap_turns_mm=round(min_turn_gap,2),
                min_gap_spiral_frame_mm=round(min_frame_gap,2), bodies=int(nb), tilt_deg=round(float(tilt),1),
                enclosed_gaps=nin, pockets=npk, max_thick_mm=round(float(dep),2),
                block_mm=[round(W,1), round(Hh,1), round(T,2)],
                mould_watertight=bool(mould.is_watertight), mould_bodies=len(mould.split(only_watertight=False)),
                resin_ml_mould=round(mould.volume/1000,1), resin_ml_lid=round(lid.volume/1000,1),
                clay_cm3_each=round(vol,3))
    print(json.dumps({k:v for k,v in info.items() if k!='params'}, indent=1)); json.dump(info, open(out + 'info.json','w'), indent=1)
    np.save(out + 'HL.npy', HL); np.save(out + 'Zb.npy', Zb)
