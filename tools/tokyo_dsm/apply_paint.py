# TOKYO(nihonbashi): ユーザーが画面で指定した塗り・線(ゲームの座標)を地図に入れる
#  塗り: 赤 = アスファルト、黄緑 = 濃い草地 → map/nihonbashi-city.json の paintPolys [{k, o}](あとの指定ほど上に重なる)
#  水色の線: その線にかかる駐車場など(parking)のふちがギザギザ(シャギー)なので、線にそって左右の幅をならした
#           なめらかな帯に置き直す(幅は今の形の左右の幅を前後 ±30m の中央値でならしたもの)
# 使い方: python3 -I apply_paint.py <指定の json>(例 paint_20261218.json。[{i, c, t, pts}])。同じ番号の指定は入れ直す
import json, os, sys
import numpy as np
from scipy.ndimage import median_filter, gaussian_filter1d
from shapely.geometry import LineString, Polygon, Point
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dsm_sample import ROOT

CITY = os.path.join(ROOT, 'map', 'nihonbashi-city.json')
D = json.load(open(CITY)); JOBS = json.load(open(sys.argv[1])); tag = os.path.basename(sys.argv[1])
KIND = {'赤': 'asphalt', '黄緑': 'grass'}
D['paintPolys'] = [p for p in D.get('paintPolys', []) if p.get('src') != tag]
for j in JOBS:
    if j['t'] == '塗り':
        D['paintPolys'].append({'k': KIND[j['c']], 'o': j['pts'], 'src': tag, 'i': j['i']})
        print(f"  {j['i']}: {KIND[j['c']]} {Polygon(j['pts']).area:.0f}m²")
    elif j['t'] == '線' and j['c'] == '水色':
        B = LineString(j['pts']); S = np.arange(0, B.length + 0.01, 2.0)
        for pk in D['parking']:
            P = Polygon(pk['o']).buffer(0)
            if P.distance(B) > 1: continue
            Q = np.array([B.interpolate(s).coords[0] for s in S]); Tg = np.gradient(Q, axis=0); Tg /= np.linalg.norm(Tg, axis=1, keepdims=True)
            Nn = np.c_[-Tg[:, 1], Tg[:, 0]]; OFF = np.arange(-30, 30.01, 0.5)
            L, R = np.full(len(S), np.nan), np.full(len(S), np.nan)
            for k in range(len(S)):
                ins = [o for o in OFF if P.contains(Point(*(Q[k] + Nn[k] * o)))]
                if ins: L[k], R[k] = min(ins), max(ins)
            ok = ~np.isnan(L)
            L = gaussian_filter1d(median_filter(np.interp(S, S[ok], L[ok]), 31, mode='nearest'), 4, mode='nearest')
            R = gaussian_filter1d(median_filter(np.interp(S, S[ok], R[ok]), 31, mode='nearest'), 4, mode='nearest')
            ring = [list(map(lambda v: round(float(v), 2), q)) for q in list(Q + Nn * R[:, None]) + list((Q + Nn * L[:, None])[::-1])]
            print(f"  {j['i']}: 駐車場 {P.area:.0f}m²(角 {len(pk['o'])})を なめらかな帯 {Polygon(ring).area:.0f}m² に")
            pk['o'] = ring; pk['h'] = []
# 写真(航空写真)に合わせる: 皇居前広場のように、塗った草地のまわりの広場は砂利(明るいグレー)、草地には松を散らす
#  砂利: 塗った草地をまとめた外形(凸包)の中で、公園(皇居外苑)の中・草地の外の所。いちばん下に敷く
#  松: 草地の中に 9m おき(少しずらす)。paintTrees(街路樹と同じ木の絵)
lawns = [Polygon(p['o']).buffer(0) for p in D['paintPolys'] if p.get('src') == tag and p['k'] == 'grass']
D['paintTrees'] = [q for q in D.get('paintTrees', []) if len(q) < 3 or q[2] != tag]
if lawns:
    from shapely.ops import unary_union
    LW = unary_union(lawns); hull = LW.convex_hull
    park = unary_union([Polygon(pk['o']).buffer(0) for pk in D['parks'] if Polygon(pk['o']).buffer(0).intersects(hull)])
    # 道路(車道と歩道)の上には敷かない(ゲームの道路の幅: 車線 × LANE、片側 1車線の対面は 4.5m)
    LANE = 3.25
    RD = unary_union([LineString(r['pts']).buffer((4.5 if r['lanes'] == 1 and not r['oneway'] else r['lanes'] * LANE) / 2 + 0.3 + max(r.get('sw') or [0]), cap_style=2)
                      for r in D['roads'] if len(r['pts']) > 1 and LineString(r['pts']).intersects(hull)])
    gravel = hull.intersection(park).difference(LW).difference(RD)
    # 南の楠木正成像のあたり(水色の線の帯の内側)は、写真では砂利でなく松の草地: 帯と、そこにかかる砂利をまとめた外形の中を草地にする
    BAND = [Polygon(pk['o']).buffer(0) for pk in D['parking'] for j in JOBS if j['t'] == '線' and Polygon(pk['o']).buffer(0).distance(LineString(j['pts'])) < 1]
    south = None
    if BAND:
        bd = unary_union(BAND)
        near = [g for g in getattr(gravel, 'geoms', [gravel]) if g.distance(bd) < 30]
        if near:
            south = unary_union(near + [bd]).convex_hull.intersection(park).difference(bd).difference(RD)
            gravel = gravel.difference(south)
            for g in getattr(south, 'geoms', [south]):
                if g.geom_type == 'Polygon' and g.area > 200:
                    D['paintPolys'].insert(0, {'k': 'grass', 'o': [[round(x, 2), round(z, 2)] for x, z in list(g.exterior.coords)[:-1]], 'src': tag})
            LW = unary_union([LW, south])
    n = 0
    for g in getattr(gravel, 'geoms', [gravel]):
        if g.geom_type != 'Polygon' or g.area < 200: continue
        D['paintPolys'].insert(0, {'k': 'gravel', 'o': [[round(x, 2), round(z, 2)] for x, z in list(g.exterior.coords)[:-1]],
                                   'h': [[[round(x, 2), round(z, 2)] for x, z in list(r.coords)[:-1]] for r in g.interiors], 'src': tag}); n += 1
    rng = np.random.default_rng(7); x0, z0, x1, z1 = LW.bounds; tr = []
    for x in np.arange(x0, x1, 9.0):
        for z in np.arange(z0, z1, 9.0):
            q = (x + rng.uniform(-3, 3), z + rng.uniform(-3, 3))
            if LW.buffer(-2).contains(Point(q)): tr.append([round(q[0], 1), round(q[1], 1), tag])
    D['paintTrees'] += tr
    print(f'  写真に合わせて: 砂利の広場 {n} 面 {gravel.area:.0f}m²、草地の松 {len(tr)} 本')
json.dump(D, open(CITY, 'w'), ensure_ascii=False, separators=(',', ':'))
