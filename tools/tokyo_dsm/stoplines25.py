# TOKYO(nihonbashi): 停止線を 0.25m の点群の格子の「反射の強さ」から見つける
# 使い方: python3 -I stoplines25.py <0.25m の格子のフォルダ>   (crosswalks25.py の後)
#  - 横断歩道ごとに、その手前(しまの端から 0.5〜8m)を道にそって 0.25m おきに、道を横切る線で読む
#    横の範囲は 左半分・右半分・全体(車道の幅)の 3 通り
#  - その線の上で、線の中央値(まわりの路面)の 1.6 倍より明るいマスが 6 割以上あり、0.75m 前後は明るくない(細い 1 本の線)ものを停止線とする
#  - 横断歩道の片側ごとに、いちばん横断歩道に近いものを 1 本
#  - map/nihonbashi-city.json の stoplines = [[cx, cz, 道の向き, 横の長さ], ...](太さ 0.45m で描く)
# 東京都 区部点群データ(CC BY 4.0)
import json, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dsm_sample import ROOT
from int25 import G25
CITY = os.path.join(ROOT, 'map', 'nihonbashi-city.json')
D = json.load(open(CITY)); G = G25(sys.argv[1])
out = []
for cx, cz, ang, W, Dl in D['crosswalks']:
    t = np.array([np.sin(ang), np.cos(ang)]); n = np.array([t[1], -t[0]])
    us = np.arange(Dl / 2 + 0.5, Dl / 2 + 8, 0.25)
    off = np.arange(-W / 2 + 0.125, W / 2, 0.25)
    for s in (-1, 1):
        P = np.array([cx, cz])[None, None, :] + (s * us)[:, None, None] * t[None, None, :] + off[None, :, None] * n[None, None, :]
        V = G.sample(P[..., 0], P[..., 1]).reshape(len(us), len(off))
        # まわりの路面の明るさ: この範囲全体の中央値
        v = V[V > 0]
        if len(v) < 50: continue
        base = np.median(v); B = (V > 1.6 * base) & (V > 0); H = V > 0
        best = None
        for lo, hi in ((-W / 2, 0), (0, W / 2), (-W / 2, W / 2)):
            m = (off >= lo) & (off < hi)
            if m.sum() < 6: continue
            fr = B[:, m].sum(1) / np.maximum(1, H[:, m].sum(1))
            for k in range(3, len(us) - 3):
                if fr[k] >= 0.6 and fr[k - 3] < 0.3 and fr[k + 3] < 0.3 and H[k, m].mean() > 0.4:
                    if best is None or us[k] < best[0] - 0.3 or (abs(us[k] - best[0]) <= 0.3 and hi - lo > best[2] - best[1]):
                        best = (us[k], lo, hi)
                    break
        if best:
            u, lo, hi = best; c = np.array([cx, cz]) + s * u * t + n * (lo + hi) / 2
            out.append([round(float(c[0]), 2), round(float(c[1]), 2), round(float(ang), 4), round(float(hi - lo), 2)])
D['stoplines'] = out
json.dump(D, open(CITY, 'w'), ensure_ascii=False, separators=(',', ':'))
print('停止線', len(out), '本 / 横断歩道', len(D['crosswalks']))
