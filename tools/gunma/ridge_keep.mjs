// コースから見える稜線(空との境目)を求めて、地図データ(ridgeKeep: 中の地面、ridgeKeepFar: 地図の外の遠い地面)に書く(利用者の指示)。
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
  // 地図の外の遠い地面(AkagiFarGround)の升目: 中の地面の外はこちらの高さでたどる
  let fg; m.scene.traverse((o) => { if (o.name === 'AkagiFarGround') fg = o; });
  const fp = fg.geometry.attributes.position, fn = fp.count; let fx0 = 1e9, fz0 = 1e9, fx1 = -1e9, fz1 = -1e9;
  for (let i = 0; i < fn; i++) { fx0 = Math.min(fx0, fp.getX(i)); fx1 = Math.max(fx1, fp.getX(i)); fz0 = Math.min(fz0, fp.getZ(i)); fz1 = Math.max(fz1, fp.getZ(i)); }
  const FC = Math.abs(fp.getX(1) - fp.getX(0)), fcols = Math.round((fx1 - fx0) / FC), frows = Math.round((fz1 - fz0) / FC), FH = new Float32Array((fcols + 1) * (frows + 1));
  for (let i = 0; i < fn; i++) FH[Math.round((fp.getZ(i) - fz0) / FC) * (fcols + 1) + Math.round((fp.getX(i) - fx0) / FC)] = fp.getY(i);
  const farAt = (x, z) => { const fx = (x - fx0) / FC, fz = (z - fz0) / FC, ix = Math.floor(fx), iz = Math.floor(fz); if (ix < 0 || iz < 0 || ix >= fcols || iz >= frows) return null;
    const u = fx - ix, v = fz - iz, k = iz * (fcols + 1) + ix; return (FH[k] * (1 - u) + FH[k + 1] * u) * (1 - v) + (FH[k + fcols + 1] * (1 - u) + FH[k + fcols + 2] * u) * v; };
  const keepFar = new Set();
  const hAt = (x, z) => { const fx = (x - x0) / C, fz = (z - z0) / C, ix = Math.floor(fx), iz = Math.floor(fz); if (ix < 0 || iz < 0 || ix >= cols || iz >= rows) return farAt(x, z);
    const u = fx - ix, v = fz - iz, k = iz * (cols + 1) + ix; return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + cols + 1] * (1 - u) + H[k + cols + 2] * u) * v; };
  const keep = new Set(), R = m.gunmaCourse.route, step = Math.max(1, Math.round(R.length / 700)), NA = 2880;
  for (let k = 0; k < R.length; k += step) for (const eh of [1.2, 5]) {
    const p = R[k], ey = p.y + eh;
    for (let a = 0; a < NA; a++) {
      const th = a / NA * Math.PI * 2, dx = Math.cos(th), dz = Math.sin(th); let best = -1e9, bx = 0, bz = 0;
      for (let t = 4; t < 9000; t += Math.max(3, t * 0.004)) { const x = p.x + dx * t, z = p.z + dz * t, h = hAt(x, z); if (h === null) break; const e = (h - ey) / t; if (e > best) { best = e; bx = x; bz = z; } }
      if (best > -1e8) { const ix = Math.round((bx - x0) / C), iz = Math.round((bz - z0) / C);
        if (ix >= 0 && iz >= 0 && ix <= cols && iz <= rows) keep.add(ix + ',' + iz); else keepFar.add(Math.round((bx - fx0) / FC) + ',' + Math.round((bz - fz0) / FC)); }
    }
  }
  const toXZ = (set, ox, oz, c) => [...set].map((s) => { const [ix, iz] = s.split(',').map(Number); return [Math.round((ox + ix * c) * 10) / 10, Math.round((oz + iz * c) * 10) / 10]; });
  return { near: toXZ(keep, x0, z0, C), far: toXZ(keepFar, fx0, fz0, FC) };
});
const d = JSON.parse(fs.readFileSync(file, 'utf8')); d.ridgeKeep = pts.near; d.ridgeKeepFar = pts.far; fs.writeFileSync(file, JSON.stringify(d));
console.log(course, '稜線の点', pts.near.length, '遠くの山の稜線の点', pts.far.length);
await browser.close(); s.stop(); process.exit(0);
