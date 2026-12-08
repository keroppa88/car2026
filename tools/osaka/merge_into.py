"""大阪: わき道が別の道へ合流する所(利用者の線、edits.MERGE_INTO)。
合流する道は、相手の道と路面が重なる所・すぐ横に並ぶ所で相手と同じ高さにし(段がないので内側の壁は出ず、1 枚の路面になる)、
その手前 120m でなめらかに元の高さへ戻す。終わりの通行止め(コーン・端の壁)はなくす(end を 'merge' に)
動かし方: python3 tools/osaka/merge_into.py  (map/osaka-course.json を書きかえる)"""
import json, math
from pathlib import Path
from shapely.geometry import LineString, Point
import edits

OUT = Path(__file__).resolve().parents[2] / 'map/osaka-course.json'


def half(o, k): return o['ln'][min(k, len(o['ln']) - 1)] * 1.75 + 1


def main():
    d = json.loads(OUT.read_text()); S = d['spurs']
    for st in edits.MERGE_INTO:
        o, t = S[st['spur']], S[st['into']]; P, T = o['p'], t['p']; L = LineString([(q[0], q[2]) for q in T])
        dy = [None] * len(P)
        for k, q in enumerate(P):
            j = min(range(len(T)), key=lambda j: (T[j][0] - q[0]) ** 2 + (T[j][2] - q[2]) ** 2)
            if L.distance(Point(q[0], q[2])) < half(o, k) + half(t, j) + 1.0: dy[k] = T[j][1] - q[1]
        ks = [k for k in range(len(P)) if dy[k] is not None]
        if not ks: continue
        k0 = ks[0]
        for k in range(k0, len(P)):   # 並び始めから終わりまでは相手と同じ高さ
            if dy[k] is None:
                q = P[k]; j = min(range(len(T)), key=lambda j: (T[j][0] - q[0]) ** 2 + (T[j][2] - q[2]) ** 2); dy[k] = T[j][1] - q[1]
        # 手前は 120m(道の始まりがそれより近い時は始まりまで)で、まっすぐな坂で元の高さへ。道の始まりの点は動かさない(つながる道とずれないように)
        cum = [0.0] * (k0 + 1)
        for k in range(k0 - 1, -1, -1): cum[k] = cum[k + 1] + math.hypot(P[k + 1][0] - P[k][0], P[k + 1][2] - P[k][2])
        span = min(120.0, cum[0])
        for k in range(k0 - 1, -1, -1):
            if cum[k] >= span: break
            dy[k] = dy[k0] * (1 - cum[k] / span)
        for k in range(len(P)):
            if dy[k]: P[k][1] = round(P[k][1] + dy[k], 2)
        o['end'] = 'merge'
        print('合流', st['spur'], '→', st['into'], ': 同じ高さにした点', len(P) - k0)
    OUT.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))


if __name__ == '__main__':
    main()
