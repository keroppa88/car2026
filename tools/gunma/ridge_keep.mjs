// コースから見える稜線(空との境目)を求めて、地図データ(ridgeKeep)に書く(利用者の指示)。
// 遠くの山の地面は粗く描くが、ここに入った点のまわりだけは細かいまま残す(js/akagi-map.js)。
// 見る位置: コースの上、路面から 1.2m(運転席)と 5m(後ろからのカメラ)。全方向 2880 本の線を地面の高さに沿ってたどり、
//   いちばん見上げる角度が大きい点(= 空との境目)を拾う。
// 動かし方: node tools/gunma/ridge_keep.mjs akagi   (または haruna)。数分かかる
import fs from 'node:fs';
import { startServer, openCourse } from '../../test/lib/harness.mjs';
const course = process.argv[2] || 'akagi', file = `map/${course}-course.json`;
const s = await startServer(); const { browser, page } = await openCourse(s, { course }); await page.waitForTimeout(3000);
const pts = await page.evaluate(() => {
  const m = window.__mapDebug; let g; m.scene.traverse((o) => { if (o.name === 'AkagiGround') g = o; });
  const pa = g.geometry.attributes.position, n = pa.count; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (let i = 0; i < n; i++) { x0 = Math.min(x0, pa.getX(i)); x1 = Math.max(x1, pa.getX(i)); z0 = Math.min(z0, pa.getZ(i)); z1 = Math.max(z1, pa.getZ(i)); }
  const C = 6, cols = Math.round((x1 - x0) / C), rows = Math.round((z1 - z0) / C), H = new Float32Array((cols + 1) * (rows + 1));
  for (let i = 0; i < n; i++) H[Math.round((pa.getZ(i) - z0) / C) * (cols + 1) + Math.round((pa.getX(i) - x0) / C)] = pa.getY(i);
  const hAt = (x, z) => { const fx = (x - x0) / C, fz = (z - z0) / C, ix = Math.floor(fx), iz = Math.floor(fz); if (ix < 0 || iz < 0 || ix >= cols || iz >= rows) return null;
    const u = fx - ix, v = fz - iz, k = iz * (cols + 1) + ix; return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + cols + 1] * (1 - u) + H[k + cols + 2] * u) * v; };
  const keep = new Set(), R = m.gunmaCourse.route, step = Math.max(1, Math.round(R.length / 700)), NA = 2880;
  for (let k = 0; k < R.length; k += step) for (const eh of [1.2, 5]) {
    const p = R[k], ey = p.y + eh;
    for (let a = 0; a < NA; a++) {
      const th = a / NA * Math.PI * 2, dx = Math.cos(th), dz = Math.sin(th); let best = -1e9, bx = 0, bz = 0;
      for (let t = 4; t < 5000; t += Math.max(3, t * 0.004)) { const x = p.x + dx * t, z = p.z + dz * t, h = hAt(x, z); if (h === null) break; const e = (h - ey) / t; if (e > best) { best = e; bx = x; bz = z; } }
      if (best > -1e8) keep.add(Math.round((bx - x0) / C) + ',' + Math.round((bz - z0) / C));
    }
  }
  return [...keep].map((s) => { const [ix, iz] = s.split(',').map(Number); return [Math.round((x0 + ix * C) * 10) / 10, Math.round((z0 + iz * C) * 10) / 10]; });
});
const d = JSON.parse(fs.readFileSync(file, 'utf8')); d.ridgeKeep = pts; fs.writeFileSync(file, JSON.stringify(d));
console.log(course, '稜線の点', pts.length);
await browser.close(); s.stop(); process.exit(0);
