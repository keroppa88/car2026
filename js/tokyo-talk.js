// TOKYO: 降車モードで人のそばの範囲に入ると、台詞の吹き出し(2D の板)が出る。範囲を出ると消える
import * as T from '../lib/three.module.js';
const TALKS = [
  { at: [395.5, -966], face: 1.74,   // 三越の前の黄金仮面。face = 吹き出しの先の高さ(m)
    area: [[394, -966.25], [394.75, -964.5], [396, -964.75], [397.25, -965.5], [397.25, -966.25], [396.5, -967.75], [395.5, -968], [394.25, -967.25]],
    lines: ['カーーーーカッカッカッカ！', 'カッカクーカッ！'] },
];
const W = 1024, H = 532, WIDE = 1.62, TIP = [6, 466];   // 絵の大きさ(px)・板の幅(m)・しっぽの先(px)

function picture(lines) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const q = c.getContext('2d'), l = 158, t = 8, r = W - 8, b = H - 8, k = 88;
  q.beginPath(); q.moveTo(l + k, t); q.lineTo(r - k, t); q.quadraticCurveTo(r, t, r, t + k); q.lineTo(r, b - k); q.quadraticCurveTo(r, b, r - k, b); q.lineTo(l + k, b); q.quadraticCurveTo(l, b, l, b - k * .75);
  q.lineTo(...TIP); q.lineTo(l, b - k - 34); q.lineTo(l, t + k); q.quadraticCurveTo(l, t, l + k, t); q.closePath();
  q.fillStyle = '#fff'; q.fill(); q.lineWidth = 9; q.lineJoin = 'round'; q.strokeStyle = '#000'; q.stroke();
  const room = r - l - 56, font = (s) => { q.font = `700 ${s}px "Noto Sans JP","Hiragino Sans","Yu Gothic",sans-serif`; }; let size = 92; font(size);
  const widest = Math.max(...lines.map((s) => q.measureText(s).width)); if (widest > room) font(size = Math.floor(size * room / widest));
  q.fillStyle = '#111'; q.textAlign = 'center'; q.textBaseline = 'middle'; const step = Math.min(size * 1.5, (b - t - 60) / lines.length); lines.forEach((s, i) => q.fillText(s, (l + r) / 2, (t + b) / 2 + (i - (lines.length - 1) / 2) * step));
  const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4; return map;
}
const inside = (x, z, ring) => { let hit = false; ring.forEach(([a, b], i) => { const [c, d] = ring[(i + 1) % ring.length]; if ((b > z) !== (d > z) && x < a + (c - a) * (z - b) / (d - b)) hit = !hit; }); return hit; };

export function tokyoTalk(scene) {
  const all = TALKS.map(({ at, face, area, lines }) => {
    const s = new T.Sprite(new T.SpriteMaterial({ map: picture(lines), transparent: true, alphaTest: .5, depthFunc: T.AlwaysDepth, depthWrite: true, fog: false, toneMapped: false }));
    s.scale.set(WIDE, WIDE * H / W, 1); s.center.set((TIP[0] / W) - .12 / WIDE, 1 - TIP[1] / H); s.position.set(at[0], face, at[1]); s.renderOrder = 50; s.visible = false; s.name = 'tokyo-talk'; scene.add(s); return { s, area };
  });
  return (foot) => { for (const { s, area } of all) s.visible = !!foot && inside(foot.x, foot.z, area); };   // foot: 歩いている人の位置(車に乗っている時は null)
}
