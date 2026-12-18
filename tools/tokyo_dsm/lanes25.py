# TOKYO(nihonbashi): 車線の数を点群の白線(反射の強さ)と比べて直す
# 使い方: python3 -I lanes25.py <0.25m の格子のフォルダ> [--apply]
#  道ごとに(長さ 40m 以上、交差点のまわり 半幅+10m をのぞく)、道を横切る向きの白の割合(道にそってどれだけ続くか)を出し、
#  車道の内側(両端 0.8m より内)の山(割合 0.25 以上)を数える = 車線の境目の線の数
#  山が等間隔(2.6〜4.2m)で、その数 + 1 が今の車線の数とちがい、車線の幅(車道の幅 / 車線数)が 2.6〜4.2m になるなら、車線の数を直す
# 東京都 区部点群データ(CC BY 4.0)
import json, os, sys
import numpy as np
from shapely.geometry import LineString
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dsm_sample import ROOT
from int25 import G25
CITY = os.path.join(ROOT, 'map', 'nihonbashi-city.json')
D = json.load(open(CITY)); G = G25(sys.argv[1]); APPLY = '--apply' in sys.argv
JT = cKDTree(np.array([r['pts'][i] for r in D['roads'] for i in r['junctions']] or [[1e9, 1e9]]))
ch = []
for ri, r in enumerate(D['roads']):
    if r.get('bridge') or 'w' not in r or len(r['pts']) < 2: continue
    L = LineString(r['pts'])
    if L.length < 40: continue
    w = r['w']; half = w / 2
    S = np.arange(0.25, L.length, 0.5)
    A = np.array([L.interpolate(s).coords[0] for s in S]); B = np.array([L.interpolate(min(L.length, s + 0.3)).coords[0] for s in S])
    T = B - A; ok = np.linalg.norm(T, axis=1) > 1e-6
    if ok.sum() < 40: continue
    T[~ok] = T[np.argmax(ok)]; T /= np.linalg.norm(T, axis=1, keepdims=True); N = np.c_[T[:, 1], -T[:, 0]]
    d, _ = JT.query(A); keep = d > half + 10
    if keep.sum() < 40: continue
    A, N = A[keep], N[keep]
    off = np.arange(-half + 0.125, half, 0.25)
    Q = A[:, None, :] + N[:, None, :] * off[None, :, None]
    V = G.sample(Q[..., 0], Q[..., 1]).reshape(len(A), len(off))
    med = np.array([np.median(v[v > 0]) if (v > 0).sum() >= 6 else np.nan for v in V]); rows = ~np.isnan(med)
    if rows.sum() < 40: continue
    Br = (V > 1.6 * med[:, None]) & (V > 0) & rows[:, None]
    cov = Br.sum(0) / np.maximum(1, ((V > 0) & rows[:, None]).sum(0))
    cs = np.convolve(cov, [0.25, 0.5, 0.25], mode='same')
    inner = np.abs(off) < half - 0.8
    pk = [q for q in range(1, len(cs) - 1) if inner[q] and cs[q] >= 0.25 and cs[q] >= cs[q - 1] and cs[q] >= cs[q + 1]]
    mg = []
    for q in pk:
        if mg and off[q] - off[mg[-1]] < 1.5:
            if cs[q] > cs[mg[-1]]: mg[-1] = q
        else: mg.append(q)
    k = len(mg); n_new = k + 1
    if n_new == r['lanes']: continue
    pos = np.r_[-half, off[mg], half]; gaps = np.diff(pos)
    if not (2.6 <= w / n_new <= 4.2) or (k and (gaps.min() < 2.4 or gaps.max() > 4.6)): continue
    if not r['oneway'] and n_new % 2: continue   # 両方向の道は偶数車線(片側ずつ)
    ch.append((ri, r['kind'], r['lanes'], n_new, round(w, 1)))
    if APPLY: r['lanes0'] = r.get('lanes0', r['lanes']); r['lanes'] = n_new
import collections
json.dump(ch, open('/tmp/lanes_ch.json', 'w'))
print('車線の数を直す道', len(ch), collections.Counter((c[2], c[3]) for c in ch).most_common(10))
if APPLY: json.dump(D, open(CITY, 'w'), ensure_ascii=False, separators=(',', ':'))
