"""Run from repo root with Shapely 2 and NumPy. OSM contributors (ODbL),
Tokyo DSM and PLATEAU via nihonbashi-city.json. Distances in metres.
Generate solid abutments with the streets cut out; use the same outline
for the visible tunnel lining and collision. Regenerate after make_rails.py.
"""
import gzip
import json
import math
import xml.etree.ElementTree as ET
from pathlib import Path

import numpy as np
import shapely as s

city = json.loads(Path('map/nihonbashi-city.json').read_text())
area = json.loads(Path('tools/tokyo-center-area.json').read_text())['lonlat']
if isinstance(area, str):
    area = json.loads(area)
lon, lat = (np.max(area, 0) + np.min(area, 0)) / 2
scale = math.cos(math.radians(lat)) * 111320
with gzip.open('tools/tokyo_dsm/tokyo-elevated.osm.gz') as f:
    root = ET.parse(f).getroot()
nodes = {n.get('id'): ((float(n.get('lon')) - lon) * scale,
                       (lat - float(n.get('lat'))) * 110574) for n in root.iter('node')}
ways, names = [], []
for w in root.iter('way'):
    tags = {q.get('k'): q.get('v') for q in w.iter('tag')}
    if tags.get('railway') != 'rail' or tags.get('tunnel'):
        continue
    points = [nodes[q.get('ref')] for q in w.iter('nd') if q.get('ref') in nodes]
    if len(points) >= 2:
        ways.append(s.LineString(points))
        names.append(tags.get('name', ''))
tree = s.STRtree(ways)

# Keep stacked structures and newer independent decks on piers.
# Infill the historic urban line (Shimbashi-Yurakucho, Kanda, Manseibashi).
footprints, samples, heights, solid = [], [], [], []
for i, rail in enumerate(city['rails']):
    if rail['kind'] == 'agt':
        continue
    line = s.LineString(rail['pts'])
    mid = line.interpolate(0.53, normalized=True)
    j = tree.nearest(mid)
    name = names[j] if mid.distance(ways[j]) < 0.5 else ''
    if '総武' in name:
        continue
    kanda = name in ('山手線', '京浜東北線', '中央本線') and mid.y < -920 and rail['h'] < 9.8
    south = name in ('山手線', '京浜東北線', '東海道本線') and -450 < mid.y < 1380
    if rail['kind'] != 'brick' and not (south or kanda):
        continue
    solid.append(i)
    footprints.append(line.buffer(2.29, cap_style='flat'))
    samples.extend(rail['pts'])
    heights.extend(rail['hs'])

# Merge adjacent tracks. Bridge decks over waterways stay open.
banks = s.union_all(footprints).buffer(2.8).buffer(-2.8)
water = [s.Polygon(w['o'], w.get('h', [])).buffer(0) for w in city['water']]
water += [s.LineString(w['pts']).buffer(w['w']/2) for w in city['rivers']]
banks = banks.difference(s.union_all(water).buffer(1.0))
cuts = []
for r in city['roads']:
    line = s.LineString(r['pts'])
    if not line.dwithin(banks, 45):
        continue
    width = r.get('w') or (4.5 if r['lanes'] == 1 and not r['oneway'] else 3.25*r['lanes'])
    cuts.append(line.buffer(width/2 + 1.55))
    if r.get('pair'):
        cuts.append(line.buffer(width/2 + r['pair']['gap'] + 1.55))
# Preserve raised footways alongside underpasses as well.
cuts.extend(s.Polygon(w['o'], w['h']).buffer(0.25) for w in city['pwalk'])
clear = s.union_all(cuts)
banks = banks.difference(clear).buffer(-0.32).buffer(0.32).simplify(0.085)
index = s.STRtree(s.points(samples))
def wall(ring):
    pts = np.array(ring.segmentize(3).coords)[:-1]
    # Extend into the girder without projecting through its upper surface.
    y = np.array(heights)[index.nearest(s.points(pts))] - 0.85
    return np.round(np.column_stack((pts, np.maximum(0.05, y))), 2).tolist()

blocks = [{'o': wall(b.exterior), 'h': [wall(h) for h in b.interiors if s.Polygon(h).area > 0.5]}
          for b in s.get_parts(banks) if b.area > 5]
safety = clear.buffer(-0.13)
for b in blocks:
    poly = s.Polygon([p[:2] for p in b['o']], [[p[:2] for p in h] for h in b['h']])
    assert poly.is_valid and not poly.intersects(safety), b['o'][0]
out = dict(solid=solid, blocks=blocks, tracks=len(city['rails']))
Path('map/nihonbashi-rail-walls.json').write_text(json.dumps(out, separators=(',', ':'))+'\n')
print(len(solid), 'tracks,', len(blocks), 'blocks')
