// コースから絶対に見えない山の地面(4×4 升目 = 24m の区画)を求めて、地図データ(hideGround)に書く(利用者の指示)。
// 見る位置: コースの上、路面から 10m(後ろからのカメラより高め)。全方向 2880 本の線を地面の高さに沿ってたどる。
// 地面から 25m 上(木のてっぺん)まで見える所は「見える」とする(残す側に倒す)。区画の点が 1 つでも見えれば区画は残す。
// 動かし方: node tools/gunma/hidden_ground.mjs akagi   (または haruna)。数分かかる
import fs from 'node:fs';
import { startServer, openCourse } from '../../test/lib/harness.mjs';
const course = process.argv[2] || 'akagi', file = `map/${course}-course.json`;
const s = await startServer(); const { browser, page } = await openCourse(s, { course }); await page.waitForTimeout(3000);
const out = await page.evaluate(() => {
  const m = window.__mapDebug; let g; m.scene.traverse((o) => { if (o.name === 'AkagiGround') g = o; });
  const pa = g.geometry.attributes.position, n = pa.count; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (let i = 0; i < n; i++) { x0 = Math.min(x0, pa.getX(i)); x1 = Math.max(x1, pa.getX(i)); z0 = Math.min(z0, pa.getZ(i)); z1 = Math.max(z1, pa.getZ(i)); }
  const C = 6, cols = Math.round((x1 - x0) / C), rows = Math.round((z1 - z0) / C), H = new Float32Array((cols + 1) * (rows + 1)), vis = new Uint8Array(H.length);
  for (let i = 0; i < n; i++) H[Math.round((pa.getZ(i) - z0) / C) * (cols + 1) + Math.round((pa.getX(i) - x0) / C)] = pa.getY(i);
  const R = m.gunmaCourse.route, step = Math.max(1, Math.round(R.length / 700)), NA = 2880;
  for (let k = 0; k < R.length; k += step) {
    const p = R[k], ey = p.y + 10;
    for (let a = 0; a < NA; a++) {
      const th = a / NA * Math.PI * 2, dx = Math.cos(th), dz = Math.sin(th); let best = -1e9;
      for (let t = 2; t < 5000; t += Math.max(2, t * 0.003)) { const ix = Math.round((p.x + dx * t - x0) / C), iz = Math.round((p.z + dz * t - z0) / C); if (ix < 0 || iz < 0 || ix > cols || iz > rows) break;
        const h = H[iz * (cols + 1) + ix]; if ((h + 25 - ey) / t >= best) vis[iz * (cols + 1) + ix] = 1; const e = (h - ey) / t; if (e > best) best = e; }
    }
  }
  const hide = [];
  for (let bz = 0; bz + 4 <= rows; bz += 4) for (let bx = 0; bx + 4 <= cols; bx += 4) {
    let any = false; for (let iz = bz - 1; iz <= bz + 5 && !any; iz++) for (let ix = bx - 1; ix <= bx + 5; ix++) if (ix >= 0 && iz >= 0 && ix <= cols && iz <= rows && vis[iz * (cols + 1) + ix]) { any = true; break; }   // まわり 1 升目も見る(残す側に倒す)
    if (!any) hide.push([Math.round((x0 + bx * C) * 10) / 10, Math.round((z0 + bz * C) * 10) / 10]);
  }
  return { hide, blocks: Math.floor(cols / 4) * Math.floor(rows / 4) };
});
const d = JSON.parse(fs.readFileSync(file, 'utf8')); d.hideGround = out.hide; fs.writeFileSync(file, JSON.stringify(d));
console.log(course, '見えない区画', out.hide.length, '/', out.blocks);
await browser.close(); s.stop(); process.exit(0);
