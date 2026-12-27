"""TOKYO の道路・横断歩道・停止線・柱をまとめて整え、map/nihonbashi-tidy.json に書く。
もとの地図データ(nihonbashi-city.json ほか)は変えない。何度動かしても同じ結果になる。約 5 分。
動かし方: python3 tools/tokyo_tidy/build.py  (途中の形は /tmp/tokyo_tidy に置き、--from=手順名 で途中から)"""
import sys, pickle, time
from common import *
import carriage, crossings, lanes, pillars, fronts, green
STEPS = ['shape', 'smooth', 'isles', 'cross', 'lanes', 'pillars', 'fronts', 'green', 'write']
TMP = Path('/tmp/tokyo_tidy'); TMP.mkdir(exist_ok=True)
start = next((a[7:] for a in sys.argv if a.startswith('--from=')), 'shape'); T0 = time.time()
def step(name, fn):
    f = TMP / (name + '.pkl')
    if STEPS.index(name) < STEPS.index(start) and f.exists(): return pickle.loads(f.read_bytes())
    v = fn(); f.write_bytes(pickle.dumps(v)); print('== %s %.0f 秒' % (name, time.time() - T0), flush=True); return v

d, st, W = load('nihonbashi-city.json'), load('nihonbashi-street.json'), load('nihonbashi-rail-walls.json')
RP = carriage.smooth_roads(d)
g = step('shape', lambda: carriage.build(d)); B, drop = g['B'], g['drop']
def smooth():
    C, P = carriage.surface(d, g)
    for _ in range(2): C, P = carriage.smooth_curbs(d, C, P, B, drop)
    return carriage.finish(C, P)
C, P = step('smooth', smooth)
C, P, isle = step('isles', lambda: carriage.isles(d, C, P, st['markings']['crosswalks']))
K, stops, quiet = step('cross', lambda: crossings.build(d, st['markings']['crosswalks'], C, P, B, drop))
ED = step('lanes', lambda: lanes.build(d, C, P, B, drop))
def pill():
    lm = load('nihonbashi-landmarks.json')['landmarks']
    S = pillars.Spot(d, C, B, K, [shape(r) for l in lm for r in l['fp'] if len(r) > 2] + [shape([q[:2] for q in b['o']]) for b in W['blocks']]); S.set_decks(pillars.decks_of(d))
    c, b = pillars.highways(d, S); r = pillars.rails(d, S, {id(d['rails'][i]) for i in W['solid']}); return c, b, r
cols, beams, rcols = step('pillars', pill)
FR = step('fronts', lambda: fronts.build(d, C, P, B, load('nihonbashi-landmarks.json')))
GR = step('green', lambda: green.build(d, st, C, P, B, K, stops, cols + rcols, isle))

def solid(g):   # 穴のある形を、穴の真ん中を通る線で切り分けて、穴のない形だけにする(三角形に分ける時の細いすき間をなくす)
    out = []
    for p in polys(g):
        if not p.interiors: out.append(p); continue
        c = Polygon(p.interiors[0]).centroid; x0, z0, x1, z1 = p.bounds; tall = z1 - z0 > x1 - x0
        for b in ((box(x0 - 1, z0 - 1, x1 + 1, c.y), box(x0 - 1, c.y, x1 + 1, z1 + 1)) if tall else (box(x0 - 1, z0 - 1, c.x, z1 + 1), box(c.x, z0 - 1, x1 + 1, z1 + 1))): out += solid(flat(p.intersection(b)))
    return out
def write():
    r2 = lambda v: [round(float(q), 2) for q in v]; tiles = []; x0, z0, x1, z1 = C.bounds; S = 160; L = polys(C); tr = STRtree(L)
    for x in np.arange(math.floor(x0 / S) * S, x1, S):
        for z in np.arange(math.floor(z0 / S) * S, z1, S):
            for k in tr.query(box(x, z, x + S, z + S)):
                for p in solid(flat(shapely.clip_by_rect(L[k], x, z, x + S, z + S))): tiles += dump(p.buffer(.015, join_style=2, mitre_limit=2), .01)
    # れんがの高架の足元: 車道にはみ出す所を削る
    road = C.union(B).buffer(.35, join_style=2); blocks = []; cut = 0
    for b in W['blocks']:
        pts = np.array(b['o'] + [q for h in b['h'] for q in h]); f = flat(Polygon([q[:2] for q in b['o']], [[q[:2] for q in h] for h in b['h']])); q = flat(f.difference(road)); cut += f.area - q.area
        high = lambda ring: [[round(x, 2), round(z, 2), round(float(pts[np.argmin(np.hypot(pts[:, 0] - x, pts[:, 1] - z)), 2]), 2)] for x, z in ring.coords[:-1]]
        for p in polys(q):
            if p.area > 6: p = p.segmentize(12); blocks.append({'o': high(p.exterior), 'h': [high(h) for h in p.interiors]})
    print('れんがの高架を車道の外へ削る %.0f㎡' % cut)
    o = {'roadPts': {str(k): v for k, v in RP.items()}, 'carriage': tiles, 'pwalk': dump(P, 2), 'walkTop': [q for w in dump(P, 2) if w['h'] for p in solid(shape(w['o'], w['h'])) for q in dump(p.buffer(.01, join_style=2, mitre_limit=2), .01)], 'drop': sorted(drop), 'edges': {str(k): v for k, v in ED.items()},
         'quiet': {str(k): [r2(q) for q in v] for k, v in quiet.items()},
         'crosswalks': [[*r2(q['c']), round(math.atan2(*q['t']), 4), round(q['W'] - .3, 2), q['D']] for q in K], 'stoplines': [[*r2(c), round(a, 4), round(l, 2)] for c, a, l, _ in stops],
         'piers': [[*r2(q[:2]), round(q[2], 3), *r2(q[3:])] for q in cols], 'beams': [[*r2(q[:2]), round(q[2], 3), *r2(q[3:])] for q in beams], 'railPiers': [[*r2(q[:2]), round(q[2], 3), *r2(q[3:])] for q in rcols],
         'railBlocks': blocks, 'fronts': FR, **GR}
    s = json.dumps(o, ensure_ascii=False, separators=(',', ':')); (ROOT / 'map/nihonbashi-tidy.json').write_text(s); print('書き出し %.1fMB' % (len(s) / 1e6), {k: len(v) for k, v in o.items()})
write()
