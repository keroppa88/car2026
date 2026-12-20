# 3面図のシートから、1人ずつ(正面・後ろ・横)切り抜く
import json, numpy as np, cv2, sys
SHEETS = [
 ('75410e0f', '10代男性', ['学生服','ヤンキー','私服','コート'], [1.68,1.70,1.66,1.66]),
 ('4bbc48d8', '20代男性', ['サラリーマン','作業服','私服','作業服2'], [1.72]*4),
 ('18758e80', '30代男性', ['サラリーマン','作業服','私服','私服2'], [1.71]*4),
 ('6e8c4795', '40代男性', ['私服フリーランス','サラリーマン','作業服','コート'], [1.70]*4),
 ('70b0deb9', '50代男性', ['私服経営者','私服経営者2','フリーランス','サラリーマン'], [1.69]*4),
 ('1832b489', '60代男性', ['日雇い労働者','パチンカス','サラリーマン','フリーランス'], [1.67]*4),
 ('51a73bf9', '70代男性', ['コート','年金生活者','買い物客','散歩老人'], [1.64]*4),
 ('3e341e3a', '10代女性', ['中高生制服','中高生ジャージ','小学生私服','ギャル'], [1.57,1.57,1.32,1.58]),
 ('7f41c616', '20代女性', ['ギャル','OL','店員','会社制服事務員'], [1.59]*4),
 ('9eee3028', '30代女性', ['子連れ主婦','買い物主婦','店員','会社員'], [1.58]*4),
 ('b32eff4c', '40代女性', ['小学高学年子連れ主婦','買い物主婦','店員1','店員2'], [1.57]*4),
 ('59c325bb', '70代女性', ['乳母車で買い物','野良仕事','買い物客','立ち話'], [1.48,1.50,1.50,1.50]),
 ('5e53d3ce', '男性労働者', ['30代野良仕事男','40代野良仕事男','30代工場労働者','40代港湾労働者'], [1.70]*4),
 ('0ca2bbce', '男性職種制服', ['介護士男30代','警官30代','警官50代','60代警備員'], [1.72,1.74,1.72,1.68]),
 ('20bc8a83', '工事配送', ['工事現場監督','工事作業員1','工事作業員2','配送業者'], [1.71]*4),
]
out = []
for sid, sheet, names, hts in SHEETS:
    im = cv2.imread(f'src/{sid}-image.jpg'); g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY)
    H, W = g.shape
    # 横の補助線(薄い灰色、2px)を消す: 横に長く続く灰色の所だけ白にする
    gl = ((g > 120) & (g < 245)).astype(np.uint8)
    lines = cv2.morphologyEx(gl, cv2.MORPH_OPEN, np.ones((1, 121), np.uint8))
    lines = cv2.dilate(lines, np.ones((3, 1), np.uint8))
    graw = g.copy()
    g = g.copy(); g[(lines > 0) & (g > 120)] = 255
    lrows = np.nonzero((lines > 0).sum(1) > W * .3)[0]
    isline = np.zeros(H, bool); isline[lrows] = True
    # 背景: 外から明るい所(白と薄い灰色の線)をたどる
    light = (g > 180).astype(np.uint8)
    light[0, :] = 1; light[-1, :] = 1; light[:, 0] = 1; light[:, -1] = 1
    n, lab = cv2.connectedComponents(light, connectivity=4)
    bg = lab == lab[0, 0]
    fg = (~bg).astype(np.uint8)
    # 線が人の輪郭のすき間から入った所をふさぐ: 小さい穴を閉じる
    fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    nf, labf, stf, _ = cv2.connectedComponentsWithStats(fg, 8)
    # 足の間など、人に囲まれた背景: 紙の白か補助線の灰色で、補助線が横切っているもの
    wht = graw > 238
    near = np.zeros_like(wht); near[3:-3] = (wht[:-6] | wht[1:-5]) & (wht[6:] | wht[5:-1])
    paper = wht | (isline[:, None] & (graw > 150) & (graw <= 245) & near)
    n1, lab1, st1, _ = cv2.connectedComponentsWithStats((paper & ~bg).astype(np.uint8), 4)
    for i in range(1, n1):
        x, y, w, h, a = st1[i]
        if a < 30: continue
        # 外の背景につながっている所(すでに透明)は除いて、残りを調べる
        r = (lab1[y:y+h, x:x+w] == i) & ~bg[y:y+h, x:x+w]
        a = int(r.sum())
        if a < 30: continue
        ys, xs_ = np.nonzero(r)
        x, y, w, h = x + xs_.min(), y + ys.min(), xs_.max() - xs_.min() + 1, ys.max() - ys.min() + 1
        r = r[ys.min():ys.max() + 1, xs_.min():xs_.max() + 1]
        rows = [k for k in range(h) if isline[y + k] and r[k].sum() >= max(4, .6 * r[k:k+1].shape[1] * 0)]
        if not rows: continue
        sub = graw[y:y+h, x:x+w]
        # 補助線の行で、領域の幅いっぱいが灰色になっていること
        ok = False
        for k in rows:
            xs = np.nonzero(r[k])[0]
            if len(xs) >= 4 and len(xs) >= .8 * (xs.max() - xs.min() + 1) and (sub[k, xs] < 240).mean() > .75: ok = True
        if not ok: continue
        white = r & (sub > 238)
        if h < 20 or a < 150 or white.sum() < .6 * a or sub[white].std() > 5: continue
        # 足の高さ(体の下半分より下)にあるものだけ: 穴のまわりの人の上下の範囲で測る
        ring = cv2.dilate(r.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool) & ~r
        ids = labf[y:y+h, x:x+w][ring[:h, :w]] if False else None
        yy0, xx0 = max(0, y - 2), max(0, x - 2)
        win = labf[yy0:y+h+2, xx0:x+w+2]
        rr = np.zeros(win.shape, bool); rr[y-yy0:y-yy0+h, x-xx0:x-xx0+w] = r
        ring = cv2.dilate(rr.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool) & ~rr
        cand = win[ring]; cand = cand[cand > 0]
        if not len(cand): continue
        fid = np.bincount(cand).argmax()
        rel = (y + h / 2 - stf[fid, 1]) / max(1, stf[fid, 3])
        if rel < .55: continue
        fg[y:y+h, x:x+w][r] = 0
    # 左の文字(ラベル)を消す: 小さい部品で、大きい部品(人)の枠の外にあるもの
    n0, lab0, st0, _ = cv2.connectedComponentsWithStats(fg, 8)
    bigs = [st0[i] for i in range(1, n0) if st0[i, 3] > 200]
    for i in range(1, n0):
        x, y, w, h, a = st0[i]
        if h > 120: continue
        cx, cy = x + w / 2, y + h / 2
        inside = any(bx - 8 <= cx <= bx + bw + 8 and by - 8 <= cy <= by + bh + 8 for bx, by, bw, bh, _ in bigs)
        if not inside: fg[lab0 == i] = 0
    # 人のかたまり: 背の高いもの(文字・題は小さい)
    big = cv2.dilate(fg, np.ones((25, 25), np.uint8))
    n, lab2, st, cen = cv2.connectedComponentsWithStats(big, 8)
    comps = [i for i in range(1, n) if st[i, 3] > 250]
    # 行: 縦を 4 つに。列: 横の位置で 3 つに分ける
    cells = {}
    ys = sorted(cen[i][1] for i in comps)
    for i in comps:
        cy = cen[i][1]; r = int((cy - 250) / ((H - 250) / 4)); r = max(0, min(3, r))
        cells.setdefault(r, []).append(i)
    for r in range(4):
        items = sorted(cells.get(r, []), key=lambda i: cen[i][0])
        # 横の位置の大きなすき間で 3 つの列に
        xs = [cen[i][0] for i in items]
        gaps = sorted(range(1, len(xs)), key=lambda k: -(xs[k] - xs[k - 1]))[:2]
        cuts = sorted(gaps); groups = []; a = 0
        for c in cuts + [len(items)]: groups.append(items[a:c]); a = c
        if len(groups) != 3: print('!!', sheet, r, len(items), xs); continue
        views = []
        for gi, grp in enumerate(groups):
            m = np.zeros_like(fg)
            for i in grp: m |= ((lab2 == i) & (fg > 0)).astype(np.uint8)
            yy, xx = np.nonzero(m); y0, y1, x0, x1 = yy.min(), yy.max() + 1, xx.min(), xx.max() + 1
            crop = im[y0:y1, x0:x1]; a = (m[y0:y1, x0:x1] * 255).astype(np.uint8)
            a = cv2.GaussianBlur(a, (3, 3), 0)
            rgba = np.dstack([crop, a])
            fn = f'out/{sid}_{r}_{"fbs"[gi]}.png'; cv2.imwrite(fn, rgba)
            views.append({'file': fn, 'w': int(x1 - x0), 'h': int(y1 - y0)})
        out.append({'sheet': sheet, 'name': names[r], 'height': hts[r], 'views': views})
json.dump(out, open('people.json', 'w'), ensure_ascii=False, indent=1)
print(len(out))
