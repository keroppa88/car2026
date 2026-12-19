"""Filter DSM stripe detections against the local OSM extract (© OpenStreetMap contributors, ODbL).
Run via street.py so the pedestrian signals use the same set as the paint.
"""
import gzip
import json
from math import atan2, cos, hypot, radians, sin
from pathlib import Path
import xml.etree.ElementTree as ET

import shapely as s

HERE = Path(__file__).resolve().parent


def crossing_evidence():
    area = json.loads((HERE.parent / 'tokyo-center-area.json').read_text())['lonlat']
    if isinstance(area, str):
        area = json.loads(area)
    lon, lat = [(min(v)+max(v))/2 for v in zip(*area)]
    scale = cos(radians(lat))*111320
    with gzip.open(HERE / 'tokyo-elevated.osm.gz') as f:
        root = ET.parse(f).getroot()

    def marked(el, key):
        tags = {t.get('k'): t.get('v') for t in el.iter('tag')}
        return (tags.get(key) == 'crossing' and tags.get('crossing') not in
                ('unmarked','informal','no') and tags.get('crossing:markings') != 'no')

    nodes, points, ways = {}, [], []
    for n in root.iter('node'):
        xy = ((float(n.get('lon'))-lon)*scale, (lat-float(n.get('lat')))*110574)
        nodes[n.get('id')] = xy
        if marked(n,'highway'):
            points.append(s.Point(xy))
    for w in root.iter('way'):
        if marked(w,'footway'):
            ways.append(s.LineString([nodes[n.get('ref')] for n in w.iter('nd')]))
    return s.STRtree(points), s.STRtree(ways)


def offsets(q, x, z):
    X,Z,a = q[:3]
    return (x-X)*cos(a)-(z-Z)*sin(a), (x-X)*sin(a)+(z-Z)*cos(a)


def segment(q):
    x,z,a,w = q[:4]
    return s.LineString([(x+u*cos(a),z-u*sin(a)) for u in (-w/2,w/2)])


def footprint(q):
    return segment(q).buffer(q[4]/2,cap_style='flat')


def duplicate(q, other):
    # Compare the paint edges along the street. Separate halves across a
    # traffic island have little transverse overlap and may both be needed.
    x,z,a,w,h = other[:5]
    c = abs(cos(a-q[2]))
    if c < .84:
        if hypot(x-q[0],z-q[1]) > (q[3]+w+h+q[4])/2:
            return False
        return footprint(q).intersection(footprint(other)).area > .2*min(q[3]*q[4],w*h)
    u,v = offsets(q,x,z)
    overlap = (q[3]+w*c)/2-abs(u)
    return overlap >= .35*min(q[3],w) and abs(v) <= (q[4]+h)/2+4


def review(data):
    edits = json.loads((HERE/'crossing_edits.json').read_text())
    additions, removals = [], []
    for action,x,z,X,Z in edits:
        q = [(x+X)/2,(z+Z)/2,atan2(z-Z,X-x),hypot(X-x,Z-z),4,1,0]
        (additions if action == 'add' else removals).append(q)
    points, ways = crossing_evidence()
    candidates = []
    for q in data['crosswalks']:
        x,z,a,w,h = q[:5]
        if any(hypot(x-X,z-Z) < 5 and abs(cos(a-b))>.7
               for X,Z,b,*_ in removals):
            continue
        # Edit 22 also covers the south end of a second, extended stripe.
        # Keep only its north carriageway, up to the divider.
        if (x,z) == (28.68,-426.92):
            x += cos(a)*w/4
            z -= sin(a)*w/4
            w /= 2
            q = [x,z,a,w,h,*q[5:]]
        line = segment(q)
        # Require evidence inside the crossing, not simply near a street
        # corner or in a break between median segments.
        score = 0
        for i in points.query(line,'dwithin',distance=4):
            u,v = offsets(q,*points.geometries[i].coords[0])
            if abs(u) <= .45*w and abs(v) <= h/2+1.5:
                score = max(score, 5-abs(v))
        for i in ways.query(line,'dwithin',distance=4):
            way = ways.geometries[i]
            u,v = offsets(q,*way.coords[0])
            U,V = offsets(q,*way.coords[-1])
            if abs(U-u) < 1.5*abs(V-v):
                continue
            overlap = min(w/2,max(u,U))-max(-w/2,min(u,U))
            if overlap >= .4*w and abs(v+V)/2 <= h/2+1.5:
                score = max(score, 10-abs(v+V)/2)
        if score:
            candidates.append((score,q))

    kept = additions.copy()
    for _,q in sorted(candidates,key=lambda entry:-entry[0]):
        if not any(abs(k[0]-q[0])<55 and abs(k[1]-q[1])<55 and
                   (duplicate(q,k) or duplicate(k,q)) for k in kept):
            kept.append(q)
    # road_marks25.py derives stop bars from the original crossing width
    # and approach direction. Retain only bars owned by surviving detections.
    stops = []
    for x,z,a,w,h,_,oneway in kept[len(additions):]:
        for side in ([-1] if oneway else [-1,1]):
            v = side*(h/2+2.225)
            u = 0 if oneway else -side*w/4
            stops.append((x+u*cos(a)+v*sin(a),z-u*sin(a)+v*cos(a),a))
    keys = {}
    for x,z,a in stops:
        keys.setdefault(a,[]).append((x,z))
    bars = [r for r in data['stoplines'] if any(hypot(x-r[0],z-r[1]) < .03
            for x,z in keys.get(r[2],[]))]
    print('crossings',len(data['crosswalks']),len(candidates),len(kept),'stops',len(bars))
    return dict(crosswalks=kept,stoplines=bars,manual=len(additions))
