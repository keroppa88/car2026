"""湘南 2026-12-28 の指示:
- 波打つ(細かい段々の)護岸を直線に: 腰越の港(赤い線)、4700,-600 の河口の両岸、-4000,-540 の海岸、江の島の港(白い線)
- 4830,-560 の、砂浜へ突き出た草地をなくす(赤)。4797〜4832,-580 の途切れた道をなめらかにつなぐ(水色)
線は目安: 今の護岸のうち線の近くの所を、2.4m までのずれで直線に置きかえる。港の形と大きさは変えない。
python3 tools/shonan/edit_20261228.py → build_surfaces.py"""
import json, math
from pathlib import Path
import numpy as np
from shapely.geometry import Polygon, LineString, Point, box
from shapely.ops import unary_union, linemerge, polygonize
import shapely
from shapely import make_valid, set_precision
CITY = Path(__file__).resolve().parents[2] / 'map/shonan-city.json'
d = json.loads(CITY.read_text()); assert 'edit20261228' not in d, 'もう済んでいる'
P = lambda s: [tuple(map(float, q.split(','))) for q in s.split()]
GUIDES = [P(s) for s in (
    '6884.25,266.25 6815.25,425.5 6847.25,428.5', '6840,410.25 6884,312 6938.25,337.25 6927.25,372.5',
    '6917.75,442.5 6911.5,449 6879.25,445.5 6876.75,486.25 6795.25,476.75 6800.75,442.75 6789.5,442 6784.75,473.5 6774.25,478.75 6783.25,482.5 6782.75,489.25 6907.75,500 6926,486.75 6991.75,493.75 6993.5,489.25 6925.5,481 6926.75,466',
    '4750,-626 4810.25,-475.25 4799.25,-475 4732.25,-634', '4732.5,-498.75 4637.75,-735.75', '-4275,-524 -3815,-553.5 -3771,-542 -3721.25,-543.75',
    '6234.5,1164.75 6316,1103 6333.75,1111 6356.5,1084.75 6314,1042 6203,1129.75 6143,1065.5', '6206.25,1015 6247.5,1045.5 6272.25,1023.25 6136.25,928.75',
    '6376.75,1098.75 6418.25,1148.75 6405,1185.75 6306,1249 6295.75,1252.75 6225,1171.25', '6396.75,1077 6464.25,1160.5 6428.5,1206.5')]
SIDE, TOL = 17, 2.4
KEEP = Polygon(P('4752.5,-627 4800,-627 4800,-540 4786,-556 4768,-600'))   # 砂浜と草地の丸い岸(もともとなめらか)はさわらない
TIPS = [(box(6770, 447, 6804, 476), Polygon(P('6787.5,453 6797,454 6794.8,476 6783.8,476')))]   # 防波堤の先: (範囲, その中の陸の形)
parts = lambda g, kind='Polygon': [q for q in getattr(g, 'geoms', [g]) if q.geom_type == kind and not q.is_empty]
flat = lambda g: unary_union([p for p in parts(make_valid(g)) + [r for m in parts(make_valid(g), 'MultiPolygon') for r in m.geoms]] or [Polygon()])   # 線や点のくずを除く
shape = lambda q: flat(Polygon(q['o'], q.get('h') or []))
minus = lambda a, b: flat(shapely.difference(flat(set_precision(flat(a), .001)), flat(set_precision(flat(b), .001)), grid_size=.001))
def rings(g, base, small=.6): return [{**base, 'o': [[round(x, 2), round(z, 2)] for x, z in p.exterior.coords[:-1]], 'h': [[[round(x, 2), round(z, 2)] for x, z in h.coords[:-1]] for h in p.interiors if Polygon(h).area > .05]} for p in parts(g) if p.area > small]
def edit(key, cut=None, add=None, base=None):
    """cut: そこを抜く / add: 新しい形として足す"""
    out = []
    for q in d[key]:
        if cut is None or not isinstance(q, dict) or 'o' not in q: out.append(q); continue
        g = shape(q)
        if not g.intersects(cut) or g.intersection(cut).area < 1e-4: out.append(q); continue
        out += rings(minus(g, cut), {a: b for a, b in q.items() if a not in ('o', 'h')})
    if add is not None: out += rings(add, base or {}, .02)
    d[key] = out
def join(key, add, base=None):
    """となりの同じ種類の形とつないで足す(細かい形を増やさない)"""
    add = sharp(add); near = [q for q in d[key] if isinstance(q, dict) and 'o' in q and Polygon(q['o']).envelope.intersects(add) and shape(q).distance(add) < .04]; ids = {id(q) for q in near}
    d[key] = [q for q in d[key] if id(q) not in ids] + rings(flat(unary_union([shape(q) for q in near] + [add]).simplify(.01)), base or ({a: b for a, b in near[0].items() if a not in ('o', 'h')} if near else {}), .02)
sharp = lambda g, r=.03: g.buffer(r, join_style=2, mitre_limit=2)
LAND = [k for k in ('piers', 'lots', 'parks', 'woods', 'lawns') if k in d]

total = 0
for guide in GUIDES + GUIDES:   # 2 回: 1 回目で残った継ぎ目の段も消す
    line = LineString(guide); zone = line.buffer(SIDE); win = box(*line.buffer(SIDE + 25).bounds)
    pick = lambda k: unary_union([flat(shape(q).intersection(win)) for q in d[k] if isinstance(q, dict) and 'o' in q and Polygon(q['o']).envelope.intersects(win)] or [Polygon()])
    hard = pick('piers'); water, sand = minus(pick('water'), hard), minus(pick('beaches'), hard)
    low = set_precision(unary_union([water, sand]).buffer(.05).buffer(-.05), .01); high = win.difference(low)
    # 海や砂の中の小さなかけら(30㎡ 未満)は消し、陸の中の小さな水たまりは埋める
    bits = unary_union([q for q in parts(high) if q.area < 30 and q.intersects(line.buffer(SIDE + 9)) and not q.touches(win.boundary)] or [Polygon()])
    pits = unary_union([q for q in parts(low) if q.area < 40 and q.intersects(zone) and not q.touches(win.boundary)] or [Polygon()])
    spikes = [q for q in parts(minus(high, high.buffer(-.9).buffer(.95))) if q.area > .4 and q.intersects(zone) and q.boundary.intersection(low.buffer(.05)).length > .7 * q.length]   # 水へ突き出た細いとげ
    bits = unary_union([bits] + spikes)
    low = flat(low.union(bits).difference(pits)); high = win.difference(low)
    seam = linemerge([q for q in parts(high.boundary.difference(win.boundary.buffer(.05)).intersection(zone).difference(KEEP), 'LineString')] or [LineString([(0, 0), (1, 0)])])
    fill, dig = [pits], [bits]
    for s in parts(seam, 'LineString'):
        if s.length < 8: continue
        t = s.simplify(TOL, preserve_topology=False)
        for a in polygonize(unary_union([s, t])):
            if a.area < .003 or a.area > 60 * 40: continue
            (fill if low.contains(a.representative_point()) else dig).append(a)
    fill, dig = unary_union(fill), unary_union(dig)
    for area, land in TIPS:
        if area.intersects(zone) and area.within(win): fill, dig = unary_union([minus(fill, area), flat(land.intersection(low))]), unary_union([minus(dig, area), minus(flat(area.intersection(high)), land)])
    # 護岸のコンクリートと岸の線の間に残る、細い地面のすき間もコンクリートに
    solid = unary_union([pick(k) for k in LAND] + [LineString(r['pts']).buffer(r.get('lanes', 2) * 1.7 + 5) for r in d['roads'] if LineString(r['pts']).intersects(win)] + [fill])
    bare = minus(minus(high.intersection(zone), solid), dig); thin = unary_union([q for q in parts(minus(bare, bare.buffer(-2.2).buffer(2.4))) if q.area > .2 and q.buffer(.3).intersects(hard)] or [Polygon()])
    total += fill.area + dig.area
    print([round(v) for v in line.bounds], '埋める %.0f㎡ 削る %.0f㎡' % (fill.area, dig.area), '最大の点の数', max((len(s.coords) for s in parts(seam, 'LineString')), default=0))
    fill = unary_union([fill, thin]); f, g = sharp(fill), sharp(dig)
    wet = unary_union([q for q in parts(dig) if q.buffer(.5).intersection(water).area >= q.buffer(.5).intersection(sand).area] or [Polygon()]); dry = dig.difference(wet)
    for k in ('water', 'beaches'): edit(k, cut=f)
    join('piers', f)
    for k in LAND: edit(k, cut=g)
    if not wet.is_empty: join('water', wet, {'sea': True})
    if not dry.is_empty: join('beaches', dry)

for k in LAND: edit(k, cut=Polygon(P('4747,-499 4771,-493.5 4771,-488 4747,-493')))
join('water', Polygon(P('4747,-499 4771,-493.5 4771,-488 4747,-493')), {'sea': True})   # 河口の水と海の境目に残る、細い地面の線
join('piers', Polygon(P('4767,-560.5 4769.4,-560.5 4771.6,-554.8 4769,-554.8')))   # 河口の防波堤に残る 1m の地面
# -4000 の海岸: 砂浜・草地と護岸の境目(1m ずつの階段の形)も、まっすぐな線に
INNER = P('-4302.6,-554.2 -4068,-562.6 -3930,-567.6 -3846,-570.6 -3789,-573.6 -3704.5,-578.6 -3663.5,-580.6')
band = lambda P0, lo, hi: Polygon([(x, z + lo) for x, z in P0] + [(x, z + hi) for x, z in P0[::-1]])
for k in ('beaches', *LAND): edit(k, cut=band(INNER, -3.4, 3.4))
upper = band(INNER, -3.45, 0); join('beaches', flat(upper.intersection(box(-4400, -700, -3789.5, -500)))); join('parks', flat(upper.intersection(box(-3789.5, -700, -3600, -500))))
WET = P('-3833.5,-555.06 -3732.89,-543.22'); edit('piers', cut=box(-3834, -560, -3731, -541)); edit('water', cut=band(WET, -3, 0)); join('water', band(WET, 0, 3), {'sea': True})
# 赤: 砂浜へ突き出た草地 → 砂浜
spur = Polygon(P('4822,-567.6 4842,-562.9 4842,-549 4822,-549'))
gone = unary_union([shape(q).intersection(spur) for q in d['parks'] + d.get('lawns', []) if isinstance(q, dict) and 'o' in q and Polygon(q['o']).envelope.intersects(spur)])
for k in ('parks', 'lawns'):
    if k in d: edit(k, cut=spur)
join('beaches', spur); print('草地を除く %.0f㎡' % gone.area)
# 水色: 途切れた道。両側の道の向きに合わせた曲線で、同じ幅でつなぐ
a, ta, b, tb = (4784.0, -599.25), (.778, .628), (4846.1, -569.37), (.982, .19); L = 22
pts = [tuple((1-t)**3*a[i] + 3*(1-t)**2*t*(a[i]+ta[i]*L) + 3*(1-t)*t*t*(b[i]-tb[i]*L) + t**3*b[i] for i in (0, 1)) for t in np.linspace(0, 1, 31)]
road = LineString([(a[0] - ta[0] * 2, a[1] - ta[1] * 2)] + pts + [(b[0] + tb[0] * 2, b[1] + tb[1] * 2)]).buffer(3.73, cap_style=2)
near = [q for q in d['piers'] if Polygon(q['o']).envelope.intersects(road) and shape(q).intersection(road).area > 1]; old = unary_union([shape(q) for q in near])
window = LineString(pts).buffer(14, cap_style=2)   # この中の道は、新しい曲線の幅だけにする
joined = flat(unary_union([minus(old, window), road]).buffer(.03).buffer(-.03)); freed = minus(old.intersection(window), joined)
for k in LAND[1:]: edit(k, cut=flat(joined.intersection(window.buffer(3))))
d['piers'] = [q for q in d['piers'] if q not in near] + rings(joined, {}); join('parks', minus(freed.buffer(.05), joined)); print('道をつなぐ', len(near), '枚を 1 枚に。草地に戻す %.0f㎡' % freed.area)
d['edit20261228'] = True
# 仕上がりの点検: 線の近くに、細い陸の切れはしが残っていないか
for guide in GUIDES:
    zone = LineString(guide).buffer(SIDE + 9); w = zone.envelope.buffer(5); L = flat(unary_union([flat(shape(q).intersection(w)) for k in ('water', 'beaches') for q in d[k] if 'o' in q and Polygon(q['o']).envelope.intersects(w)])); H = flat(unary_union([flat(shape(q).intersection(w)) for q in d['piers'] if Polygon(q['o']).envelope.intersects(w)]))
    hole = [q for q in parts(minus(minus(zone, L), H)) if q.area < 25 and q.buffer(-.6).is_empty and q.area > .01]
    for q in hole:
        if q.area > .5: join('piers', q.buffer(.05, join_style=2))   # 1㎡ ほどのすき間はコンクリートで埋める
    if hole: print('細い残り', [(round(q.centroid.x, 1), round(q.centroid.y, 1), round(q.area, 2)) for q in hole][:12])
CITY.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':'))); print('変えた面積 %.0f㎡' % total)
