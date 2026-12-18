# TOKYO(nihonbashi): ゼブラゾーン(導流帯)を 0.25m の点群の格子(反射の強さ)から見つける
# 使い方: python3 -I zebras25.py <0.25m の格子のフォルダ> <roads_game.json(plateau_roads.py)>
#  反射の強さを、ゲームの座標の 1 枚の絵(0.25m)として 300m 四方ずつ読み、絵として形を見る:
#   1. 路面の明るさ(41 マス = 10m のまわりの中央値)の 1.6 倍より明るい所 = 白いペンキ
#   2. 白い形を 2 通りで細長い「縞」に分ける
#      a. ばらばらの白い形(面積 0.2〜25m²)で、細長い(長さ 0.6〜12m)もの
#      b. 白い形を細い線にして(外枠とつながったくしの形のゼブラ)、分かれ目で切ったまっすぐなかけら
#   3. 縞が道の向きに対して斜め(20〜75°)のものだけ(横断歩道のしまは道と平行、停止線は直角)
#   4. 同じ向き(15° 以内)の斜めの縞が、0.9〜4.5m おきに 8 本以上ならぶ所をゼブラゾーンとする(面積 8m² 以上、点のあるマスが 35% 以上)
#  形: 縞を囲む凸多角形を、車道・交差部・島(道路データ)の面で切ったもの。縞の向き・間隔も出す
#  map/nihonbashi-city.json の zebras = [{o: [[x, z], ...], a: 縞の向き(atan2(dz, dx)), s: 間隔}, ...]
# 東京都 区部点群データ / 東京都 3D 都市モデル(CC BY 4.0)
import json, os, sys, math, collections
import numpy as np, cv2
from scipy.spatial import cKDTree
from scipy import ndimage as ndi
from shapely.geometry import Polygon, MultiPoint
from shapely.ops import unary_union
from shapely.strtree import STRtree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dsm_sample import ROOT
from int25 import G25
CITY = os.path.join(ROOT, 'map', 'nihonbashi-city.json')
D = json.load(open(CITY)); G = G25(sys.argv[1]); RJ = json.load(open(sys.argv[2]))
S = 0.25
AREA = Polygon(D['area'])
road_polys = [Polygon([(q[0], q[2]) for q in o['p']]).buffer(0) for o in RJ if o['k'] in ('T1000', 'T1020', 'A3000')]
road_polys = [p for p in road_polys if p.is_valid and not p.is_empty]
RT = STRtree(road_polys)
P = []; T = []
for r in D['roads']:
    p = np.array(r['pts'], float)
    for a, b in zip(p, p[1:]):
        L = np.linalg.norm(b - a)
        if L < 0.5: continue
        t = (b - a) / L
        for s in np.arange(0, L, 2): P.append(a + t * s); T.append(math.atan2(t[1], t[0]))
KD = cKDTree(np.array(P)); T = np.array(T)
ad = lambda a, b: abs(((a - b) + math.pi / 2) % math.pi - math.pi / 2)
def stripes_in_tile(x0, z0, x1, z1):
    W, H = int((x1 - x0) / S), int((z1 - z0) / S)
    X, Z = np.meshgrid(x0 + (np.arange(W) + 0.5) * S, z0 + (np.arange(H) + 0.5) * S)
    I = G.sample(X, Z).reshape(H, W)
    if (I > 0).mean() < 0.05: return []
    car = np.zeros((H, W), np.uint8)
    for k in RT.query(Polygon([(x0, z0), (x1, z0), (x1, z1), (x0, z1)])):
        pg = road_polys[k]
        for g in getattr(pg, 'geoms', [pg]):
            if g.geom_type != 'Polygon': continue
            cv2.fillPoly(car, [np.array([((x - x0) / S, (z - z0) / S) for x, z in g.exterior.coords], np.int32)], 1)
    near = cv2.dilate(car, np.ones((13, 13), np.uint8))
    m = (I > 0).astype(np.float32)
    num = cv2.GaussianBlur(I * m, (0, 0), 0.6); den = cv2.GaussianBlur(m, (0, 0), 0.6)
    F = np.where(den > 0.2, num / np.maximum(den, 1e-3), 0)
    I8 = np.clip(F / 16, 0, 255).astype(np.uint8)
    R = I8 / (cv2.medianBlur(I8, 41).astype(np.float32) + 1)
    Bw = ((R > 1.6) & (near > 0) & (den > 0.2)).astype(np.uint8)
    out = []
    def add(xs, ys):
        if len(xs) < 3: return
        c = np.cov(np.vstack([xs, ys])); ev, evec = np.linalg.eigh(c)
        if ev[1] <= 0: return
        Lm = 4 * math.sqrt(ev[1]) * S
        if math.sqrt(max(ev[0], 0) / ev[1]) > 0.5 or not (0.6 <= Lm <= 12): return
        ang = math.atan2(evec[1, 1], evec[0, 1]); cx, cz = x0 + xs.mean() * S, z0 + ys.mean() * S
        _, k = KD.query([cx, cz])
        if not (math.radians(20) < ad(ang, T[k]) < math.radians(75)): return
        out.append((cx, cz, ang, np.column_stack([x0 + xs * S, z0 + ys * S])))
    n, lab, st, _ = cv2.connectedComponentsWithStats(Bw, 8)
    for i in range(1, n):
        if 3 <= st[i, 4] <= 400:
            ys, xs = np.nonzero(lab[st[i, 1]:st[i, 1] + st[i, 3], st[i, 0]:st[i, 0] + st[i, 2]] == i); add(xs + st[i, 0], ys + st[i, 1])
    Bc = cv2.morphologyEx(Bw * 255, cv2.MORPH_CLOSE, np.ones((2, 2), np.uint8))
    sk = cv2.ximgproc.thinning(Bc) > 0
    nb = ndi.convolve(sk.astype(np.uint8), np.ones((3, 3)), mode='constant') - 1
    br = cv2.dilate((sk & (nb >= 3)).astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
    n, lab = cv2.connectedComponents((sk & ~br).astype(np.uint8), connectivity=8)
    for i, sl in enumerate(ndi.find_objects(lab), 1):
        if sl is None: continue
        ys, xs = np.nonzero(lab[sl] == i); add(xs + sl[1].start, ys + sl[0].start)
    return out
x0a, z0a, x1a, z1a = AREA.bounds; TILE, OV = 300, 30
allz = []
for tx in np.arange(x0a, x1a, TILE):
    for tz in np.arange(z0a, z1a, TILE):
        box = Polygon([(tx, tz), (tx + TILE, tz), (tx + TILE, tz + TILE), (tx, tz + TILE)])
        if not box.intersects(AREA): continue
        st_ = stripes_in_tile(tx - OV, tz - OV, tx + TILE + OV, tz + TILE + OV)
        if len(st_) < 4: continue
        Bp = np.array([[s[0], s[1]] for s in st_]); bt = cKDTree(Bp)
        adj = collections.defaultdict(list)
        for i, j in bt.query_pairs(4.5):
            a, b = st_[i], st_[j]
            if math.hypot(a[0] - b[0], a[1] - b[1]) < 0.9 or ad(a[2], b[2]) > math.radians(15): continue
            if ad(math.atan2(b[1] - a[1], b[0] - a[0]), a[2]) < math.radians(25): continue
            adj[i].append(j); adj[j].append(i)
        seen = set()
        for i in range(len(st_)):
            if i in seen or i not in adj: continue
            stk = [i]; comp = []
            while stk:
                u = stk.pop()
                if u in seen: continue
                seen.add(u); comp.append(u); stk += adj[u]
            if len(comp) < 4: continue
            cx = np.mean([st_[u][0] for u in comp]); cz = np.mean([st_[u][1] for u in comp])
            if not (tx <= cx < tx + TILE and tz <= cz < tz + TILE): continue   # 重なりの所は、真ん中のある四角が受け持つ
            hull = MultiPoint(np.vstack([st_[u][3] for u in comp])).convex_hull.buffer(0.2)
            road = unary_union([road_polys[k] for k in RT.query(hull)]) if len(RT.query(hull)) else None
            if road is None: continue
            zp = hull.intersection(road.buffer(0.3))
            if zp.is_empty or zp.area < 4: continue
            if zp.geom_type != 'Polygon': zp = max(getattr(zp, 'geoms', [zp]), key=lambda g: g.area if g.geom_type == 'Polygon' else 0)
            if zp.geom_type != 'Polygon' or zp.area < 4: continue
            # 点がまばらな所(高架の下など)の見まちがいを外す: 形の中で点のあるマスが 35% 以上
            bx0, bz0, bx1, bz1 = zp.bounds; gx, gz = np.meshgrid(np.arange(bx0, bx1, 0.5), np.arange(bz0, bz1, 0.5))
            from shapely import contains_xy
            inn = contains_xy(zp, gx.ravel(), gz.ravel())
            if inn.sum() < 8 or (G.sample(gx.ravel()[inn], gz.ravel()[inn]) > 0).mean() < 0.35: continue
            if len(comp) < 8 or zp.area < 8: continue
            angs = [st_[u][2] for u in comp]; a = 0.5 * math.atan2(np.mean(np.sin(2 * np.array(angs))), np.mean(np.cos(2 * np.array(angs))))
            # 間隔: 縞の法線の向きに並べた位置の差の中央値
            nrm = np.array([-math.sin(a), math.cos(a)]); pos = np.sort([np.dot([st_[u][0], st_[u][1]], nrm) for u in comp]); dd = np.diff(pos); dd = dd[dd > 0.6]
            sp = float(np.clip(np.median(dd), 1.0, 3.5)) if len(dd) else 2.0
            allz.append({'o': [[round(x, 2), round(z, 2)] for x, z in zp.simplify(0.2).exterior.coords[:-1]], 'a': round(a, 4), 's': round(sp, 2), 'n': len(comp)})
D['zebras'] = allz
json.dump(D, open(CITY, 'w'), ensure_ascii=False, separators=(',', ':'))
print('ゼブラゾーン', len(allz))
