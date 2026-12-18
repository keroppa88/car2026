# TOKYO(nihonbashi): 中央分離帯(medians)の高さと種類を東京都の点群(DSM)から決める
#  medians は [x, z, 向き, 長さ, 幅](上下線の間のすき間)。軸の上 1m ごとに、点群の上面の高さ(地面から)を読み、中央値で分ける
#   0.15m 未満        → 0 平ら(ゼブラなど。舗装の色)
#   0.15〜0.4m        → 1 一段高い分離帯(縁石で囲んだコンクリート。歩行者の待つ所など)。高さは実測(0.15〜0.3m)
#   0.4〜3m           → 2 植え込み(縁石 0.2m + 刈り込み)。高さは実測(上限 1.2m)
#   3m 以上           → 1 として扱う(高架・大きな木の下で、分離帯の面が見えない)
#  結果: map/nihonbashi-city.json の medianH = [[種類, 高さ], ...](medians と同じ順)
# 使い方: python3 -I medians.py <格子のフォルダ(dsm_full)>
# 東京都 区部点群データ(CC BY 4.0)
import json, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dsm_sample import ROOT, DSM
CITY = os.path.join(ROOT, 'map', 'nihonbashi-city.json')
D = json.load(open(CITY)); d = DSM(sys.argv[1])
out = []
for x, z, ang, ln, wd, *_ in D['medians']:
    t = np.array([np.sin(ang), np.cos(ang)]); s = np.arange(-ln / 2 + 0.5, ln / 2, 1.0)
    P = np.c_[x + t[0] * s, z + t[1] * s]; h = d.sample(P[:, 0], P[:, 1])['top']
    m = float(np.nanmedian(h)) if np.any(~np.isnan(h)) else 0.0
    if m < 0.15: out.append([0, 0.0])
    elif m < 0.4: out.append([1, round(min(max(m, 0.15), 0.3), 2)])
    elif m < 3.0: out.append([2, round(min(m, 1.2), 2)])
    else: out.append([1, 0.2])
D['medianH'] = out
json.dump(D, open(CITY, 'w'), ensure_ascii=False, separators=(',', ':'))
k = np.array([o[0] for o in out]); print(f'中央分離帯 {len(out)}: 平ら {np.sum(k == 0)}, 一段高い {np.sum(k == 1)}, 植え込み {np.sum(k == 2)}')
