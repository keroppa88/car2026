# 手順3(首都高)の続き: deck_profile.py の生の値をならす
# 使い方: python3 -I deck_clean.py <deck_profile の出力.json> <出力.json>
#  1. 上に高い layer の首都高が重なる所(中心線どうしが 4m 以内。路面の幅の半分ほど。となりに並ぶ線は隠さない)と、点がない所は「見えない所」
#  2. 見える所でも、前後 ±20m の中央値から 1m より離れた点(照明・標識・車など)は外す
#  3. 外した所は、前後の見える所の間を直線でつなぐ(線の端は、いちばん近い見える値のまま)
#  4. 幅: となりの線との中心線どうしの真ん中で切ってから、前後 ±20m の中央値
# 出力: ways の pts = [[x, z, h, wl, wr, seen]](seen = 1 なら DSM で見えた所, 0 ならつないだ所)
import json, sys
import numpy as np
from scipy.spatial import cKDTree

src, out = sys.argv[1:3]
D = json.load(open(src))
W = D['ways']
allp, owner = [], []
for i, w in enumerate(W):
    for p in w['pts']: allp.append(p[:2]); owner.append(i)
allp = np.array(allp); owner = np.array(owner)
tree = cKDTree(allp)

def runmed(v, k):
    out = np.full(len(v), np.nan)
    for i in range(len(v)):
        s = v[max(0, i - k):i + k + 1]; s = s[~np.isnan(s)]
        if len(s): out[i] = np.median(s)
    return out

K = 10   # 2m おき → ±20m
for i, w in enumerate(W):
    P = np.array([[np.nan if v is None else v for v in p] for p in w['pts']], float)
    xz, h, wl, wr = P[:, :2], P[:, 2].copy(), P[:, 3].copy(), P[:, 4].copy()
    # 1. 上に重なる首都高
    hidden = np.zeros(len(P), bool); half_gap = np.full(len(P), np.inf)
    for j, nb in enumerate(tree.query_ball_point(xz, 25.0)):
        for q in nb:
            o = owner[q]
            if o == i: continue
            dist = float(np.hypot(*(allp[q] - xz[j])))
            if W[o]['layer'] > w['layer'] and dist < 4: hidden[j] = True
            half_gap[j] = min(half_gap[j], dist / 2)
    h[hidden] = np.nan
    # 2. とび出した点
    m = runmed(h, K)
    h[np.abs(h - m) > 1.0] = np.nan
    seen = ~np.isnan(h)
    # 3. つなぐ
    s = np.arange(len(h), dtype=float)
    if seen.any():
        h = np.interp(s, s[seen], h[seen])
    # 4. 幅
    wl = np.minimum(wl, half_gap); wr = np.minimum(wr, half_gap)
    wl[~seen] = np.nan; wr[~seen] = np.nan
    wl, wr = runmed(wl, K), runmed(wr, K)
    for a in (wl, wr):
        ok = ~np.isnan(a)
        a[:] = np.interp(s, s[ok], a[ok]) if ok.any() else np.nan
    w['pts'] = [[round(float(x), 2), round(float(z), 2),
                 None if np.isnan(hh) else round(float(hh), 2),
                 None if np.isnan(a) else round(float(a), 1), None if np.isnan(b) else round(float(b), 1), int(sv)]
                for (x, z), hh, a, b, sv in zip(xz, h, wl, wr, seen)]
json.dump(D, open(out, 'w'), ensure_ascii=False)
n = sum(len(w['pts']) for w in W); ns = sum(p[5] for w in W for p in w['pts'])
print(f'点 {n}, 見えた所 {ns / n * 100:.0f}%, 高さのない線 {sum(all(p[2] is None for p in w["pts"]) for w in W)} 本')
