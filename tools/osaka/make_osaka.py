"""大阪 阪神高速1号環状線: コースのデータ map/osaka-course.json を作る。
道: OpenStreetMap(利用者からもらった map*.osm 7 枚)の ref=1 の道をたどり、時計回りの 1 周(約 10.3km)を作る。3m おきの点。
    高さは OSM の layer(2→12m、3→15m、4→19m)を長くならした高架の高さ。車線数(lanes)も点ごとに。
分岐・降り口・登り口: OpenStreetMap の環状線につながる高速の道。降り口・登り口は地面まで、ほかの路線への分岐は 200m で通行止め。
地面の道: PLATEAU 道路(tran)の道の形。
緑地: OpenStreetMap の公園・庭・芝生(明るい緑)と林・森(濃い緑)。
川: OpenStreetMap の水面(natural=water の輪と、multipolygon の外周)をまとめた形。地面より 6m 下に描く(js/osaka-map.js)。
建物: PLATEAU 大阪市 2025 の建物(bldg、3 次メッシュ 18 枚)から、高架より高い建物(16m 以上)と、コースから 150m 以内・コースの南東(天王寺のあたり)の低い建物(3m 以上)の足もとの形と高さ。
python3 tools/osaka/make_osaka.py <osm と gml のあるフォルダ…>
"""
import sys, json, math, re, glob, collections, heapq
from pathlib import Path
import numpy as np
import xml.etree.ElementTree as ET
ROOT = Path(__file__).resolve().parents[2]; OUT = ROOT / 'map/osaka-course.json'
DIRS = sys.argv[1:] or ['/mnt/user-data/attachments/0561a10a-9173-57c4-885b-5a9b3770069e', '/mnt/user-data/uploads']
lat0, lon0 = 34.6745, 135.5045   # 環状線のまん中あたり
KX = math.cos(math.radians(lat0)) * 111320.0; KZ = 110574.0
toXZ = lambda lon, lat: ((lon - lon0) * KX, -(lat - lat0) * KZ)

# ---- 道 ----
osm = [f for d in DIRS for f in glob.glob(d + '/*.osm')]
def isOsaka(root):   # 大阪のファイルか(範囲 bounds があればそれで、Overpass の書き出しのように無ければ最初の点で見る)
    b = root.find('bounds')
    if b is not None: return 34.6 < float(b.get('minlat')) < 34.75 and 135.45 < float(b.get('minlon')) < 135.55
    n = root.find('node')
    return n is not None and 34.55 < float(n.get('lat')) < 34.8 and 135.4 < float(n.get('lon')) < 135.6
N, W = {}, {}
for f in osm:
    root = ET.parse(f).getroot()
    if not isOsaka(root): continue   # 大阪のファイルだけ
    for e in root:
        if e.tag == 'node': N[e.get('id')] = (float(e.get('lon')), float(e.get('lat')))
        elif e.tag == 'way':
            t = {c.get('k'): c.get('v') for c in e if c.tag == 'tag'}
            if t.get('ref') == '1' and t.get('highway', '').startswith('motorway'): W[e.get('id')] = ([c.get('ref') for c in e if c.tag == 'nd'], t)
xy = lambda n: toXZ(*N[n])
G = collections.defaultdict(list); wayOf = {}
for k, (nd, t) in W.items():
    for a, b in zip(nd, nd[1:]):
        if a in N and b in N: G[a].append(b); wayOf[(a, b)] = k
s = max((n for n in G if 135.50 < N[n][0] < 135.505), key=lambda n: N[n][1])   # 北の辺のまん中
dist, prev, pq = {}, {}, []
for b in G[s]: dist[b] = math.dist(xy(s), xy(b)); prev[b] = s; heapq.heappush(pq, (dist[b], b))
while pq:   # s へ戻るいちばん短い道 = 環状線の 1 周
    dd, u = heapq.heappop(pq)
    if u == s: break
    if dd > dist.get(u, 1e18): continue
    for v in G[u]:
        nd_ = dd + math.dist(xy(u), xy(v))
        if nd_ < dist.get(v, 1e18): dist[v] = nd_; prev[v] = u; heapq.heappush(pq, (nd_, v))
path = [s]; u = prev[s]
while u != s: path.append(u); u = prev[u]
path.reverse()
P = np.array([xy(n) for n in path]); E = [W[wayOf[(path[i], path[(i + 1) % len(path)])]][1] for i in range(len(path))]
lay = np.array([float(t.get('layer', 2)) for t in E]); lanes = np.array([float(t.get('lanes', 2)) for t in E])
seg = np.hypot(*(np.roll(P, -1, 0) - P).T); s0 = np.concatenate([[0], np.cumsum(seg)]); L = s0[-1]
print('1 周', round(L), 'm', len(path), '点')
# 3m おきに取り直す(閉じた輪)
M = int(round(L / 3)); ss = np.arange(M) * L / M
Pc = np.vstack([P, P[:1]])
x = np.interp(ss, s0, Pc[:, 0]); z = np.interp(ss, s0, Pc[:, 1])
idx = np.searchsorted(s0, ss, side='right') - 1
ly = lay[idx]; ln = lanes[idx]
def ring_smooth(a, w):
    k = np.ones(2 * w + 1) / (2 * w + 1); return np.convolve(np.concatenate([a[-w:], a, a[:w]]), k, 'valid')
for _ in range(3): x, z = ring_smooth(x, 2), ring_smooth(z, 2)   # 折れ線の角をならす
LAYER_Y = lambda l: float(np.interp(l, [1, 2, 3, 4], [7, 12, 17, 22]))   # 高架の段(OpenStreetMap の layer)→ 高さ。段ごとに 5m(上下に重なる高架の間を車が通れる)
y = ring_smooth(ring_smooth(np.array([LAYER_Y(v) for v in ly]), 40), 40)   # 高さは ±120m でならす(ゆるい上り下り)
ln = np.clip(ring_smooth(ring_smooth(ln, 15), 15), 2, 4)   # 合流・分岐の太い所も最大 4 車線ぶん
route = [[round(a, 2), round(b, 2), round(c, 2)] for a, b, c in zip(x, y, z)]

# ---- 分岐・降り口・登り口 ----
# 環状線の点から出る/入る高速の道(motorway・motorway_link)をたどる。
# 地面の道(高速でない道)に着く道 = 降り口・登り口: 地面(高さ 0)まで全部作る。
# それ以外(ほかの路線): 地図の端まで作り、端で赤い三角コーンの通行止め(js/osaka-map.js)。高さは OpenStreetMap の段(layer)。
def make_spurs(path, rx, ry, rz, rln):
    from shapely.geometry import LineString as LS, Point
    import scipy.sparse as sp, scipy.sparse.linalg as spl
    AW = {}
    for f in osm:
        root = ET.parse(f).getroot()
        if not isOsaka(root): continue
        for e in root:
            if e.tag == 'way':
                t = {c.get('k'): c.get('v') for c in e if c.tag == 'tag'}
                if 'highway' in t: AW[e.get('id')] = ([c.get('ref') for c in e if c.tag == 'nd'], t)
    ground = collections.Counter(n for nd, t in AW.values() if not t['highway'].startswith('motorway') for n in nd)
    ring = set(path); ringE = set(zip(path, path[1:] + path[:1]))
    fw, bw = collections.defaultdict(list), collections.defaultdict(list)
    for k, (nd, t) in AW.items():
        if not t['highway'].startswith('motorway'): continue
        for a, b in zip(nd, nd[1:]):
            if (a, b) in ringE or a not in N or b not in N: continue
            fw[a].append((b, t)); bw[b].append((a, t))
    seen = set()
    BX = (min(rx) - 1440, max(rx) + 1440, min(rz) - 1440, max(rz) + 1440)
    inMap = lambda p: BX[0] < p[0] < BX[1] and BX[2] < p[1] < BX[3]
    def grow(n, adj, d0):   # n から先の道を枝分かれごとの区間に分ける
        out = []
        for b, t in adj.get(n, []):
            if (n, b) in seen or (b, n) in seen: continue
            seg, tags, d, cur = [n], [], d0, n
            while True:
                seen.add((cur, b)); d += math.dist(xy(cur), xy(b)); seg.append(b); tags.append(t); cur = b
                if b in ring: end = 'ring'; kids = []; break
                if t['highway'] == 'motorway_link' and ground[b]: end = 'ground'; kids = []; break
                nx = [(c, tt) for c, tt in adj.get(b, []) if (b, c) not in seen and (c, b) not in seen]
                if not nx or not inMap(xy(b)): end = 'cone'; kids = []; break   # データの終わり・地図の端
                if len(nx) > 1: end = 'fork'; kids = grow(b, adj, d); break
                b, t = nx[0]
            out.append({'n': seg, 't': tags, 'd0': d0, 'end': end, 'kids': kids})
        return out
    roots = []
    for n in path: roots += grow(n, fw, 0) + grow(n, bw, 0)
    def toGround(s): s['g'] = s['end'] == 'ground' or any([toGround(k) for k in s['kids']]); return s['g']
    for r in roots: toGround(r)
    loop = LS([(a, c) for a, c in zip(rx, rz)] + [(rx[0], rz[0])])
    loopHalf = lambda i: rln[i] * 3.5 / 2 + 1
    def nearestLoop(px, pz):
        i = int(np.argmin((rx - px) ** 2 + (rz - pz) ** 2)); return i, math.hypot(rx[i] - px, rz[i] - pz)
    segs = []
    def flat(s, attached):
        P = [xy(q) for q in s['n']]
        lanes = [float(t.get('lanes', 1 if t['highway'] == 'motorway_link' else 2)) for t in s['t']]
        # 3m おきに取り直す
        cum = np.concatenate([[0], np.cumsum([math.dist(a, b) for a, b in zip(P, P[1:])])]); Ls = cum[-1]
        if Ls < 1: return
        m = max(2, int(round(Ls / 3)) + 1); ss = np.linspace(0, Ls, m)
        xs = np.interp(ss, cum, [p[0] for p in P]); zs = np.interp(ss, cum, [p[1] for p in P])
        li = np.array([lanes[min(len(lanes) - 1, int(np.searchsorted(cum, v, side='right') - 1))] for v in ss])
        lays = [float(t.get('layer', 0 if t['highway'] == 'motorway_link' else 2)) for t in s['t']]
        lyp = np.array([lays[min(len(lays) - 1, int(np.searchsorted(cum, v, side='right') - 1))] for v in ss])
        dd = s['d0'] + ss
        # 環状線のすぐ横を並んで走る所は、路面が重ならないよう外へずらす(分かれ始めの 70m で少しずつ離れる)
        tail = (Ls - ss) if s['end'] == 'ring' else np.full(len(ss), 1e9)
        nx_, nz_ = xs.copy(), zs.copy()
        for k in range(len(xs)):
            if min(dd[k], tail[k]) > 300: continue   # 分かれ目の近くだけ(遠くで環状線と交差する所はずらさない)
            i, d = nearestLoop(xs[k], zs[k])
            tx, tz = rx[(i + 1) % len(rx)] - rx[i - 1], rz[(i + 1) % len(rz)] - rz[i - 1]; tl = math.hypot(tx, tz) or 1
            nxv, nzv = tz / tl, -tx / tl; side = np.sign((xs[k] - rx[i]) * nxv + (zs[k] - rz[i]) * nzv) or 1
            clear = loopHalf(i) + min(3, li[k]) * 1.75 + 1 + 0.5
            u = min(1, min(dd[k], tail[k]) / 70); target = clear * u * u * (3 - 2 * u)
            lat = (xs[k] - rx[i]) * nxv + (zs[k] - rz[i]) * nzv
            if abs(lat) < target: nx_[k] += (side * target - lat) * nxv; nz_[k] += (side * target - lat) * nzv
        for _ in range(3):
            nx_[1:-1] = (nx_[:-2] + nx_[1:-1] + nx_[2:]) / 3; nz_[1:-1] = (nz_[:-2] + nz_[1:-1] + nz_[2:]) / 3
        xs, zs = nx_, nz_
        end = s['end']
        seg = {'x': xs, 'z': zs, 'ln': np.clip(li, 1, 3), 'end': end, 'pin': {}, 'id': len(segs), 'lay': lyp, 'g': s['g']}
        # 環状線と重なっている所は環状線と同じ高さ(初めから続けて重なっている間、と、終わりが環状線に着く所)
        def pinFrom(order):
            for k in order:
                i, d = nearestLoop(xs[k], zs[k])
                if d < loopHalf(i) + seg['ln'][k] * 1.75 + 1 - 0.3: seg['pin'][k] = ry[i]   # 路面が重なっている間
                else: break
        if attached: pinFrom(range(len(xs)))
        if s['end'] == 'ring': pinFrom(range(len(xs) - 1, -1, -1))
        if s['end'] == 'ground': seg['pin'][len(xs) - 1] = 0.0
        segs.append(seg); s['seg'] = seg
        stillAttached = attached and (len(xs) - 1) in seg['pin']
        for k in s['kids']: flat(k, stillAttached)
    for r in roots: flat(r, True)
    # 高さ: 決まった点(環状線と重なる所・地面に着く所)の間を、なめらかにつなぐ(区間どうしは端の点でつながる)
    idx = {}; base = 0
    for g in segs: g['o'] = base; base += len(g['x'])
    nodeOf = {}
    for g in segs:
        for k in (0, len(g['x']) - 1):
            key = (round(g['x'][k], 1), round(g['z'][k], 1)); nodeOf.setdefault(key, []).append(g['o'] + k)
    rows = collections.defaultdict(set)
    for g in segs:
        for k in range(len(g['x']) - 1): rows[g['o'] + k].add(g['o'] + k + 1); rows[g['o'] + k + 1].add(g['o'] + k)
    for ids in nodeOf.values():
        for a in ids:
            for b in ids:
                if a != b: rows[a].add(b)
    pins = {g['o'] + k: v for g in segs for k, v in g['pin'].items()}
    WPULL = 0.0015   # 小さいほどなめらか(段が変わる所は約 70m かけて上り下り)
    segOf = np.zeros(base, dtype=int)
    for gi, g in enumerate(segs): segOf[g['o']:g['o'] + len(g['x'])] = gi
    def solve(pins):
        A = sp.lil_matrix((base, base)); rhs = np.zeros(base)
        for i in range(base):
            if i in pins: A[i, i] = 1; rhs[i] = pins[i]; continue
            nb = rows[i]; g = segs[segOf[i]]; k = i - g['o']; lv = g['lay'][k]
            for j in nb: A[i, j] = -1
            if lv >= 1 and not g['g']:   # 段の高さへゆるく寄せる
                A[i, i] = len(nb) + WPULL; rhs[i] = WPULL * LAYER_Y(lv)
            else:   # 地面へ降りる道・段の書いていない道: 決まった点の間をまっすぐな坂でつなぐ(ごく弱く近くの環状線の高さ)
                A[i, i] = len(nb) + 1e-4; rhs[i] = 1e-4 * ry[nearestLoop(g['x'][k], g['z'][k])[0]]
        return spl.spsolve(A.tocsr(), rhs)
    # 高架どうしが上下に交わる所は 5.5m あける(下の道の車が上の道の桁にぶつからない)。上の道を持ち上げる(環状線が上なら下の道を下げる)
    CLEAR = 5.5
    lines = [LS(list(zip(g['x'], g['z']))) for g in segs]
    loopLine = LS(list(zip(rx, rz)) + [(rx[0], rz[0])])
    cums = [np.concatenate([[0], np.cumsum(np.hypot(np.diff(g['x']), np.diff(g['z'])))]) for g in segs]
    lcum = np.concatenate([[0], np.cumsum(np.hypot(np.diff(np.append(rx, rx[0])), np.diff(np.append(rz, rz[0]))))])
    ryc = np.append(ry, ry[0])
    for it in range(4):
        Y = solve(pins); added = 0
        for a in range(len(segs)):
            ga = segs[a]
            others = [(None, loopLine)] + [(b, lines[b]) for b in range(a + 1, len(segs))]
            for b, lb in others:
                x_ = lines[a].intersection(lb)
                for pt in getattr(x_, 'geoms', [x_]):
                    if pt.is_empty or pt.geom_type != 'Point': continue
                    sa = lines[a].project(pt); ka = int(np.clip(np.searchsorted(cums[a], sa), 0, len(ga['x']) - 1))
                    ya = float(np.interp(sa, cums[a], Y[ga['o']:ga['o'] + len(ga['x'])]))
                    if b is None:
                        yb = float(np.interp(loopLine.project(pt), lcum, ryc)); gb = None
                    else:
                        gb = segs[b]; sb = lb.project(pt); kb = int(np.clip(np.searchsorted(cums[b], sb), 0, len(gb['x']) - 1))
                        yb = float(np.interp(sb, cums[b], Y[gb['o']:gb['o'] + len(gb['x'])]))
                    gap = abs(ya - yb)
                    if gap < 0.3 or gap >= CLEAR - 0.05: continue   # 同じ高さ(合流・分岐)か、もう十分あいている
                    if b is None:   # 相手は環状線(動かせない)
                        tgt = yb + CLEAR if ya > yb else yb - CLEAR
                        for k in range(max(0, ka - 2), min(len(ga['x']), ka + 3)): pins[ga['o'] + k] = max(0.0, tgt)
                    else:   # 上の道を持ち上げる
                        up, ku, yl = (ga, ka, yb) if ya > yb else (gb, kb, ya)
                        for k in range(max(0, ku - 2), min(len(up['x']), ku + 3)): pins[up['o'] + k] = yl + CLEAR
                    added += 1
        if not added: break
        print('高架の交わりで高さを直した所', added)
    Y = solve(pins)
    out = []
    for g in segs:
        yy = Y[g['o']:g['o'] + len(g['x'])]
        out.append({'p': [[round(a, 2), round(b, 2), round(c, 2)] for a, b, c in zip(g['x'], yy, g['z'])],
                    'ln': [round(float(v), 2) for v in g['ln']], 'end': g['end'], 'g': 1 if g['g'] else 0})   # g: 地面(下の道)へつながる道 = 降り口・登り口
    print('分岐・ランプ', len(out), '区間', collections.Counter(o['end'] for o in out), round(sum(math.dist(o['p'][i][::2], o['p'][i + 1][::2]) for o in out for i in range(len(o['p']) - 1))), 'm')
    return out

spurs = make_spurs(path, x, y, z, ln)
# 白線は本コース(環状線)から 200m 以内の所だけ(軽くするため・利用者の指示)。点ごとに 1/0
from shapely.geometry import LineString as _LS
_loopL = _LS(list(zip(x, z)) + [(x[0], z[0])])
from shapely.geometry import Point as _Pt
import edits as _ed, fork_smooth; fork_smooth.apply(spurs, _ed.FORK_SMOOTH)   # 分かれ目をなめらかに(利用者が塗った所)
import spur_push; spur_push.apply([[a_, b_, c_] for a_, b_, c_ in zip(x, y, z)], list(ln), spurs, _ed.SPUR_PUSH)   # 本コースに沿う脇道を少し離す(利用者の指示)
spur_push.apply_avoid([[a_, b_, c_] for a_, b_, c_ in zip(x, y, z)], list(ln), spurs, _ed.SPUR_AVOID)   # 本コースとほかの脇道からよける(利用者の指示)
spur_push.level([[a_, b_, c_] for a_, b_, c_ in zip(x, y, z)], spurs, _ed.RAMP_LEVEL)   # 赤線の所まで本コースと同じ高さに(利用者の指示)
spur_push.dip(spurs, _ed.RAMP_DIP)   # 交差する上の道路の下で下げる(利用者の指示)
spur_push.level_pair(spurs, _ed.PAIR_LEVEL)   # 分かれた 2 本の重なる間を同じ高さに(利用者の指示)
spur_push.fix_sandwich(spurs, _ed.SANDWICH_FIX)   # 2 本のあいだの脇道を整える(利用者の指示)
spur_push.push_from(spurs, _ed.SPUR_PUSH_FROM)   # もう 1 本から離す(利用者の指示)
for o in spurs: o['wl'] = [1 if _loopL.distance(_Pt(q[0], q[2])) < 200 else 0 for q in o['p']]

# ---- 線路(OpenStreetMap の rail・light_rail・monorail)。地下(tunnel・layer がマイナス)は描かない ----
# 高架(bridge・viaduct、layer 1 以上): 1 段目 9m、2 段目 15m、3 段目より上 21m。段の書いていない橋は 6m(川の橋など)。
# 高さは 5m おきの点で、高架の高さと地面(0)へゆるく寄せてなめらかにつなぐ(高架の始まり・終わりは約 50m の坂)
def make_rails():
    import scipy.sparse as sp, scipy.sparse.linalg as spl
    RN, RW = {}, []
    for f in osm:
        root = ET.parse(f).getroot()
        if not isOsaka(root): continue
        for e in root:
            if e.tag == 'node': RN[e.get('id')] = toXZ(float(e.get('lon')), float(e.get('lat')))
            elif e.tag == 'way':
                t = {c.get('k'): c.get('v') for c in e if c.tag == 'tag'}
                if t.get('railway') in ('rail', 'light_rail', 'monorail'): RW.append((e.get('id'), [c.get('ref') for c in e if c.tag == 'nd'], t))
    seenW, lines = set(), []
    BXr = MAPBOX.buffer(-5)
    for wid, nd, t in RW:
        if wid in seenW: continue
        seenW.add(wid)
        lay = float(t.get('layer', '0') or 0) if re.match(r'^-?\d+(\.\d+)?$', t.get('layer', '0') or '0') else 0
        if t.get('tunnel') in ('yes', 'building_passage') and lay < 0 or lay < 0: continue
        br = t.get('bridge') in ('yes', 'viaduct') or lay >= 1
        tgt = (9 if lay <= 1 else 15 if lay <= 2 else 21) if lay >= 1 else (6 if br else 0)
        pts = [RN[q] for q in nd if q in RN]
        if len(pts) < 2: continue
        g = LineString(pts).intersection(BXr)
        for part in getattr(g, 'geoms', [g]):
            if part.geom_type == 'LineString' and part.length > 3: lines.append((list(part.coords), tgt, (nd[0], nd[-1])))
    # 5m おきの点に分け、つながり(端の点が同じ)で 1 つの網にして高さを解く
    P, T, edges, ends = [], [], [], collections.defaultdict(list)
    segIdx = []
    for coords, tgt, (a, b) in lines:
        L = LineString(coords); n = max(2, int(L.length / 5) + 1)
        o = len(P)
        for k in range(n):
            q = L.interpolate(L.length * k / (n - 1)); P.append((q.x, q.y)); T.append(tgt)
            if k: edges.append((o + k - 1, o + k))
        ends[(round(coords[0][0], 1), round(coords[0][1], 1))].append(o); ends[(round(coords[-1][0], 1), round(coords[-1][1], 1))].append(o + n - 1)
        segIdx.append((o, n))
    for ids in ends.values():
        for i in ids[1:]: edges.append((ids[0], i))
    M = len(P); A = sp.lil_matrix((M, M)); W = 0.012
    for a_, b_ in edges: A[a_, a_] += 1; A[b_, b_] += 1; A[a_, b_] -= 1; A[b_, a_] -= 1
    for i in range(M): A[i, i] += W
    Y = spl.spsolve(A.tocsr(), W * np.array(T, float))
    out = []
    for o, n in segIdx:
        out.append([[round(P[k][0], 1), round(max(0.0, float(Y[k])), 2), round(P[k][1], 1)] for k in range(o, o + n)])
    print('線路', len(out), '本', round(sum(LineString([(q[0], q[2]) for q in l]).length for l in out)), 'm', '高架(4m 以上)の点', int((Y > 4).sum()), '/', M)
    return out

def make_tolls(bandsXYZ):
    """料金所(OpenStreetMap の barrier=toll_booth)を、いちばん近い高速の道(20m 以内)の上に置く: 位置・路面の高さ・道の向き・道の半分の幅"""
    out = []
    for f in osm:
        root = ET.parse(f).getroot()
        if not isOsaka(root): continue
        for e in root:
            if e.tag != 'node': continue
            t = {c.get('k'): c.get('v') for c in e if c.tag == 'tag'}
            if t.get('barrier') != 'toll_booth': continue
            px, pz = toXZ(float(e.get('lon')), float(e.get('lat')))
            if any(math.hypot(px - q['x'], pz - q['z']) < 30 for q in out): continue   # 同じ料金所(ファイルが重なっている)
            best = None
            for pts, half in bandsXYZ:
                d2 = (pts[:, 0] - px) ** 2 + (pts[:, 2] - pz) ** 2; k = int(np.argmin(d2))
                if best is None or d2[k] < best[0]: best = (d2[k], pts, k, half(k))
            if best is None or best[0] > 400: continue
            _, pts, k, h = best
            a, b = pts[max(0, k - 2)], pts[min(len(pts) - 1, k + 2)]
            out.append({'x': round(float(pts[k][0]), 2), 'y': round(float(pts[k][1]), 2), 'z': round(float(pts[k][2]), 2), 'a': round(math.atan2(b[0] - a[0], b[2] - a[2]), 3), 'h': round(float(h), 2), 'name': t.get('name', '')})
    print('料金所', len(out), 'か所', [q['name'] for q in out if q['name']])
    return out


# ---- 川(水面) ----
from shapely.geometry import Polygon, LineString, MultiLineString, box
from shapely.ops import unary_union, polygonize
WN, WW, WR, GR = {}, {}, [], []
def greenKind(t):   # 緑地の種類: 'wood'(林・森、濃い緑)、'grass'(公園・芝生など、明るい緑)、None
    if t.get('natural') in ('wood', 'scrub') or t.get('landuse') == 'forest': return 'wood'
    if t.get('leisure') in ('park', 'garden', 'pitch') or t.get('landuse') in ('grass', 'recreation_ground', 'cemetery') or t.get('natural') == 'grassland': return 'grass'
    return None
for f in osm:
    root = ET.parse(f).getroot()
    if not isOsaka(root): continue
    for e in root:
        if e.tag == 'node': WN[e.get('id')] = toXZ(float(e.get('lon')), float(e.get('lat')))
        elif e.tag == 'way': WW[e.get('id')] = ([c.get('ref') for c in e if c.tag == 'nd'], {c.get('k'): c.get('v') for c in e if c.tag == 'tag'})
        elif e.tag == 'relation':
            t = {c.get('k'): c.get('v') for c in e if c.tag == 'tag'}
            if t.get('type') == 'multipolygon' and (t.get('natural') == 'water' or t.get('water') or t.get('waterway') == 'riverbank'):
                WR.append([c.get('ref') for c in e if c.tag == 'member' and c.get('type') == 'way' and c.get('role') == 'outer'])
            if t.get('type') == 'multipolygon' and greenKind(t):
                GR.append((greenKind(t), [c.get('ref') for c in e if c.tag == 'member' and c.get('type') == 'way' and c.get('role') == 'outer']))
polys = []
for nd, t in WW.values():
    if not (t.get('natural') == 'water' or t.get('water') or t.get('waterway') == 'riverbank') or t.get('water') in ('pond', 'reservoir', 'lock'): continue
    if len(nd) > 3 and nd[0] == nd[-1] and all(q in WN for q in nd): polys.append(Polygon([WN[q] for q in nd]).buffer(0))
for mem in WR:
    lines = [LineString([WN[q] for q in WW[w][0] if q in WN]) for w in mem if w in WW]
    polys += [g.buffer(0) for g in polygonize(unary_union([l for l in lines if l.length > 0]))]
# 水面の形がない川(OpenStreetMap では川の中心の線だけの所): 中心の線を川の幅で太らせて塗る。幅は川ごとのおおよその値
RIVER_W = {'淀川': 300, '大川': 90, '安治川': 80, '木津川': 90, '尻無川': 80, '寝屋川': 45, '第二寝屋川': 35, '三軒家川': 40,
           '道頓堀川': 25, '東横堀川': 18, '堂島川': 70, '土佐堀川': 60}
lineBufs = []
for nd, t in WW.values():
    kind = t.get('waterway') if t.get('waterway') in ('river', 'canal') else t.get('water') if t.get('water') in ('drain', 'lock') else None
    if not kind or t.get('tunnel') or (t.get('natural') == 'water' and nd[0] == nd[-1]): continue
    pts = [WN[q] for q in nd if q in WN]
    if len(pts) < 2: continue
    w = float(t['width']) if re.match(r'^\d+(\.\d+)?$', t.get('width', '')) else RIVER_W.get(t.get('name'), {'river': 30, 'canal': 20, 'lock': 20, 'drain': 6}[kind])
    lineBufs.append((LineString(pts), w))
_have = unary_union([g for g in polys if g.area > 50]).buffer(10)
for L_, w in lineBufs:   # 水面の形がある所はそちらを使う(中心の線を太らせると、岸のビルまで川になってしまう)
    rest = L_.difference(_have)
    if not rest.is_empty: polys.append(rest.buffer(w / 2, cap_style=2))
MAPBOX = box(min(x) - 1500, min(z) - 1500, max(x) + 1500, max(z) + 1500)   # 地図(地面)の範囲
water = unary_union([g for g in polys if g.area > 50]).buffer(0.5).buffer(-0.5).simplify(0.4).intersection(MAPBOX.buffer(-2))   # 地図のふちに川が触れると地面の穴が開かず川が見えなくなるので、2m 内側で切る
waterOut = []
for g in getattr(water, 'geoms', [water]):
    if g.area < 200: continue
    waterOut.append({'o': [[round(a, 1), round(c, 1)] for a, c in list(g.exterior.coords)[:-1]], 'h': [[[round(a, 1), round(c, 1)] for a, c in list(r.coords)[:-1]] for r in g.interiors]})
riverOnly = unary_union([Polygon(w['o'], w['h']).buffer(0) for w in waterOut])   # 中の島(穴)は陸   # 描いている川だけ(小さな池と重なる建物は残す)
print('川', len(waterOut), '面', round(water.area), 'm²')

# ---- 地面の道(PLATEAU 道路 tran の道の形。高さ 0) ----
def biggest(files):   # 同じ名前のファイルが何度か届いているときは、いちばん大きい(途中で切れていない)物
    best = {}
    for f in files:
        k = re.search(r'(\d{8})_(bldg|tran)', Path(f).name).group(0)   # 区画の番号(「_1」つきの同じ物は 1 つにする)
        if k not in best or Path(f).stat().st_size > Path(best[k]).stat().st_size: best[k] = f
    return sorted(best.values())
tran = biggest(f for d in DIRS for f in glob.glob(d + '/*_tran_6697_op.gml') if re.search(r'(5135|5235)\d{4}_tran', f))
SP = []
for f in tran:
    t = open(f, encoding='utf-8').read()
    if not t.rstrip().endswith('</core:CityModel>'): print('途中で切れている(読めた所まで使う)', Path(f).name)
    for m in re.finditer(r'<gml:exterior>.*?<gml:posList>([^<]*)</gml:posList>', t, re.S):
        v = list(map(float, m.group(1).split()))
        pts = [toXZ(v[i + 1], v[i]) for i in range(0, len(v), 3)]
        if len(pts) >= 4:
            g = Polygon(pts).buffer(0)
            if g.area > 1: SP.append(g)
streets = unary_union(SP).buffer(0.3).buffer(-0.3).simplify(0.5) if SP else None
STREETS_RAW = streets   # 塗った所で消す前の道の形(橋の形に使う)
sys.path.insert(0, str(Path(__file__).parent)); import handmade
PITS = unary_union([Polygon(p) for p in handmade.DRY_MOAT]).difference(water.buffer(2)).intersection(MAPBOX.buffer(-3))   # 大阪城の空堀(凹ませて茶色。道・緑地は塗らない)。川・地図のふちとは重ねない(地面の穴がうまく開かない)
PITS = max(getattr(PITS, 'geoms', [PITS]), key=lambda g: g.area).simplify(0.2)
# 大阪城公園(OpenStreetMap の way 35457792)の中は、道(アスファルト)を描かずに濃い緑にする(利用者の指示)
CASTLE_PARK = None
for f in osm:
    root = ET.parse(f).getroot()
    if not isOsaka(root): continue
    wn = {e.get('id'): e for e in root if e.tag == 'node'}
    for e in root:
        if e.tag == 'way' and e.get('id') == '35457792':
            refs = [c.get('ref') for c in e if c.tag == 'nd']
            if all(r in wn for r in refs): CASTLE_PARK = Polygon([toXZ(float(wn[r].get('lon')), float(wn[r].get('lat'))) for r in refs]).buffer(0)
    if CASTLE_PARK is not None: break
if streets is not None and CASTLE_PARK is not None:
    CASTLE_ROADS = streets.intersection(CASTLE_PARK)
    streets = streets.difference(CASTLE_PARK).difference(PITS)
    print('大阪城公園の中の道を緑に', round(CASTLE_ROADS.area), 'm²')
else: CASTLE_ROADS = None
import gantries_auto   # 標識の門(自動)
import edits   # 利用者が塗った所(水色・赤): アスファルト(地面の道)を消す
if streets is not None: streets = streets.difference(unary_union([Polygon(p).buffer(0) for p in edits.BLUE + edits.RED]))

# ---- 緑地(OpenStreetMap の公園・庭・芝生・林など)。地面の上に色を塗るだけ。250m の升目に分ける ----
gp = {'wood': [], 'grass': []}
for nd, t in WW.values():
    k = greenKind(t)
    if k and len(nd) > 3 and nd[0] == nd[-1] and all(q in WN for q in nd): gp[k].append(Polygon([WN[q] for q in nd]).buffer(0))
for k, mem in GR:
    lines = [LineString([WN[q] for q in WW[w][0] if q in WN]) for w in mem if w in WW]
    gp[k] += [g.buffer(0) for g in polygonize(unary_union([l for l in lines if l.length > 0]))]
greenOut = []
gw = unary_union(gp['wood'] + ([CASTLE_ROADS] if CASTLE_ROADS is not None else [])).intersection(MAPBOX).difference(water).difference(PITS)
gg = unary_union(gp['grass'] + ([CASTLE_PARK] if CASTLE_PARK is not None else [])).intersection(MAPBOX).difference(water).difference(gw).difference(PITS)   # 大阪城公園の中は基本的に緑地
_L500 = LineString(list(zip(x, z)) + [(x[0], z[0])]).buffer(500)
for kind, G in (('wood', gw.intersection(_L500)), ('grass', gg.intersection(_L500))):   # 緑地も本コースから 500m 以内だけ
    G = G.buffer(0.2).buffer(-0.2).simplify(0.6)
    X0, Z0, X1, Z1 = MAPBOX.bounds
    for gx in np.arange(X0, X1, 250):
        for gz in np.arange(Z0, Z1, 250):
            piece = G.intersection(box(gx, gz, gx + 250, gz + 250))
            for g in getattr(piece, 'geoms', [piece]):
                if g.geom_type != 'Polygon' or g.area < 30: continue
                greenOut.append({'k': kind, 'o': [[round(a, 1), round(c, 1)] for a, c in list(g.exterior.coords)[:-1]], 'h': [[[round(a, 1), round(c, 1)] for a, c in list(r.coords)[:-1]] for r in g.interiors if Polygon(r).area > 4]})
_GR = unary_union([Polygon(o).buffer(0) for o in edits.GREEN_REMOVE])   # 利用者が消すように塗った緑地
_go = []
for g_ in greenOut:
    r_ = Polygon(g_['o'], g_['h']).buffer(0).difference(_GR)
    for q_ in getattr(r_, 'geoms', [r_]):
        if q_.geom_type == 'Polygon' and q_.area > 2: _go.append({'k': g_['k'], 'o': [[round(a, 1), round(c, 1)] for a, c in list(q_.exterior.coords)[:-1]], 'h': [[[round(a, 1), round(c, 1)] for a, c in list(r.coords)[:-1]] for r in q_.interiors]})
greenOut = _go
print('緑地', len(greenOut), '面', round(gw.area + gg.area), 'm²')

# 緑地にかぶる道(公園の中の道など)は描かない(軽くするため・利用者の指示)
if streets is not None: streets = streets.difference(unary_union([gw, gg]).buffer(0.3))
# 本コースから 500m より遠い地面は、道も緑地も描かない(川だけ残す。軽くするため・利用者の指示)
LOOP500 = LineString(list(zip(x, z)) + [(x[0], z[0])]).buffer(500)
if streets is not None: streets = streets.intersection(LOOP500)
streetOut = []
# 地図の範囲で切り、250m の升目に分ける(大きな 1 つの形だと、穴が多すぎて三角形に分けるのが遅い)
if streets:
    X0, Z0, X1, Z1 = min(x) - 1500, min(z) - 1500, max(x) + 1500, max(z) + 1500
    for gx in np.arange(X0, X1, 250):
        for gz in np.arange(Z0, Z1, 250):
            piece = streets.intersection(box(gx, gz, min(gx + 250, X1), min(gz + 250, Z1)))
            for g in getattr(piece, 'geoms', [piece]):
                if g.geom_type != 'Polygon' or g.area < 20: continue
                streetOut.append({'o': [[round(a, 1), round(c, 1)] for a, c in list(g.exterior.coords)[:-1]], 'h': [[[round(a, 1), round(c, 1)] for a, c in list(r.coords)[:-1]] for r in g.interiors if Polygon(r).area > 4]})
print('地面の道', len(tran), 'ファイル', len(streetOut), '面', round(streets.area) if streets else 0, 'm²')


# ---- 建物 ----
# 名のある高層ビル(tools/osaka/tall_buildings.txt: 名前・高さ・座標の表)は、詳しい形(LOD2: 壁・屋根の面)で描く
dms = lambda a, b, c: float(a) + float(b) / 60 + float(c or 0) / 3600
TALL = []
for m in re.finditer(r'\n(\S+)\t(.*?)\t[^\t]*\t([\d.]+)m.*?北緯(\d+)度(\d+)分([\d.]+)秒 東経(\d+)度(\d+)分([\d.]+)秒', (ROOT / 'tools/osaka/tall_buildings.txt').read_text(encoding='utf-8')):
    tx, tz = toXZ(dms(*m.group(7, 8, 9)), dms(*m.group(4, 5, 6)))
    TALL.append({'name': m.group(2), 'H': float(m.group(3)), 'x': tx, 'z': tz, 'best': None})
def lod2(t):   # 壁(w)と屋根など(r)の面。[[x, y, z], …] の多角形
    w, r = [], []
    for m in re.finditer(r'<bldg:(WallSurface|RoofSurface|OuterCeilingSurface|BuildingInstallation)\b.*?</bldg:\1>', t, re.S):
        for q in re.finditer(r'<gml:exterior>.*?<gml:posList>([^<]*)', m.group(0), re.S):
            v = list(map(float, q.group(1).split())); pts = []
            for i in range(0, len(v) - 3, 3):
                a, c = toXZ(v[i + 1], v[i]); pts.append([round(a, 2), round(v[i + 2], 2), round(c, 2)])
            if len(pts) >= 3: (w if m.group(1) == 'WallSurface' else r).append(pts)
    return w, r
gml = biggest(f for d in DIRS for f in glob.glob(d + '/*_bldg_6697_op.gml') if re.search(r'(5135|5235)\d{4}_bldg', f))
from shapely.geometry import Point
from shapely.prepared import prep
# 低い建物も置く範囲: コースから 150m 以内と、コースの南東(あべのハルカスより北、天王寺動物園の北・北東・西)
# 低い建物を置く範囲: コースから 150m 以内と、コースの南東(天王寺のあたり)
NEAR = prep(unary_union([LineString([(a, c) for a, _, c in route] + [(route[0][0], route[0][2])]).buffer(150)] + [LineString([(a, c) for a, _, c in o['p']]).buffer(150) for o in spurs]
                        + [box(-300, 1700, 1600, 3150)]))
# 名指しで詳しい形にする建物(PLATEAU の建物の番号の頭 8 文字)。大阪駅の南北のビル
DETAIL = {'a7a0f325': 'ノースゲートビルディング', 'bfee20ad': 'サウスゲートビルディング'}
STATION_ROOF = '9c2c736c'   # 大阪駅(PLATEAU では高さ 49.4m の箱)。線路の上の大屋根なので、手で屋根の形に作る
def station_roof(t):
    """大阪駅の大屋根(東西 約 180m・南北 約 100m): 北から南へ下がる平らな傾いた屋根(北 49m・南 36m、厚さ 2m)を、ふちの柱 10 本で支える。"""
    from shapely.geometry import Polygon as Pg
    v = list(map(float, re.search(r'<gml:posList>([^<]*)', t).group(1).split()))
    q = list(Pg([toXZ(v[i + 1], v[i]) for i in range(0, len(v) - 2, 3)]).minimum_rotated_rectangle.exterior.coords)[:4]
    o, a, c = q[0], q[1], q[3]
    if math.dist(o, a) < math.dist(o, c): a, c = c, a   # a: 長い向き(東西)、c: 短い向き(南北)
    L, W = math.dist(o, a), math.dist(o, c)
    ua = ((a[0] - o[0]) / L, (a[1] - o[1]) / L); uc = ((c[0] - o[0]) / W, (c[1] - o[1]) / W)
    P = lambda s_, t_, y: [round(o[0] + ua[0] * s_ + uc[0] * t_, 2), round(y, 2), round(o[1] + ua[1] * s_ + uc[1] * t_, 2)]
    northAt0 = P(0, 0, 0)[2] < P(0, W, 0)[2]   # t = 0 の側が北か
    yt = lambda t_: 49 - 13 * ((t_ / W) if northAt0 else (1 - t_ / W))   # 屋根の上の高さ: 北のふち 49m から南のふち 36m へまっすぐ下がる平らな面(利用者の指示)
    r, K = [], 12
    for k in range(K):
        t0, t1 = W * k / K, W * (k + 1) / K
        r.append([P(0, t0, yt(t0)), P(L, t0, yt(t0)), P(L, t1, yt(t1)), P(0, t1, yt(t1))])               # 上の面
        r.append([P(0, t0, yt(t0) - 2), P(0, t1, yt(t1) - 2), P(L, t1, yt(t1) - 2), P(L, t0, yt(t0) - 2)])   # 下の面
        for s_ in (0, L): r.append([P(s_, t0, yt(t0) - 2), P(s_, t1, yt(t1) - 2), P(s_, t1, yt(t1)), P(s_, t0, yt(t0))])   # 東西の切り口
    for t_ in (0, W): r.append([P(0, t_, yt(t_) - 2), P(L, t_, yt(t_) - 2), P(L, t_, yt(t_)), P(0, t_, yt(t_))])   # 南北のふち
    k_ = []
    for s_ in [L * f for f in (0.02, 0.26, 0.5, 0.74, 0.98)]:   # 柱(南北のふちに 5 本ずつ、太さ 2.5m)
        for t_ in (1.5, W - 1.5):
            cs = [(s_ - 1.25, t_ - 1.25), (s_ + 1.25, t_ - 1.25), (s_ + 1.25, t_ + 1.25), (s_ - 1.25, t_ + 1.25)]
            for j in range(4): (a0, b0), (a1, b1) = cs[j], cs[(j + 1) % 4]; k_.append([P(a0, b0, 0), P(a1, b1, 0), P(a1, b1, yt(t_) - 2), P(a0, b0, yt(t_) - 2)])   # 屋根の下まで
    return {'name': '大阪駅の大屋根', 'w': [], 'r': r, 'k': k_, 'c': 0xf0f1f2}

LM = []
FLAT_KEEP = {'梅田スカイビル'}   # 遠くでも形を変えない(2 本の塔を上でつなぐ形は、柱にすると崩れる)
B, CAND = [], []
for f in gml:
    s = open(f, encoding='utf-8').read()
    for b in re.finditer(r'<bldg:Building gml:id.*?</bldg:Building>', s, re.S):
        t = b.group(0); h = re.search(r'<bldg:measuredHeight uom="m">([\d.]+)', t)
        gid = re.search(r'gml:id="bldg_([0-9a-f]{8})', t); gid = gid.group(1) if gid else ''
        if gid in DETAIL and 'lod2' in t:   # 名指しで詳しくする建物
            w, r = lod2(t); LM.append({'name': DETAIL[gid], 'w': w, 'r': r}); print('詳しい形', DETAIL[gid], len(w) + len(r), '面'); continue
        if gid == STATION_ROOF: LM.append(station_roof(t)); print('手で作った形 大阪駅の大屋根'); continue
        if not h or float(h.group(1)) < 3: continue
        if float(h.group(1)) < 16:   # 高架より低い建物は、コース(環状線・分岐・ランプ)から 150m 以内だけ
            q0 = re.search(r'<gml:posList>([\d.]+) ([\d.]+)', t)
            if not q0 or not NEAR.contains(Point(*toXZ(float(q0.group(2)), float(q0.group(1))))): continue
        fp = re.search(r'<bldg:lod0FootPrint>.*?<gml:posList>([^<]*)', t, re.S) or re.search(r'<bldg:lod1Solid>.*?<gml:posList>([^<]*)', t, re.S)
        if not fp: continue
        v = list(map(float, fp.group(1).split())); pts = [toXZ(v[i + 1], v[i]) for i in range(0, len(v), 3)][:-1]
        gz = re.search(r'<bldg:lod1Solid>.*?<gml:posList>([^<]*)', t, re.S)
        g0 = min(float(q) for q in gz.group(1).split()[2::3]) if gz else 0.0
        if len(pts) < 3: continue
        hh = float(h.group(1))
        sp_ = Polygon(pts).buffer(0).simplify(0.3)   # 軽くするため、見た目の変わらないごく小さな角だけまとめる
        if sp_.geom_type == 'Polygon' and len(sp_.exterior.coords) >= 4: pts = list(sp_.exterior.coords)[:-1]
        cx, cz = sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)
        B.append({'p': [[round(a, 1), round(c, 1)] for a, c in pts], 'h': round(hh, 1), 'g': round(g0, 1), 'id': gid})
        # 壁の見た目(s): 0 窓あり・1 窓なし・2 ガラス張り。窓ありは全体の 1/5。小さい建物(20m 未満)は窓なし。
        # 窓あり以外は、オフィス・店・ホテル・役所(PLATEAU の用途 401〜404・421、用途不明は 30m 以上)は窓なしとガラス張りを半々、そのほかは窓なし
        us = re.search(r'<bldg:usage[^>]*>(\d+)', t); us = us.group(1) if us else ''
        r100 = int(gid[:6], 16) % 100 if gid else 50
        office = us in ('401', '402', '403', '404', '421') or (us in ('', '461') and hh >= 30)
        if hh < 20: B[-1]['s'] = 1
        elif r100 >= 20: B[-1]['s'] = (2 if r100 >= 60 else 1) if office else 1
        nm = re.search(r'<gml:name>([^<]*)', t)
        if nm and 'lod2' in t: B[-1]['_named'] = (nm.group(1), t)   # 名前が入っている建物は詳しい形で描く(下で置きかえる)
        if hh > 100:   # 表のビルの候補(座標から 90m 以内、高さの差が 1 割以内)。詳しい形(lod2)がない物も、取り合いを決めるために入れる
            for ti, T in enumerate(TALL):
                dist = math.hypot(cx - T['x'], cz - T['z'])
                if dist < 90 and abs(hh - T['H']) < max(8, T['H'] * 0.1):
                    CAND.append((dist + abs(hh - T['H']) * 3, ti, len(B) - 1, t if 'lod2' in t else None))
    print(Path(f).name, len(B))
# 高架にかかる建物は除く(道の中心から 12m 以内に足もとがある物)
line = unary_union([LineString([(a, c) for a, _, c in route] + [(route[0][0], route[0][2])]).buffer(12)] + [LineString([(a, c) for a, _, c in o['p']]).buffer(9) for o in spurs])
def harukas(b):
    """あべのハルカス(高さ 300m): PLATEAU に詳しい形がないので、写真・断面図(利用者からもらった物)を見て作る。
    足もとの形(PLATEAU)を囲む長方形の上に、3 段の箱。上の段ほど細く、南の側に寄る。段の境に濃い色の帯(トラス)。
    下の段(百貨店) 0〜92m: 足もといっぱい。中の段(オフィス) 92〜195m: 東西 70m・南北 56m。上の段(ホテル・展望台) 195〜300m: 東西 50m・南北 29m。"""
    from shapely.geometry import Polygon as Pg
    q = list(Pg(b['p']).minimum_rotated_rectangle.exterior.coords)[:4]
    nw = min(q, key=lambda p: p[0] + p[1])   # 北西の角(x も z も小さい)
    i = q.index(nw); a, c = q[(i + 1) % 4], q[(i - 1) % 4]
    E, S = (a, c) if abs(a[0] - nw[0]) > abs(a[1] - nw[1]) else (c, a)   # 東の角・南の角
    LE, LS = math.dist(nw, E), math.dist(nw, S)
    ue = ((E[0] - nw[0]) / LE, (E[1] - nw[1]) / LE); us = ((S[0] - nw[0]) / LS, (S[1] - nw[1]) / LS)
    P = lambda e, s_, y: [round(nw[0] + ue[0] * e + us[0] * s_, 2), round(y, 2), round(nw[1] + ue[1] * e + us[1] * s_, 2)]
    g = b['g']; w, r, k_ = [], [], []
    def box(e0, e1, s0, s1, y0, y1, w=w):
        y0 += g; y1 += g; cs = [(e0, s0), (e1, s0), (e1, s1), (e0, s1)]
        for k in range(4):
            (ea, sa), (eb, sb) = cs[k], cs[(k + 1) % 4]; w.append([P(ea, sa, y0), P(eb, sb, y0), P(eb, sb, y1), P(ea, sa, y1)])
        r.append([P(e, s_, y1) for e, s_ in cs])
    box(0, LE, 0, LS, 0, 92)                                   # 下の段
    box(4, 74, LS - 66, LS - 10, 92, 195)                     # 中の段
    box(4, 54, LS - 45, LS - 16, 195, 300)                    # 上の段
    for e0, e1, s0, s1, y in [(3.5, 74.5, LS - 66.5, LS - 9.5, 92), (3.5, 74.5, LS - 66.5, LS - 9.5, 140), (3.5, 54.5, LS - 45.5, LS - 15.5, 195), (3.5, 54.5, LS - 45.5, LS - 15.5, 296)]:
        box(e0, e1, s0, s1, y, y + 4, k_); del r[-1]   # 帯(トラス、濃い色)
    return w, r, k_

used, done = set(), set()
for sc, ti, bi, t in sorted(CAND, key=lambda c: c[0]):   # 近くて高さの合う組から順に、1 対 1 で決める
    if ti in done or bi in used: continue
    done.add(ti); used.add(bi)
    w, r = lod2(t) if t else ([], [])
    if not w and TALL[ti]['name'] == 'あべのハルカス': w, r, k_ = harukas(B[bi]); LM.append({'name': TALL[ti]['name'], 'w': w, 'r': r, 'k': k_, 'c': 0x9fb4c0}); print('手で作った形', TALL[ti]['name']); continue
    if w: LM.append({'name': TALL[ti]['name'], 'w': w, 'r': r}); print('詳しい形', TALL[ti]['name'], len(w) + len(r), '面')
    else: used.discard(bi); print('詳しい形のデータなし(箱のまま)', TALL[ti]['name'])
print('詳しい形にしたビル', len(LM), '/ 表', len(TALL))
# 写真を見て手で作る名所(tools/osaka/handmade.py): PLATEAU の建物を置きかえる
sys.path.insert(0, str(Path(__file__).parent)); import handmade
for k, b in enumerate(B):
    if b['id'] in handmade.BY_ID: LM.append(handmade.BY_ID[b['id']](b)); used.add(k); print('手で作った形', LM[-1]['name'])
    elif b['id'] in handmade.DROP_IDS: used.add(k)
    elif any(Polygon(b['p']).buffer(0).contains(Point(px_, pz_)) for px_, pz_ in handmade.DROP_POINTS): used.add(k)
    else:
        for (px_, pz_), fn in handmade.BY_POINT:
            if Polygon(b['p']).buffer(0).contains(Point(px_, pz_)): LM.append(fn(b)); used.add(k); print('手で作った形', LM[-1]['name'])
LM += handmade.EXTRA + handmade.OSAKA_CASTLE
for b in B: b.pop('id', None)
B = [b for k, b in enumerate(B) if k not in used and Polygon(b['p']).is_valid and not Polygon(b['p']).intersects(line) and not Polygon(b['p']).intersects(riverOnly)]

nNamed = 0
for b in B:   # 名前が入っている建物(PLATEAU の gml:name。中の役所・会社の名前のことが多い)は詳しい形(LOD2)に置きかえる
    if '_named' in b:
        w, r = lod2(b['_named'][1])
        if w: LM.append({'name': b['_named'][0], 'w': w, 'r': r}); b['_drop'] = True; nNamed += 1
B = [b for b in B if not b.get('_drop')]
LOWZ = unary_union([Polygon(p).buffer(0) for p in edits.LOWRISE_REMOVE])   # 利用者が塗った所(水色): 低層の建物(30m 以下)を消す
nb = len(B); B = [b for b in B if not (b['h'] <= edits.LOWRISE_MAX_H and LOWZ.contains(Polygon(b['p']).buffer(0).centroid))]
_BR = unary_union([Polygon(p).buffer(0) for p in edits.BUILDING_REMOVE]); B = [b for b in B if not _BR.contains(Polygon(b['p']).buffer(0).centroid)]   # 利用者が塗った所(白): 建物を消す
print('塗られた所の低層の建物を消す', nb - len(B))
if CASTLE_PARK is not None:   # 大阪城公園の中は緑地(建物は手で作った天守閣・櫓だけ)
    nb = len(B); B = [b for b in B if Polygon(b['p']).buffer(0).intersection(CASTLE_PARK).area < 0.5 * Polygon(b['p']).buffer(0).area]
    print('大阪城公園の中の建物を除く', nb - len(B))
for b in B: b.pop('_named', None)
print('名前つきで詳しい形にした建物', nNamed)
# 利用者が塗った所のビルの色(edits.COLOR_AREAS)。2 点だけの所はその点にあるビル
nCol = 0
for key, pts in sorted(edits.COLOR_AREAS, key=lambda kp: -Polygon(kp[1]).area if len(kp[1]) >= 3 else 0):   # 広い所から順に(重なる所は狭い所の色)
    col = edits.BLDG_COLOR[key]
    area = Polygon(pts).buffer(0) if len(pts) >= 3 else Point(pts[0]).buffer(4)
    for b in B:
        P_ = Polygon(b['p']).buffer(0)
        if (area.contains(P_.centroid) if len(pts) >= 3 else P_.intersects(area)): b['c'] = col; nCol += 1
    for lm in LM:
        if lm['name'] in ('通天閣', '大阪城天守閣') or lm['name'].endswith('櫓'): continue   # 塔・城はそのまま
        hit = False
        for pa in (lm.get('parts') or [lm]):   # 部分ごとに、窓のある壁の中心が中に入るか(屋上のガラスの箱・屋根の色はそのまま)
            ws_ = [q for poly in pa.get('w', []) for q in poly]
            if not ws_: continue
            c_ = Point(sum(q[0] for q in ws_) / len(ws_), sum(q[2] for q in ws_) / len(ws_))
            if area.contains(c_) if len(pts) >= 3 else area.buffer(20).contains(c_): pa['c'] = col; hit = True
        if hit: nCol += 1; print('  色を変えた名所', lm['name'], key)
print('色を塗り分けたビル', nCol)
# 阪急百貨店ビル(edits.HANKYU_*): 土台 = 水色の所の箱とタワーの足もとをまとめた薄い紫の箱(高さは元の 1/3、屋上は緑地)。
# その上に、タワー(詳しい形のうち 120m より上の屋根の形)を土台の上から立ち上げた薄いグレーの塔
HK = Polygon(edits.HANKYU_LOW).buffer(0.5)
for k, lm in enumerate(LM):
    if lm['name'] != edits.HANKYU_NAME: continue
    lmfp = unary_union([Polygon([(q[0], q[2]) for q in poly]).buffer(0) for poly in lm['r'] if len(poly) >= 3])
    towers = [(Polygon([(q[0], q[2]) for q in poly]).buffer(0), max(q[1] for q in poly)) for poly in lm['r'] if len(poly) >= 3 and min(q[1] for q in poly) > 120]
    base = [b for b in B if Polygon(b['p']).buffer(0).intersection(HK).area > 0.5 * Polygon(b['p']).buffer(0).area][0]
    podH = round(base['h'] / 3, 1); g0 = base['g']
    pod = unary_union([Polygon(base['p']).buffer(0), lmfp]).buffer(0.3).buffer(-0.3).simplify(0.3)
    pod = max(getattr(pod, 'geoms', [pod]), key=lambda g: g.area)
    base.update({'p': [[round(x_, 1), round(z_, 1)] for x_, z_ in list(pod.exterior.coords)[:-1]], 'h': podH, 'c': edits.HANKYU_LOW_COLOR, 'rc': edits.HANKYU_ROOF_COLOR, 's': 1})
    tw, tr = [], []
    for tp, ty in towers:
        tp = tp.simplify(0.3)
        if tp.geom_type != 'Polygon' or tp.area < 20: continue
        w_, r_ = handmade.prism(list(tp.exterior.coords)[:-1], g0 + podH, ty)
        tw += w_; tr += r_
    LM[k] = {'name': lm['name'], 'parts': [{'c': edits.HANKYU_TOP_COLOR, 'w': tw, 'r': tr}]}
    print('阪急百貨店: 土台', podH, 'm', round(pod.area), 'm²、塔', len(towers), '面')
# 軽くするため(利用者の指示): 本コース(環状線)から 500m より遠い建物は、窓なしのベタ塗り。詳しい形の建物は屋上の細かな出っぱりを省く
COURSE500 = prep(LineString([(a, c) for a, _, c in route] + [(route[0][0], route[0][2])]).buffer(500))
for b in B:
    if not COURSE500.contains(Polygon(b['p']).buffer(0).centroid): b['s'] = 1
def flatten_lod2(lm):
    """詳しい形(壁 w・屋根 r)を、広い屋根(100m² 以上)ごとの柱にする(段差のある形は残し、屋上の機械などの小さな出っぱりは省く)"""
    roofs = [(Polygon([(q[0], q[2]) for q in poly]).buffer(0), max(q[1] for q in poly)) for poly in lm['r'] if len(poly) >= 3]
    if not lm.get('w'): return [], []
    g0 = min(q[1] for poly in lm['w'] for q in poly)
    w, r = [], []
    for P_, y_ in roofs:
        if P_.geom_type != 'Polygon' or P_.area < 100 or y_ - g0 < 3: continue
        P_ = P_.simplify(0.5)
        if P_.geom_type != 'Polygon' or len(P_.exterior.coords) < 4: continue
        w_, r_ = handmade.prism(list(P_.exterior.coords)[:-1], g0, y_); w += w_; r += r_
    return w, r
nFlat = 0
for lm in LM:
    parts = lm.get('parts') or [lm]
    pts_ = [q for pa in parts for poly in pa.get('w', []) + pa.get('r', []) for q in poly]
    if not pts_: continue
    cx_, cz_ = sum(q[0] for q in pts_) / len(pts_), sum(q[2] for q in pts_) / len(pts_)
    far = not COURSE500.contains(Point(cx_, cz_)) and not any(x0 <= cx_ <= x1 and z0 <= cz_ <= z1 for _, (x0, z0, x1, z1) in edits.KEEP_DETAIL)   # 残す所(edits.KEEP_DETAIL)は簡略化しない
    if not far: continue
    for pa in parts: pa['plain'] = True   # 窓なし
    if 'parts' not in lm and lm.get('r') and lm['name'] not in FLAT_KEEP:
        w, r = flatten_lod2(lm)
        if w: lm['w'], lm['r'] = w, r; nFlat += 1
print('遠くの建物を窓なしに', sum(1 for b in B if b.get('s') == 1), '棟、詳しい形の屋上を省いた建物', nFlat)
# 遠くのビルを消す(軽くするため・利用者の指示): 本コースから 1.5km より遠いビルと、1km より遠い 49m(JR 大阪駅の屋根の高さ)以下のビル。
# JR 大阪駅(大屋根)はなくす。あべのハルカス・梅田スカイビル・阪急百貨店と、城・塔は残す
_loopLine = LineString([(a, c) for a, _, c in route] + [(route[0][0], route[0][2])])
KEEP_FAR = {'あべのハルカス', '梅田スカイビル', edits.HANKYU_NAME, '通天閣', '大阪城天守閣'}
def tooFar(cx_, cz_, h_):
    d_ = _loopLine.distance(Point(cx_, cz_))
    return d_ > 1500 or (d_ > 1000 and h_ <= 49)
nb = len(B)
B = [b for b in B if not tooFar(*Polygon(b['p']).buffer(0).centroid.coords[0], b['h'])]
nl = len(LM); keepLM = []
for lm in LM:
    if lm['name'] == '大阪駅の大屋根': continue
    pts_ = [q for pa in (lm.get('parts') or [lm]) for poly in pa.get('w', []) + pa.get('r', []) for q in poly]
    if pts_ and lm['name'] not in KEEP_FAR and not lm['name'].endswith('櫓'):
        if tooFar(sum(q[0] for q in pts_) / len(pts_), sum(q[2] for q in pts_) / len(pts_), max(q[1] for q in pts_) - min(q[1] for q in pts_)): continue
    keepLM.append(lm)
LM = keepLM
print('遠くのビルを消す', nb - len(B), '棟、名所', nl - len(LM), '(JR 大阪駅の屋根を含む)')

# 夜のビルの灯り(L): 0 消灯、1 フロアごと全部、2 窓がまばら、3 フロアの 3 分の 1、4 遠くの大きなビルのまばら(少なめ)
# 本コースから 700m 以内は 4 通りを混ぜる。それより遠くは高さ 60m 以上の大きなビルだけ 4(利用者の指示)
COURSE700 = prep(LineString([(a, c) for a, _, c in route] + [(route[0][0], route[0][2])]).buffer(700))
def litOf(cx_, cz_, h_, key):
    r = (zlib.crc32(repr(key).encode()) & 0xffff) / 0x10000   # 何度作り直しても同じ
    if COURSE700.contains(Point(cx_, cz_)):
        if h_ < 8: return 0
        return 0 if r < 0.15 else 1 if r < 0.35 else 2 if r < 0.75 else 3
    return 4 if h_ >= 60 else 0
import zlib
for b in B:
    c_ = Polygon(b['p']).buffer(0).centroid; b['L'] = litOf(c_.x, c_.y, b['h'], (round(c_.x), round(c_.y)))
for lm in LM:
    parts = lm.get('parts') or [lm]
    pts_ = [q for pa in parts for poly in pa.get('w', []) for q in poly]
    if not pts_: continue
    cx_, cz_ = sum(q[0] for q in pts_) / len(pts_), sum(q[2] for q in pts_) / len(pts_)
    hh_ = max(q[1] for q in pts_) - min(q[1] for q in pts_)
    for pa in parts: pa['L'] = litOf(cx_, cz_, hh_, lm['name'] + str(round(cx_)))
import collections as _co
# 梅田スカイビル・阪急百貨店・あべのハルカスは、一部のフロア全体を点ける(利用者の指示)
for lm in LM:
    if lm['name'] in ('梅田スカイビル', edits.HANKYU_NAME, 'あべのハルカス'):
        for pa in (lm.get('parts') or [lm]): pa['L'] = 1
for b in B:
    if b.get('rc') == edits.HANKYU_ROOF_COLOR: b['L'] = 1   # 阪急の土台
def apply_lit_2floors(B, LM):   # 塗った所の建物は 2 フロアだけ全部点ける(L = 5)。真ん中が塗った所の中にある建物
    from shapely.geometry import Polygon as _P, Point as _Pt
    areas = [_P(o) for o in edits.LIT_2FLOORS]
    for b in B:
        c = _P(b['p']).buffer(0).centroid
        if any(a.contains(c) for a in areas): b['L'] = 5
    for lm in LM:
        parts = lm.get('parts') or [lm]; pts = [q for pa in parts for poly in pa.get('w', []) for q in poly]
        if pts and any(a.contains(_Pt(sum(q[0] for q in pts) / len(pts), sum(q[2] for q in pts) / len(pts))) for a in areas):
            for pa in parts: pa['L'] = 5
apply_lit_2floors(B, LM)
def apply_no_lights(B):   # 点を含む建物は夜の灯りなし
    from shapely.geometry import Polygon as _P, Point as _Pt
    for b in B:
        if any(_P(b['p']).buffer(0).contains(_Pt(q)) for q in edits.NO_LIGHTS): b['L'] = 0
apply_no_lights(B)
def apply_lit_sparse(B, LM):   # 塗った所の建物は窓がまばら(L = 2)
    from shapely.geometry import Polygon as _P, Point as _Pt
    areas = [_P(o) for o in edits.LIT_SPARSE]
    for b in B:
        if any(a.contains(_P(b['p']).buffer(0).centroid) for a in areas): b['L'] = 2
    for lm in LM:
        parts = lm.get('parts') or [lm]; pts = [q for pa in parts for poly in pa.get('w', []) for q in poly]
        if pts and any(a.contains(_Pt(sum(q[0] for q in pts) / len(pts), sum(q[2] for q in pts) / len(pts))) for a in areas):
            for pa in parts: pa['L'] = 2
apply_lit_sparse(B, LM)
print('夜の灯り', dict(_co.Counter(b['L'] for b in B)))

rails = make_rails()
_bands = [(np.array(route), lambda k: ln[k] * 3.5 / 2 + 1)] + [(np.array(o['p']), (lambda L: lambda k: L[k] * 3.5 / 2 + 1)(o['ln'])) for o in spurs]
tolls = make_tolls(_bands)
from shapely.geometry import Point as _TP
tolls = [t for t in tolls if not any(Polygon(o).buffer(6).contains(_TP(t['x'], t['z'])) for o in edits.TOLL_REMOVE)]   # 利用者が消すように塗った料金所

# 橋の形: 塗られた所(橋のある場所)の中の、元の道(PLATEAU 道路)のうち川をまたぐ部分。幅などは元の道のとおり
bridgeOut = []
for n, st, pts in edits.BRIDGES:
    area = Polygon(pts).buffer(0)
    over = STREETS_RAW.intersection(area).intersection(water) if STREETS_RAW is not None else None   # 元の道のうち、川の上の部分 = 橋の床
    parts = [q for q in getattr(over, 'geoms', [over]) if over is not None and q.geom_type == 'Polygon' and q.area > 30]
    if not parts: print('橋の道が見つからない', n); continue
    U = unary_union(parts); c0 = U.centroid
    def axisOf(g):   # 形を囲む細長い長方形の長い向き
        r = list(g.minimum_rotated_rectangle.exterior.coords); a_, b_ = (r[0], r[1]) if math.dist(r[0], r[1]) > math.dist(r[1], r[2]) else (r[1], r[2])
        L_ = math.dist(a_, b_); return (b_[0] - a_[0]) / L_, (b_[1] - a_[1]) / L_
    def measure(ux, uz):   # 橋の向き u に直角に何本か切って、幅(まん中の値)と中心を出す
        vx, vz = -uz, ux; ws, cs = [], []
        for q in parts:
            pu = [(x_ - c0.x) * ux + (z_ - c0.y) * uz for x_, z_ in q.exterior.coords]
            for t in np.linspace(0.2, 0.8, 7):
                uu = min(pu) + (max(pu) - min(pu)) * t
                cut = LineString([(c0.x + ux * uu - vx * 500, c0.y + uz * uu - vz * 500), (c0.x + ux * uu + vx * 500, c0.y + uz * uu + vz * 500)]).intersection(q)
                for seg in getattr(cut, 'geoms', [cut]):
                    if seg.geom_type == 'LineString' and seg.length > 3:
                        vv = [(x_ - c0.x) * vx + (z_ - c0.y) * vz for x_, z_ in seg.coords]; ws.append(max(vv) - min(vv)); cs.append((max(vv) + min(vv)) / 2)
        return (float(np.median(ws)), float(np.median(cs))) if ws else (1e9, 0.0)
    # 向きの候補: 橋の道の形の向き・その直角・川に直角。幅がいちばん狭くなる向きが橋の向き(幅は元の道のとおり)
    ax = axisOf(U); rv = axisOf(water.intersection(area.centroid.buffer(80)))
    best = min([ax, (-ax[1], ax[0]), (-rv[1], rv[0])], key=lambda u: measure(*u)[0])
    ux, uz = best; vx, vz = -uz, ux; wid, vc = measure(ux, uz)
    # 橋の形 = 元の道の形のまま(塗られた所の中で、川の上の部分と、その間の島の上の部分)
    piece = STREETS_RAW.intersection(area).intersection(U.convex_hull.buffer(0.5))
    q = max(getattr(piece, 'geoms', [piece]), key=lambda g: g.intersection(water).area if g.geom_type == 'Polygon' else 0).simplify(0.2)
    bridgeOut.append({'name': n, 'st': st, 'o': [[round(x_, 2), round(z_, 2)] for x_, z_ in list(q.exterior.coords)[:-1]], 'dir': [round(ux, 4), round(uz, 4)]})
    print('橋', n, '幅', round(wid, 1), 'm 長さ', round(q.area / wid), 'm')
def _lmc(lm):
    pts = [(q[0], q[2]) for part in lm.get('parts', [lm]) for poly in part.get('w', []) for q in poly]
    return _Pt(sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)) if pts else None
LM = [lm for lm in LM if not (_lmc(lm) and _BR.contains(_lmc(lm)))]   # 利用者が塗った所(白・黒): 名のある建物も消す
d = {'origin': [lat0, lon0], 'route': route, 'lanes': [round(float(v), 2) for v in ln], 'start': 0, 'water': waterOut, 'spurs': spurs, 'bridges': bridgeOut, 'pits': [{'o': [[round(a, 1), round(c, 1)] for a, c in list(g.exterior.coords)[:-1]], 'd': handmade.DRY_MOAT_DEPTH} for g in getattr(PITS, 'geoms', [PITS])], 'rails': rails, 'tolls': tolls, 'roadAdd': [[list(q) for q in o] for o in edits.ROAD_ADD], 'footbridges': [[list(q) for q in o] for o in edits.FOOTBRIDGES], 'picSigns': [dict(s, a=list(s['a']), b=list(s['b'])) for s in edits.PICTURE_SIGNS], 'soundWalls': [[list(q) for q in l] for l in edits.SOUND_WALLS], 'deckFill': [[list(q) for q in o] for o in edits.DECK_FILL], 'goreAdd': [{'o': [list(q) for q in g['o']], 'd': g['d']} for g in edits.GORE_ADD], 'noLine': [[list(q) for q in l] for l in edits.NO_LINE], 'goreRemove': [[list(q) for q in l] for l in edits.GORE_REMOVE], 'noWall': [[list(q) for q in o] for o in edits.NO_WALL], 'noRail': [[list(q) for q in o] for o in edits.NO_RAIL], 'floatRemove': [[list(q) for q in o] for o in edits.FLOAT_REMOVE], 'noDeco': [[list(q) for q in o] for o in edits.BRIDGE_DECO_REMOVE], 'noPier': {'o': [[list(q) for q in o] for o in edits.PIER_REMOVE], 'l': [[list(q) for q in l] for l in edits.PIER_REMOVE_LINES]}, 'gantries': [{'k': k, 'o': [list(q) for q in o]} for k, o in edits.GANTRIES] + gantries_auto.auto_gantries(route, spurs, osm, [(sum(p[0] for p in o) / len(o), sum(p[1] for p in o) / len(o)) for _, o in edits.GANTRIES], lanes, edits.GORE_AT), 'streets': streetOut, 'green': greenOut, 'buildings': B, 'landmarks': LM}
# import street_water_cut; print('高架の下の川の上の道を消す', *street_water_cut.cut(d))   # やめた(利用者の指示: 高架の柱の根もとがアスファルト色だった時に戻す)
OUT.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
print('道', len(route), '点  建物', len(B), '棟  ', OUT.stat().st_size // 1024, 'KB')
