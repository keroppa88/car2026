"""手順6: 街路樹(通りごとの樹種)・公園や林の木・分離帯の植え込み・歩道の柵。灯・信号の柱が車道に入っていたら歩道へ移す"""
from collections import defaultdict, Counter
from common import *
from carriage import Rays
from crossings import Axes
rnd = np.random.default_rng(20261228)
# 樹種の番号(js/tokyo-green.js の SPECIES と同じ順)
KEYAKI, SAKURA, KAEDE, SHINA, ICHO, MATSU, MIZUKI, KUSU, LOW = range(9)
STREET = {'行幸通り': ICHO, '日比谷通り': ICHO, '昭和通り': ICHO, '内堀通り': ICHO, '桜田通り': ICHO, '靖国通り': ICHO, '本郷通り': ICHO, '永代通り': ICHO, '江戸通り': KAEDE, '外堀通り': KAEDE, '新大橋通り': KAEDE, '清洲橋通り': KAEDE,
    '晴海通り': KEYAKI, '丸の内仲通り': KEYAKI, '八重洲通り': KEYAKI, '環二通り': KEYAKI, '佃大橋通り': KEYAKI, '国会通り': KEYAKI, '白山通り': KEYAKI, '中央通り': SHINA, '並木通り': SHINA, 'マロニエ通り': SHINA, '大名小路': SHINA, '丸の内室町線': SHINA, '錦町有楽町線': SHINA,
    'さくら通り': SAKURA, '銀座桜通り': SAKURA, '江戸桜通り': SAKURA, '八重洲さくら通り': SAKURA, '日銀通り': SAKURA, '平成通り': MIZUKI, '花椿通り': MIZUKI, 'みゆき通り': MIZUKI, '人形町通り': MIZUKI, '鍛冶橋通り': SHINA, '居留地中央通り': KUSU, '海岸通り': KUSU, '水天宮通り': KUSU, '清澄通り': ICHO}
HIGH = {KEYAKI: (9.5, 13), SAKURA: (6, 8), KAEDE: (8, 11), SHINA: (7.5, 10), ICHO: (9, 13.5), MATSU: (4.5, 7.5), MIZUKI: (4.5, 6.2), KUSU: (8, 11), LOW: (1.0, 1.7)}
STEP = {KEYAKI: 10, SAKURA: 8.5, KAEDE: 9, SHINA: 8.5, ICHO: 8.5, MIZUKI: 7.5, KUSU: 9}

def scatter(g, gap, n_try=1.0):
    """形 g の中へ、gap m より近づかないように点をまく"""
    x0, z0, x1, z1 = g.bounds; n = int(g.area / gap ** 2 * 1.35 * n_try) + 1; q = np.column_stack([rnd.uniform(x0, x1, n * 4), rnd.uniform(z0, z1, n * 4)]); shapely.prepare(g); q = q[shapely.contains_xy(g, q[:, 0], q[:, 1])]; out, cell = [], {}
    for x, z in q:
        i, j = int(x // gap), int(z // gap)
        if any((x - a) ** 2 + (z - b) ** 2 < gap ** 2 for u in (-1, 0, 1) for v in (-1, 0, 1) for a, b in cell.get((i + u, j + v), ())): continue
        cell.setdefault((i, j), []).append((x, z)); out.append((x, z))
    return out

def build(d, st, C, P, B, K, stops, cols, isle):
    from pillars import decks_of
    road = C.union(B); shapely.prepare(road); shapely.prepare(P); walk = Rays(P.boundary); kerb = Rays(road.boundary); HS = STRtree([shape(b['p']) for b in d['buildings'] if not b.get('y0')]); wet = unary_union([shape(w['o'], w.get('h')) for w in d['water']]); shapely.prepare(wet)
    cross = STRtree([q['g'] for q in K]); stop = STRtree([Point(s[0]) for s in stops]); col = STRtree([Point(q[0], q[1]) for q in cols]); deck = decks_of(d); DK = STRtree([g for g, y in deck]); dy = np.array([y for _, y in deck])
    # ---- 灯・信号 ----
    moved = 0; res = {}
    for k in ('lamps', 'car', 'ped'):
        out = []
        for q in st[k]:
            pt = Point(q[0], q[1])
            if road.contains(pt) or road.distance(pt) < .3:
                n = shapely.ops.nearest_points(road.boundary, pt)[0]; v = np.array([n.x - pt.x, n.y - pt.y]); l = np.hypot(*v)
                if l > 7: continue
                v = v / l if l > .02 else np.array([math.sin(q[2]), math.cos(q[2])]) * -1; p2 = np.array([n.x, n.y]) + v * .55
                if road.contains(Point(p2)): p2 = np.array([n.x, n.y]) - v * .55
                if road.contains(Point(p2)): continue
                q = [round(float(p2[0]), 2), round(float(p2[1]), 2), *q[2:]]; moved += 1
            if len(col.query(Point(q[0], q[1]).buffer(1.2), predicate='intersects')) and k == 'lamps': continue
            out.append(q)
        res[k] = out
    print('灯・信号を歩道へ', moved); lamp = STRtree([Point(q[0], q[1]) for q in res['lamps'] + res['car'] + res['ped']])
    # ---- 街路樹 ----
    trees, cell = [], {}
    def free(x, z, r):
        i, j = int(x // 8), int(z // 8); return all((x - a) ** 2 + (z - b) ** 2 >= r * r for u in (-1, 0, 1) for v in (-1, 0, 1) for a, b in cell.get((i + u, j + v), ()))
    def add(x, z, k, s=1.0): lo, hi = HIGH[k]; trees.append([round(float(x), 1), round(float(z), 1), k, round((lo + (hi - lo) * float(rnd.random()) ** 1.2) * s, 1)]); cell.setdefault((int(x // 8), int(z // 8)), []).append((x, z))
    clear = lambda T, x, z, r: not len(T.query(Point(x, z), predicate='dwithin', distance=r))
    under = lambda x, z: any(dy[k] < 16 and dy[k] > 2 for k in DK.query(Point(x, z).buffer(2.5), predicate='intersects'))
    count = Counter()
    for r in sorted(d['roads'], key=lambda r: -width(r)):
        big = r['kind'] in ('trunk', 'primary', 'secondary', 'tertiary') or r['name'] in STREET
        if not big or r['bridge'] or r['kind'].endswith('_link'): continue
        sp = STREET.get(r['name']); 
        if sp is None: sp = [MIZUKI, SAKURA, KAEDE, KEYAKI, SHINA][sum(map(ord, r['name'])) % 5] if r['name'] else [MIZUKI, KAEDE][int(abs(r['pts'][0][0])) // 300 % 2]
        p, s = resample(r['pts'], 1)
        if len(p) < 12: continue
        n = normals(p); loose = r['name'] == '行幸通り'
        for sg in (-1, 1):
            v = (kerb if loose else walk).hit(p, n * sg, 24); last = -99
            for k in range(3, len(p) - 3):
                if s[k] - last < STEP[sp]: continue
                e = v[k]
                if not np.isfinite(e) or abs(v[k + 3] - e) > .5 or abs(v[k - 3] - e) > .5: continue
                x, z = p[k] + n[k] * sg * (e + .95); f = p[k] + n[k] * sg * (e + (1.9 if loose else 2.7))
                if road.distance(Point(x, z)) < .55 or not (loose or P.contains(Point(x, z))) or not (loose or P.contains(Point(*f)) or C.distance(Point(*f)) > 2): continue
                if not (free(x, z, STEP[sp] * .82) and clear(HS, x, z, 2.2) and clear(cross, x, z, 3.2) and clear(stop, x, z, 5) and clear(lamp, x, z, 1.8) and clear(col, x, z, 3)) or under(x, z) or wet.contains(Point(x, z)): continue
                narrow = clear(HS, x, z, 4) ; add(x, z, sp, 1 if narrow else .82); last = s[k]; count[sp] += 1
    print('街路樹', sum(count.values()), dict(count))
    # ---- 東京駅八重洲口: 広場と外堀通りの間の植え込み(写真の並び) ----
    a, b, nn_ = np.array(d['yaesu']['a']), np.array(d['yaesu']['b']), np.array(d['yaesu']['n']); u = (b - a) / np.hypot(*(b - a)); Lw = np.hypot(*(b - a)); hedge = []
    def yok(x, z, r=1.2): return not road.intersects(Point(x, z).buffer(r)) and clear(HS, x, z, 1.5) and clear(lamp, x, z, 1.2)
    for off, gap, kinds in ((13, 9, (KEYAKI, SHINA)), (22, 11, (SHINA, KUSU)), (31, 8, (KEYAKI, MIZUKI, SHINA)), (40, 8.5, (KEYAKI,))):
        for t in np.arange(4, Lw - 2, gap):
            q = a + u * (t + rnd.uniform(-1, 1)) + nn_ * (off + rnd.uniform(-.8, .8))
            if yok(*q) and free(*q, 5.5): add(*q, kinds[rnd.integers(len(kinds))], .82); count['八重洲'] += 1
        for t in np.arange(3, Lw - 2, 1.5):
            q = a + u * t + nn_ * (off + 1.2)
            if off in (22, 40) and yok(*q, .8) and rnd.random() < .8: trees.append([round(q[0], 1), round(q[1], 1), LOW, round(rnd.uniform(.9, 1.4), 1)])
    # ---- 公園・林 ----
    wood = [shape(w['o'], w.get('h')) for w in d['woods']]; W = unary_union(wood); no = unary_union([road.buffer(1.2)]); pave = unary_union([shape(q['o'], q.get('h')) for q in d['paintPolys'] if q['k'] != 'grass']); houses = lambda g: unary_union([HS.geometries[k] for k in HS.query(g)]).buffer(2) if len(HS.query(g)) else Polygon()
    U_, V_ = (-.685246, -.728312), (.728312, -.685246); Q = lambda u, v: (210 + U_[0] * u + V_[0] * v, 1062 + U_[1] * u + V_[1] * v); court = Polygon([Q(24, -48), Q(94, -48), Q(94, 46), Q(24, 46)])   # 築地本願寺の前庭
    room = lambda g: flat(g.difference(houses(g)).difference(road.intersection(g.envelope.buffer(3)).buffer(1.5)).difference(wet).difference(pave).difference(court))
    gaien = box(-1330, -760, -850, -130); hama = box(-960, 1480, -180, 2130); hibiya = box(-1530, 0, -1020, 560)
    for w in wood:
        g = room(w)
        if g.is_empty: continue
        pine = gaien.contains(w.centroid)
        for q in polys(g):
            for x, z in scatter(q, 6.2):
                if free(x, z, 4.6): r = rnd.random(); add(x, z, (MATSU if r < .55 else KUSU if r < .85 else KEYAKI) if pine else (KUSU if r < .42 else KEYAKI if r < .66 else KAEDE if r < .8 else SAKURA if r < .9 else ICHO if hibiya.contains(Point(x, z)) else MATSU), 1.0); count['林'] += 1
    grass = [shape(q['o'], q.get('h')) for q in d['paintPolys'] if q['k'] == 'grass']
    for w in [shape(p['o'], p.get('h')) for p in d['parks']] + grass:
        g = flat(room(w).difference(W.intersection(w.envelope)))
        if g.area < 30: continue
        c = g.centroid; out = gaien.contains(c); gap = 11 if out else 8.5 if hama.contains(c) else 9.5 if hibiya.contains(c) else 9
        for q in polys(g):
            for x, z in scatter(q, gap, .62 if out else .8):
                if not free(x, z, 5): continue
                r = rnd.random()
                if out: k = MATSU
                elif hama.contains(c): k = KUSU if r < .4 else MATSU if r < .75 else SAKURA if r < .9 else KEYAKI
                elif hibiya.contains(c): k = KEYAKI if r < .35 else KUSU if r < .65 else ICHO if r < .82 else KAEDE
                else: k = SAKURA if r < .45 else KEYAKI if r < .7 else KUSU if r < .85 else MIZUKI
                add(x, z, k, .95); count['公園'] += 1
    for u, v in ((88, -20), (88, -30), (88, 30), (80, 40), (66, -44), (52, -44), (38, -44)): add(*Q(u, v), KUSU, .8)
    # ---- 分離帯の植え込み ----
    beds = []
    for q in isle:
        g = q.buffer(-.42, join_style=2); g = flat(g)
        if g.area < 3 or q.buffer(-.55).is_empty: continue
        if len(DK.query(g, predicate='intersects')) and q.area > 200: continue   # 高架の真下は植えない
        beds += [{'o': v['o'], 'h': v['h']} for v in dump(g.simplify(.08), 3)]
        for m in polys(g):   # 細い分離帯は低木を切れ目なく、広い島はふちにそって低木、中は草地と木
            wide_ = not m.buffer(-1.3).is_empty; inner = m.buffer(-.55) if not m.buffer(-.55).is_empty else m.buffer(-.2)
            for q2 in polys(inner):
                ring = q2.exterior; n = int(ring.length / .85)
                if q2.buffer(-.5).is_empty:   # とても細い: まん中に 1 列
                    pts_ = scatter(q2.buffer(.1), .85)
                else: pts_ = [(p.x, p.y) for p in (ring.interpolate(k * ring.length / max(n, 1)) for k in range(n))]
                for x, z in pts_: trees.append([round(x + rnd.uniform(-.1, .1), 1), round(z + rnd.uniform(-.1, .1), 1), LOW, round(rnd.uniform(.72, 1.0), 2)])
            if wide_:
                yae = box(-215, -575, -30, -285).contains(m.centroid)   # 八重洲口の広場の島: 写真のとおり木を多めに
                for x, z in scatter(flat(m.buffer(-.9 if yae else -1.2)), 5.2 if yae else 8.5):
                    if free(x, z, 4.4 if yae else 6) and clear(cross, x, z, 5): add(x, z, (KEYAKI, SHINA, KUSU, KAEDE)[rnd.integers(4)] if yae else MIZUKI if m.area < 400 else KEYAKI, .82); count['分離帯'] += 1
    # ---- 歩道の柵: 広い道の縁石の 35cm 内側。横断歩道・角・車の出入り口は開ける ----
    fence, used = [], defaultdict(list)
    for r in d['roads']:
        if r['bridge'] or not (r['oneway'] and r['lanes'] >= 2 or r['lanes'] >= 4 or width(r) > 11): continue
        p, s = resample(r['pts'], 1); 
        if len(p) < 14: continue
        n = normals(p)
        for sg in (-1, 1):
            v = walk.hit(p, n * sg, 20); q = p + n * sg * (v + .32)[:, None]; back = p + n * sg * (v + 1.9)[:, None]; ok = np.isfinite(v); q[~ok] = 0; back[~ok] = 0
            ok &= shapely.contains_xy(P, q[:, 0], q[:, 1]) & shapely.contains_xy(P, back[:, 0], back[:, 1]); ok[1:] &= np.abs(np.diff(np.where(np.isfinite(v), v, 0))) < .5
            pts = shapely.points(q); near = np.zeros(len(q), bool); near[np.unique(cross.query(pts, predicate='dwithin', distance=1.6)[0])] = True; ok &= ~near
            k = 0
            while k < len(ok):
                if not ok[k]: k += 1; continue
                e = k
                while e < len(ok) and ok[e]: e += 1
                if e - k > 14:
                    m = q[k + 5:e - 4]; key = tuple((m[len(m) // 2] // 3).astype(int))
                    if key not in used and len(m) > 4: used[key].append(1); l = LineString(m).simplify(.05); fence.append([[round(x, 2), round(z, 2)] for x, z in l.coords])
                k = e
    # 重なる柵は 1 本に
    keep, done = [], []
    for l in sorted(fence, key=lambda l: -LineString(l).length):
        g = LineString(l); bb = g.bounds
        if any(o[1][0] < bb[2] + 1 and o[1][2] > bb[0] - 1 and o[1][1] < bb[3] + 1 and o[1][3] > bb[1] - 1 and g.intersection(o[0]).length > .3 * g.length for o in done): continue
        done.append((g.buffer(.8), bb)); keep.append(l)
    print('木', len(trees), dict(count), '植え込み', len(beds), '柵 %.1fkm' % (sum(LineString(l).length for l in keep) / 1000))
    return {**res, 'trees': [v for t in trees for v in t], 'beds': beds, 'fences': keep}
