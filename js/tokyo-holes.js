// TOKYO: 水面・掘割の穴の描き方。前: 見えない板が奥行きだけを残していたので、影などの映像処理が板の高さで計算され、柱に透明な板がのって見えた
// 今: 地面や建物を先に描き → 板の見える所だけ奥行きを消し → そのあと水面・岸・掘割・柱を、本当の奥行きで描く
import * as T from '../lib/three.module.js';
const HOLE = 10, AFTER = 20; let mark = null, punch = null;
// 奥行きを消すのは 2 段: 板の見える所に印(ステンシル)→ 印の所だけ、奥行きをいちばん奥に
function mats() {
  if (mark) return; const base = { colorWrite: false, side: T.DoubleSide, stencilWrite: true, stencilRef: 1 };
  mark = new T.MeshBasicMaterial({ ...base, depthWrite: false, stencilZPass: T.ReplaceStencilOp });
  punch = new T.MeshBasicMaterial({ ...base, stencilFunc: T.EqualStencilFunc, stencilZPass: T.ZeroStencilOp, depthFunc: T.AlwaysDepth });
  punch.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace(/}\s*$/, '  gl_FragDepth = 1.;\n}'); }; punch.customProgramCacheKey = () => 'tokyo-hole';
}
export function deep(o) {   // 描く順番が地面より前(-1.55 より小さい)の物
  if (!o.isMesh || o.renderOrder > -1.55 || o.name === 'mountains' || o.userData.dug) return;
  if (o.material?.colorWrite === false) {
    mats(); const old = o.material; o.material = mark; if (old.polygonOffset) { o.material = mark.clone(); Object.assign(o.material, { polygonOffset: true, polygonOffsetFactor: old.polygonOffsetFactor, polygonOffsetUnits: old.polygonOffsetUnits }); }
    o.renderOrder = HOLE; o.userData.dug = true; const m = new T.Mesh(o.geometry, punch); m.name = o.name; m.renderOrder = HOLE + 1; m.matrixAutoUpdate = false; m.frustumCulled = o.frustumCulled; m.raycast = () => {}; m.userData = { noLift: true, dug: true, chunk: true }; o.add(m); m.updateMatrixWorld(true);
  } else { o.userData.under = o.renderOrder < -1.75; o.renderOrder += AFTER; }
}
