# TOKYO(nihonbashi): 線路の高架を DSM(東京都の点群)の実測の高さで作る。rail_profile.py の後に走らせる
# 使い方: python3 -I make_rails.py <rail_profile の出力.json> <格子のフォルダ>
#  - rails: 線路ごとの線(2m おき)と点ごとの高さ hs(実測)、つくり kind(brick = れんがの高架 / conc = コンクリートの高架)
#    同じ点でつながる線どうしは高さを平均して前後 30m でなじませる。地図の範囲の中だけ
#  - viaducts(古い高架: 高さ 8.6m 一定のれんがの塊・天井)は外す
#  - railFill: 並んだ線路のすき間(12m より狭い所)の板。railBlocks: れんがの高架の足元(当たり判定。道路の所は通れる)
#  (すき間の板と足元の作り方は前回の tools/tokyo/make_rails.py(commit be5f96e)と同じ)
# 地図データ © OpenStreetMap contributors (ODbL) / 東京都 区部点群データ(CC BY 4.0)
import json, os, sys
import numpy as np
from scipy.spatial import cKDTree
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union
from shapely.prepared import prep
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dsm_sample import ROOT, DSM

src = sys.argv[1]
CITY = os.path.join(ROOT, 'map', 'nihonbashi-city.json')
D = json.load(open(CITY))
KEEP = prep(Polygon(D['area']).buffer(5))
RW = json.load(open(src))['rails']
for r in RW:
    P = np.array([[np.nan if v is None else v for v in p] for p in r['pts']], float)
    r['xz'], r['h'] = P[:, :2], P[:, 2]

# 駅の屋根を線路の面と取りちがえた所を外す: 線路の坂は急でも 3.5% なので、網全体で「低い点から 3.5% より急には上がれない」として上から押さえる
#  (新橋などホームの屋根が続く所で、点群の低い方が屋根(約16m)になっていた)
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
GRADE = 0.035
off = np.cumsum([0] + [len(r['h']) for r in RW]); N = off[-1]
ei, ej, ew = [], [], []
for k, r in enumerate(RW):
    seg = np.hypot(*np.diff(r['xz'], axis=0).T)
    ii = np.arange(off[k], off[k + 1] - 1); ei += list(ii); ej += list(ii + 1); ew += list(seg * GRADE + 1e-6)
ends = {}
for k, r in enumerate(RW):
    for e, nid in enumerate(r['ends']): ends.setdefault(nid, []).append(off[k] if e == 0 else off[k + 1] - 1)
for v in ends.values():
    for a_ in v[1:]: ei.append(v[0]); ej.append(a_); ew.append(1e-6)
H0 = np.concatenate([r['h'] for r in RW]); ok = ~np.isnan(H0)
src_i = np.full(ok.sum(), N); src_j = np.nonzero(ok)[0]; src_w = H0[ok] + 1e-6
G = coo_matrix((np.r_[ew, ew, src_w], (np.r_[ei, ej, src_i], np.r_[ej, ei, src_j])), shape=(N + 1, N + 1)).tocsr()
env = dijkstra(G, directed=True, indices=N)[:N]
bad = ok & (H0 - env > 1.0)
print(f'屋根などで高すぎた点 {bad.sum()} / {ok.sum()} を見えない所として、となりの線路か前後からつなぐ')
newH = np.where(ok & ~bad, np.minimum(H0, env), np.nan)
# 見えない所: 12m 以内に別の線路の見えている点があり、高さが 1.5m 以内なら合わせる(上下 2段の所で段をまたがない)
XZ = np.concatenate([r['xz'] for r in RW]); OWN = np.concatenate([np.full(len(r['h']), k) for k, r in enumerate(RW)])
seen = newH.copy(); good = np.nonzero(~np.isnan(seen))[0]; tg = cKDTree(XZ[good])
# 線路の網の上で、見えている点の間をなめらかにつなぐ(線 1本なら直線。駅で線が切れていても、つながる先の線から決まる)
from scipy.sparse.linalg import spsolve
from scipy.sparse.csgraph import connected_components
W = coo_matrix((np.r_[ew, ew] * 0 + 1.0, (np.r_[ei, ej], np.r_[ej, ei])), shape=(N, N)).tocsr()
_, comp = connected_components(W, directed=False)
has = np.zeros(comp.max() + 1, bool); has[comp[~np.isnan(newH)]] = True
U_ = np.nonzero(bad & has[comp])[0]
if len(U_):
    deg = np.asarray(W.sum(1)).ravel(); idx = -np.ones(N, int); idx[U_] = np.arange(len(U_))
    Wu = W[U_]; A = -Wu[:, U_]; A.setdiag(deg[U_]); kn = np.nonzero(idx < 0)[0]
    rhs = Wu[:, kn] @ np.nan_to_num(newH[kn])
    newH[U_] = spsolve(A.tocsc(), rhs)
for q in np.nonzero(bad)[0]:
    v = np.array([seen[good[j]] for j in tg.query_ball_point(XZ[q], 12.0) if OWN[good[j]] != OWN[q]])
    if len(v) and not np.isnan(newH[q]):
        w = v[np.argmin(np.abs(v - newH[q]))]
        if abs(w - newH[q]) < 1.5: newH[q] = float(w)   # 別の段の線路には合わせない
    elif len(v): newH[q] = float(np.median(v))
for k, r in enumerate(RW): r['h'] = newH[off[k]:off[k + 1]]

# つなぎ目: 同じ OSM の点でつながる線どうしは高さを平均
FADE = 15
node_h = {}
for r in RW:
    for k, nid in enumerate(r['ends']):
        v = r['h'][0 if k == 0 else -1]
        if not np.isnan(v): node_h.setdefault(nid, []).append(v)
for r in RW:
    h = r['h']; n = len(h)
    if np.all(np.isnan(h)): continue
    for k, nid in enumerate(r['ends']):
        hs = node_h.get(nid, [])
        if len(hs) < 2: continue
        j0 = 0 if k == 0 else n - 1
        dv = float(np.mean(hs)) - h[j0]
        for m in range(min(FADE, n)):
            j = j0 + m if k == 0 else j0 - m
            h[j] += dv * (1 - m / FADE)

# となり合う線路の高さをそろえる: 5m 以内の別の線路の点で、高さの差が 1.2m より小さいものと平均(測り方のゆれで間に段ができないように)
allxz = np.concatenate([r['xz'] for r in RW]); own = np.concatenate([np.full(len(r['xz']), i) for i, r in enumerate(RW)])
tr = cKDTree(allxz)
for _ in range(2):
    allh = np.concatenate([r['h'] for r in RW]); newh = allh.copy()
    for q, nb in enumerate(tr.query_ball_point(allxz, 5.0)):
        if np.isnan(allh[q]): continue
        v = [allh[j] for j in nb if own[j] != own[q] and not np.isnan(allh[j]) and abs(allh[j] - allh[q]) < 1.2]
        if v: newh[q] = (allh[q] + np.mean(v)) / 2
    k = 0
    for r in RW: r['h'] = newh[k:k + len(r['h'])]; k += len(r['h'])

rails = []
for r in RW:
    h = r['h']
    if np.all(np.isnan(h)): continue
    run = []
    for j in range(len(h) + 1):
        if j < len(h) and not np.isnan(h[j]) and KEEP.contains(Point(*r['xz'][j])):
            run.append(j); continue
        if len(run) >= 2:
            rails.append({'pts': [[round(float(r['xz'][q, 0]), 2), round(float(r['xz'][q, 1]), 2)] for q in run],
                          'h': round(float(np.median(h[run])), 2), 'hs': [round(float(h[q]), 2) for q in run], 'kind': r['kind']})
        run = []
D['rails'] = rails
n_via = len(D.get('viaducts', [])); D['viaducts'] = []

# 並んだ線路のすき間を板で埋める(高さは近い線路の点から。高さのちがう線路の間は埋めない)
#  すき間の候補は幅 40m まで。点群の高さ(低い方)がまわりの線路とそろう所(±1.5m)と、駅の屋根の下(点群で見えない)だけを埋める
d = DSM(sys.argv[2]) if len(sys.argv) > 2 else None
ROOFS = prep(unary_union([Polygon(r['o']).buffer(1.5) for r in D.get('stationRoofs', [])]))
el = [r for r in rails if min(r['hs']) > 3]
U = unary_union([LineString(r['pts']).buffer(2.3, cap_style=2) for r in el])
gap = U.buffer(20, join_style=2).buffer(-20, join_style=2).difference(U).buffer(0.3, join_style=2).intersection(U.buffer(20, join_style=2))
RP = np.array([p for r in el for p in r['pts']]); RH = np.array([y for r in el for y in r['hs']]); KD = cKDTree(RP)
fill = []
for g in getattr(gap, 'geoms', [gap]):
    if g.area < 4: continue
    g = g.simplify(0.3)
    for t in getattr(constrained_delaunay_triangles(g), 'geoms', []):
        c = list(t.exterior.coords)[:3]
        _, ix = KD.query(c); ys = RH[ix]
        if ys.max() - ys.min() > 1.5: continue
        if d is not None and not ROOFS.contains(Point(*np.mean(c, 0))):
            # 点群で確かめる: 三角形の中の 4点の標高(低い方)と、いちばん近い線路の点の標高(低い方)を比べる。そろっていれば高架の面が続いている
            cx, cz = np.mean(c, 0)
            qx = np.array([cx] + [(cx + q[0]) / 2 for q in c]); qz = np.array([cz] + [(cz + q[1]) / 2 for q in c])
            sm = d.sample(qx, qz); el_in = sm['low'] + sm['ground']
            rp = RP[ix]; sr = d.sample(rp[:, 0], rp[:, 1]); el_rail = np.nanmedian(sr['low'] + sr['ground'])
            if np.isnan(el_rail) or np.sum(np.abs(el_in - el_rail) < 1.5) < 3: continue
        fill.append([v for (x, z), y in zip(c, ys) for v in (round(x, 2), round(float(y), 2), round(z, 2))])
D['railFill'] = fill
# 当たり判定: れんがの高架の足元
brick = unary_union([LineString(r['pts']).buffer(2.6, cap_style=2) for r in rails if r['kind'] == 'brick' and max(r['hs']) > 3]).buffer(1.5).buffer(-1.5)
D['railBlocks'] = [{'o': [[round(x, 1), round(z, 1)] for x, z in list(g.exterior.coords)[:-1]], 'h': [[[round(x, 1), round(z, 1)] for x, z in list(i.coords)[:-1]] for i in g.interiors]}
                   for g in getattr(brick, 'geoms', [brick]) if g.area > 20]
json.dump(D, open(CITY, 'w'), ensure_ascii=False, separators=(',', ':'))
hs = np.concatenate([r['hs'] for r in rails])
print(f'線路 {len(rails)} 本(れんが {sum(r["kind"] == "brick" for r in rails)}), 高さ {hs.min():.1f}〜{hs.max():.1f}m, すき間の板 {len(fill)} 三角形, '
      f'れんがの足元 {len(D["railBlocks"])}, 古い高架 {n_via} 個を外した')
