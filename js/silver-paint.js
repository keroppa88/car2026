// 自車「Nissan 180SX」の塗装: 灰色の車体だけを、少し光沢のある銀色に見せる(利用者の指示)。
// 形と色のデータ(VOX)は変えない。窓・ランプ・タイヤ・ナンバー・ホイールもそのまま。
// 写り込みは計算で出した「明るい空と暗い地面」だけなので軽い。明るさは周りの光に合わせるので、夜は暗くなる。
import * as THREE from 'three';

// VOX の面には向きごとに濃淡が焼いてある(vox.js の FACES)。割り戻して元の色で車体かどうかを決める
const shadeOf = (x, y, z) => (y > 0.5 ? 1 : y < -0.5 ? 0.55 : Math.abs(x) > 0.5 ? 0.8 : 0.88);
const BODY = [[0.402, 1], [0.2462, 0.7]];   // 灰色 170(車体)と 136(下まわりなど)

export function silverPaint(mesh) {
  const g = mesh.geometry, C = g.attributes.color, N = g.attributes.normal, a = new Float32Array(C.count);
  for (let i = 0; i < C.count; i++) {
    const s = shadeOf(N.getX(i), N.getY(i), N.getZ(i)), r = C.getX(i) / s, gr = C.getY(i) / s, b = C.getZ(i) / s;
    if (Math.abs(r - gr) > 0.01 || Math.abs(gr - b) > 0.01) continue;
    for (const [v, k] of BODY) if (Math.abs(r - v) < 0.02) a[i] = k;
  }
  g.setAttribute('silver', new THREE.BufferAttribute(a, 1));
  if (!g.boundingBox) g.computeBoundingBox();
  const mid = g.boundingBox.getCenter(new THREE.Vector3()), half = g.boundingBox.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  const m = new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0xc4cad2, shininess: 22 });
  m.name = 'silverPaint';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.silverMid = { value: mid }; sh.uniforms.silverHalf = { value: half };
    sh.vertexShader = 'attribute float silver; varying float vSilver; varying vec3 vSilverN; uniform vec3 silverMid, silverHalf;\n' + sh.vertexShader
      // 平らな面にも、実車の板のようなゆるい丸みの明暗を付ける(形は変えない)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vSilver = silver; vSilverN = normalMatrix * (normal + vec3(.30, .55, .30) * (position - silverMid) / silverHalf);`);
    sh.fragmentShader = 'varying float vSilver; varying vec3 vSilverN;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= mix(vec3(1.), vec3(1.02, 1.05, 1.09), vSilver);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (vSilver > 0.) normal = normalize(mix(normal, normalize(vSilverN), vSilver));`)
      .replace('#include <specularmap_fragment>', 'float specularStrength = vSilver;')
      .replace('#include <envmap_fragment>', `
        if (vSilver > 0.) {
          vec3 sV = normalize(vViewPosition), sR = inverseTransformDirection(reflect(-sV, normal), viewMatrix);
          vec3 sky = mix(vec3(1.), vec3(.34, .40, .48), smoothstep(.12, .62, sR.y));
          vec3 env = mix(vec3(.09, .09, .088), sky * 2.3, smoothstep(-.38, .30, sR.y));
          float f = (.54 + .42 * pow(1. - saturate(dot(sV, normal)), 3.)) * vSilver;
          float up = saturate(inverseTransformDirection(normal, viewMatrix).y);   // 屋根が白くとばないように、上向きの面は少し沈める
          outgoingLight = outgoingLight * (1. - f * .55 - .20 * up * vSilver) + env * irradiance * RECIPROCAL_PI * f;
          float lum = dot(outgoingLight, vec3(.2126, .7152, .0722));   // 光の強いマップで白い車に見えないように、明るい所をなだらかに止める
          if (lum > .46) outgoingLight *= mix(1., (.46 + .28 * (1. - exp((.46 - lum) / .28))) / lum, vSilver);
        }
        #include <envmap_fragment>`);
  };
  mesh.material = m;
  return mesh;
}
