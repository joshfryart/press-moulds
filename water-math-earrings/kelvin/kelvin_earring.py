"""Kelvin wake earring: positive 3D form + open-face press mould pair (approach from spiral v2 / earring v6).
Crests: x = a cos t (1+sin^2 t), y = a cos^2 t sin t. Cusps lie on the fixed 19.47 deg Kelvin wedge.
Flat back. Solid plate + raised crest ribs + rim. Outputs earring STL, L/R mould pair, plain lid."""
import sys, json, numpy as np
from scipy.spatial import cKDTree
from scipy import ndimage

P = dict(
  depth = 27.0,       # tip to outer-crest cusp, mm
  crests = 4,         # inner crest ribs (outer crest = rim)
  t_max = 1.15,       # crest param range (beyond cusp = divergent branch)
  tip_clear = 5.0,    # cut crest ribs this close to the tip, mm
  plate_h = 0.8,      # plate thickness
  rib_r = 0.5, rib_up = 0.6,     # rib 1.0 mm wide, 0.6 mm proud of plate
  pit_min = 3.0,      # plate patches under this area (mm2) between ribs get filled
  fill_w = 0.9,       # plate slots narrower than this between raised lines get filled (no slivers)
  rim_r = 0.9, rim_h = 1.3,
  draft = 20.0,
  ring_od = 5.0, ring_id = 1.8, ring_h = 1.5,
  px = 0.035, wall = 3.0, margin = 4.0, gap = 1.0, pad = 4.0,
  land = 0.8, gutter_w = 1.6, gutter_d = 0.8,
  chamfer = 0.5, vent_w = 1.2, lid_t = 5.0,
)
for a in sys.argv[1:]:
    k, v = a.split('='); P[k] = float(v)
P['crests'] = int(P['crests'])

TC = np.arccos(np.sqrt(2/3))                          # cusp parameter
A_OUT = P['depth'] / (np.cos(TC) * (1 + np.sin(TC)**2))
def crest(a, t):
    u = a*np.cos(t)*(1 + np.sin(t)**2); v = a*np.cos(t)**2*np.sin(t)
    return np.c_[v, -u]                               # tip at origin, wake hangs down (-y)

t = np.linspace(-TC, TC, 3000); outer = crest(A_OUT, t)
L = np.c_[np.linspace(0, outer[0,0], 1500), np.linspace(0, outer[0,1], 1500)]
R = np.c_[np.linspace(0, outer[-1,0], 1500), np.linspace(0, outer[-1,1], 1500)]
rim = np.vstack([L, outer, R[::-1]])                 # closed outline centreline
rim_tree = cKDTree(rim)
ribs = []
for i in range(1, P['crests'] + 1):
    c = crest(A_OUT * i / (P['crests'] + 1), np.linspace(-P['t_max'], P['t_max'], 4000))
    c = c[np.hypot(*c.T) > P['tip_clear']]
    ribs.append(c)
rib_all = np.vstack(ribs)
f_rib = np.ones(len(rib_all))

rc = (P['ring_od'] + P['ring_id']) / 4; rw = (P['ring_od'] - P['ring_id']) / 4
ctr = np.array([0.0, P['ring_id']/2 + P['rim_r']])  # hole edge touches tip strand (v6 rule)
th = np.linspace(0, 2*np.pi, 2000); ring = ctr + rc*np.c_[np.cos(th), np.sin(th)]

def inside(Q):
    from matplotlib.path import Path
    return Path(rim).contains_points(Q)

def heightmap(px):
    allp = np.vstack([rim, ring]); lo = allp.min(0) - P['pad']; hi = allp.max(0) + P['pad']
    xs = np.arange(lo[0], hi[0], px); ys = np.arange(lo[1], hi[1], px)
    X, Y = np.meshgrid(xs, ys); Q = np.c_[X.ravel(), Y.ravel()]
    tanw = np.tan(np.radians(90 - P['draft']))
    ins = inside(Q); H = np.where(ins, P['plate_h'], 0.0)
    # ribs: low dome on plate, faded near rim
    d, idx = cKDTree(rib_all).query(Q, distance_upper_bound=P['rib_r'] + 0.05)
    ok = np.isfinite(d) & ins; dd = d[ok]; rr = P['rib_r']; up = P['rib_up'] * f_rib[idx[ok]]
    z = P['plate_h'] + np.minimum(up*np.sqrt(np.clip(1 - (dd/rr)**2, 0, 1)), (rr - dd)*tanw)
    H[ok] = np.maximum(H[ok], z)
    for c, r, h in [(rim, P['rim_r'], P['rim_h']), (ring, rw, P['ring_h'])]:
        d, idx = cKDTree(c).query(Q, distance_upper_bound=r + 0.05); ok = np.isfinite(d)
        dd = d[ok]; q = np.clip(dd/r, 0, 1)
        z = np.minimum(h*np.sqrt(1 - q**2), (r - dd)*tanw)
        H[ok] = np.maximum(H[ok], z)
    H = H.reshape(X.shape)
    k = int(P['fill_w']/2/px); yy, xx = np.mgrid[-k:k+1, -k:k+1]
    Hc = ndimage.grey_closing(H, footprint=xx*xx + yy*yy <= k*k)      # fill narrow slots between ribs and rim
    H = np.where(H > 0, np.maximum(H, Hc), 0)
    low = (H > 0) & (H <= P['plate_h'] + 0.02); lab, n = ndimage.label(low)       # tiny plate pits -> fill
    area = ndimage.sum(np.ones_like(H), lab, np.arange(1, n + 1))*px*px
    pit = np.isin(lab, 1 + np.nonzero(area < P['pit_min'])[0])
    if pit.any():
        k2 = int(1.0/px); yy, xx = np.mgrid[-k2:k2+1, -k2:k2+1]
        H = np.where(pit, ndimage.grey_closing(H, footprint=xx*xx + yy*yy <= k2*k2), H)
    return H, lo

def grid_solid(Z, px, z0=0.0):
    ny, nx = Z.shape; ch = P['chamfer']
    xs = np.arange(nx)*px; ys = np.arange(ny)*px; X, Y = np.meshgrid(xs, ys)
    top = np.c_[X.ravel(), Y.ravel(), Z.ravel()]; N = nx*ny; id_ = np.arange(N).reshape(ny, nx)
    a, b, c, d = id_[:-1,:-1].ravel(), id_[:-1,1:].ravel(), id_[1:,1:].ravel(), id_[1:,:-1].ravel()
    F = [np.c_[a,b,c], np.c_[a,c,d]]
    border = [id_[0,:], id_[:,-1], id_[-1,::-1], id_[::-1,0]]
    rt = np.concatenate([e[:-1] for e in border]); K = len(rt)
    mid = top[rt].copy(); mid[:,2] = z0 + ch
    low = top[rt].copy(); low[:,2] = z0
    low[:,0] = ch + low[:,0]*(xs[-1] - 2*ch)/xs[-1]; low[:,1] = ch + low[:,1]*(ys[-1] - 2*ch)/ys[-1]
    V = np.vstack([top, mid, low, [[xs[-1]/2, ys[-1]/2, z0]]])
    im = N + np.arange(K); il = N + K + np.arange(K); ic = N + 2*K; nx_ = lambda v: np.roll(v, -1)
    F += [np.c_[nx_(rt), rt, im], np.c_[nx_(rt), im, nx_(im)]]
    F += [np.c_[nx_(im), im, il], np.c_[nx_(im), il, nx_(il)]]
    F.append(np.c_[nx_(il), il, np.full(K, ic)])
    return V, np.vstack(F)

def gutter(H):
    px = P['px']; M = H > 0; dist = ndimage.distance_transform_edt(~M)*px
    lab, n = ndimage.label(~M)
    outside = set(np.unique(np.r_[lab[0], lab[-1], lab[:,0], lab[:,-1]])) - {0}
    out = np.isin(lab, list(outside)); Rg = np.zeros_like(H)
    Rg[out & (dist > P['land']) & (dist <= P['land'] + P['gutter_w'])] = P['gutter_d']
    ny, nx = H.shape; hw = int(P['vent_w']/px/2); cy, cx = ny//2, nx//2
    V = np.zeros_like(M); V[cy-hw:cy+hw, :] = True; V[:, cx-hw:cx+hw] = True
    Rg[V & out & (dist > P['land'] + P['gutter_w']*0.5)] = P['gutter_d']
    return Rg, n - len(outside)

def positive(H, px):
    """Earring as a solid: marching cubes on f = min(2D signed dist, H - z, z)."""
    from skimage import measure
    M = H > 0
    sd = (ndimage.distance_transform_edt(M) - ndimage.distance_transform_edt(~M))*px
    Hs = np.where(M, H, 0); Hs = np.maximum(Hs, ndimage.grey_dilation(Hs, size=3)*(sd > -2*px))  # extend top past edge
    dz = px; nz = int(H.max()/dz) + 3; z = (np.arange(nz) - 1)*dz
    f = np.minimum(np.minimum(sd[..., None], Hs[..., None] - z), z + 1e-6)
    f = np.pad(f, 1, constant_values=-1)
    v, fc, _, _ = measure.marching_cubes(f, 0.0, spacing=(px, px, dz))
    v = v[:, [1, 0, 2]] - np.array([px, px, dz*2])
    return v, fc

if __name__ == '__main__':
    import trimesh, fast_simplification
    out = sys.argv[0].rsplit('/', 1)[0] + '/' if '/' in sys.argv[0] else ''
    px = P['px']; HL, lo = heightmap(px); HR = HL[:, ::-1]
    RL, nholes = gutter(HL); RR = RL[:, ::-1]
    def save(V, F, fn, target):
        if len(F) > target:
            V, F = fast_simplification.simplify(V.astype(np.float32), F.astype(np.int32), target_reduction=1 - target/len(F))
        tm = trimesh.Trimesh(V, F, process=True)
        parts = tm.split(only_watertight=False); tm = max(parts, key=lambda x: len(x.faces))   # drop marching-cubes specks
        trimesh.repair.fix_normals(tm)
        if tm.volume < 0: tm.invert()
        tm.export(fn); return tm
    ear_full = max(trimesh.Trimesh(*positive(HL, px), process=True).split(only_watertight=False), key=lambda x: len(x.faces))
    ear = save(ear_full.vertices, ear_full.faces, out + 'kelvin_earring.stl', 250_000)
    dep = HL.max(); T = dep + P['wall']
    m = int(P['margin']/px); g = int(P['gap']/px); ny, nx = HL.shape
    Zb = np.full((ny + 2*m, 2*nx + g + 2*m), T)
    Zb[m:m+ny, m:m+nx] -= HL + RL; Zb[m:m+ny, m+nx+g:m+2*nx+g] -= HR + RR
    hw = int(P['vent_w']/px/2); cy = m + ny//2
    for x0, x1 in [(0, m), (m+nx, m+nx+g), (m+2*nx+g, Zb.shape[1])]:
        Zb[cy-hw:cy+hw, x0:x1] = T - P['gutter_d']
    for cx in [m + nx//2, m + nx + g + nx//2]:
        Zb[:m, cx-hw:cx+hw] = T - P['gutter_d']; Zb[m+ny:, cx-hw:cx+hw] = T - P['gutter_d']
    BY, BX = Zb.shape; W, Hh = BX*px, BY*px
    mould = save(*grid_solid(Zb, px), out + 'kelvin_mould_pair.stl', 700_000)
    lid = trimesh.creation.box([W, Hh, P['lid_t']]); lid.export(out + 'kelvin_lid.stl')
    M = HL > 0; ys_, xs_ = np.nonzero(M); lab, nb = ndimage.label(M)
    com_x = lo[0] + float((HL.sum(0)*np.arange(HL.shape[1])).sum()/HL.sum())*px
    com_y = lo[1] + float((HL.sum(1)*np.arange(HL.shape[0])).sum()/HL.sum())*px
    info = dict(params=P, earring_mm=[round((xs_.max()-xs_.min())*px, 1), round((ys_.max()-ys_.min())*px, 1)],
                wedge_deg=round(float(np.degrees(np.arctan2(outer[-1,0], -outer[-1,1]))), 2),
                bodies=int(nb), enclosed_gaps=int(nholes), tilt_deg=round(float(np.degrees(np.arctan2(com_x - ctr[0], ctr[1] - com_y))), 1),
                max_thick_mm=round(float(dep), 2), block_mm=[round(W, 1), round(Hh, 1), round(T, 2)],
                earring_watertight=bool(ear.is_watertight), earring_bodies=len(ear.split(only_watertight=False)),
                mould_watertight=bool(mould.is_watertight), mould_bodies=len(mould.split(only_watertight=False)),
                resin_ml_mould=round(mould.volume/1000, 1), resin_ml_lid=round(lid.volume/1000, 1),
                earring_cm3=round(ear.volume/1000, 3), clay_cm3_each=round(float(HL.sum())*px**2/1000, 3))
    print(json.dumps({k: v for k, v in info.items() if k != 'params'}, indent=1)); json.dump(info, open(out + 'info.json', 'w'), indent=1)
    import os
    if os.environ.get('PREVIEW_DIR'):
        np.save(os.environ['PREVIEW_DIR'] + '/HL.npy', HL); np.save(os.environ['PREVIEW_DIR'] + '/Zb.npy', Zb)
        np.save(os.environ['PREVIEW_DIR'] + '/frib.npy', np.c_[rib_all, f_rib])
