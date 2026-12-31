// Pavements along the lane north of the station that join the walks of the
// avenue and of the lane behind the shops. Corners are [x, z, radius].
export const WALK_RISE = .147;

function rounded(corners) {
  const out = [];
  corners.forEach(([x, z, r], i) => {
    if (!r) return out.push([x, z]);
    const [a, b] = corners[i - 1], [c, d] = corners[i + 1];
    const la = Math.hypot(a - x, b - z), lb = Math.hypot(c - x, d - z);
    const ux = (a - x) / la, uz = (b - z) / la, vx = (c - x) / lb, vz = (d - z) / lb;
    const half = Math.acos(ux * vx + uz * vz) / 2, reach = r / Math.tan(half);
    const mx = ux + vx, mz = uz + vz, k = r / Math.sin(half) / Math.hypot(mx, mz);
    const cx = x + mx * k, cz = z + mz * k;
    const from = Math.atan2(z + uz * reach - cz, x + ux * reach - cx);
    let turn = Math.atan2(z + vz * reach - cz, x + vx * reach - cx) - from;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    const n = Math.ceil(Math.abs(turn) * 10);
    for (let j = 0; j <= n; j++) out.push([cx + r * Math.cos(from + turn * j / n), cz + r * Math.sin(from + turn * j / n)]);
  });
  return out;
}

// 点をなめらかにつなぐ(両はしはそのまま)
function smooth(p) {
  const out = [];
  for (let i = 0; i + 1 < p.length; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)], n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / 1.6));
    for (let k = 0; k < n; k++) { const t = k / n; out.push([0, 1].map((q) => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3))); }
  }
  return [...out, p.at(-1)];
}
// 岸壁ぞいの道(幅のちがう 3 本)の合わせ目 (-4086,-2280)。赤い線のとおりに、道のふちをなめらかにつなぐ(2026-12-29)
const forkWest = smooth([[-4108, -2285.45], [-4100, -2282], [-4094.6, -2279.4], [-4091.3, -2277.2], [-4088.9, -2274], [-4087.2, -2269.25], [-4086.45, -2261.25], [-4086.26, -2255.2]]);
const forkNorth = smooth([[-4103.4, -2291.6], [-4091.1, -2286.5], [-4084.2, -2283.65], [-4081.25, -2281.6], [-4078.9, -2279.2], [-4076.25, -2277.65], [-4072.9, -2276.4], [-4069, -2275.45], [-4063.4, -2275.2]]);
// 線のそば r m か。両はしの 2.6m は入れない(自動の縁石を下にもぐらせて、つなぎ目が下がらないようにする)
const beside = (line, x, z, r) => [line[0], line.at(-1)].every(([a, b]) => Math.hypot(a - x, b - z) > 2.6) && line.some(([a, b], i) => { if (!i) return false; const [c, d] = line[i - 1], u = c - a, v = d - b, t = ((x - a) * u + (z - b) * v) / (u * u + v * v); return t >= -.05 && t <= 1.05 && Math.hypot(a + t * u - x, b + t * v - z) < r; });

// kerb: carriageway side. back: the far edge, running the other way.
export const cornerWalks = [
  {
    kerb: rounded([[-4193.18, -1848.5], [-4193.61, -1841.47, 3], [-4162.23, -1841.56, 4.1], [-4162.73, -1830]]),
    back: rounded([[-4161.03, -1830], [-4160.41, -1844.22, 6], [-4190.52, -1844.5, 1.5], [-4190.28, -1848.5]]),
  },
  {
    kerb: rounded([[-4194.4, -1829.5], [-4194.07, -1833.77], [-4193.88, -1837, 3], [-4167.95, -1836.5, 2.5], [-4168.26, -1829.5]]),
    back: rounded([[-4169.96, -1829.5], [-4169.78, -1833.54, 1.5], [-4191.16, -1833.94, 1.5], [-4191.49, -1829.5]]),
  },
  // South-west corner of the avenue and the street behind the harbour office.
  {
    kerb: rounded([[-4088.05, -1656.74], [-4090.14, -1648.5, 9], [-4097.89, -1645]]),
    back: rounded([[-4100.04, -1646.71], [-4092.75, -1650.01, 4], [-4090.83, -1657.57]]),
  },
  // 途切れていた歩道(塗ってもらった形を目安に、両はしは大通りの歩道までつなぐ。2026-12-29): 駐車場の西側と、その向かい。capped: はしの面もふさぐ
  { capped: true, kerb: [[-4147.65, -2295.2], [-4147.75, -2290.75], [-4151, -2073.25], [-4151.05, -2069.8]], back: [[-4148.3, -2070.5], [-4148.25, -2073], [-4143.5, -2289.75], [-4143.75, -2294.25]] },
  { capped: true, kerb: [[-4156.3, -2103.25], [-4156.3, -2125.5]], back: [[-4158.5, -2125.5], [-4158.75, -2103.5]] },
  // 川ぎわの脇道の入口: 斜めにとがっていた歩道の先を、まっすぐ切った端に(2026-12-31)
  { capped: true, kerb: [[-1481, 488.22], [-1474.1, 488.27]], back: [[-1474.1, 485.82], [-1481, 485.77]] },
  { kerb: forkWest, back: smooth([[-4089.15, -2254.9], [-4090, -2263.2], [-4091, -2268], [-4092.5, -2272], [-4094.6, -2275.2], [-4097.2, -2277.7], [-4100.5, -2279.75], [-4109, -2283.28]]) },
  { kerb: forkNorth, back: smooth([[-4063.4, -2277.65], [-4068.9, -2277.95], [-4072, -2278.8], [-4075.2, -2280.1], [-4077.4, -2281.5], [-4079.7, -2283.7], [-4083, -2285.95], [-4090.1, -2288.8], [-4102.5, -2293.9]]) },
].map((w) => ({ ...w, poly: [...w.kerb, ...w.back] }));
// 草地にする所(塗ってもらった形のまま。2026-12-29)
export const cornerLawns = [[[-4143.5, -2289.75], [-4143.75, -2294.25], [-4120.25, -2287.75], [-4124.25, -2283.75]]];

// Carriageway under the rounded street corners.
export const cornerPaving = [
  [[-4193.9, -1844.4], [-4193.9, -1841.2], [-4190.6, -1841.2], [-4190.6, -1844.4]],
  [[-4194.3, -1837.2], [-4194.3, -1833.9], [-4191, -1833.9], [-4191, -1837.2]],
  [[-4170.3, -1836.8], [-4170.3, -1833.9], [-4167.8, -1833.9], [-4167.8, -1836.8]],
  [[-4153, -2070.5], [-4151, -2070.5], [-4147.7, -2294.6], [-4149.8, -2294.6]],
  [[-4156.4, -2125.5], [-4155, -2125.5], [-4155, -2103.2], [-4156.4, -2103.2]],
  ...forkWest.slice(1).map((q, i, l) => { const p = i ? l[i - 1] : forkWest[0], t = (k) => forkNorth[Math.min(forkNorth.length - 1, Math.round(k / (forkWest.length - 1) * (forkNorth.length - 1) * .8))]; return [p, q, t(i + 1), t(i)]; }),
  [[-4094.6, -1646.5], [-4089.1, -1652.6], [-4088.4, -1652.4], [-4088, -1649.2], [-4089.3, -1647.9], [-4094.2, -1646]],
];

// Automatic kerbs stop here; the shapes above carry on past the cut.
export const cornerTrim = (x, z) => x > -1479 && x < -1465 && z > 484 && z < 490 ||   // 川ぎわの脇道の入口: 車道へ突き出していた歩道の先(利用者の水色の線 2026-12-31)
  x > -4195.5 && x < -4160 && z > -1845.6 && z < -1833 ||
  x > -4096.2 && x < -4088 && z > -1654.9 && z < -1645 ||
  x > -4152.8 && x < -4143 && z > -2293 && z < -2073 ||
  x > -4110 && x < -4060 && z > -2295 && z < -2252 && (beside(forkWest, x, z, 5.5) && x < -4085.9 - (z + 2280.4) * .1 && !beside(forkNorth, x, z, 1.5) || beside(forkNorth, x, z, 4) && z < -2274.5);
export const nearCorner = (x, z) => x > -1482 && x < -1473 && z > 485 && z < 489 || x > -4195 && x < -4160 && z > -1849 && z < -1829 ||
  x > -4101 && x < -4087 && z > -1658 && z < -1644 || x > -4160 && x < -4143 && z > -2296 && z < -2069 || x > -4110 && x < -4060 && z > -2295 && z < -2252;

// The 7 m street and the 6 m quay road met end to end at a right angle. Round
// the bend between the drawn lines; the quay road narrows along the arc.
const bend = { x: -19991, z: -1532, r: 99, steps: 9 };
export function bendQuayRoad(roads) {
  const street = roads.find((r) => r[3] === -20000 && r[4] === -397 && r.at(-2) === -19990 && r.at(-1) === -1631);
  const quay = roads.find((r) => r[3] === -19990 && r[4] === -1631 && r[5] === -21488);
  if (!street || !quay) return;
  street.splice(-4, 4, bend.x, bend.z);
  // A short straight first, so both roads share one square cross section.
  const arc = [bend.x, bend.z, bend.x, bend.z - 4];
  for (let i = 1; i <= bend.steps; i++) {
    const t = i / bend.steps * Math.PI / 2;
    arc.push(bend.x - bend.r * (1 - Math.cos(t)), bend.z - bend.r * Math.sin(t));
  }
  quay.splice(3, 2, ...arc);
}
// Offset across the quay road, from the street's cross section to its own.
export function bendOffset(flat, i, w, walk, v) {
  if (flat[0] !== bend.x || flat[1] !== bend.z || i > bend.steps) return v;
  const t = 1 - Math.max(0, i - 1) / bend.steps, half = w + (3.5 - w) * t, d = Math.abs(v);
  return Math.sign(v) * (d <= w ? d / w * half : half + (d - w) / walk * (walk + (2.45 - walk) * t));
}
// この歩道の上か、ふちから r m 以内(草を生やさない)
export function onCornerWalk(x, z, r = 0) {
  if (!nearCorner(x, z)) return false;
  return cornerWalks.some(({ poly }) => {
    let hit = false, d = Infinity;
    poly.forEach(([a, b], i) => { const [c, e] = poly[(i + 1) % poly.length], u = c - a, v = e - b, t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v))); d = Math.min(d, Math.hypot(a + t * u - x, b + t * v - z)); if ((b > z) !== (e > z) && x < a + u * (z - b) / v) hit = !hit; });
    return hit || d < r;
  });
}
