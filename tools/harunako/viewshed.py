# 本コース(と脇道)から見えない地面(山の裏側)を調べる。地面・中景・遠景の升目ごとに「見える」印を作る
# 使い方: make_harunako.py → viewshed.py → もう一度 make_harunako.py(印を当てる)。--side: 脇道からの見え方も足す
import json, sys, numpy as np
from pathlib import Path
from scipy.ndimage import map_coordinates, binary_dilation
ROOT = Path(__file__).resolve().parents[2]
D = json.load(open(ROOT / 'map/harunako-course.json'))
# 高さは、見えない所を捨てる前のもの(make_harunako.py が heights_raw.npz に残す)
RAW = np.load(ROOT / 'tools/harunako/heights_raw.npz')
G, M, F = D['ground'], D['mid'], D['far']
for k, T in (('ground', G), ('mid', M), ('far', F)): T['H'] = RAW[k].astype(np.float64) / 10
def samp(T, x, z):
    i = (x - T['x0']) / T['cell']; j = (z - T['z0']) / T['cell']
    ok = (i >= 0) & (j >= 0) & (i <= T['nx'] - 1) & (j <= T['nz'] - 1)
    v = map_coordinates(T['H'], [np.clip(j, 0, T['nz'] - 1), np.clip(i, 0, T['nx'] - 1)], order=1)
    return v, ok
def H(x, z):
    v, ok = samp(F, x, z); vm, okm = samp(M, x, z); v = np.where(okm, vm, v); vg, okg = samp(G, x, z); return np.where(okg, vg, v)
EYE = 12.0   # 目の高さ。追いかけるカメラ(4m ほど)より高めにして、カメラを上げても穴が見えないように
views = [(p[0], p[2], p[1]) for p in D['route'][::5]]
if '--side' in sys.argv:
    for r in D['osmRoads']:
        P = np.array(r['pts']); 
        for k in range(0, len(P), 6): views.append((P[k][0], P[k][1], float(H(np.array([P[k][0]]), np.array([P[k][1]]))[0])))
print('見る点', len(views))
# 光線: 方位 1440 本、距離は 3m 刻み(〜2km)→ 12m(〜4km)→ 40m(〜16km)
dist = np.concatenate([np.arange(3, 2000, 3), np.arange(2000, 4000, 12), np.arange(4000, 16000, 40)])
az = np.linspace(0, 2 * np.pi, 1440, endpoint=False)
masks = {k: np.zeros((T['nz'], T['nx']), bool) for k, T in (('ground', G), ('mid', M), ('far', F))}
for n_, (vx, vz, vy) in enumerate(views):
    X = vx + np.outer(np.sin(az), dist); Z = vz + np.outer(np.cos(az), dist)
    Y = H(X.ravel(), Z.ravel()).reshape(X.shape)
    slope = (Y - (vy + EYE)) / dist
    vis = slope >= np.maximum.accumulate(slope, axis=1) - 0.002   # その先の手前の山より上に出ていれば見える
    xs, zs = X[vis], Z[vis]
    for k, T in (('ground', G), ('mid', M), ('far', F)):
        i = np.round((xs - T['x0']) / T['cell']).astype(int); j = np.round((zs - T['z0']) / T['cell']).astype(int)
        ok = (i >= 0) & (j >= 0) & (i < T['nx']) & (j < T['nz']); masks[k][j[ok], i[ok]] = True
    if n_ % 50 == 0: print(n_, flush=True)
# まわりも残す: 地面は 48m おきの粗い三角形がふちにかかるので 9 升(54m)、中景 3 升、遠景 2 升
for k, it in (('ground', 9), ('mid', 3), ('far', 2)):
    masks[k] = binary_dilation(masks[k], iterations=it)
# 脇道(塗った道)のまわり 40m の地面は残す(走って行けるので、足もとが消えないように)
from scipy.ndimage import distance_transform_edt
road = np.zeros_like(masks['ground'])
for r in D['osmRoads']:
    P = np.array(r['pts'])
    for (ax, az), (bx, bz) in zip(P, P[1:]):
        L = max(1, int(np.hypot(bx - ax, bz - az) / 3))
        for t in np.linspace(0, 1, L + 1):
            i = int(round((ax + (bx - ax) * t - G['x0']) / G['cell'])); j = int(round((az + (bz - az) * t - G['z0']) / G['cell']))
            if 0 <= i < G['nx'] and 0 <= j < G['nz']: road[j, i] = True
masks['ground'] |= distance_transform_edt(~road) * G['cell'] <= 40
for k in masks: print(k, '残す', round(masks[k].mean() * 100, 1), '%')
np.savez_compressed(ROOT / f"tools/harunako/viewshed{'_side' if '--side' in sys.argv else ''}.npz", **masks)
