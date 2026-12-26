"""湘南 2026-12-27 の指示:
花水川橋(赤 -7308,-512 → -7624,-414): 1枚にまとめていた上下線を、写真のとおり 2 本の橋に分ける(間は川が見える)。真ん中の街灯は、それぞれの橋の外側へ。
柵: 赤・水色の線 = 歩道と車道の柵を途切れさせない(solidFences)。白の線 = 歩道と外の柵を延ばす(outerFences)。
python3 tools/shonan/edit_hanamizu.py → build_surfaces.py"""
import json, math
from pathlib import Path
from shapely.geometry import Polygon
ROOT = Path(__file__).resolve().parents[2]
CITY, LAMPS = ROOT / 'map/shonan-city.json', ROOT / 'map/shonan-lamps.json'
d = json.loads(CITY.read_text())
pair = [r for r in d['roads'] if r.get('bridge') and r.get('pair') and -7600 < r['pts'][0][0] < -7400]
assert len(pair) in (0, 2)
for r in pair: del r['pair']
# 橋の間: 橋のたもと(西)までは陸、その先は川だけにする(まとめていた時に隠れていた切れはしを消す)
A, B = (-7564.03, -446.31), (-7551.44, -429.39); T = (-0.9336, 0.3583); go = lambda p, k: (p[0] + T[0] * k, p[1] + T[1] * k)
bank, river = Polygon([A, B, go(B, 14), go(A, 14)]), Polygon([A, B, go(B, -118), go(A, -118)])
def shape(q): return Polygon(q['o'], q.get('h') or []).buffer(0)
def rings(g, base): return [{**base, 'o': [[round(x, 2), round(z, 2)] for x, z in p.exterior.coords[:-1]], 'h': [[[round(x, 2), round(z, 2)] for x, z in h.coords[:-1]] for h in p.interiors]} for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and p.area > 1]
for k in ('water', 'beaches'):
    out = []
    for q in d[k]:
        g = shape(q); main = k == 'water' and not q.get('sea') and g.area > 50000 and g.intersects(river)
        if not g.intersects(bank.union(river)): out.append(q); continue
        g = g.union(river).difference(bank) if main else g.difference(bank.union(river)); base = {a: b for a, b in q.items() if a not in ('o', 'h')}
        out += rings(g, base)
    d[k] = out
d['solidFences'] = [
    [[-3686.75, -1091.25], [-3926.5, -1006.25], [-4003, -979.25], [-4056.25, -960.25], [-4149.75, -928.75], [-4371.75, -854.75], [-4512.5, -807.75], [-4536.5, -801], [-4573.25, -793.5], [-4754.75, -759.75], [-4804, -749.5], [-4844, -737.75], [-4881.5, -724.75]],
    [[-4877.75, -713], [-4819.25, -732.5], [-4743, -747.75], [-4643, -767.25], [-4532.5, -788.5], [-4428.75, -822.25], [-4270.5, -874], [-4052, -947], [-3836, -1025], [-3684.5, -1077.5]]]
d['outerFences'] = [[[-4459.75, -829], [-4481.5, -822.25]], [[-4457, -807], [-4480.5, -799.75]]]
CITY.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
if pair:
    L = json.loads(LAMPS.read_text()); mid = [q for q in L['bridgeLamps'] if -7600 < q[0] < -7400]
    L['bridgeLamps'] = [q for q in L['bridgeLamps'] if q not in mid]
    for r in pair:
        (ax, az), (bx, bz) = r['pts'][0], r['pts'][-1]; n = math.hypot(bx - ax, bz - az); tx, tz = (bx - ax) / n, (bz - az) / n
        for x, z, *_ in mid:
            t = (x - ax) * tx + (z - az) * tz; t = max(6, min(n - 6, t)); px, pz = ax + tx * t, az + tz * t
            ox, oz = px - x, pz - z; k = math.hypot(ox, oz); ox, oz = ox / k, oz / k   # 外向き
            L['lamps'].append([round(px + ox * 6.0, 2), round(pz + oz * 6.0, 2), round(math.atan2(-ox, -oz), 3)])
    LAMPS.write_text(json.dumps(L, separators=(',', ':')))
