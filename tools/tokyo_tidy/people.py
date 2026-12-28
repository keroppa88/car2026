"""TOKYO: 歩道に立つ人の位置 → map/nihonbashi-people.json
絵は稚内(picture/wakkanai-people.webp)と榛名湖(picture/harunako-visitors.webp)の物から、東京に合う人だけ。
番号: 0〜59 = js/wakkanai-people.js の PEOPLE の順、100〜 = js/harunako-visitors.js の poses の順。traffic.py のあとに動かす。"""
import json, random, collections
from common import *
rnd = random.Random(1228)
H = {n: 100 + i for i, n in enumerate(['father', 'mother', 'pram', 'baby', 'buggy', 'child', 'couple', 'selfie', 'map', 'ice', 'snack', 'photo', 'camera', 'cap', 'hat', 'senior', 'aqua', 'rose'])}
ROLE = {   # 使わない: 農作業・港・日雇い・パチンコ・ヤンキー・介護士、半そで・半ズボンの人
    'office': [4, 4, 8, 8, 13, 13, 19, 19, 22, 33, 33, 35, 39, 39, 3, 15, 24, 12, 16],
    'shop': [2, 6, 10, 11, 12, 17, 18, 23, 24, 27, 31, 32, 33, 36, 37, 39, 40, 41, H['couple'], H['mother'], H['snack'], H['hat'], H['rose'], H['aqua'], H['pram'], H['selfie'], H['photo'], H['senior'], H['child']],
    'tour': [H['couple'], H['selfie'], H['map'], H['photo'], H['snack'], H['hat'], H['cap'], H['senior'], H['aqua'], H['rose'], H['mother'], H['child'], H['pram'], H['buggy'], 2, 11, 25, 27],
    'town': [0, 2, 3, 4, 6, 10, 11, 12, 13, 15, 17, 18, 19, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 33, 35, 36, 37, 39, 40, 41, 46, 47, 59, H['cap'], H['senior'], H['buggy']],
    'work': [56, 57, 58, 57, 58, 5, 9, 14], 'guard': [55], 'police': [53, 54]}
PAIR = {k for n, k in H.items() if n in ('couple', 'selfie', 'map', 'snack', 'photo', 'pram', 'buggy', 'mother', 'child', 'father')} | {36, 40}   # 絵の中に 2 人以上いる・幅のある絵
d, t, tr = load('nihonbashi-city.json'), load('nihonbashi-tidy.json'), load('nihonbashi-traffic.json')
drop = set(t['drop'])
for i, v in t['roadPts'].items(): d['roads'][int(i)]['pts'] = v[0]
P = unary_union([shape(w['o'], w.get('h')) for w in t['pwalk']]); C = unary_union([shape(w['o'], w.get('h')) for w in t['carriage']])
walk = P.difference(C.buffer(.1)).buffer(-.55); shapely.prepare(walk); road = C.buffer(.6); shapely.prepare(road)
def rect(x, z, a, w, l):
    f = np.array([math.sin(a), math.cos(a)]); n = np.array([f[1], -f[0]]); c = np.array([x, z]); return Polygon([c + f * l / 2 * i + n * w / 2 * j for i, j in ((1, 1), (1, -1), (-1, -1), (-1, 1))])
T = t['trees']; solid = STRtree([shape(b['p']).buffer(.35) for b in d['buildings']] + [Point(q[0], q[1]).buffer(.55) for q in t['lamps'] + t['car'] + t['ped']] + [Point(T[k], T[k + 1]).buffer(.75) for k in range(0, len(T), 4)]
    + [Point(q[0], q[1]).buffer(max(q[3], q[4]) / 2 + .5) for q in t['piers'] + t['railPiers']] + [rect(q[0], q[1], q[2], q[3] + 1, q[4] + 1.6) for q in t['crosswalks']] + [rect(q[0], q[1], q[2], 2.9, 5.5) for q in tr['park']]
    + [shape(w['o'], w.get('h')).buffer(1) for w in d['water']] + [shape(b['o'], b.get('h')).buffer(.3) for b in t['beds'] if isinstance(b, dict)])
grid = collections.defaultdict(list); out = []
def free(x, z, r=.35, on=walk): return on.contains(Point(x, z)) and not len(solid.query(Point(x, z).buffer(r), predicate='intersects')) and all((x - a) ** 2 + (z - b) ** 2 > (r + e + .45) ** 2 for i in (-1, 0, 1) for j in (-1, 0, 1) for a, b, e, _ in grid[int(x // 4) + i, int(z // 4) + j])
def near_ids(x, z): return {k for i in range(-7, 8) for j in range(-7, 8) for a, b, _, k in grid.get((int(x // 4) + i, int(z // 4) + j), ())}   # 28m 以内に同じ人を出さない
def put(x, z, a, role, on=walk):
    ids = [k for k in ROLE[role] if k not in near_ids(x, z)] or (ROLE[role] if role in ('guard', 'police') else [])
    if not ids: return None
    k = rnd.choice(ids); r = .85 if k in PAIR else .35
    if not free(x, z, r, on): return None
    grid[int(x // 4), int(z // 4)].append((x, z, r, k)); out.append([round(x, 2), round(z, 2), round((a + math.pi) % (2 * math.pi) - math.pi, 2), k]); return k
def group(x, z, along, role, on=walk):   # 1〜3 人。歩く向きをそろえるか、向かい合って立ち話
    n = rnd.choices((1, 2, 3), (.66, .27, .07))[0]; go = along + (math.pi if rnd.random() < .5 else 0) + rnd.uniform(-.2, .2); chat = n > 1 and rnd.random() < .45
    if put(x, z, go if not chat else 0, role, on) is None: return
    first = len(out) - 1; a = rnd.uniform(0, 6.28)
    for k in range(1, n):
        s = rnd.uniform(1.25, 1.6); u = (a + k * 1.2) if chat else (go + math.pi / 2 * (1 if k == 1 else -1) + .25)
        put(x + math.sin(u) * s, z + math.cos(u) * s, go, role, on)
    if chat and len(out) - first > 1:
        cx, cz = np.mean([q[:2] for q in out[first:]], axis=0)
        for q in out[first:]: q[2] = round(math.atan2(cx - q[0], cz - q[1]), 2)
def district(x, z, name):   # 通りと場所で、いる人をかえる
    if name in ('行幸通り', '内堀通り', '祝田通り') or math.hypot(x + 330, z + 600) < 130: return 'tour' if rnd.random() < .6 else 'office'
    if name == '新大橋通り' and 200 < x < 360 or math.hypot(x - 170, z - 1010) < 170: return 'tour' if rnd.random() < .65 else 'town'
    ginza = -900 < x < 200 and 60 < z < 1000 and (z - 60) > -.9 * (x + 250) - 200
    if ginza: return rnd.choices(('shop', 'tour', 'office'), (.62, .2, .18))[0]
    if x < 200 and z < 900 and z > -1300: return 'office' if rnd.random() < .85 else 'town'
    return rnd.choices(('town', 'office', 'shop'), (.55, .32, .13))[0]
RATE = {'trunk': .55, 'primary': .6, 'secondary': .55, 'tertiary': .42, 'unclassified': .3, 'residential': .2}
BUSY = {'中央通り': .85, '晴海通り': .75, '丸の内仲通り': .8, '行幸通り': .8, '並木通り': .6, 'みゆき通り': .55, '八重洲通り': .75, '外堀通り': .65, '永代通り': .65}
for i, r in enumerate(d['roads']):
    if i in drop or r['bridge'] or r['kind'] not in RATE: continue
    p, s = resample(r['pts'], 1.5)
    if len(p) < 3: continue
    n = normals(p); D = np.gradient(p, axis=0); e = t['edges'].get(str(i)); rate = BUSY.get(r['name'], RATE[r['kind']]) * .8
    for sg, col in ((-1, 1), (1, 2)):
        if e is None: continue
        at = rnd.uniform(0, 14)
        while at < s[-1]:
            k = min(len(p) - 1, int(np.searchsorted(s, at))); at += rnd.uniform(8, 17)
            if rnd.random() > rate: continue
            for _ in range(3):
                o = float(np.interp(s[k], e[0], e[col])) + .95 + rnd.random() ** 1.3 * 3.2; x, z = p[k] + n[k] * sg * o
                if free(x, z): group(float(x), float(z), math.atan2(*D[k]), district(x, z, r['name'])); break
print('通り', len(out))
b0 = len(out)   # 横断歩道で信号を待つ人(道の方を向く)
for x, z, a, w, D in t['crosswalks']:
    if rnd.random() > .3: continue
    sg = rnd.choice((-1, 1)); m = sg * (w / 2 + rnd.uniform(1.4, 2.6)); u = rnd.uniform(-D / 2, D / 2); X, Z = x + math.cos(a) * m + math.sin(a) * u, z - math.sin(a) * m + math.cos(a) * u
    if free(X, Z): put(X, Z, math.atan2(-math.cos(a) * sg, math.sin(a) * sg), district(X, Z, ''))
print('信号待ち', len(out) - b0); b0 = len(out)
for w in d['sites']:   # 工事現場の前に、警備の人と作業の人
    ring = shape(w['o']).exterior; done = 0
    for _ in range(40):
        q = ring.interpolate(rnd.random(), normalized=True); c = Polygon(ring).centroid; v = np.array([q.x - c.x, q.y - c.y]); v /= np.hypot(*v) or 1; x, z = q.x + v[0] * 1.5, q.y + v[1] * 1.5
        if free(x, z) and put(x, z, math.atan2(*v), 'guard' if not done else 'work') is not None:
            done += 1
            if done >= 3: break
print('工事', len(out) - b0); b0 = len(out)
Q = lambda u, v: (210 - .685246 * u + .728312 * v, 1062 - .728312 * u - .685246 * v)   # 築地本願寺の前庭
ground = [(Polygon([Q(26, -44), Q(92, -44), Q(92, 42), Q(26, 42)]), 14)]
for g in d['parks']:   # 大きい公園(日比谷公園・浜離宮・皇居前など)に、散歩や見物の人をまばらに
    q = shape(g['o'], g.get('h'))
    if q.area > 6000: ground.append((q.buffer(-3), min(46, int(q.area / 1500))))
ground.append((Polygon([(-1300, -470), (-1332, -500), (-1374, -500), (-1382, -468), (-1368, -460), (-1306, -434)]), 14))   # 二重橋の前
wet = unary_union([shape(w['o'], w.get('h')) for w in d['water']]).buffer(2)
for g, n in ground:
    g = g.difference(road.intersection(g.envelope)).difference(wet)
    if g.is_empty: continue
    shapely.prepare(g); x0, z0, x1, z1 = g.bounds; got = 0
    for _ in range(n * 12):
        if got >= n: break
        x, z = rnd.uniform(x0, x1), rnd.uniform(z0, z1)
        if free(x, z, .9, g): group(x, z, rnd.uniform(0, 6.28), 'tour', g); got += 1
    for q in out[b0:]: 
        if len(q) == 4: q.append(0)   # 芝の高さ
    b0 = len(out)
print('公園', sum(len(q) > 4 for q in out))
for x, z, h in ((-268, -565, 1.2), (-290, -640, 1.0), (-180, -330, -1.4), (-560, 90, .5), (-900, -640, -1.7), (190, 1010, 2.2)):   # 駅前・交番のあたり・皇居前・本願寺前に警官
    for _ in range(200):
        a, b = x + rnd.gauss(0, 14), z + rnd.gauss(0, 14)
        if free(a, b) and put(a, b, h, 'police') is not None: break
c = collections.Counter(q[3] for q in out); print('合計', len(out), '種類', len(c), '車道の上', sum(C.contains(Point(q[0], q[1])) for q in out))
json.dump(out, open(ROOT / 'map/nihonbashi-people.json', 'w'), separators=(',', ':'))
