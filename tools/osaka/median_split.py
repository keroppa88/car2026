"""大阪: 上り・下りが並んで走る道のまん中の壁(利用者が線を引いた所、edits.MEDIAN_WALLS)。
2 本の道(どちらも 2 車線)の中心線を、線からそれぞれ 道の半分の幅 + 0.4m の所へ横にずらす。
するとそれぞれの内側の高欄が線の両側に背中合わせに立ち、まん中の壁になる(路面は重ならない)。線の両端 30m でなめらかに元へ戻す。
動かし方: python3 tools/osaka/median_split.py  (map/osaka-course.json を書きかえる。同じ線に 2 回かけても同じ結果)"""
import json, math
from pathlib import Path
from shapely.geometry import LineString, Point
import edits

OUT = Path(__file__).resolve().parents[2] / 'map/osaka-course.json'
H2 = 2 * 1.75 + 1.0   # 2 車線の道の半分の幅
TAPER = 30.0

def main():
    d = json.loads(OUT.read_text())
    for L in edits.MEDIAN_WALLS:
        line = LineString(L)
        if line.length < 100: continue   # 短い線(つなぎ)はずらさない
        moved = 0
        for o in d['spurs']:
            near = [q for q in o['p'] if line.distance(Point(q[0], q[2])) < 8]
            if len(near) < 5: continue
            for q in o['p']:
                p = Point(q[0], q[2]); dist = line.distance(p)
                if dist > 8: continue
                s = line.project(p)
                if s <= 0 or s >= line.length: continue
                a, b = line.interpolate(max(0, s - 1)), line.interpolate(min(line.length, s + 1))
                tx, tz = b.x - a.x, b.y - a.y; tl = math.hypot(tx, tz) or 1; nx, nz = tz / tl, -tx / tl
                c = line.interpolate(s); lat = (q[0] - c.x) * nx + (q[2] - c.y) * nz
                side = 1 if lat >= 0 else -1
                u = min(1.0, s / TAPER, (line.length - s) / TAPER); w = u * u * (3 - 2 * u)
                dl = (side * (H2 + 0.4) - lat) * w
                q[0] = round(q[0] + nx * dl, 2); q[2] = round(q[2] + nz * dl, 2); moved += 1
        print('まん中の壁の線', round(line.length), 'm: ずらした点', moved)
    d.pop('medianWalls', None)
    OUT.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))

if __name__ == '__main__':
    main()
