# 東京都の 3D 都市モデル(PLATEAU 2025年版、千代田区・中央区)の道路(tran)から、
# 車道部・交差部・歩道部・島(分離帯・植樹帯など)の面を取り出して、ゲームの座標(TOKYO)に直す
# 使い方: python3 -I plateau_roads.py tranのgmlのフォルダ... 出力.json
# 出典: 国土交通省 PLATEAU / 東京都(CC BY 4.0)
import sys, json, math, glob
import xml.etree.ElementTree as ET
from shapely.geometry import Polygon
from shapely.validation import make_valid
ROOT = __file__.rsplit('/tools/', 1)[0]
area = json.load(open(f'{ROOT}/tools/tokyo-center-area.json'))['lonlat']
lat0 = (min(p[1] for p in area) + max(p[1] for p in area)) / 2; lon0 = (min(p[0] for p in area) + max(p[0] for p in area)) / 2
KX, KZ = math.cos(math.radians(lat0)) * 111320.0, 110574.0
A = Polygon(json.load(open(f'{ROOT}/map/nihonbashi-city.json'))['area']).buffer(50)
G = '{http://www.opengis.net/gml}'
out, seen = [], set()
files = [f for d in sys.argv[1:-1] for f in sorted(glob.glob(d + '/*.gml'))]
for f in files:
    for ev, el in ET.iterparse(f, events=('end',)):
        tag = el.tag.split('}')[1]
        if tag not in ('TrafficArea', 'AuxiliaryTrafficArea'): continue
        gid = el.get(G + 'id')
        fn = el.find('{*}function'); fn = fn.text if fn is not None else ''
        # 平面の形は lod2 の面(lod3 は同じ面を細かい三角に割り、縁石の立ち上がりも入るので、高さを見るときに使う)
        ms = el.find('{*}lod2MultiSurface')
        if ms is None or gid in seen: el.clear(); continue
        seen.add(gid)
        for pl in ms.iter(G + 'posList'):
            v = list(map(float, pl.text.split()))
            pts = [((v[i + 1] - lon0) * KX, v[i + 2], -(v[i] - lat0) * KZ) for i in range(0, len(v), 3)]
            P = Polygon([(x, z) for x, _, z in pts])
            if not P.is_valid: P = make_valid(P)
            if P.area < 0.05 or not A.intersects(P): continue
            out.append({'k': ('A' if tag.startswith('Aux') else 'T') + fn, 'p': [[round(x, 2), round(y, 2), round(z, 2)] for x, y, z in pts[:-1]]})
        el.clear()
json.dump(out, open(sys.argv[-1], 'w'), separators=(',', ':'))
import collections; print(len(out), collections.Counter(o['k'] for o in out).most_common())
