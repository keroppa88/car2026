// TOKYO(nihonbashi)を斜めから撮る。高架の確かめ用
// node tools/tokyo_dsm/shots.mjs <views.json> <出力フォルダ> [幅 高さ]
// views.json: [{ "name": "hakozaki", "eye": [x, y, z], "at": [x, y, z], "fov": 50 }, ...](ゲームの座標)
import fs from 'node:fs';
import { startServer, openCourse } from '../../test/lib/harness.mjs';
const [viewsPath, outDir, wArg, hArg] = process.argv.slice(2);
const views = JSON.parse(fs.readFileSync(viewsPath, 'utf8'));
const W = Number(wArg) || 1280, H = Number(hArg) || 800;
fs.mkdirSync(outDir, { recursive: true });
const s = await startServer();
const { browser, page, errors } = await openCourse(s, { course: 'nihonbashi' });
await page.setViewportSize({ width: W, height: H });
await page.waitForFunction(() => window.__mapDebug && window.__mapDebug.camera, null, { timeout: 300000 });
await page.waitForTimeout(4000);
await page.evaluate(() => {
  document.querySelectorAll('body *').forEach((e) => { if (e.tagName !== 'CANVAS' && !e.querySelector('canvas')) e.style.visibility = 'hidden'; });
  const d = window.__mapDebug; d.freeze();
  d.scene.fog = null;
  d.player.group && (d.player.group.visible = false);
  for (const a of window.__voxDrive.aiCars || []) a.group.visible = false;
});
for (const v of views) {
  await page.evaluate(({ eye, at, fov }) => {
    const cam = window.__mapDebug.camera;
    cam.fov = fov || 50; cam.near = 1; cam.far = 6000; cam.aspect = innerWidth / innerHeight;
    cam.position.set(...eye); cam.up.set(0, 1, 0); cam.lookAt(...at); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }, v);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${outDir}/${v.name}.png` });
}
console.log('撮った', views.length, '枚', 'エラー', errors.length ? errors.slice(0, 5).join(' / ') : 'なし');
await browser.close(); s.stop?.(); process.exit(0);
