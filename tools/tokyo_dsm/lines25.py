# TOKYO(nihonbashi): 道路の白線(車線の線・外側線・中央線)の位置を、0.25m の点群の格子の「反射の強さ」と色から決める
# 使い方: python3 -I lines25.py <0.25m の格子のフォルダ>
#  - 道ごとに、交差点のまわり(半幅 + 10m)をのぞいて、0.5m おきに道を横切る列(車道の幅 + 両側 0.5m、0.25m おき)を読む
#  - 列ごとに、その列の中央値の 1.6 倍より明るいマスを「白」とし、横の位置ごとに白の割合(道にそってどれだけ続くか)を数える
#  - 割合の山(0.2 以上、0.75m 以内はまとめる)を線とする。0.6 以上 = 実線、それ未満 = 破線
#  - 色: 白のマスの色(点群の RGB)の平均が黄色っぽい(R−B ≥ 35 かつ G−B ≥ 20)なら黄色
#  - map/nihonbashi-city.json の roads[].ll = [[横の位置(osm-city.js の offset の + 側), 0=実線 1=破線, 0=白 1=黄], ...]
#    線が 1 本も見つからない道は ll なし(今までどおり、車線の数から線を引く)
# 東京都 区部点群データ(CC BY 4.0)
import json, os, sys
import numpy as np
from shapely.geometry import LineString
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dsm_sample import ROOT
from int25 import G25
CITY = os.path.join(ROOT, 'map', 'nihonbashi-city.json')
D = json.load(open(CITY)); G = G25(sys.argv[1], keys=('inten', 'rgb'))
# 色を読む: 図郭ごとの rgb を色ごとの 2 次元にしておく
for k, (x0, y1, A) in G.t.items():
    A['r'], A['g'], A['b'] = A['rgb'][..., 0], A['rgb'][..., 1], A['rgb'][..., 2]
LANE = 3.25
JP = np.array([r['pts'][i] for r in D['roads'] for i in r['junctions']] or [[1e9, 1e9]])
from scipy.spatial import cKDTree
JT = cKDTree(JP)
n_road = n_line = 0
for r in D['roads']:
    r.pop('ll', None)
    if r.get('bridge') or len(r['pts']) < 2 or 'w' not in r: continue
    L = LineString(r['pts'])
    if L.length < 20: continue
    w = r['w']; half = w / 2
    S = np.arange(0.25, L.length, 0.5)
    Aa = np.array([L.interpolate(s).coords[0] for s in S]); Bb = np.array([L.interpolate(min(L.length, s + 0.3)).coords[0] for s in S])
    Tg = Bb - Aa; nrm = np.linalg.norm(Tg, axis=1); ok = nrm > 1e-6
    if ok.sum() < 20: continue
    Tg[~ok] = Tg[np.argmax(ok)]; Tg /= np.linalg.norm(Tg, axis=1, keepdims=True); Nn = np.c_[Tg[:, 1], -Tg[:, 0]]
    d, _ = JT.query(Aa); keep = d > half + 10
    if keep.sum() < 20: continue
    Aa, Nn = Aa[keep], Nn[keep]
    off = np.arange(-half - 0.5 + 0.125, half + 0.5, 0.25)
    Q = Aa[:, None, :] + Nn[:, None, :] * off[None, :, None]
    V = G.sample(Q[..., 0], Q[..., 1]).reshape(len(Aa), len(off))
    have = V > 0
    med = np.array([np.median(v[v > 0]) if (v > 0).sum() >= 6 else np.nan for v in V])
    rows = ~np.isnan(med)
    if rows.sum() < 20: continue
    Br = (V > 1.6 * med[:, None]) & have & rows[:, None]
    cov = Br.sum(0) / np.maximum(1, (have & rows[:, None]).sum(0))
    cs = np.convolve(cov, [0.25, 0.5, 0.25], mode='same')
    peaks = [q for q in range(1, len(cs) - 1) if cs[q] >= 0.2 and cs[q] >= cs[q - 1] and cs[q] >= cs[q + 1]]
    merged = []
    for q in peaks:
        if merged and off[q] - off[merged[-1]] < 0.75:
            if cs[q] > cs[merged[-1]]: merged[-1] = q
        else: merged.append(q)
    ll = []
    for q in merged:
        sel = Br[:, max(0, q - 1):q + 2]
        if sel.sum() < 5: continue
        idx = np.nonzero(sel)
        px = Q[idx[0], np.clip(idx[1] + max(0, q - 1), 0, len(off) - 1)]
        R_ = G.sample(px[:, 0], px[:, 1], 'r').mean(); G_ = G.sample(px[:, 0], px[:, 1], 'g').mean(); B_ = G.sample(px[:, 0], px[:, 1], 'b').mean()
        yellow = (R_ - B_ >= 35) and (G_ - B_ >= 20)
        ll.append([round(float(off[q]), 2), 0 if cs[q] >= 0.6 else 1, 1 if yellow else 0] + ([round(float(R_ - B_)), round(float(G_ - B_))] if os.environ.get('LLDBG') else []))
    if ll:
        r['ll'] = ll; n_road += 1; n_line += len(ll)
json.dump(D, open(CITY, 'w'), ensure_ascii=False, separators=(',', ':'))
print(f'白線: {n_road} 本の道で {n_line} 本の線')
