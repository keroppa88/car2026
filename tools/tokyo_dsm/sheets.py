# TOKYO マップの範囲で、高架・掘割(首都高・線路)がかかる 1/500 図郭(東京都の点群データの単位)を出す
import json, math, sys
import xml.etree.ElementTree as ET
from pyproj import Transformer
from shapely.geometry import Polygon, LineString, Point
from shapely.ops import unary_union
ROOT = '/home/claude/car2026'
area = json.load(open(f'{ROOT}/tools/tokyo-center-area.json'))['lonlat']
lat0 = (min(p[1] for p in area) + max(p[1] for p in area)) / 2; lon0 = (min(p[0] for p in area) + max(p[0] for p in area)) / 2
KX, KZ = math.cos(math.radians(lat0)) * 111320.0, 110574.0
A = Polygon(json.load(open(f'{ROOT}/map/nihonbashi-city.json'))['area']).buffer(30)
import gzip
R = ET.parse(gzip.open(sys.argv[1]) if sys.argv[1].endswith('.gz') else sys.argv[1]).getroot()
NODE = {n.get('id'): (float(n.get('lon')), float(n.get('lat'))) for n in R.iter('node')}
gx = lambda lon, lat: ((lon - lon0) * KX, -(lat - lat0) * KZ)
segs = []
for w in R.iter('way'):
    t = {x.get('k'): x.get('v') for x in w.iter('tag')}
    hw, rw = t.get('highway'), t.get('railway')
    if t.get('tunnel'): continue
    lay = t.get('layer', '0')
    if hw in ('motorway', 'motorway_link', 'construction'):
        if not (t.get('bridge') or t.get('cutting') or lay not in ('0',)): continue
    elif rw in ('rail', 'light_rail'):
        if not (t.get('bridge') or t.get('embankment') or lay not in ('0',)): continue
    else: continue
    ll = [NODE[n.get('ref')] for n in w.iter('nd') if n.get('ref') in NODE]
    if len(ll) < 2: continue
    L = LineString([gx(*p) for p in ll])
    if L.intersects(A): segs.append((L, ll))
print('高架・掘割の線', len(segs))
tr = Transformer.from_crs('EPSG:4326', 'EPSG:6677', always_xy=True)   # JGD2011 / 平面直角座標系 第9系 (x=東, y=北 で返る)
def code(e, n):
    # 区画(40km x 30km): 行 = 北 +300km から、列 = 西 -160km から。5000 図郭 10x10、500 図郭は 5000 図郭を 10x10
    r = math.floor((300000 - n) / 30000); c = math.floor((e + 160000) / 40000)
    top, left = 300000 - r * 30000, -160000 + c * 40000
    r5 = math.floor((top - n) / 3000); c5 = math.floor((e - left) / 4000)
    t5, l5 = top - r5 * 3000, left + c5 * 4000
    r05 = math.floor((t5 - n) / 300); c05 = math.floor((e - l5) / 400)
    return f'09{chr(65 + r)}{chr(65 + c)}{r5}{c5}{r05}{c05}'
sheets = set()
for L, ll in segs:
    # 地図の範囲の中だけ、10m おきに、まわり 20m
    G = L.intersection(A)
    for g in getattr(G, 'geoms', [G]):
        if g.length == 0: continue
        for k in range(int(g.length / 10) + 1):
            x, z = g.interpolate(k * 10).coords[0]
            lon, lat = x / KX + lon0, -z / KZ + lat0
            e, n = tr.transform(lon, lat)
            for de in (-20, 0, 20):
                for dn in (-20, 0, 20): sheets.add(code(e + de, n + dn))
print(len(sheets), '図郭'); print(' '.join(sorted(sheets)))
e, n = tr.transform(139.7671, 35.6812); print('東京駅', code(e, n))
