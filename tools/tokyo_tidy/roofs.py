# ランドマークの屋上の小さい物(機械・配管・アンテナ・小さい塔屋)をなくし、跡を屋上の面でふさぐ
# python3 tools/tokyo_tidy/roofs.py もとの.json 出力.json
import json, math, sys, cv2, numpy as np
KEEP = ('丸の内駅舎', '本願寺', '和光', '三越本店', '日枝神社', '水天宮', '明治座', '歌舞伎座', '三菱一号館', '日本銀行本店', '日比谷公会堂')   # 屋根の形が見どころの建物
G, SMALL, TALL, AREA = .5, 9., 16., 170.   # 升 m、これより細い物、高さ、広さ
D = json.load(open(sys.argv[1])); total = [0, 0, 0]
for L in D['landmarks']:
    w = np.array(L['walls'], float).reshape(-1, 3, 3); r = np.array(L['roofs'], float).reshape(-1, 3, 3); total[0] += len(w) + len(r)
    if any(k in L['label'] for k in KEEP): total[1] += len(w) + len(r); continue
    A = np.concatenate([w, r]); x0, z0 = A[:, :, 0].min() - 4, A[:, :, 2].min() - 4; W, H = int((A[:, :, 0].max() + 4 - x0) / G) + 1, int((A[:, :, 2].max() + 4 - z0) / G) + 1
    n = np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0]); ny = np.abs(n[:, 1]) / (np.linalg.norm(n, axis=1) + 1e-12); y = np.where(ny > .3, A[:, :, 1].mean(1), A[:, :, 1].max(1))
    Q = np.round((A[:, :, [0, 2]] - [x0, z0]) / G * 16).astype(np.int32); top = np.zeros((H, W), np.float32)
    for i in np.argsort(y):
        if ny[i] > .3: cv2.fillConvexPoly(top, Q[i], float(y[i]), 8, 4)
    kern = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(SMALL / G) | 1,) * 2); base = cv2.morphologyEx(top, cv2.MORPH_OPEN, kern)
    num, lab, st, _ = cv2.connectedComponentsWithStats(((top > base + .3) & (base > 6)).astype(np.uint8), connectivity=8); gone = np.zeros((H, W), np.uint8)
    for k in range(1, num):
        m = lab == k; up = np.percentile((top - base)[m], 90)
        if up < TALL: gone[m] = 1
    wide = cv2.dilate(base, np.ones((5, 5), np.uint8)); C = A.mean(1); ci, cj = ((C[:, 2] - z0) / G).astype(int), ((C[:, 0] - x0) / G).astype(int)
    V = A.reshape(-1, 3); vi, vj = ((V[:, 2] - z0) / G).astype(int).reshape(-1, 3), ((V[:, 0] - x0) / G).astype(int).reshape(-1, 3); hi = A[:, :, 1].max(1)
    for _ in range(6):   # 下の階から続く壁が残る物(建物のふちに立つ塔屋など)は、壁 1 枚だけ立ち残るので、丸ごと残す
        near = cv2.dilate(gone, np.ones((5, 5), np.uint8)); drop = (A[:, :, 1].min(1) > wide[ci, cj] - .15) & (near[ci, cj] > 0) & ((ny < .3) | (y > wide[ci, cj] + .15)) & (wide[ci, cj] > 6)
        L2 = cv2.dilate((lab * gone).astype(np.float32), np.ones((5, 5), np.uint8)); keep = set()
        for q in np.nonzero(~drop & (hi > wide[ci, cj] + .9))[0]:
            for a, b in [(ci[q], cj[q])] + [(vi[q, t], vj[q, t]) for t in range(3)]:
                if L2[a, b] and hi[q] > base[a, b] + .9: keep.add(int(L2[a, b]))
        if not keep: break
        gone[np.isin(lab, list(keep))] = 0
    # 壁のへりの低い立ち上がりも同じ決まりで消える。消した跡は、屋上の高さの長方形でふさぐ
    fill = []; todo = gone & cv2.erode((base > 6).astype(np.uint8), np.ones((3, 3), np.uint8));   # 壁から外へはみ出さない(はみ出すと、壁に黒いギザギザが見える)
    lower = cv2.erode(base, np.ones((3, 3), np.uint8)); todo &= (lower > base - 1.2).astype(np.uint8); level = np.round(base, 1)
    ys, xs = np.nonzero(todo)
    for i, j in zip(ys, xs):
        if not todo[i, j]: continue
        v = level[i, j]; a = j
        while a < W and todo[i, a] and level[i, a] == v: a += 1
        b = i + 1
        while b < H and todo[b, j:a].all() and (level[b, j:a] == v).all(): b += 1
        todo[i:b, j:a] = 0; X, Z, X1, Z1 = x0 + j * G, z0 + i * G, x0 + a * G, z0 + b * G; X, Z, X1, Z1 = [round(q, 2) for q in (X, Z, X1, Z1)]; v = round(float(v) - .04, 2)
        fill += [X, v, Z, X1, v, Z1, X1, v, Z, X, v, Z, X, v, Z1, X1, v, Z1]
    dw, dr = drop[:len(w)], drop[len(w):]; tw, tr = [np.array(L[k]).reshape(-1, 9) for k in ('walls', 'roofs')]
    L['walls'] = tw[~dw].ravel().tolist(); L['roofs'] = tr[~dr].ravel().tolist() + fill; m = (len(L['walls']) + len(L['roofs'])) // 9; total[1] += m; total[2] += len(fill) // 9
    print(L['label'], len(w) + len(r), '→', m, 'ふさぎ', len(fill) // 9)
print('三角形', total[0], '→', total[1], 'うち跡をふさぐ面', total[2]); json.dump(D, open(sys.argv[2], 'w'), ensure_ascii=False, separators=(',', ':'))
