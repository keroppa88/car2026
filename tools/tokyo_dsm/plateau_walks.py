# TOKYO(nihonbashi): 東京都の 3D 都市モデル(2025年版)の歩道部の面を、段差のある歩道(高さ 0.15m)としてゲームに入れる
# 使い方: python3 -I plateau_walks.py roads_game.json   (plateau_roads.py の出力)
#  - 歩道部(TrafficArea 2000)の面を全部合わせ、地図の範囲で切り、0.1m で形を簡単にする
#  - map/nihonbashi-city.json の pwalk = [{o: 外周, h: [穴...]}, ...](ゲームの座標 [x, z])
#    osm-city.js が、上面(0.15m)・縁石の立ち上がり・車が乗り上げられる見えない坂(縁から外へ 0.5m)を作る
# 出典: 国土交通省 PLATEAU / 東京都(CC BY 4.0)
import json, os, sys
import numpy as np
from shapely.geometry import Polygon
from shapely.ops import unary_union
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
CITY = os.path.join(ROOT, 'map', 'nihonbashi-city.json')
D = json.load(open(CITY)); R = json.load(open(sys.argv[1]))
A = Polygon(D['area'])
W = []
for o in R:
    if o['k'] != 'T2000': continue
    P = Polygon([(q[0], q[2]) for q in o['p']]).buffer(0)
    if P.is_valid and not P.is_empty and P.intersects(A): W.append(P)
U = unary_union(W).buffer(0.05).buffer(-0.05).intersection(A).simplify(0.1)
out = []
for g in getattr(U, 'geoms', [U]):
    if g.geom_type != 'Polygon' or g.area < 1: continue
    out.append({'o': [[round(x, 2), round(z, 2)] for x, z in g.exterior.coords[:-1]], 'h': [[[round(x, 2), round(z, 2)] for x, z in r.coords[:-1]] for r in g.interiors if len(r.coords) > 3]})
D['pwalk'] = out
json.dump(D, open(CITY, 'w'), ensure_ascii=False, separators=(',', ':'))
print('歩道の面', len(out), ' 面積', round(sum(Polygon(p['o']).area for p in out)), 'm²  点', sum(len(p['o']) + sum(len(h) for h in p['h']) for p in out))
